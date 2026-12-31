import { isRankedStudent, isRankedSubmission } from '../shared/standings.js';
// Maths Daily — Cloudflare Worker Full-Stack API + Static Assets + D1 SQLite + Workers AI
// Shares shared/puzzleEngine.js, shared/krillionBank.js, shared/bankHelper.js with local Express server.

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
import { judgeKrillionShortAnswerWithAI } from '../shared/krillionBank.js';
import {
  MAX_ARCHIVE_DAYS,
  getMinArchiveDate,
  isDateInStudentWindow,
  pickNextUnusedBankEntry,
  computeBankStatus,
} from '../shared/bankHelper.js';
import {
  containsProfanity,
  moderateNicknameWithAI,
  isValidRealName,
  sanitizeName,
  randomSafeName,
} from '../shared/profanity.js';

const DEFAULT_SETTINGS = {
  platformName: 'Maths Daily',
  schoolSubtitle: 'Year 7–9 Daily Maths Quiz',
  teacherPin: '2026',
  enabledPuzzles: [...PUZZLE_TYPES],
  allowArchive: true,
  allowCustomNames: true,
  profanityFilter: true,
  krillionTimerSec: 60,
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, x-teacher-pin',
    },
  });
}

function rowToStudent(r, includePrivateRealName = false) {
  const base = {
    id: r.id,
    name: r.name,
    yearLevel: Number(r.year_level),
    className: r.class_name || '',
    totalScore: Number(r.total_score || 0),
    solvedCount: Number(r.solved_count || 0),
    streak: Number(r.streak || 0),
    lastPlayedDate: r.last_played_date || '',
    createdAt: r.created_at,
  };
  if (includePrivateRealName) {
    return { ...base, realName: r.real_name || '' };
  }
  return base;
}

function rowToSubmission(r) {
  return {
    id: r.id,
    date: r.date,
    yearLevel: Number(r.year_level),
    puzzleType: r.puzzle_type,
    studentId: r.student_id,
    studentName: r.student_name,
    className: r.class_name || '',
    score: Number(r.score || 0),
    timeSec: Number(r.time_sec || 0),
    attempts: Number(r.attempts || 1),
    won: Boolean(r.won),
    isArchive: Boolean(r.is_archive),
    details: JSON.parse(r.details_json || '{}'),
    timestamp: r.timestamp,
  };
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
      rounds: puzzle.rounds.map(({ sampleSolution, ...r }) => ({
        ...r,
        hasHint: Boolean(sampleSolution),
      })),
    };
  }
  return puzzle;
}

function computeNextStreak(prevStreak, lastPlayedDate, dateStr) {
  if (lastPlayedDate === dateStr) return { streak: prevStreak, lastPlayedDate };
  if (!lastPlayedDate) return { streak: 1, lastPlayedDate: dateStr };
  const prev = new Date(`${lastPlayedDate}T00:00:00`);
  const cur = new Date(`${dateStr}T00:00:00`);
  const diffDays = Math.round((cur - prev) / 86400000);
  if (diffDays === 1) return { streak: (prevStreak || 0) + 1, lastPlayedDate: dateStr };
  if (diffDays > 1) return { streak: 1, lastPlayedDate: dateStr };
  return { streak: prevStreak || 1, lastPlayedDate };
}

let seededInIsolate = false;
let lastPrunedDate = '';

async function ensureSeeded(db) {
  if (seededInIsolate) return;
  const now = new Date().toISOString();

  // Ensure new bank & permanent deduplication tables exist seamlessly on existing D1 DBs
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS daily_assignments (
      key TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      year_level INTEGER NOT NULL,
      puzzle_type TEXT NOT NULL,
      bank_item_id TEXT,
      puzzle_hash TEXT NOT NULL,
      puzzle_json TEXT NOT NULL,
      manual_lock INTEGER NOT NULL DEFAULT 0,
      assigned_at TEXT NOT NULL
    )`),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_daily_assignments_date ON daily_assignments (date)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS used_puzzle_hashes (
      puzzle_hash TEXT PRIMARY KEY,
      puzzle_type TEXT NOT NULL,
      year_level INTEGER NOT NULL,
      bank_item_id TEXT,
      first_used_date TEXT NOT NULL,
      recorded_at TEXT NOT NULL
    )`),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_used_hashes_type_year ON used_puzzle_hashes (puzzle_type, year_level)'),
  ]);

  // Add private real_name column on existing D1 students table if missing
  try {
    await db.prepare("ALTER TABLE students ADD COLUMN real_name TEXT NOT NULL DEFAULT ''").run();
  } catch {
    // Column already exists
  }
  try {
    await db.prepare('CREATE INDEX IF NOT EXISTS idx_students_real_year ON students (real_name, year_level)').run();
  } catch {
    // Ignore
  }

  const existing = await db.prepare('SELECT value FROM kv_state WHERE key = ?').bind('settings').first();
  if (!existing) {
    await db
      .prepare('INSERT OR IGNORE INTO kv_state (key, value, updated_at) VALUES (?, ?, ?)')
      .bind('settings', JSON.stringify(DEFAULT_SETTINGS), now)
      .run();
  } else {
    // One-time gentle upgrade of legacy defaults to Maths Daily + 60s Krillion timer
    try {
      const parsed = JSON.parse(existing.value);
      let changed = false;
      if (parsed.platformName === 'THE DAILY AXIOM') {
        parsed.platformName = 'Maths Daily';
        changed = true;
      }
      if (parsed.schoolSubtitle === 'Year 7–9 Daily Math & Logic Club' || parsed.schoolSubtitle === 'Year 7–9 Daily Maths & Logic Club') {
        parsed.schoolSubtitle = 'Year 7–9 Daily Maths Quiz';
        changed = true;
      }
      if (!parsed.krillionTimerSec || Number(parsed.krillionTimerSec) === 0) {
        parsed.krillionTimerSec = 60;
        changed = true;
      }
      if (changed) {
        await db
          .prepare('INSERT OR REPLACE INTO kv_state (key, value, updated_at) VALUES (?, ?, ?)')
          .bind('settings', JSON.stringify({ ...DEFAULT_SETTINGS, ...parsed }), now)
          .run();
      }
    } catch {
      // keep existing
    }
  }

  seededInIsolate = true;
}

// Prune full puzzle payloads older than 3 days (NEVER deletes used_puzzle_hashes!)
async function pruneExpiredPayloads(db, todayDate) {
  if (lastPrunedDate === todayDate) return;
  const cutoff = getMinArchiveDate(todayDate);
  await db.batch([
    db.prepare('DELETE FROM daily_assignments WHERE date < ?').bind(cutoff),
    db.prepare('DELETE FROM puzzle_configs WHERE substr(key, 1, 10) < ?').bind(cutoff),
    db.prepare('DELETE FROM krillion_counts WHERE substr(bucket_key, 1, 10) < ?').bind(cutoff),
  ]);
  lastPrunedDate = todayDate;
}

async function getSettings(db) {
  const row = await db.prepare('SELECT value FROM kv_state WHERE key = ?').bind('settings').first();
  if (!row) return { ...DEFAULT_SETTINGS };
  try {
    const merged = { ...DEFAULT_SETTINGS, ...JSON.parse(row.value) };
    // Enforce 60s Krillion timer minimum if unset
    if (!merged.krillionTimerSec) merged.krillionTimerSec = 60;
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

async function saveSettings(db, settings) {
  await db
    .prepare('INSERT OR REPLACE INTO kv_state (key, value, updated_at) VALUES (?, ?, ?)')
    .bind('settings', JSON.stringify(settings), new Date().toISOString())
    .run();
}

function toPublicSettings(s) {
  const { teacherPin, ...pub } = s;
  return pub;
}

async function loadUsedSets(db) {
  const { results } = await db.prepare('SELECT puzzle_hash, bank_item_id FROM used_puzzle_hashes').all();
  const usedHashes = new Set();
  const usedItemIds = new Set();
  for (const r of results) {
    if (r.puzzle_hash) usedHashes.add(r.puzzle_hash);
    if (r.bank_item_id) usedItemIds.add(r.bank_item_id);
  }
  return { usedHashes, usedItemIds };
}

function generateUniqueFallbackPuzzle(dateStr, yearLevel, puzzleType, usedHashes) {
  for (let off = 1; off <= 500; off++) {
    const cand = generateDailyPuzzle(dateStr, yearLevel, puzzleType, off * 97 + yearLevel * 13);
    const h = computePuzzleHash(puzzleType, cand);
    if (!usedHashes.has(h)) {
      return { puzzle: { ...cand, date: dateStr, bankExhausted: true }, hash: h };
    }
  }
  const cand = generateDailyPuzzle(dateStr, yearLevel, puzzleType, Date.now() % 100000);
  return { puzzle: { ...cand, date: dateStr, bankExhausted: true }, hash: computePuzzleHash(puzzleType, cand) };
}

// Get existing daily assignment (respecting teacher manual_lock!) OR auto-assign next unused puzzle from ICE-EM bank
async function getOrAssignDailyPuzzle(db, dateStr, yearLevel, puzzleType) {
  const key = `${dateStr}|Y${yearLevel}|${puzzleType}`;
  const existing = await db
    .prepare('SELECT bank_item_id, puzzle_hash, puzzle_json, manual_lock FROM daily_assignments WHERE key = ?')
    .bind(key)
    .first();

  if (existing) {
    const parsed = JSON.parse(existing.puzzle_json);
    return {
      ...parsed,
      date: dateStr,
      manualLock: Boolean(existing.manual_lock),
      bankItemId: existing.bank_item_id || null,
      puzzleHash: existing.puzzle_hash,
    };
  }

  // Not assigned yet -> draw next UNUSED entry from our ICE-EM bank (guaranteed never repeated!)
  const { usedHashes, usedItemIds } = await loadUsedSets(db);
  const picked = pickNextUnusedBankEntry(yearLevel, puzzleType, usedHashes, usedItemIds);

  let puzzle;
  let puzzleHash;
  let bankItemId = null;

  if (picked) {
    puzzle = { ...picked.puzzle, date: dateStr };
    puzzleHash = picked.hash;
    bankItemId = picked.bankItemId;
  } else {
    const fb = generateUniqueFallbackPuzzle(dateStr, yearLevel, puzzleType, usedHashes);
    puzzle = fb.puzzle;
    puzzleHash = fb.hash;
  }

  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO daily_assignments
         (key, date, year_level, puzzle_type, bank_item_id, puzzle_hash, puzzle_json, manual_lock, assigned_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
      )
      .bind(key, dateStr, yearLevel, puzzleType, bankItemId, puzzleHash, JSON.stringify(puzzle), now),
    db
      .prepare(
        `INSERT OR IGNORE INTO used_puzzle_hashes
         (puzzle_hash, puzzle_type, year_level, bank_item_id, first_used_date, recorded_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(puzzleHash, puzzleType, yearLevel, bankItemId, dateStr, now),
  ]);

  // Re-read in case of concurrent first-of-day request so every student gets the exact same puzzle!
  const finalRow = await db
    .prepare('SELECT bank_item_id, puzzle_hash, puzzle_json, manual_lock FROM daily_assignments WHERE key = ?')
    .bind(key)
    .first();

  if (finalRow) {
    return {
      ...JSON.parse(finalRow.puzzle_json),
      date: dateStr,
      manualLock: Boolean(finalRow.manual_lock),
      bankItemId: finalRow.bank_item_id || null,
      puzzleHash: finalRow.puzzle_hash,
    };
  }

  return { ...puzzle, manualLock: false, bankItemId, puzzleHash };
}

// Get or assign daily non-repeating Maths Curiosity
async function getOrAssignDailyCuriosity(db, dateStr) {
  const key = `${dateStr}|Y0|curiosity`;
  const existing = await db
    .prepare('SELECT puzzle_json FROM daily_assignments WHERE key = ?')
    .bind(key)
    .first();
  if (existing) return JSON.parse(existing.puzzle_json);

  const { usedHashes, usedItemIds } = await loadUsedSets(db);
  const picked = pickNextUnusedBankEntry(0, 'curiosity', usedHashes, usedItemIds);
  const now = new Date().toISOString();

  const curiosity = picked
    ? picked.curiosity
    : {
        id: `cur-fallback-${dateStr}`,
        q: 'Why does every multiple of 9 have digits that sum to a multiple of 9?',
        a: 'Because every power of 10 leaves remainder 1 when divided by 9, so any number and its digit sum always share the same remainder modulo 9.',
      };
  const puzzleHash = picked ? picked.hash : computePuzzleHash('curiosity', curiosity);
  const bankItemId = picked ? picked.bankItemId : null;

  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO daily_assignments
         (key, date, year_level, puzzle_type, bank_item_id, puzzle_hash, puzzle_json, manual_lock, assigned_at)
         VALUES (?, ?, 0, 'curiosity', ?, ?, ?, 0, ?)`
      )
      .bind(key, dateStr, bankItemId, puzzleHash, JSON.stringify(curiosity), now),
    db
      .prepare(
        `INSERT OR IGNORE INTO used_puzzle_hashes
         (puzzle_hash, puzzle_type, year_level, bank_item_id, first_used_date, recorded_at)
         VALUES (?, 'curiosity', 0, ?, ?, ?)`
      )
      .bind(puzzleHash, bankItemId, dateStr, now),
  ]);

  return curiosity;
}

async function checkAdmin(request, db) {
  const settings = await getSettings(db);
  return String(request.headers.get('x-teacher-pin') || '') === String(settings.teacherPin);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const method = request.method;

    if (method === 'OPTIONS') return json({ ok: true });

    if (pathname.startsWith('/api/')) {
      const db = env.DB;
      try {
        await ensureSeeded(db);
        const today = getTodayDateString();
        await pruneExpiredPayloads(db, today);

        // GET /api/bootstrap
        if (method === 'GET' && pathname === '/api/bootstrap') {
          const settings = await getSettings(db);
          return json({
            settings: toPublicSettings(settings),
            todayDate: today,
            minArchiveDate: getMinArchiveDate(today),
            maxArchiveDays: MAX_ARCHIVE_DAYS,
            puzzleTypes: PUZZLE_TYPES,
            puzzleMeta: PUZZLE_META,
          });
        }

        // POST /api/students/signin (Year Level + strict private Your Name [e.g. HP7RF] + moderated public Nickname)
        if (method === 'POST' && pathname === '/api/students/signin') {
          const settings = await getSettings(db);
          const body = await request.json().catch(() => ({}));
          let { name, realName, yearLevel, forceRandom } = body;
          const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;

          const cleanRealName = String(realName ?? '').trim();
          if (!isValidRealName(cleanRealName)) {
            return json(
              {
                error:
                  'Invalid "Your Name" format. Use 2 CAPITAL letters + 1 digit + 2 CAPITAL letters (e.g., HP7RF for Harry Potter in 7RF).',
              },
              400
            );
          }

          const usedRandom = !settings.allowCustomNames || Boolean(forceRandom);
          if (usedRandom) {
            name = randomSafeName();
          } else {
            name = sanitizeName(name);
            if (name.length < 2) {
              return json({ error: 'Nickname must be at least 2 characters.' }, 400);
            }
            if (settings.profanityFilter) {
              if (containsProfanity(name)) {
                return json(
                  { error: 'Inappropriate nickname detected. Please choose an appropriate school-safe nickname.' },
                  400
                );
              }
              const aiCheck = await moderateNicknameWithAI(env.AI, name);
              if (!aiCheck.safe) {
                return json(
                  { error: 'Inappropriate nickname detected. Please choose an appropriate school-safe nickname.' },
                  400
                );
              }
            }
          }

          // Match returning student strictly by private Your Name (Initials+Class) + Year Level!
          const existing = await db
            .prepare('SELECT * FROM students WHERE real_name = ? AND year_level = ?')
            .bind(cleanRealName, yr)
            .first();

          if (existing) {
            // Check if student wants to change their nickname — ensure no collision with another student in same year
            if (existing.name.toLowerCase() !== name.toLowerCase()) {
              const clash = await db
                .prepare('SELECT id FROM students WHERE lower(name) = lower(?) AND year_level = ? AND id != ?')
                .bind(name, yr, existing.id)
                .first();
              if (clash) {
                return json(
                  { error: `The nickname "${name}" is already taken in Year ${yr}. Please choose another.` },
                  409
                );
              }
              await db.batch([
                db.prepare('UPDATE students SET name = ? WHERE id = ?').bind(name, existing.id),
                db.prepare('UPDATE submissions SET student_name = ? WHERE student_id = ?').bind(name, existing.id),
              ]);
              existing.name = name;
            }
            // NEVER expose realName to student client!
            return json({ student: rowToStudent(existing, false) });
          }

          // Prevent duplicate active nicknames within the same Year level
          const nickClash = await db
            .prepare('SELECT id FROM students WHERE lower(name) = lower(?) AND year_level = ?')
            .bind(name, yr)
            .first();
          if (nickClash) {
            return json(
              { error: `The nickname "${name}" is already taken in Year ${yr}. Please pick another.` },
              409
            );
          }

          const id = `stu-${crypto.randomUUID().slice(0, 8)}`;
          const now = new Date().toISOString();
          await db
            .prepare(
              `INSERT INTO students
               (id, name, real_name, year_level, class_name, total_score, solved_count, streak, last_played_date, created_at)
               VALUES (?, ?, ?, ?, '', 0, 0, 0, '', ?)`
            )
            .bind(id, name, cleanRealName, yr, now)
            .run();

          const created = await db.prepare('SELECT * FROM students WHERE id = ?').bind(id).first();
          // NEVER expose realName to student client!
          return json({ student: rowToStudent(created, false) });
        }

        // GET /api/students/:id
        if (method === 'GET' && pathname.startsWith('/api/students/')) {
          const id = pathname.replace('/api/students/', '');
          const row = await db.prepare('SELECT * FROM students WHERE id = ?').bind(id).first();
          if (!row) return json({ error: 'Student not found.' }, 404);
          return json({ student: rowToStudent(row) });
        }

        // GET /api/daily (strictly today + past 3 days only!)
        if (method === 'GET' && pathname === '/api/daily') {
          const settings = await getSettings(db);
          let dateStr = url.searchParams.get('date') || today;
          const minDate = getMinArchiveDate(today);
          if (!isDateInStudentWindow(dateStr, today)) {
            return json(
              { error: `Only today and the past ${MAX_ARCHIVE_DAYS} days of puzzles are available.` },
              410
            );
          }

          const yearLevel = [7, 8, 9].includes(Number(url.searchParams.get('year')))
            ? Number(url.searchParams.get('year'))
            : 7;
          const studentId = url.searchParams.get('studentId') || '';

          const [{ results: subRows }, curiosity] = await Promise.all([
            db
              .prepare('SELECT * FROM submissions WHERE date = ? AND year_level = ? AND is_archive = 0')
              .bind(dateStr, yearLevel)
              .all(),
            getOrAssignDailyCuriosity(db, dateStr),
          ]);
          const allSubs = subRows.map(rowToSubmission).filter(isRankedSubmission);

          const enabled = settings.enabledPuzzles || PUZZLE_TYPES;
          // Ensure today's enabled puzzles are assigned in the rolling bank
          for (const pt of enabled) {
            await getOrAssignDailyPuzzle(db, dateStr, yearLevel, pt);
          }

          const cards = enabled.map((pt) => {
            const subs = allSubs.filter((s) => s.puzzleType === pt);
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

          return json({
            date: dateStr,
            todayDate: today,
            minArchiveDate: minDate,
            isArchive: dateStr !== today,
            yearLevel,
            curiosity,
            cards,
          });
        }

        // GET /api/puzzle/:puzzleType (enforces 3-day window)
        if (method === 'GET' && pathname.startsWith('/api/puzzle/')) {
          const puzzleType = pathname.replace('/api/puzzle/', '');
          if (!PUZZLE_TYPES.includes(puzzleType)) {
            return json({ error: 'Unknown puzzle type.' }, 400);
          }
          const dateStr = url.searchParams.get('date') || today;
          if (!isDateInStudentWindow(dateStr, today)) {
            return json(
              { error: `Puzzles older than ${MAX_ARCHIVE_DAYS} days have expired.` },
              410
            );
          }
          const yearLevel = [7, 8, 9].includes(Number(url.searchParams.get('year')))
            ? Number(url.searchParams.get('year'))
            : 7;
          const full = await getOrAssignDailyPuzzle(db, dateStr, yearLevel, puzzleType);
          return json({ puzzle: stripSecretsForStudent(full) });
        }

        // POST /api/puzzle/equationle/guess (Numble)
        if (method === 'POST' && pathname === '/api/puzzle/equationle/guess') {
          const body = await request.json().catch(() => ({}));
          const dateStr = String(body.date || today);
          if (!isDateInStudentWindow(dateStr, today)) return json({ error: 'This puzzle has expired.' }, 410);
          const yr = [7, 8, 9].includes(Number(body.yearLevel)) ? Number(body.yearLevel) : 7;
          const full = await getOrAssignDailyPuzzle(db, dateStr, yr, 'equationle');
          const result = evaluateEquationleGuess(body.guess, full.solution);
          if (!result.ok) return json({ error: result.error }, 400);
          const outOfTries = !result.won && Number(body.attemptNumber) >= full.maxAttempts;
          return json({
            ...result,
            revealedSolution: result.won || outOfTries ? full.solution : undefined,
          });
        }

        // POST /api/puzzle/krillion/check (3-Tier Hybrid Judge: Math -> Glossary -> Workers AI!)
        if (method === 'POST' && pathname === '/api/puzzle/krillion/check') {
          const body = await request.json().catch(() => ({}));
          const dateStr = String(body.date || today);
          if (!isDateInStudentWindow(dateStr, today)) return json({ error: 'This puzzle has expired.' }, 410);
          const yr = [7, 8, 9].includes(Number(body.yearLevel)) ? Number(body.yearLevel) : 7;
          const full = await getOrAssignDailyPuzzle(db, dateStr, yr, 'krillion');
          const promptObj = full.prompts.find((p) => p.id === body.promptId);
          if (!promptObj) return json({ error: 'Prompt not found.' }, 404);

          let check = validateKrillionAnswer(promptObj, body.answer);

          // Tier 3: Cloudflare Workers AI fallback for novel conceptual short answers!
          if (!check.valid && check.needsAiJudge && env.AI) {
            const aiVerdict = await judgeKrillionShortAnswerWithAI(env.AI, promptObj, body.answer, check.rubric);
            if (aiVerdict) {
              check = aiVerdict;
            }
          }

          if (!check.valid) {
            return json({
              valid: false,
              reason: check.reason,
              depth: 0,
              rarityLabel: 'Surface',
              peerMatches: 0,
              totalPeers: 0,
              aiVerified: Boolean(check.aiVerified),
            });
          }

          const bucketKey = `${dateStr}|Y${yr}|${body.promptId}`;
          const prevRow = await db
            .prepare('SELECT count FROM krillion_counts WHERE bucket_key = ? AND answer = ?')
            .bind(bucketKey, check.normalized)
            .first();
          const sumRow = await db
            .prepare('SELECT COALESCE(SUM(count), 0) as total FROM krillion_counts WHERE bucket_key = ?')
            .bind(bucketKey)
            .first();

          const prevMatches = Number(prevRow?.count || 0);
          const totalPeersBefore = Number(sumRow?.total || 0);

          await db
            .prepare(
              `INSERT INTO krillion_counts (bucket_key, answer, count) VALUES (?, ?, 1)
               ON CONFLICT(bucket_key, answer) DO UPDATE SET count = count + 1`
            )
            .bind(bucketKey, check.normalized)
            .run();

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
          return json({
            valid: true,
            normalized: check.normalized,
            reason: check.reason,
            depth: finalDepth,
            rarityLabel,
            peerMatches: prevMatches,
            totalPeers: totalPeersBefore + 1,
            aiVerified: Boolean(check.aiVerified),
          });
        }

        // POST /api/puzzle/target24/check
        if (method === 'POST' && pathname === '/api/puzzle/target24/check') {
          const body = await request.json().catch(() => ({}));
          const dateStr = String(body.date || today);
          if (!isDateInStudentWindow(dateStr, today)) return json({ error: 'This puzzle has expired.' }, 410);
          const yr = [7, 8, 9].includes(Number(body.yearLevel)) ? Number(body.yearLevel) : 7;
          const full = await getOrAssignDailyPuzzle(db, dateStr, yr, 'target24');
          const round = full.rounds[Number(body.roundIndex) || 0];
          if (!round) return json({ error: 'Round not found.' }, 404);
          return json(validateTarget24Expression(body.expression, round.cards, round.target));
        }

        // POST /api/puzzle/target24/hint
        if (method === 'POST' && pathname === '/api/puzzle/target24/hint') {
          const body = await request.json().catch(() => ({}));
          const dateStr = String(body.date || today);
          if (!isDateInStudentWindow(dateStr, today)) return json({ error: 'This puzzle has expired.' }, 410);
          const yr = [7, 8, 9].includes(Number(body.yearLevel)) ? Number(body.yearLevel) : 7;
          const full = await getOrAssignDailyPuzzle(db, dateStr, yr, 'target24');
          const round = full.rounds[Number(body.roundIndex) || 0];
          if (!round) return json({ error: 'Round not found.' }, 404);
          const sol = round.sampleSolution || '';
          const innerMatch = sol.match(/\(\d+\s*[+\-*/]\s*\d+\)/);
          const hint = innerMatch
            ? `Try combining ${innerMatch[0].replace('*', '×').replace('/', '÷')} as one of your steps!`
            : `One working path starts with: ${sol.slice(0, Math.ceil(sol.length / 2))}...`;
          return json({ hint, sampleSolution: sol });
        }

        // POST /api/puzzle/calcudoku/check
        if (method === 'POST' && pathname === '/api/puzzle/calcudoku/check') {
          const body = await request.json().catch(() => ({}));
          const dateStr = String(body.date || today);
          if (!isDateInStudentWindow(dateStr, today)) return json({ error: 'This puzzle has expired.' }, 410);
          const yr = [7, 8, 9].includes(Number(body.yearLevel)) ? Number(body.yearLevel) : 7;
          const full = await getOrAssignDailyPuzzle(db, dateStr, yr, 'calcudoku');
          const board = body.board;
          const n = full.size;
          if (!Array.isArray(board) || board.length !== n) return json({ error: 'Invalid board.' }, 400);

          const wrongCells = [];
          let complete = true;
          for (let r = 0; r < n; r++) {
            for (let c = 0; c < n; c++) {
              const val = Number(board[r]?.[c] || 0);
              if (val === 0) complete = false;
              else if (val !== full.solution[r][c]) wrongCells.push([r, c]);
            }
          }
          return json({ solved: complete && wrongCells.length === 0, wrongCells, complete });
        }

        // POST /api/puzzle/murdoku/verify
        if (method === 'POST' && pathname === '/api/puzzle/murdoku/verify') {
          const body = await request.json().catch(() => ({}));
          const dateStr = String(body.date || today);
          if (!isDateInStudentWindow(dateStr, today)) return json({ error: 'This puzzle has expired.' }, 410);
          const yr = [7, 8, 9].includes(Number(body.yearLevel)) ? Number(body.yearLevel) : 7;
          const full = await getOrAssignDailyPuzzle(db, dateStr, yr, 'murdoku');
          const placements = Array.isArray(body.placements) ? body.placements : [];

          let correctPlacements = 0;
          const wrongSuspectIds = [];
          for (const sol of full.solution) {
            const found = placements.find((p) => p.suspectId === sol.suspectId);
            if (found && Number(found.row) === sol.row && Number(found.col) === sol.col) {
              correctPlacements++;
            } else {
              wrongSuspectIds.push(sol.suspectId);
            }
          }
          const culpritRight = body.accusedCulpritId === full.culpritId;
          const vaultRight =
            body.vaultCode !== undefined &&
            String(body.vaultCode).trim() !== '' &&
            Number(String(body.vaultCode).trim()) === Number(full.vaultAnswer);
          const solved = correctPlacements === full.solution.length && culpritRight && vaultRight;
          return json({
            solved,
            correctPlacements,
            totalSuspects: full.solution.length,
            culpritRight,
            vaultRight,
            wrongSuspectIds,
            culpritName: solved ? full.suspects.find((s) => s.id === full.culpritId)?.name : undefined,
          });
        }

        // POST /api/submissions
        if (method === 'POST' && pathname === '/api/submissions') {
          const body = await request.json().catch(() => ({}));
          const {
            studentId,
            date,
            puzzleType,
            score = 0,
            timeSec = 0,
            attempts = 1,
            won = true,
            details = {},
          } = body;

          if (!PUZZLE_TYPES.includes(puzzleType)) return json({ error: 'Invalid puzzle type.' }, 400);
          const sRow = await db.prepare('SELECT * FROM students WHERE id = ?').bind(studentId).first();
          if (!sRow) return json({ error: 'Student not found.' }, 404);
          const student = rowToStudent(sRow);

          const dateStr = String(date || today);
          const isArchive = dateStr !== today ? 1 : 0;
          const cleanScore = Math.max(0, Math.round(Number(score) || 0));
          const cleanTime = Math.max(1, Math.round(Number(timeSec) || 1));

          const existingRow = await db
            .prepare(
              'SELECT * FROM submissions WHERE student_id = ? AND date = ? AND puzzle_type = ? AND is_archive = ?'
            )
            .bind(student.id, dateStr, puzzleType, isArchive)
            .first();

          let record = existingRow ? rowToSubmission(existingRow) : null;
          if (!existingRow) {
            const subId = `sub-${crypto.randomUUID().slice(0, 8)}`;
            const now = new Date().toISOString();
            const stmts = [
              db
                .prepare(
                  `INSERT INTO submissions
                   (id, date, year_level, puzzle_type, student_id, student_name, class_name, score, time_sec, attempts, won, is_archive, details_json, timestamp)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
                )
                .bind(
                  subId,
                  dateStr,
                  student.yearLevel,
                  puzzleType,
                  student.id,
                  student.name,
                  student.className || '',
                  cleanScore,
                  cleanTime,
                  Number(attempts) || 1,
                  won ? 1 : 0,
                  isArchive,
                  JSON.stringify(details || {}),
                  now
                ),
            ];

            if (!isArchive) {
              const { streak, lastPlayedDate } = computeNextStreak(student.streak, student.lastPlayedDate, dateStr);
              stmts.push(
                db
                  .prepare(
                    `UPDATE students
                     SET total_score = total_score + ?, solved_count = solved_count + ?, streak = ?, last_played_date = ?
                     WHERE id = ?`
                  )
                  .bind(cleanScore, won ? 1 : 0, streak, lastPlayedDate, student.id)
              );
            }

            await db.batch(stmts);
            const createdSub = await db.prepare('SELECT * FROM submissions WHERE id = ?').bind(subId).first();
            record = rowToSubmission(createdSub);
          }

          const updatedStuRow = await db.prepare('SELECT * FROM students WHERE id = ?').bind(student.id).first();
          const { results: peerRows } = await db
            .prepare(
              'SELECT * FROM submissions WHERE date = ? AND year_level = ? AND puzzle_type = ? AND is_archive = 0'
            )
            .bind(dateStr, student.yearLevel, puzzleType)
            .all();
          const peers = peerRows.map(rowToSubmission).filter(isRankedSubmission);
          const byScore = [...peers].sort((a, b) => b.score - a.score || a.timeSec - b.timeSec);
          const bySpeed = [...peers].filter((s) => s.won).sort((a, b) => a.timeSec - b.timeSec);

          return json({
            submission: record,
            student: rowToStudent(updatedStuRow),
            alreadySubmitted: Boolean(existingRow),
            scoreRank: byScore.findIndex((s) => s.studentId === student.id) + 1 || null,
            speedRank: bySpeed.findIndex((s) => s.studentId === student.id) + 1 || null,
            totalInYear: peers.length,
          });
        }

        // GET /api/leaderboard
        if (method === 'GET' && pathname === '/api/leaderboard') {
          const yearLevel = [7, 8, 9].includes(Number(url.searchParams.get('year')))
            ? Number(url.searchParams.get('year'))
            : 7;
          const scope = url.searchParams.get('scope') || 'today';
          const puzzle = url.searchParams.get('puzzle') || 'all';
          const sort = url.searchParams.get('sort') || 'score';
          const dateStr = url.searchParams.get('date') || today;

          const { results: stuRows } = await db
            .prepare('SELECT * FROM students WHERE year_level = ?')
            .bind(yearLevel)
            .all();
          const students = stuRows.map(rowToStudent).filter((s) => isRankedStudent(s.id));

          if (scope === 'today') {
            const { results: subRows } = await db
              .prepare('SELECT * FROM submissions WHERE date = ? AND year_level = ? AND is_archive = 0')
              .bind(dateStr, yearLevel)
              .all();
            const subs = subRows
              .map(rowToSubmission)
              .filter(isRankedSubmission)
              .filter((s) => puzzle === 'all' || s.puzzleType === puzzle);

            const map = new Map();
            for (const s of subs) {
              const stu = students.find((x) => x.id === s.studentId);
              if (!map.has(s.studentId)) {
                map.set(s.studentId, {
                  studentId: s.studentId,
                  name: s.studentName,
                  className: s.className || '',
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
            return json({ yearLevel, scope, puzzle, sort, date: dateStr, entries });
          }

          // Overall
          const { results: allSubRows } = await db
            .prepare('SELECT * FROM submissions WHERE year_level = ? AND is_archive = 0 AND won = 1')
            .bind(yearLevel)
            .all();
          const allSubs = allSubRows.map(rowToSubmission).filter(isRankedSubmission);

          const entries = students.map((s) => {
            const mine = allSubs.filter((x) => x.studentId === s.id);
            const avgTimeSec =
              mine.length > 0 ? Math.round(mine.reduce((a, b) => a + b.timeSec, 0) / mine.length) : 0;
            return {
              studentId: s.id,
              name: s.name,
              className: s.className || '',
              yearLevel,
              score: s.totalScore,
              puzzlesSolved: s.solvedCount,
              avgTimeSec,
              totalTimeSec: avgTimeSec,
              streak: s.streak,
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
          return json({ yearLevel, scope, puzzle, sort, date: dateStr, entries });
        }

        // ==================== TEACHER ADMIN ROUTES ====================

        if (method === 'POST' && pathname === '/api/admin/verify') {
          const settings = await getSettings(db);
          const body = await request.json().catch(() => ({}));
          if (String(body.pin || '') !== String(settings.teacherPin)) {
            return json({ error: 'Incorrect Teacher PIN.' }, 401);
          }
          return json({ ok: true });
        }

        if (pathname.startsWith('/api/admin/')) {
          if (!(await checkAdmin(request, db))) {
            return json({ error: 'Invalid Teacher PIN.' }, 401);
          }

          if (method === 'GET' && pathname === '/api/admin/overview') {
            const settings = await getSettings(db);
            const dateStr = url.searchParams.get('date') || today;
            const previews = {};
            for (const pt of PUZZLE_TYPES) {
              previews[pt] = {
                7: await getOrAssignDailyPuzzle(db, dateStr, 7, pt),
                8: await getOrAssignDailyPuzzle(db, dateStr, 8, pt),
                9: await getOrAssignDailyPuzzle(db, dateStr, 9, pt),
              };
            }
            const [{ usedHashes, usedItemIds }, { results: stuRows }, { results: subRows }, curiosity] = await Promise.all([
              loadUsedSets(db),
              db.prepare('SELECT * FROM students ORDER BY year_level ASC, total_score DESC').all(),
              db.prepare('SELECT * FROM submissions ORDER BY timestamp DESC LIMIT 60').all(),
              getOrAssignDailyCuriosity(db, dateStr),
            ]);
            const bankStatus = computeBankStatus(usedHashes, usedItemIds);
            const studentsWithRealNames = stuRows.map((r) => rowToStudent(r, true));
            const realNameMap = new Map(studentsWithRealNames.map((s) => [s.id, s.realName || '']));
            const recentSubsWithRealName = subRows.map((r) => ({
              ...rowToSubmission(r),
              studentRealName: realNameMap.get(r.student_id) || '',
            }));
            return json({
              date: dateStr,
              todayDate: today,
              minArchiveDate: getMinArchiveDate(today),
              settings,
              puzzleMeta: PUZZLE_META,
              previews,
              curiosity,
              bankStatus,
              students: studentsWithRealNames,
              recentSubmissions: recentSubsWithRealName,
            });
          }

          if (method === 'PUT' && pathname === '/api/admin/settings') {
            const settings = await getSettings(db);
            const patch = await request.json().catch(() => ({}));
            for (const k of Object.keys(DEFAULT_SETTINGS)) {
              if (patch[k] !== undefined) {
                if (k === 'enabledPuzzles') {
                  const clean = Array.isArray(patch[k]) ? patch[k].filter((p) => PUZZLE_TYPES.includes(p)) : [];
                  if (clean.length > 0) settings.enabledPuzzles = clean;
                } else if (k === 'teacherPin') {
                  const p = String(patch[k]).trim();
                  if (p.length >= 3) settings.teacherPin = p;
                } else if (k === 'krillionTimerSec') {
                  settings.krillionTimerSec = Math.max(15, Number(patch[k]) || 60);
                } else {
                  settings[k] = patch[k];
                }
              }
            }
            await saveSettings(db, settings);
            return json({ settings });
          }

          // Teacher manually switches to next UNUSED bank puzzle -> locks date (manual_lock = 1)
          if (method === 'POST' && pathname === '/api/admin/puzzle/reroll') {
            const body = await request.json().catch(() => ({}));
            const { date, yearLevel, puzzleType } = body;
            if (!PUZZLE_TYPES.includes(puzzleType)) return json({ error: 'Invalid puzzle type.' }, 400);
            const dateStr = String(date || today);
            const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
            const key = `${dateStr}|Y${yr}|${puzzleType}`;

            const { usedHashes, usedItemIds } = await loadUsedSets(db);
            const picked = pickNextUnusedBankEntry(yr, puzzleType, usedHashes, usedItemIds);

            let puzzle;
            let puzzleHash;
            let bankItemId = null;
            if (picked) {
              puzzle = { ...picked.puzzle, date: dateStr };
              puzzleHash = picked.hash;
              bankItemId = picked.bankItemId;
            } else {
              const fb = generateUniqueFallbackPuzzle(dateStr, yr, puzzleType, usedHashes);
              puzzle = fb.puzzle;
              puzzleHash = fb.hash;
            }

            const now = new Date().toISOString();
            await db.batch([
              db
                .prepare(
                  `INSERT OR REPLACE INTO daily_assignments
                   (key, date, year_level, puzzle_type, bank_item_id, puzzle_hash, puzzle_json, manual_lock, assigned_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
                )
                .bind(key, dateStr, yr, puzzleType, bankItemId, puzzleHash, JSON.stringify(puzzle), now),
              db
                .prepare(
                  `INSERT OR IGNORE INTO used_puzzle_hashes
                   (puzzle_hash, puzzle_type, year_level, bank_item_id, first_used_date, recorded_at)
                   VALUES (?, ?, ?, ?, ?, ?)`
                )
                .bind(puzzleHash, puzzleType, yr, bankItemId, dateStr, now),
            ]);

            return json({ puzzle: { ...puzzle, manualLock: true, bankItemId, puzzleHash } });
          }

          // Teacher manually overrides a date's puzzle -> enforces ZERO DUPLICATES + sets manual_lock = 1!
          if (method === 'PUT' && pathname === '/api/admin/puzzle/override') {
            const body = await request.json().catch(() => ({}));
            const { date, yearLevel, puzzleType, customOverride } = body;
            if (!PUZZLE_TYPES.includes(puzzleType)) return json({ error: 'Invalid puzzle type.' }, 400);
            const dateStr = String(date || today);
            const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
            const key = `${dateStr}|Y${yr}|${puzzleType}`;

            if (!customOverride) {
              // Unlock & replace with next unused bank puzzle (still never reuses a past hash!)
              const { usedHashes, usedItemIds } = await loadUsedSets(db);
              const picked = pickNextUnusedBankEntry(yr, puzzleType, usedHashes, usedItemIds);
              let puzzle;
              let puzzleHash;
              let bankItemId = null;
              if (picked) {
                puzzle = { ...picked.puzzle, date: dateStr };
                puzzleHash = picked.hash;
                bankItemId = picked.bankItemId;
              } else {
                const fb = generateUniqueFallbackPuzzle(dateStr, yr, puzzleType, usedHashes);
                puzzle = fb.puzzle;
                puzzleHash = fb.hash;
              }
              const now = new Date().toISOString();
              await db.batch([
                db
                  .prepare(
                    `INSERT OR REPLACE INTO daily_assignments
                     (key, date, year_level, puzzle_type, bank_item_id, puzzle_hash, puzzle_json, manual_lock, assigned_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
                  )
                  .bind(key, dateStr, yr, puzzleType, bankItemId, puzzleHash, JSON.stringify(puzzle), now),
                db
                  .prepare(
                    `INSERT OR IGNORE INTO used_puzzle_hashes
                     (puzzle_hash, puzzle_type, year_level, bank_item_id, first_used_date, recorded_at)
                     VALUES (?, ?, ?, ?, ?, ?)`
                  )
                  .bind(puzzleHash, puzzleType, yr, bankItemId, dateStr, now),
              ]);
              return json({ puzzle: { ...puzzle, manualLock: false, bankItemId } });
            }

            if (puzzleType === 'equationle' && customOverride.solution) {
              const check = evaluateEquationleGuess(customOverride.solution, customOverride.solution);
              if (!check.ok) return json({ error: `Invalid equation: ${check.error}` }, 400);
            }

            const existingPuzzle = await getOrAssignDailyPuzzle(db, dateStr, yr, puzzleType);
            let nextPuzzle;
            if (puzzleType === 'equationle') {
              nextPuzzle = generateDailyPuzzle(dateStr, yr, 'equationle', 0, customOverride);
            } else if (puzzleType === 'target24') {
              nextPuzzle = generateDailyPuzzle(dateStr, yr, 'target24', 0, customOverride);
            } else if (puzzleType === 'murdoku') {
              nextPuzzle = {
                ...existingPuzzle,
                caseTitle: customOverride.caseTitle || existingPuzzle.caseTitle,
                caseStory: customOverride.caseStory || existingPuzzle.caseStory,
                isCustom: true,
              };
            } else {
              nextPuzzle = { ...existingPuzzle, ...customOverride, isCustom: true };
            }

            const nextHash = computePuzzleHash(puzzleType, nextPuzzle);
            const dupRow = await db
              .prepare('SELECT first_used_date FROM used_puzzle_hashes WHERE puzzle_hash = ?')
              .bind(nextHash)
              .first();
            if (dupRow && dupRow.first_used_date !== dateStr) {
              return json(
                {
                  error: `This exact puzzle was already used on ${dupRow.first_used_date}. All puzzles must be unique — please enter a fresh puzzle.`,
                },
                409
              );
            }

            const now = new Date().toISOString();
            await db.batch([
              db
                .prepare(
                  `INSERT OR REPLACE INTO daily_assignments
                   (key, date, year_level, puzzle_type, bank_item_id, puzzle_hash, puzzle_json, manual_lock, assigned_at)
                   VALUES (?, ?, ?, ?, NULL, ?, ?, 1, ?)`
                )
                .bind(key, dateStr, yr, puzzleType, nextHash, JSON.stringify(nextPuzzle), now),
              db
                .prepare(
                  `INSERT OR IGNORE INTO used_puzzle_hashes
                   (puzzle_hash, puzzle_type, year_level, bank_item_id, first_used_date, recorded_at)
                   VALUES (?, ?, ?, NULL, ?, ?)`
                )
                .bind(nextHash, puzzleType, yr, dateStr, now),
            ]);

            return json({ puzzle: { ...nextPuzzle, manualLock: true, isCustom: true } });
          }

          if (method === 'POST' && pathname === '/api/admin/students/bulk-delete') {
            const body = await request.json().catch(() => ({}));
            const rawIds = Array.isArray(body.ids) ? body.ids : [];
            const ids = Array.from(new Set(rawIds.map((x) => String(x || '').trim()).filter(Boolean)));
            if (ids.length === 0) return json({ error: 'Select at least one student to delete.' }, 400);
            // Execute deletes in safe D1 batches (40 students = 80 statements per batch)
            const CHUNK = 40;
            for (let i = 0; i < ids.length; i += CHUNK) {
              const slice = ids.slice(i, i + CHUNK);
              const stmts = [];
              for (const id of slice) {
                stmts.push(db.prepare('DELETE FROM students WHERE id = ?').bind(id));
                stmts.push(db.prepare('DELETE FROM submissions WHERE student_id = ?').bind(id));
              }
              await db.batch(stmts);
            }
            return json({ ok: true, deletedCount: ids.length });
          }

          if (pathname.startsWith('/api/admin/students/')) {
            const id = pathname.replace('/api/admin/students/', '');
            if (method === 'DELETE') {
              await db.batch([
                db.prepare('DELETE FROM students WHERE id = ?').bind(id),
                db.prepare('DELETE FROM submissions WHERE student_id = ?').bind(id),
              ]);
              return json({ ok: true });
            }
            if (method === 'PUT') {
              const row = await db.prepare('SELECT * FROM students WHERE id = ?').bind(id).first();
              if (!row) return json({ error: 'Student not found.' }, 404);
              const body = await request.json().catch(() => ({}));
              let name = row.name;
              let yearLevel = Number(row.year_level);

              if (body.name !== undefined) {
                const clean = sanitizeName(body.name);
                if (clean.length < 2) return json({ error: 'Name too short.' }, 400);
                name = clean;
              }
              if ([7, 8, 9].includes(Number(body.yearLevel))) yearLevel = Number(body.yearLevel);

              await db.batch([
                db
                  .prepare('UPDATE students SET name = ?, year_level = ? WHERE id = ?')
                  .bind(name, yearLevel, id),
                db.prepare('UPDATE submissions SET student_name = ? WHERE student_id = ?').bind(name, id),
              ]);
              const updated = await db.prepare('SELECT * FROM students WHERE id = ?').bind(id).first();
              return json({ student: rowToStudent(updated, true) });
            }
          }

          if (method === 'POST' && pathname === '/api/admin/leaderboard/reset') {
            const body = await request.json().catch(() => ({}));
            const yr = body.yearLevel || 'ALL';
            if (yr === 'ALL') {
              await db.batch([
                db.prepare("UPDATE students SET total_score = 0, solved_count = 0, streak = 0, last_played_date = ''"),
                db.prepare('DELETE FROM submissions'),
                db.prepare('DELETE FROM krillion_counts'),
              ]);
            } else {
              await db.batch([
                db
                  .prepare(
                    "UPDATE students SET total_score = 0, solved_count = 0, streak = 0, last_played_date = '' WHERE year_level = ?"
                  )
                  .bind(Number(yr)),
                db.prepare('DELETE FROM submissions WHERE year_level = ?').bind(Number(yr)),
              ]);
            }
            return json({ ok: true });
          }
        }

        return json({ error: 'Not found' }, 404);
      } catch (err) {
        return json({ error: err instanceof Error ? err.message : 'Internal server error' }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
