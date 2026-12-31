import { isRankedStudent, isRankedSubmission } from '../shared/standings.js';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadDb, saveDb, getPublicSettings } from './store.js';
import {
  PUZZLE_TYPES,
  PUZZLE_META,
  generateDailyPuzzle,
  evaluateEquationleGuess,
  validateKrillionAnswer,
  validateTarget24Expression,
  computePuzzleHash,
  getTodayDateString,
} from '../shared/puzzleEngine.js';
import {
  MAX_ARCHIVE_DAYS,
  getMinArchiveDate,
  isDateInStudentWindow,
  pickNextUnusedBankEntry,
  computeBankStatus,
} from '../shared/bankHelper.js';
import { containsProfanity, isValidRealName, sanitizeName, randomSafeName } from '../shared/profanity.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3060;

app.use(cors({ origin: /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/ }));
app.use((req, res, next) => {
  if (
    !['localhost', '127.0.0.1'].includes(req.hostname) ||
    (req.headers.origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.origin))
  ) {
    return res.sendStatus(403);
  }
  next();
});
app.use(express.json({ limit: '4mb' }));

function requireAdmin(req, res, next) {
  const db = loadDb();
  const pin = String(req.headers['x-teacher-pin'] || '');
  if (pin !== String(db.settings.teacherPin)) {
    return res.status(401).json({ error: 'Invalid Teacher PIN.' });
  }
  next();
}

function pruneExpired(db, today) {
  const cutoff = getMinArchiveDate(today);
  let dirty = false;
  for (const key of Object.keys(db.dailyAssignments || {})) {
    const d = db.dailyAssignments[key]?.date || key.slice(0, 10);
    if (d < cutoff) {
      delete db.dailyAssignments[key];
      dirty = true;
    }
  }
  for (const key of Object.keys(db.krillionCounts || {})) {
    if (key.slice(0, 10) < cutoff) {
      delete db.krillionCounts[key];
      dirty = true;
    }
  }
  if (dirty) saveDb(db);
}

function getUsedSets(db) {
  const usedHashes = new Set(Object.keys(db.usedPuzzleHashes || {}));
  const usedItemIds = new Set(
    Object.values(db.usedPuzzleHashes || {})
      .map((x) => x.bankItemId)
      .filter(Boolean)
  );
  return { usedHashes, usedItemIds };
}

function getOrAssignDailyPuzzle(db, dateStr, yearLevel, puzzleType) {
  const key = `${dateStr}|Y${yearLevel}|${puzzleType}`;
  if (db.dailyAssignments[key]) {
    const rec = db.dailyAssignments[key];
    return { ...rec.puzzle, date: dateStr, manualLock: Boolean(rec.manualLock), bankItemId: rec.bankItemId || null };
  }
  const { usedHashes, usedItemIds } = getUsedSets(db);
  const picked = pickNextUnusedBankEntry(yearLevel, puzzleType, usedHashes, usedItemIds);
  let puzzle;
  let puzzleHash;
  let bankItemId = null;
  if (picked) {
    puzzle = { ...picked.puzzle, date: dateStr };
    puzzleHash = picked.hash;
    bankItemId = picked.bankItemId;
  } else {
    let off = 1;
    do {
      puzzle = { ...generateDailyPuzzle(dateStr, yearLevel, puzzleType, off * 97 + yearLevel * 13), date: dateStr, bankExhausted: true };
      puzzleHash = computePuzzleHash(puzzleType, puzzle);
      off++;
    } while (usedHashes.has(puzzleHash) && off < 500);
  }
  const now = new Date().toISOString();
  db.dailyAssignments[key] = { date: dateStr, yearLevel, puzzleType, bankItemId, puzzleHash, puzzle, manualLock: false, assignedAt: now };
  if (!db.usedPuzzleHashes[puzzleHash]) {
    db.usedPuzzleHashes[puzzleHash] = { puzzleType, yearLevel, bankItemId, firstUsedDate: dateStr, recordedAt: now };
  }
  saveDb(db);
  return { ...puzzle, manualLock: false, bankItemId };
}

function getOrAssignDailyCuriosity(db, dateStr) {
  const key = `${dateStr}|Y0|curiosity`;
  if (db.dailyAssignments[key]) return db.dailyAssignments[key].puzzle;
  const { usedHashes, usedItemIds } = getUsedSets(db);
  const picked = pickNextUnusedBankEntry(0, 'curiosity', usedHashes, usedItemIds);
  const curiosity = picked
    ? picked.curiosity
    : {
        id: `cur-fallback-${dateStr}`,
        q: 'Why does every multiple of 9 have digits that sum to a multiple of 9?',
        a: 'Because every power of 10 leaves remainder 1 when divided by 9.',
      };
  const hash = picked ? picked.hash : computePuzzleHash('curiosity', curiosity);
  const bankItemId = picked ? picked.bankItemId : null;
  const now = new Date().toISOString();
  db.dailyAssignments[key] = { date: dateStr, yearLevel: 0, puzzleType: 'curiosity', bankItemId, puzzleHash: hash, puzzle: curiosity, manualLock: false, assignedAt: now };
  if (!db.usedPuzzleHashes[hash]) {
    db.usedPuzzleHashes[hash] = { puzzleType: 'curiosity', yearLevel: 0, bankItemId, firstUsedDate: dateStr, recordedAt: now };
  }
  saveDb(db);
  return curiosity;
}

function stripSecretsForStudent(puzzle) {
  if (puzzle.type === 'equationle') {
    const { solution, ...safe } = puzzle;
    return safe;
  }
  if (puzzle.type === 'murdoku') {
    const { solution, culpritId, vaultAnswer, ...safe } = puzzle;
    return safe;
  }
  if (puzzle.type === 'calcudoku') {
    const { solution, ...safe } = puzzle;
    return safe;
  }
  if (puzzle.type === 'target24') {
    return {
      ...puzzle,
      rounds: puzzle.rounds.map(({ sampleSolution, ...r }) => ({ ...r, hasHint: Boolean(sampleSolution) })),
    };
  }
  return puzzle;
}

function updateStudentStreak(student, dateStr) {
  if (student.lastPlayedDate === dateStr) return;
  if (!student.lastPlayedDate) {
    student.streak = 1;
    student.lastPlayedDate = dateStr;
    return;
  }
  const prev = new Date(`${student.lastPlayedDate}T00:00:00`);
  const cur = new Date(`${dateStr}T00:00:00`);
  const diffDays = Math.round((cur - prev) / 86400000);
  if (diffDays === 1) {
    student.streak = (student.streak || 0) + 1;
    student.lastPlayedDate = dateStr;
  } else if (diffDays > 1) {
    student.streak = 1;
    student.lastPlayedDate = dateStr;
  }
}

app.get('/api/bootstrap', (req, res) => {
  const db = loadDb();
  const today = getTodayDateString();
  pruneExpired(db, today);
  res.json({
    settings: getPublicSettings(db),
    todayDate: today,
    minArchiveDate: getMinArchiveDate(today),
    maxArchiveDays: MAX_ARCHIVE_DAYS,
    puzzleTypes: PUZZLE_TYPES,
    puzzleMeta: PUZZLE_META,
  });
});

function publicStudent(s) {
  const { realName: _hidden, ...pub } = s;
  return pub;
}

app.post('/api/students/signin', (req, res) => {
  const db = loadDb();
  let { name, realName, yearLevel, forceRandom } = req.body || {};
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const cleanRealName = String(realName ?? '').trim();
  if (!isValidRealName(cleanRealName)) {
    return res.status(400).json({
      error: 'Invalid "Your Name" format. Use 2 CAPITAL letters + 1 digit + 2 CAPITAL letters (e.g., HP7RF for Harry Potter in 7RF).',
    });
  }

  if (!db.settings.allowCustomNames || forceRandom) {
    name = randomSafeName();
  } else {
    name = sanitizeName(name);
    if (name.length < 2) return res.status(400).json({ error: 'Nickname must be at least 2 characters.' });
    if (db.settings.profanityFilter && containsProfanity(name)) {
      return res.status(400).json({ error: 'Inappropriate nickname detected. Please choose an appropriate school-safe nickname.' });
    }
  }

  let student = db.students.find((s) => (s.realName || '') === cleanRealName && Number(s.yearLevel) === yr);
  if (!student) {
    const clash = db.students.find((s) => s.name.toLowerCase() === name.toLowerCase() && Number(s.yearLevel) === yr);
    if (clash) return res.status(409).json({ error: `The nickname "${name}" is already taken in Year ${yr}. Please pick another.` });
    student = {
      id: `stu-${crypto.randomUUID().slice(0, 8)}`,
      name,
      realName: cleanRealName,
      yearLevel: yr,
      className: '',
      totalScore: 0,
      solvedCount: 0,
      streak: 0,
      lastPlayedDate: '',
      createdAt: new Date().toISOString(),
    };
    db.students.push(student);
    saveDb(db);
  } else if (student.name.toLowerCase() !== name.toLowerCase()) {
    const clash = db.students.find((s) => s.name.toLowerCase() === name.toLowerCase() && Number(s.yearLevel) === yr && s.id !== student.id);
    if (clash) return res.status(409).json({ error: `The nickname "${name}" is already taken in Year ${yr}. Please pick another.` });
    student.name = name;
    db.submissions.filter((sub) => sub.studentId === student.id).forEach((sub) => (sub.studentName = name));
    saveDb(db);
  }
  res.json({ student: publicStudent(student) });
});

app.get('/api/students/:id', (req, res) => {
  const db = loadDb();
  const student = db.students.find((s) => s.id === req.params.id);
  if (!student) return res.status(404).json({ error: 'Student not found.' });
  res.json({ student: publicStudent(student) });
});

app.get('/api/daily', (req, res) => {
  const db = loadDb();
  const today = getTodayDateString();
  pruneExpired(db, today);
  const dateStr = String(req.query.date || today);
  if (!isDateInStudentWindow(dateStr, today)) {
    return res.status(410).json({ error: `Only today and the past ${MAX_ARCHIVE_DAYS} days of puzzles are available.` });
  }
  const yearLevel = [7, 8, 9].includes(Number(req.query.year)) ? Number(req.query.year) : 7;
  const studentId = String(req.query.studentId || '');
  const enabled = db.settings.enabledPuzzles || PUZZLE_TYPES;
  for (const pt of enabled) getOrAssignDailyPuzzle(db, dateStr, yearLevel, pt);
  const curiosity = getOrAssignDailyCuriosity(db, dateStr);

  const cards = enabled.map((pt) => {
    const subs = db.submissions
      .filter(isRankedSubmission)
      .filter((s) => s.date === dateStr && Number(s.yearLevel) === yearLevel && s.puzzleType === pt && !s.isArchive);
    const mySub = studentId ? subs.find((s) => s.studentId === studentId) || null : null;
    const fastest = subs.filter((s) => s.won).sort((a, b) => a.timeSec - b.timeSec)[0] || null;
    const highest = [...subs].sort((a, b) => b.score - a.score)[0] || null;
    return {
      ...PUZZLE_META[pt],
      solvedTodayCount: subs.filter((s) => s.won).length,
      mySubmission: mySub,
      fastestRecord: fastest ? { name: fastest.studentName, timeSec: fastest.timeSec } : null,
      topScoreRecord: highest ? { name: highest.studentName, score: highest.score } : null,
    };
  });

  res.json({
    date: dateStr,
    todayDate: today,
    minArchiveDate: getMinArchiveDate(today),
    isArchive: dateStr !== today,
    yearLevel,
    curiosity,
    cards,
  });
});

app.get('/api/puzzle/:puzzleType', (req, res) => {
  const db = loadDb();
  const today = getTodayDateString();
  pruneExpired(db, today);
  const puzzleType = req.params.puzzleType;
  if (!PUZZLE_TYPES.includes(puzzleType)) return res.status(400).json({ error: 'Unknown puzzle type.' });
  const dateStr = String(req.query.date || today);
  if (!isDateInStudentWindow(dateStr, today)) return res.status(410).json({ error: 'This puzzle has expired.' });
  const yearLevel = [7, 8, 9].includes(Number(req.query.year)) ? Number(req.query.year) : 7;
  const full = getOrAssignDailyPuzzle(db, dateStr, yearLevel, puzzleType);
  res.json({ puzzle: stripSecretsForStudent(full) });
});

app.post('/api/puzzle/equationle/guess', (req, res) => {
  const db = loadDb();
  const today = getTodayDateString();
  const { date, yearLevel, guess, attemptNumber } = req.body || {};
  const dateStr = String(date || today);
  if (!isDateInStudentWindow(dateStr, today)) return res.status(410).json({ error: 'This puzzle has expired.' });
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const full = getOrAssignDailyPuzzle(db, dateStr, yr, 'equationle');
  const result = evaluateEquationleGuess(guess, full.solution);
  if (!result.ok) return res.status(400).json({ error: result.error });
  const outOfTries = !result.won && Number(attemptNumber) >= full.maxAttempts;
  res.json({ ...result, revealedSolution: result.won || outOfTries ? full.solution : undefined });
});

app.post('/api/puzzle/krillion/check', (req, res) => {
  const db = loadDb();
  const today = getTodayDateString();
  const { date, yearLevel, promptId, answer } = req.body || {};
  const dateStr = String(date || today);
  if (!isDateInStudentWindow(dateStr, today)) return res.status(410).json({ error: 'This puzzle has expired.' });
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const full = getOrAssignDailyPuzzle(db, dateStr, yr, 'krillion');
  const promptObj = full.prompts.find((p) => p.id === promptId);
  if (!promptObj) return res.status(404).json({ error: 'Prompt not found.' });

  const check = validateKrillionAnswer(promptObj, answer);
  if (!check.valid) {
    return res.json({ valid: false, reason: check.reason, depth: 0, rarityLabel: 'Surface', peerMatches: 0, totalPeers: 0 });
  }

  const key = `${dateStr}|Y${yr}|${promptId}`;
  if (!db.krillionCounts[key]) db.krillionCounts[key] = {};
  const counts = db.krillionCounts[key];
  const totalPeersBefore = Object.values(counts).reduce((a, b) => a + b, 0);
  const prevMatches = counts[check.normalized] || 0;
  counts[check.normalized] = prevMatches + 1;
  saveDb(db);

  let rarityBonus = 0;
  let rarityLabel = 'Deep Find';
  if (prevMatches === 0) {
    rarityBonus = 220;
    rarityLabel = totalPeersBefore > 0 ? 'UNIQUE DISCOVERY!' : 'FIRST DISCOVERY!';
  } else {
    const share = prevMatches / Math.max(1, totalPeersBefore);
    if (share <= 0.15) {
      rarityBonus = 130;
      rarityLabel = 'Rare Answer';
    } else if (share <= 0.35) {
      rarityBonus = 40;
      rarityLabel = 'Clever Pick';
    } else {
      rarityBonus = -90;
      rarityLabel = 'Popular Answer';
    }
  }
  const finalDepth = Math.max(150, Math.min(1150, Math.round(check.baseDepth + rarityBonus)));
  res.json({
    valid: true,
    normalized: check.normalized,
    reason: check.reason,
    depth: finalDepth,
    rarityLabel,
    peerMatches: prevMatches,
    totalPeers: totalPeersBefore + 1,
  });
});

app.post('/api/puzzle/target24/check', (req, res) => {
  const db = loadDb();
  const today = getTodayDateString();
  const { date, yearLevel, roundIndex, expression } = req.body || {};
  const dateStr = String(date || today);
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const full = getOrAssignDailyPuzzle(db, dateStr, yr, 'target24');
  const round = full.rounds[Number(roundIndex) || 0];
  if (!round) return res.status(404).json({ error: 'Round not found.' });
  res.json(validateTarget24Expression(expression, round.cards, round.target));
});

app.post('/api/puzzle/target24/hint', (req, res) => {
  const db = loadDb();
  const today = getTodayDateString();
  const { date, yearLevel, roundIndex } = req.body || {};
  const dateStr = String(date || today);
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const full = getOrAssignDailyPuzzle(db, dateStr, yr, 'target24');
  const round = full.rounds[Number(roundIndex) || 0];
  if (!round) return res.status(404).json({ error: 'Round not found.' });
  const sol = round.sampleSolution || '';
  const innerMatch = sol.match(/\(\d+\s*[+\-*/]\s*\d+\)/);
  const hint = innerMatch
    ? `Try combining ${innerMatch[0].replace('*', '×').replace('/', '÷')} as one of your steps!`
    : `One working path starts with: ${sol.slice(0, Math.ceil(sol.length / 2))}...`;
  res.json({ hint, sampleSolution: sol });
});

app.post('/api/puzzle/calcudoku/check', (req, res) => {
  const db = loadDb();
  const today = getTodayDateString();
  const { date, yearLevel, board } = req.body || {};
  const dateStr = String(date || today);
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const full = getOrAssignDailyPuzzle(db, dateStr, yr, 'calcudoku');
  const n = full.size;
  if (!Array.isArray(board) || board.length !== n) return res.status(400).json({ error: 'Invalid board.' });
  const wrongCells = [];
  let complete = true;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const val = Number(board[r]?.[c] || 0);
      if (val === 0) complete = false;
      else if (val !== full.solution[r][c]) wrongCells.push([r, c]);
    }
  }
  res.json({ solved: complete && wrongCells.length === 0, wrongCells, complete });
});

app.post('/api/puzzle/murdoku/verify', (req, res) => {
  const db = loadDb();
  const today = getTodayDateString();
  const { date, yearLevel, placements, accusedCulpritId, vaultCode } = req.body || {};
  const dateStr = String(date || today);
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const full = getOrAssignDailyPuzzle(db, dateStr, yr, 'murdoku');
  const list = Array.isArray(placements) ? placements : [];
  let correctPlacements = 0;
  const wrongSuspectIds = [];
  for (const sol of full.solution) {
    const found = list.find((p) => p.suspectId === sol.suspectId);
    if (found && Number(found.row) === sol.row && Number(found.col) === sol.col) correctPlacements++;
    else wrongSuspectIds.push(sol.suspectId);
  }
  const culpritRight = accusedCulpritId === full.culpritId;
  const vaultRight = vaultCode !== undefined && String(vaultCode).trim() !== '' && Number(String(vaultCode).trim()) === Number(full.vaultAnswer);
  const solved = correctPlacements === full.solution.length && culpritRight && vaultRight;
  res.json({
    solved,
    correctPlacements,
    totalSuspects: full.solution.length,
    culpritRight,
    vaultRight,
    wrongSuspectIds,
    culpritName: solved ? full.suspects.find((s) => s.id === full.culpritId)?.name : undefined,
  });
});

app.post('/api/submissions', (req, res) => {
  const db = loadDb();
  const { studentId, date, puzzleType, score = 0, timeSec = 0, attempts = 1, won = true, details = {} } = req.body || {};
  if (!PUZZLE_TYPES.includes(puzzleType)) return res.status(400).json({ error: 'Invalid puzzle type.' });
  const student = db.students.find((s) => s.id === studentId);
  if (!student) return res.status(404).json({ error: 'Student not found.' });
  const today = getTodayDateString();
  const dateStr = String(date || today);
  const isArchive = dateStr !== today;

  let existing = db.submissions.find(
    (s) => s.studentId === student.id && s.date === dateStr && s.puzzleType === puzzleType && s.isArchive === isArchive
  );
  if (!existing) {
    existing = {
      id: `sub-${crypto.randomUUID().slice(0, 8)}`,
      date: dateStr,
      yearLevel: student.yearLevel,
      puzzleType,
      studentId: student.id,
      studentName: student.name,
      className: student.className || '',
      score: Math.max(0, Math.round(Number(score) || 0)),
      timeSec: Math.max(1, Math.round(Number(timeSec) || 1)),
      attempts: Number(attempts) || 1,
      won: Boolean(won),
      isArchive,
      details,
      timestamp: new Date().toISOString(),
    };
    db.submissions.push(existing);
    if (!isArchive) {
      student.totalScore += existing.score;
      if (existing.won) student.solvedCount += 1;
      updateStudentStreak(student, dateStr);
    }
    saveDb(db);
  }
  const peers = db.submissions
    .filter(isRankedSubmission)
    .filter((s) => s.date === dateStr && Number(s.yearLevel) === Number(student.yearLevel) && s.puzzleType === puzzleType && !s.isArchive);
  const byScore = [...peers].sort((a, b) => b.score - a.score || a.timeSec - b.timeSec);
  const bySpeed = [...peers].filter((s) => s.won).sort((a, b) => a.timeSec - b.timeSec);
  res.json({
    submission: existing,
    student,
    alreadySubmitted: existing.timestamp !== undefined,
    scoreRank: byScore.findIndex((s) => s.studentId === student.id) + 1 || null,
    speedRank: bySpeed.findIndex((s) => s.studentId === student.id) + 1 || null,
    totalInYear: peers.length,
  });
});

app.get('/api/leaderboard', (req, res) => {
  const db = loadDb();
  const yearLevel = [7, 8, 9].includes(Number(req.query.year)) ? Number(req.query.year) : 7;
  const scope = String(req.query.scope || 'today');
  const puzzle = String(req.query.puzzle || 'all');
  const sort = String(req.query.sort || 'score');
  const dateStr = String(req.query.date || getTodayDateString());
  const students = db.students.filter((s) => Number(s.yearLevel) === yearLevel && isRankedStudent(s.id));

  if (scope === 'today') {
    const subs = db.submissions
      .filter(isRankedSubmission)
      .filter((s) => s.date === dateStr && Number(s.yearLevel) === yearLevel && !s.isArchive)
      .filter((s) => puzzle === 'all' || s.puzzleType === puzzle);
    const map = new Map();
    for (const s of subs) {
      const stu = students.find((x) => x.id === s.studentId);
      if (!map.has(s.studentId)) {
        map.set(s.studentId, { studentId: s.studentId, name: s.studentName, className: '', yearLevel, score: 0, totalTimeSec: 0, puzzlesSolved: 0, streak: stu?.streak || 0 });
      }
      const row = map.get(s.studentId);
      row.score += s.score;
      row.totalTimeSec += s.timeSec;
      if (s.won) row.puzzlesSolved += 1;
    }
    const entries = Array.from(map.values()).map((r) => ({
      ...r,
      avgTimeSec: r.puzzlesSolved > 0 ? Math.round(r.totalTimeSec / r.puzzlesSolved) : r.totalTimeSec,
    }));
    if (sort === 'speed') entries.sort((a, b) => b.puzzlesSolved - a.puzzlesSolved || a.totalTimeSec - b.totalTimeSec);
    else entries.sort((a, b) => b.score - a.score || a.totalTimeSec - b.totalTimeSec);
    return res.json({ yearLevel, scope, puzzle, sort, date: dateStr, entries });
  }

  const allSubs = db.submissions.filter(isRankedSubmission).filter((s) => Number(s.yearLevel) === yearLevel && !s.isArchive && s.won);
  const entries = students.map((s) => {
    const mine = allSubs.filter((x) => x.studentId === s.id);
    const avgTimeSec = mine.length > 0 ? Math.round(mine.reduce((a, b) => a + b.timeSec, 0) / mine.length) : 0;
    return { studentId: s.id, name: s.name, className: '', yearLevel, score: s.totalScore, puzzlesSolved: s.solvedCount, avgTimeSec, totalTimeSec: avgTimeSec, streak: s.streak };
  });
  if (sort === 'speed') {
    entries.sort((a, b) => (a.avgTimeSec === 0 && b.avgTimeSec === 0 ? b.score - a.score : a.avgTimeSec === 0 ? 1 : b.avgTimeSec === 0 ? -1 : a.avgTimeSec - b.avgTimeSec));
  } else {
    entries.sort((a, b) => b.score - a.score || b.streak - a.streak);
  }
  res.json({ yearLevel, scope, puzzle, sort, date: dateStr, entries });
});

app.post('/api/admin/verify', (req, res) => {
  const db = loadDb();
  if (String(req.body?.pin || '') !== String(db.settings.teacherPin)) return res.status(401).json({ error: 'Incorrect Teacher PIN.' });
  res.json({ ok: true });
});

app.get('/api/admin/overview', requireAdmin, (req, res) => {
  const db = loadDb();
  const today = getTodayDateString();
  pruneExpired(db, today);
  const dateStr = String(req.query.date || today);
  const previews = {};
  for (const pt of PUZZLE_TYPES) {
    previews[pt] = {
      7: getOrAssignDailyPuzzle(db, dateStr, 7, pt),
      8: getOrAssignDailyPuzzle(db, dateStr, 8, pt),
      9: getOrAssignDailyPuzzle(db, dateStr, 9, pt),
    };
  }
  const { usedHashes, usedItemIds } = getUsedSets(db);
  const realMap = new Map(db.students.map((s) => [s.id, s.realName || '']));
  res.json({
    date: dateStr,
    todayDate: today,
    minArchiveDate: getMinArchiveDate(today),
    settings: db.settings,
    puzzleMeta: PUZZLE_META,
    previews,
    curiosity: getOrAssignDailyCuriosity(db, dateStr),
    bankStatus: computeBankStatus(usedHashes, usedItemIds),
    students: db.students,
    recentSubmissions: [...db.submissions]
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 60)
      .map((sub) => ({ ...sub, studentRealName: realMap.get(sub.studentId) || '' })),
  });
});

app.put('/api/admin/settings', requireAdmin, (req, res) => {
  const db = loadDb();
  const patch = req.body || {};
  for (const k of ['platformName', 'schoolSubtitle', 'teacherPin', 'enabledPuzzles', 'allowArchive', 'allowCustomNames', 'profanityFilter', 'krillionTimerSec']) {
    if (patch[k] !== undefined) {
      if (k === 'enabledPuzzles') {
        const clean = Array.isArray(patch[k]) ? patch[k].filter((p) => PUZZLE_TYPES.includes(p)) : [];
        if (clean.length > 0) db.settings.enabledPuzzles = clean;
      } else if (k === 'teacherPin') {
        const p = String(patch[k]).trim();
        if (p.length >= 3) db.settings.teacherPin = p;
      } else if (k === 'krillionTimerSec') {
        db.settings.krillionTimerSec = Math.max(15, Number(patch[k]) || 60);
      } else {
        db.settings[k] = patch[k];
      }
    }
  }
  saveDb(db);
  res.json({ settings: db.settings });
});

app.post('/api/admin/puzzle/reroll', requireAdmin, (req, res) => {
  const db = loadDb();
  const today = getTodayDateString();
  const { date, yearLevel, puzzleType } = req.body || {};
  if (!PUZZLE_TYPES.includes(puzzleType)) return res.status(400).json({ error: 'Invalid puzzle type.' });
  const dateStr = String(date || today);
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const key = `${dateStr}|Y${yr}|${puzzleType}`;
  const { usedHashes, usedItemIds } = getUsedSets(db);
  const picked = pickNextUnusedBankEntry(yr, puzzleType, usedHashes, usedItemIds);
  let puzzle, puzzleHash, bankItemId = null;
  if (picked) {
    puzzle = { ...picked.puzzle, date: dateStr };
    puzzleHash = picked.hash;
    bankItemId = picked.bankItemId;
  } else {
    puzzle = { ...generateDailyPuzzle(dateStr, yr, puzzleType, Date.now() % 100000), date: dateStr, bankExhausted: true };
    puzzleHash = computePuzzleHash(puzzleType, puzzle);
  }
  const now = new Date().toISOString();
  db.dailyAssignments[key] = { date: dateStr, yearLevel: yr, puzzleType, bankItemId, puzzleHash, puzzle, manualLock: true, assignedAt: now };
  if (!db.usedPuzzleHashes[puzzleHash]) {
    db.usedPuzzleHashes[puzzleHash] = { puzzleType, yearLevel: yr, bankItemId, firstUsedDate: dateStr, recordedAt: now };
  }
  saveDb(db);
  res.json({ puzzle: { ...puzzle, manualLock: true, bankItemId } });
});

app.put('/api/admin/puzzle/override', requireAdmin, (req, res) => {
  const db = loadDb();
  const today = getTodayDateString();
  const { date, yearLevel, puzzleType, customOverride } = req.body || {};
  if (!PUZZLE_TYPES.includes(puzzleType)) return res.status(400).json({ error: 'Invalid puzzle type.' });
  const dateStr = String(date || today);
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const key = `${dateStr}|Y${yr}|${puzzleType}`;

  if (!customOverride) {
    delete db.dailyAssignments[key];
    saveDb(db);
    return res.json({ puzzle: getOrAssignDailyPuzzle(db, dateStr, yr, puzzleType) });
  }
  if (puzzleType === 'equationle' && customOverride.solution) {
    const check = evaluateEquationleGuess(customOverride.solution, customOverride.solution);
    if (!check.ok) return res.status(400).json({ error: `Invalid equation: ${check.error}` });
  }
  const existingPuzzle = getOrAssignDailyPuzzle(db, dateStr, yr, puzzleType);
  const nextPuzzle =
    puzzleType === 'equationle' || puzzleType === 'target24'
      ? generateDailyPuzzle(dateStr, yr, puzzleType, 0, customOverride)
      : { ...existingPuzzle, ...customOverride, isCustom: true };
  const nextHash = computePuzzleHash(puzzleType, nextPuzzle);
  const dup = db.usedPuzzleHashes[nextHash];
  if (dup && dup.firstUsedDate !== dateStr) {
    return res.status(409).json({ error: `This exact puzzle was already used on ${dup.firstUsedDate}. All puzzles must be unique.` });
  }
  const now = new Date().toISOString();
  db.dailyAssignments[key] = { date: dateStr, yearLevel: yr, puzzleType, bankItemId: null, puzzleHash: nextHash, puzzle: nextPuzzle, manualLock: true, assignedAt: now };
  db.usedPuzzleHashes[nextHash] = { puzzleType, yearLevel: yr, bankItemId: null, firstUsedDate: dateStr, recordedAt: now };
  saveDb(db);
  res.json({ puzzle: { ...nextPuzzle, manualLock: true, isCustom: true } });
});

app.put('/api/admin/students/:id', requireAdmin, (req, res) => {
  const db = loadDb();
  const stu = db.students.find((s) => s.id === req.params.id);
  if (!stu) return res.status(404).json({ error: 'Student not found.' });
  if (req.body.name !== undefined) {
    const clean = sanitizeName(req.body.name);
    if (clean.length < 2) return res.status(400).json({ error: 'Name too short.' });
    stu.name = clean;
    db.submissions.filter((sub) => sub.studentId === stu.id).forEach((sub) => (sub.studentName = clean));
  }
  if ([7, 8, 9].includes(Number(req.body.yearLevel))) stu.yearLevel = Number(req.body.yearLevel);
  saveDb(db);
  res.json({ student: stu });
});

app.post('/api/admin/students/bulk-delete', requireAdmin, (req, res) => {
  const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
  const ids = Array.from(new Set(rawIds.map((x) => String(x || '').trim()).filter(Boolean)));
  if (ids.length === 0) return res.status(400).json({ error: 'Select at least one student to delete.' });
  const idSet = new Set(ids);
  const db = loadDb();
  const before = db.students.length;
  db.students = db.students.filter((s) => !idSet.has(s.id));
  db.submissions = db.submissions.filter((s) => !idSet.has(s.studentId));
  saveDb(db);
  res.json({ ok: true, deletedCount: before - db.students.length });
});

app.delete('/api/admin/students/:id', requireAdmin, (req, res) => {
  const db = loadDb();
  db.students = db.students.filter((s) => s.id !== req.params.id);
  db.submissions = db.submissions.filter((s) => s.studentId !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

app.post('/api/admin/leaderboard/reset', requireAdmin, (req, res) => {
  const db = loadDb();
  const yr = req.body?.yearLevel || 'ALL';
  if (yr === 'ALL') {
    db.students.forEach((s) => { s.totalScore = 0; s.solvedCount = 0; s.streak = 0; s.lastPlayedDate = ''; });
    db.submissions = [];
    db.krillionCounts = {};
  } else {
    db.students.filter((s) => Number(s.yearLevel) === Number(yr)).forEach((s) => { s.totalScore = 0; s.solvedCount = 0; s.streak = 0; s.lastPlayedDate = ''; });
    db.submissions = db.submissions.filter((s) => Number(s.yearLevel) !== Number(yr));
  }
  saveDb(db);
  res.json({ ok: true });
});

const distDir = path.resolve(__dirname, '../client/dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res) => res.sendFile(path.join(distDir, 'index.html')));
}

app.listen(PORT, () => console.log(`Maths Daily local server listening on http://localhost:${PORT}`));
