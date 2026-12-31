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
  getTodayDateString,
} from '../shared/puzzleEngine.js';
import { containsProfanity, sanitizeName, randomSafeName } from '../shared/profanity.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3060;

app.use(cors({ origin: /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/ }));
app.use((req,res,next) => {
  if (!['localhost','127.0.0.1'].includes(req.hostname) || (req.headers.origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.origin))) return res.sendStatus(403);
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

function getPuzzleConfig(db, dateStr, yearLevel, puzzleType) {
  const key = `${dateStr}|Y${yearLevel}|${puzzleType}`;
  return db.puzzleConfigs[key] || { seedOffset: 0, customOverride: null };
}

function getFullPuzzle(db, dateStr, yearLevel, puzzleType) {
  const cfg = getPuzzleConfig(db, dateStr, yearLevel, puzzleType);
  return generateDailyPuzzle(dateStr, yearLevel, puzzleType, cfg.seedOffset || 0, cfg.customOverride || null);
}

// Strip secret answers before sending to student client (keeps games fair!)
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
      rounds: puzzle.rounds.map(({ sampleSolution, ...r }) => ({
        ...r,
        hasHint: Boolean(sampleSolution),
      })),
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

// ==================== PUBLIC / STUDENT ROUTES ====================

app.get('/api/bootstrap', (req, res) => {
  const db = loadDb();
  res.json({
    settings: getPublicSettings(db),
    todayDate: getTodayDateString(),
    puzzleTypes: PUZZLE_TYPES,
    puzzleMeta: PUZZLE_META,
  });
});

app.post('/api/students/signin', (req, res) => {
  const db = loadDb();
  let { name, yearLevel, className, forceRandom } = req.body || {};
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  className = String(className || `${yr}A`).trim().slice(0, 12) || `${yr}A`;

  if (!db.settings.allowCustomNames || forceRandom) {
    name = randomSafeName();
  } else {
    name = sanitizeName(name);
    if (name.length < 2) {
      return res.status(400).json({ error: 'Display name must be at least 2 characters.' });
    }
    if (db.settings.profanityFilter && containsProfanity(name)) {
      return res.status(400).json({
        error: 'Please choose a school-appropriate display name or use Random Name.',
      });
    }
  }

  let student = db.students.find(
    (s) => s.name.toLowerCase() === name.toLowerCase() && Number(s.yearLevel) === yr
  );

  if (!student) {
    student = {
      id: `stu-${crypto.randomUUID().slice(0, 8)}`,
      name,
      yearLevel: yr,
      className,
      totalScore: 0,
      solvedCount: 0,
      streak: 0,
      lastPlayedDate: '',
      createdAt: new Date().toISOString(),
    };
    db.students.push(student);
    saveDb(db);
  } else if (student.className !== className) {
    student.className = className;
    saveDb(db);
  }

  res.json({ student });
});

app.get('/api/students/:id', (req, res) => {
  const db = loadDb();
  const student = db.students.find((s) => s.id === req.params.id);
  if (!student) return res.status(404).json({ error: 'Student not found.' });
  res.json({ student });
});

// Daily Hub overview for a specific Date + Year Level
app.get('/api/daily', (req, res) => {
  const db = loadDb();
  const today = getTodayDateString();
  const dateStr = String(req.query.date || today);
  const yearLevel = [7, 8, 9].includes(Number(req.query.year)) ? Number(req.query.year) : 7;
  const studentId = String(req.query.studentId || '');

  const enabled = db.settings.enabledPuzzles || PUZZLE_TYPES;
  const cards = enabled.map((pt) => {
    const subs = db.submissions.filter(isRankedSubmission).filter(
      (s) => s.date === dateStr && Number(s.yearLevel) === yearLevel && s.puzzleType === pt && !s.isArchive
    );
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
    isArchive: dateStr !== today,
    yearLevel,
    cards,
  });
});

// Fetch a specific puzzle (secrets stripped)
app.get('/api/puzzle/:puzzleType', (req, res) => {
  const db = loadDb();
  const puzzleType = req.params.puzzleType;
  if (!PUZZLE_TYPES.includes(puzzleType)) {
    return res.status(400).json({ error: 'Unknown puzzle type.' });
  }
  const dateStr = String(req.query.date || getTodayDateString());
  const yearLevel = [7, 8, 9].includes(Number(req.query.year)) ? Number(req.query.year) : 7;

  const full = getFullPuzzle(db, dateStr, yearLevel, puzzleType);
  res.json({ puzzle: stripSecretsForStudent(full) });
});

// Equationle server-side guess evaluator
app.post('/api/puzzle/equationle/guess', (req, res) => {
  const db = loadDb();
  const { date, yearLevel, guess, attemptNumber } = req.body || {};
  const dateStr = String(date || getTodayDateString());
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const full = getFullPuzzle(db, dateStr, yr, 'equationle');
  const result = evaluateEquationleGuess(guess, full.solution);
  if (!result.ok) return res.status(400).json({ error: result.error });

  const outOfTries = !result.won && Number(attemptNumber) >= full.maxAttempts;
  res.json({
    ...result,
    revealedSolution: result.won || outOfTries ? full.solution : undefined,
  });
});

// Math Krillion server-side open-ended answer check + live Year rarity calculation!
app.post('/api/puzzle/krillion/check', (req, res) => {
  const db = loadDb();
  const { date, yearLevel, promptId, answer } = req.body || {};
  const dateStr = String(date || getTodayDateString());
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const full = getFullPuzzle(db, dateStr, yr, 'krillion');
  const promptObj = full.prompts.find((p) => p.id === promptId);
  if (!promptObj) return res.status(404).json({ error: 'Prompt not found.' });

  const check = validateKrillionAnswer(promptObj, answer);
  if (!check.valid) {
    return res.json({
      valid: false,
      reason: check.reason,
      depth: 0,
      rarityLabel: 'Surface',
      peerMatches: 0,
      totalPeers: 0,
    });
  }

  const key = `${dateStr}|Y${yr}|${promptId}`;
  if (!db.krillionCounts[key]) db.krillionCounts[key] = {};
  const bucket = db.krillionCounts[key];
  const prevMatches = bucket[check.normalized] || 0;
  const totalPeersBefore = Object.values(bucket).reduce((a, b) => a + b, 0);

  // Record this student's choice
  bucket[check.normalized] = prevMatches + 1;
  saveDb(db);

  // Live Krillion Rarity Dive Depth:
  // Fewer peers who chose the exact same answer => deeper dive!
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

// Target 24 expression check + hint
app.post('/api/puzzle/target24/check', (req, res) => {
  const db = loadDb();
  const { date, yearLevel, roundIndex, expression } = req.body || {};
  const dateStr = String(date || getTodayDateString());
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const full = getFullPuzzle(db, dateStr, yr, 'target24');
  const round = full.rounds[Number(roundIndex) || 0];
  if (!round) return res.status(404).json({ error: 'Round not found.' });

  const check = validateTarget24Expression(expression, round.cards, round.target);
  res.json(check);
});

app.post('/api/puzzle/target24/hint', (req, res) => {
  const db = loadDb();
  const { date, yearLevel, roundIndex } = req.body || {};
  const dateStr = String(date || getTodayDateString());
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const full = getFullPuzzle(db, dateStr, yr, 'target24');
  const round = full.rounds[Number(roundIndex) || 0];
  if (!round) return res.status(404).json({ error: 'Round not found.' });

  // Reveal the first inner operation from the sample solution as a gentle nudge
  const sol = round.sampleSolution || '';
  const innerMatch = sol.match(/\(\d+\s*[+\-*/]\s*\d+\)/);
  const hint = innerMatch
    ? `Try combining ${innerMatch[0].replace('*', '×').replace('/', '÷')} as one of your steps!`
    : `One working path starts with: ${sol.slice(0, Math.ceil(sol.length / 2))}...`;
  res.json({ hint, sampleSolution: sol });
});

// Calcudoku board check
app.post('/api/puzzle/calcudoku/check', (req, res) => {
  const db = loadDb();
  const { date, yearLevel, board } = req.body || {};
  const dateStr = String(date || getTodayDateString());
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const full = getFullPuzzle(db, dateStr, yr, 'calcudoku');
  const n = full.size;

  if (!Array.isArray(board) || board.length !== n) {
    return res.status(400).json({ error: 'Invalid board.' });
  }

  const wrongCells = [];
  let complete = true;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const val = Number(board[r]?.[c] || 0);
      if (val === 0) {
        complete = false;
      } else if (val !== full.solution[r][c]) {
        wrongCells.push([r, c]);
      }
    }
  }
  const solved = complete && wrongCells.length === 0;
  res.json({ solved, wrongCells, complete });
});

// Murdoku Mystery verification (guest positions + culprit + algebraic vault code)
app.post('/api/puzzle/murdoku/verify', (req, res) => {
  const db = loadDb();
  const { date, yearLevel, placements, accusedCulpritId, vaultCode } = req.body || {};
  const dateStr = String(date || getTodayDateString());
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const full = getFullPuzzle(db, dateStr, yr, 'murdoku');

  let correctPlacements = 0;
  const wrongSuspectIds = [];
  for (const sol of full.solution) {
    const found = Array.isArray(placements)
      ? placements.find((p) => p.suspectId === sol.suspectId)
      : null;
    if (found && Number(found.row) === sol.row && Number(found.col) === sol.col) {
      correctPlacements++;
    } else {
      wrongSuspectIds.push(sol.suspectId);
    }
  }

  const culpritRight = accusedCulpritId === full.culpritId;
  const vaultRight =
    vaultCode !== undefined &&
    String(vaultCode).trim() !== '' &&
    Number(String(vaultCode).trim()) === Number(full.vaultAnswer);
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

// Submit official puzzle completion -> updates Year-separated leaderboard & streak!
app.post('/api/submissions', (req, res) => {
  const db = loadDb();
  const {
    studentId,
    date,
    puzzleType,
    score = 0,
    timeSec = 0,
    attempts = 1,
    won = true,
    details = {},
  } = req.body || {};

  if (!PUZZLE_TYPES.includes(puzzleType)) {
    return res.status(400).json({ error: 'Invalid puzzle type.' });
  }
  const student = db.students.find((s) => s.id === studentId);
  if (!student) return res.status(404).json({ error: 'Student not found.' });

  const today = getTodayDateString();
  const dateStr = String(date || today);
  const isArchive = dateStr !== today;
  const cleanScore = Math.max(0, Math.round(Number(score) || 0));
  const cleanTime = Math.max(1, Math.round(Number(timeSec) || 1));

  // Prevent duplicate official daily farming on the same puzzle/date
  const existing = db.submissions.find(
    (s) =>
      s.studentId === student.id &&
      s.date === dateStr &&
      s.puzzleType === puzzleType &&
      s.isArchive === isArchive
  );

  let record = existing;
  if (!existing) {
    record = {
      id: `sub-${crypto.randomUUID().slice(0, 8)}`,
      date: dateStr,
      yearLevel: Number(student.yearLevel),
      puzzleType,
      studentId: student.id,
      studentName: student.name,
      className: student.className,
      score: cleanScore,
      timeSec: cleanTime,
      attempts: Number(attempts) || 1,
      won: Boolean(won),
      isArchive,
      details,
      timestamp: new Date().toISOString(),
    };
    db.submissions.unshift(record);

    if (!isArchive) {
      student.totalScore = (student.totalScore || 0) + cleanScore;
      if (won) student.solvedCount = (student.solvedCount || 0) + 1;
      updateStudentStreak(student, dateStr);
    }
    saveDb(db);
  }

  // Compute Year-separated rank (by Score & by Speed) for this puzzle today
  const sameYearToday = db.submissions.filter(isRankedSubmission).filter(
    (s) =>
      s.date === dateStr &&
      Number(s.yearLevel) === Number(student.yearLevel) &&
      s.puzzleType === puzzleType &&
      !s.isArchive
  );
  const byScore = [...sameYearToday].sort((a, b) => b.score - a.score || a.timeSec - b.timeSec);
  const bySpeed = [...sameYearToday].filter((s) => s.won).sort((a, b) => a.timeSec - b.timeSec);

  const scoreRank = byScore.findIndex((s) => s.studentId === student.id) + 1;
  const speedRank = bySpeed.findIndex((s) => s.studentId === student.id) + 1;

  res.json({
    submission: record,
    student,
    alreadySubmitted: Boolean(existing),
    scoreRank: scoreRank || null,
    speedRank: speedRank || null,
    totalInYear: sameYearToday.length,
  });
});

// Year-Separated Dual Leaderboard (Score + Speed + Streak!)
app.get('/api/leaderboard', (req, res) => {
  const db = loadDb();
  const yearLevel = [7, 8, 9].includes(Number(req.query.year)) ? Number(req.query.year) : 7;
  const scope = String(req.query.scope || 'today'); // 'today' | 'overall'
  const puzzle = String(req.query.puzzle || 'all'); // 'all' | puzzleType
  const sort = String(req.query.sort || 'score'); // 'score' | 'speed'
  const dateStr = String(req.query.date || getTodayDateString());

  if (scope === 'today') {
    const subs = db.submissions.filter(isRankedSubmission).filter(
      (s) =>
        s.date === dateStr &&
        Number(s.yearLevel) === yearLevel &&
        !s.isArchive &&
        (puzzle === 'all' || s.puzzleType === puzzle)
    );

    // Aggregate per student
    const map = new Map();
    for (const s of subs) {
      const stu = db.students.find((x) => x.id === s.studentId);
      if (!map.has(s.studentId)) {
        map.set(s.studentId, {
          studentId: s.studentId,
          name: s.studentName,
          className: s.className,
          yearLevel,
          score: 0,
          totalTimeSec: 0,
          puzzlesSolved: 0,
          streak: stu?.streak || 0,
        });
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

    if (sort === 'speed') {
      entries.sort((a, b) => b.puzzlesSolved - a.puzzlesSolved || a.totalTimeSec - b.totalTimeSec);
    } else {
      entries.sort((a, b) => b.score - a.score || a.totalTimeSec - b.totalTimeSec);
    }

    return res.json({ yearLevel, scope, puzzle, sort, date: dateStr, entries });
  }

  // Overall Year Leaderboard
  const students = db.students.filter((s) => isRankedStudent(s.id) && Number(s.yearLevel) === yearLevel);
  const entries = students.map((s) => {
    const stuSubs = db.submissions.filter((sub) => sub.studentId === s.id && !sub.isArchive && sub.won);
    const avgTimeSec =
      stuSubs.length > 0
        ? Math.round(stuSubs.reduce((acc, x) => acc + x.timeSec, 0) / stuSubs.length)
        : 0;
    return {
      studentId: s.id,
      name: s.name,
      className: s.className,
      yearLevel,
      score: s.totalScore || 0,
      puzzlesSolved: s.solvedCount || 0,
      avgTimeSec,
      totalTimeSec: avgTimeSec,
      streak: s.streak || 0,
    };
  });

  if (sort === 'speed') {
    entries.sort((a, b) => {
      if (a.avgTimeSec === 0 && b.avgTimeSec === 0) return b.score - a.score;
      if (a.avgTimeSec === 0) return 1;
      if (b.avgTimeSec === 0) return -1;
      return a.avgTimeSec - b.avgTimeSec;
    });
  } else {
    entries.sort((a, b) => b.score - a.score || b.streak - a.streak);
  }

  res.json({ yearLevel, scope, puzzle, sort, date: dateStr, entries });
});

// ==================== TEACHER ADMIN ROUTES ====================

app.post('/api/admin/verify', (req, res) => {
  const db = loadDb();
  if (String(req.body?.pin || '') !== String(db.settings.teacherPin)) {
    return res.status(401).json({ error: 'Incorrect Teacher PIN.' });
  }
  res.json({ ok: true });
});

app.get('/api/admin/overview', requireAdmin, (req, res) => {
  const db = loadDb();
  const dateStr = String(req.query.date || getTodayDateString());

  // Build side-by-side preview of ALL 5 puzzles for Year 7, 8, and 9 on the selected date!
  const previews = {};
  for (const pt of PUZZLE_TYPES) {
    previews[pt] = {
      7: getFullPuzzle(db, dateStr, 7, pt),
      8: getFullPuzzle(db, dateStr, 8, pt),
      9: getFullPuzzle(db, dateStr, 9, pt),
    };
  }

  const recentSubmissions = db.submissions.slice(0, 60);

  res.json({
    date: dateStr,
    todayDate: getTodayDateString(),
    settings: db.settings,
    puzzleMeta: PUZZLE_META,
    previews,
    students: db.students,
    recentSubmissions,
  });
});

app.put('/api/admin/settings', requireAdmin, (req, res) => {
  const db = loadDb();
  const patch = req.body || {};
  const allowed = [
    'platformName',
    'schoolSubtitle',
    'teacherPin',
    'enabledPuzzles',
    'allowArchive',
    'allowCustomNames',
    'profanityFilter',
    'krillionTimerSec',
  ];

  for (const k of allowed) {
    if (patch[k] !== undefined) {
      if (k === 'enabledPuzzles') {
        const clean = Array.isArray(patch[k]) ? patch[k].filter((p) => PUZZLE_TYPES.includes(p)) : [];
        if (clean.length > 0) db.settings.enabledPuzzles = clean;
      } else if (k === 'teacherPin') {
        const p = String(patch[k]).trim();
        if (p.length >= 3) db.settings.teacherPin = p;
      } else {
        db.settings[k] = patch[k];
      }
    }
  }
  saveDb(db);
  res.json({ settings: db.settings });
});

// 1-Click Re-roll a specific date + year + puzzleType to a brand new generated variant!
app.post('/api/admin/puzzle/reroll', requireAdmin, (req, res) => {
  const db = loadDb();
  const { date, yearLevel, puzzleType } = req.body || {};
  if (!PUZZLE_TYPES.includes(puzzleType)) return res.status(400).json({ error: 'Invalid puzzle type.' });
  const dateStr = String(date || getTodayDateString());
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const key = `${dateStr}|Y${yr}|${puzzleType}`;
  const cur = db.puzzleConfigs[key] || { seedOffset: 0, customOverride: null };
  db.puzzleConfigs[key] = {
    seedOffset: (cur.seedOffset || 0) + 1,
    customOverride: null,
  };
  saveDb(db);
  const puzzle = getFullPuzzle(db, dateStr, yr, puzzleType);
  res.json({ puzzle });
});

// Custom override or reset to auto
app.put('/api/admin/puzzle/override', requireAdmin, (req, res) => {
  const db = loadDb();
  const { date, yearLevel, puzzleType, customOverride } = req.body || {};
  if (!PUZZLE_TYPES.includes(puzzleType)) return res.status(400).json({ error: 'Invalid puzzle type.' });
  const dateStr = String(date || getTodayDateString());
  const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
  const key = `${dateStr}|Y${yr}|${puzzleType}`;
  const cur = db.puzzleConfigs[key] || { seedOffset: 0, customOverride: null };

  // Validate custom Equationle if provided
  if (customOverride && puzzleType === 'equationle' && customOverride.solution) {
    const check = evaluateEquationleGuess(customOverride.solution, customOverride.solution);
    if (!check.ok) return res.status(400).json({ error: `Invalid equation: ${check.error}` });
  }

  db.puzzleConfigs[key] = {
    seedOffset: cur.seedOffset || 0,
    customOverride: customOverride || null,
  };
  saveDb(db);
  const puzzle = getFullPuzzle(db, dateStr, yr, puzzleType);
  res.json({ puzzle });
});

app.put('/api/admin/students/:id', requireAdmin, (req, res) => {
  const db = loadDb();
  const stu = db.students.find((s) => s.id === req.params.id);
  if (!stu) return res.status(404).json({ error: 'Student not found.' });
  const { name, className, yearLevel } = req.body || {};
  if (name !== undefined) {
    const clean = sanitizeName(name);
    if (clean.length < 2) return res.status(400).json({ error: 'Name too short.' });
    stu.name = clean;
    db.submissions.forEach((sub) => {
      if (sub.studentId === stu.id) sub.studentName = clean;
    });
  }
  if (className !== undefined) stu.className = String(className).trim().slice(0, 12);
  if ([7, 8, 9].includes(Number(yearLevel))) stu.yearLevel = Number(yearLevel);
  saveDb(db);
  res.json({ student: stu });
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
  const { yearLevel = 'ALL' } = req.body || {};
  if (yearLevel === 'ALL') {
    db.students.forEach((s) => {
      s.totalScore = 0;
      s.solvedCount = 0;
      s.streak = 0;
      s.lastPlayedDate = '';
    });
    db.submissions = [];
    db.krillionCounts = {};
  } else {
    const yr = Number(yearLevel);
    db.students.forEach((s) => {
      if (Number(s.yearLevel) === yr) {
        s.totalScore = 0;
        s.solvedCount = 0;
        s.streak = 0;
        s.lastPlayedDate = '';
      }
    });
    db.submissions = db.submissions.filter((sub) => Number(sub.yearLevel) !== yr);
  }
  saveDb(db);
  res.json({ ok: true });
});

// Serve built production frontend
const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      return res.sendFile(path.join(clientDist, 'index.html'));
    }
    next();
  });
}

loadDb();
app.listen(Number(PORT), '127.0.0.1', () => {
  console.log(`THE DAILY AXIOM API running at http://localhost:${PORT}`);
});
