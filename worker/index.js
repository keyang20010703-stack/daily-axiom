// THE DAILY AXIOM — Cloudflare Worker Full-Stack API + Static Assets + D1 SQLite
// Shares shared/puzzleEngine.js and shared/profanity.js with the local Express server.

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

const DEFAULT_SETTINGS = {
  platformName: 'THE DAILY AXIOM',
  schoolSubtitle: 'Year 7–9 Daily Math & Logic Club',
  teacherPin: '2026',
  enabledPuzzles: [...PUZZLE_TYPES],
  allowArchive: true,
  allowCustomNames: true,
  profanityFilter: true,
  krillionTimerSec: 0,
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

function rowToStudent(r) {
  return {
    id: r.id,
    name: r.name,
    yearLevel: Number(r.year_level),
    className: r.class_name,
    totalScore: Number(r.total_score || 0),
    solvedCount: Number(r.solved_count || 0),
    streak: Number(r.streak || 0),
    lastPlayedDate: r.last_played_date || '',
    createdAt: r.created_at,
  };
}

function rowToSubmission(r) {
  return {
    id: r.id,
    date: r.date,
    yearLevel: Number(r.year_level),
    puzzleType: r.puzzle_type,
    studentId: r.student_id,
    studentName: r.student_name,
    className: r.class_name,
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

async function ensureSeeded(db) {
  if (seededInIsolate) return;
  const now = new Date().toISOString();
  const today = getTodayDateString();

  const existing = await db.prepare('SELECT value FROM kv_state WHERE key = ?').bind('settings').first();
  if (!existing) {
    await db
      .prepare('INSERT OR IGNORE INTO kv_state (key, value, updated_at) VALUES (?, ?, ?)')
      .bind('settings', JSON.stringify(DEFAULT_SETTINGS), now)
      .run();
  }

  const sCnt = await db.prepare('SELECT COUNT(*) as cnt FROM students').first();
  if (!sCnt || Number(sCnt.cnt) === 0) {
    const demoStudents = [
      ['stu-y7-1', 'OliverK', 7, '7A', 1840, 2, 4, today, now],
      ['stu-y7-2', 'MayaW', 7, '7B', 780, 1, 2, today, now],
      ['stu-y8-1', 'LiamT', 8, '8A', 2150, 2, 5, today, now],
      ['stu-y8-2', 'ChloeH', 8, '8C', 840, 1, 3, today, now],
      ['stu-y9-1', 'EthanP', 9, '9A', 2380, 2, 6, today, now],
      ['stu-y9-2', 'SiennaM', 9, '9B', 870, 1, 4, today, now],
    ];
    const demoSubs = [
      ['sub-d1', today, 7, 'equationle', 'stu-y7-1', 'OliverK', '7A', 850, 94, 3, 1, 0, '{"attempts":3}', now],
      ['sub-d2', today, 7, 'target24', 'stu-y7-1', 'OliverK', '7A', 990, 128, 3, 1, 0, '{"rounds":3}', now],
      ['sub-d3', today, 7, 'equationle', 'stu-y7-2', 'MayaW', '7B', 780, 112, 4, 1, 0, '{"attempts":4}', now],
      ['sub-d4', today, 8, 'equationle', 'stu-y8-1', 'LiamT', '8A', 920, 81, 3, 1, 0, '{"attempts":3}', now],
      ['sub-d5', today, 8, 'murdoku', 'stu-y8-1', 'LiamT', '8A', 1230, 165, 1, 1, 0, '{"solved":true}', now],
      ['sub-d6', today, 8, 'equationle', 'stu-y8-2', 'ChloeH', '8C', 840, 103, 4, 1, 0, '{"attempts":4}', now],
      ['sub-d7', today, 9, 'equationle', 'stu-y9-1', 'EthanP', '9A', 960, 76, 2, 1, 0, '{"attempts":2}', now],
      ['sub-d8', today, 9, 'calcudoku', 'stu-y9-1', 'EthanP', '9A', 1420, 215, 1, 1, 0, '{"size":"6x6"}', now],
      ['sub-d9', today, 9, 'equationle', 'stu-y9-2', 'SiennaM', '9B', 870, 98, 3, 1, 0, '{"attempts":3}', now],
    ];

    await db.batch([
      ...demoStudents.map((d) =>
        db
          .prepare(
            `INSERT OR IGNORE INTO students
             (id, name, year_level, class_name, total_score, solved_count, streak, last_played_date, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(...d)
      ),
      ...demoSubs.map((s) =>
        db
          .prepare(
            `INSERT OR IGNORE INTO submissions
             (id, date, year_level, puzzle_type, student_id, student_name, class_name, score, time_sec, attempts, won, is_archive, details_json, timestamp)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(...s)
      ),
    ]);
  }

  seededInIsolate = true;
}

async function getSettings(db) {
  const row = await db.prepare('SELECT value FROM kv_state WHERE key = ?').bind('settings').first();
  if (!row) return { ...DEFAULT_SETTINGS };
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(row.value) };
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

async function getFullPuzzle(db, dateStr, yearLevel, puzzleType) {
  const key = `${dateStr}|Y${yearLevel}|${puzzleType}`;
  const row = await db.prepare('SELECT seed_offset, custom_override_json FROM puzzle_configs WHERE key = ?').bind(key).first();
  const seedOffset = row ? Number(row.seed_offset || 0) : 0;
  const customOverride = row?.custom_override_json ? JSON.parse(row.custom_override_json) : null;
  return generateDailyPuzzle(dateStr, yearLevel, puzzleType, seedOffset, customOverride);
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

        // GET /api/bootstrap
        if (method === 'GET' && pathname === '/api/bootstrap') {
          const settings = await getSettings(db);
          return json({
            settings: toPublicSettings(settings),
            todayDate: getTodayDateString(),
            puzzleTypes: PUZZLE_TYPES,
            puzzleMeta: PUZZLE_META,
          });
        }

        // POST /api/students/signin
        if (method === 'POST' && pathname === '/api/students/signin') {
          const settings = await getSettings(db);
          const body = await request.json().catch(() => ({}));
          let { name, yearLevel, className, forceRandom } = body;
          const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
          className = String(className || `${yr}A`).trim().slice(0, 12) || `${yr}A`;

          if (!settings.allowCustomNames || forceRandom) {
            name = randomSafeName();
          } else {
            name = sanitizeName(name);
            if (name.length < 2) {
              return json({ error: 'Display name must be at least 2 characters.' }, 400);
            }
            if (settings.profanityFilter && containsProfanity(name)) {
              return json(
                { error: 'Please choose a school-appropriate display name or use Random Name.' },
                400
              );
            }
          }

          const existing = await db
            .prepare('SELECT * FROM students WHERE lower(name) = lower(?) AND year_level = ?')
            .bind(name, yr)
            .first();

          if (existing) {
            if (existing.class_name !== className) {
              await db.prepare('UPDATE students SET class_name = ? WHERE id = ?').bind(className, existing.id).run();
              existing.class_name = className;
            }
            return json({ student: rowToStudent(existing) });
          }

          const id = `stu-${crypto.randomUUID().slice(0, 8)}`;
          const now = new Date().toISOString();
          await db
            .prepare(
              `INSERT INTO students
               (id, name, year_level, class_name, total_score, solved_count, streak, last_played_date, created_at)
               VALUES (?, ?, ?, ?, 0, 0, 0, '', ?)`
            )
            .bind(id, name, yr, className, now)
            .run();

          const created = await db.prepare('SELECT * FROM students WHERE id = ?').bind(id).first();
          return json({ student: rowToStudent(created) });
        }

        // GET /api/students/:id
        if (method === 'GET' && pathname.startsWith('/api/students/')) {
          const id = pathname.replace('/api/students/', '');
          const row = await db.prepare('SELECT * FROM students WHERE id = ?').bind(id).first();
          if (!row) return json({ error: 'Student not found.' }, 404);
          return json({ student: rowToStudent(row) });
        }

        // GET /api/daily
        if (method === 'GET' && pathname === '/api/daily') {
          const settings = await getSettings(db);
          const today = getTodayDateString();
          const dateStr = url.searchParams.get('date') || today;
          const yearLevel = [7, 8, 9].includes(Number(url.searchParams.get('year')))
            ? Number(url.searchParams.get('year'))
            : 7;
          const studentId = url.searchParams.get('studentId') || '';

          const { results: subRows } = await db
            .prepare('SELECT * FROM submissions WHERE date = ? AND year_level = ? AND is_archive = 0')
            .bind(dateStr, yearLevel)
            .all();
          const allSubs = subRows.map(rowToSubmission);

          const enabled = settings.enabledPuzzles || PUZZLE_TYPES;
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
            isArchive: dateStr !== today,
            yearLevel,
            cards,
          });
        }

        // GET /api/puzzle/:puzzleType
        if (method === 'GET' && pathname.startsWith('/api/puzzle/')) {
          const puzzleType = pathname.replace('/api/puzzle/', '');
          if (!PUZZLE_TYPES.includes(puzzleType)) {
            return json({ error: 'Unknown puzzle type.' }, 400);
          }
          const dateStr = url.searchParams.get('date') || getTodayDateString();
          const yearLevel = [7, 8, 9].includes(Number(url.searchParams.get('year')))
            ? Number(url.searchParams.get('year'))
            : 7;
          const full = await getFullPuzzle(db, dateStr, yearLevel, puzzleType);
          return json({ puzzle: stripSecretsForStudent(full) });
        }

        // POST /api/puzzle/equationle/guess
        if (method === 'POST' && pathname === '/api/puzzle/equationle/guess') {
          const body = await request.json().catch(() => ({}));
          const dateStr = String(body.date || getTodayDateString());
          const yr = [7, 8, 9].includes(Number(body.yearLevel)) ? Number(body.yearLevel) : 7;
          const full = await getFullPuzzle(db, dateStr, yr, 'equationle');
          const result = evaluateEquationleGuess(body.guess, full.solution);
          if (!result.ok) return json({ error: result.error }, 400);
          const outOfTries = !result.won && Number(body.attemptNumber) >= full.maxAttempts;
          return json({
            ...result,
            revealedSolution: result.won || outOfTries ? full.solution : undefined,
          });
        }

        // POST /api/puzzle/krillion/check
        if (method === 'POST' && pathname === '/api/puzzle/krillion/check') {
          const body = await request.json().catch(() => ({}));
          const dateStr = String(body.date || getTodayDateString());
          const yr = [7, 8, 9].includes(Number(body.yearLevel)) ? Number(body.yearLevel) : 7;
          const full = await getFullPuzzle(db, dateStr, yr, 'krillion');
          const promptObj = full.prompts.find((p) => p.id === body.promptId);
          if (!promptObj) return json({ error: 'Prompt not found.' }, 404);

          const check = validateKrillionAnswer(promptObj, body.answer);
          if (!check.valid) {
            return json({
              valid: false,
              reason: check.reason,
              depth: 0,
              rarityLabel: 'Surface',
              peerMatches: 0,
              totalPeers: 0,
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
          });
        }

        // POST /api/puzzle/target24/check
        if (method === 'POST' && pathname === '/api/puzzle/target24/check') {
          const body = await request.json().catch(() => ({}));
          const dateStr = String(body.date || getTodayDateString());
          const yr = [7, 8, 9].includes(Number(body.yearLevel)) ? Number(body.yearLevel) : 7;
          const full = await getFullPuzzle(db, dateStr, yr, 'target24');
          const round = full.rounds[Number(body.roundIndex) || 0];
          if (!round) return json({ error: 'Round not found.' }, 404);
          return json(validateTarget24Expression(body.expression, round.cards, round.target));
        }

        // POST /api/puzzle/target24/hint
        if (method === 'POST' && pathname === '/api/puzzle/target24/hint') {
          const body = await request.json().catch(() => ({}));
          const dateStr = String(body.date || getTodayDateString());
          const yr = [7, 8, 9].includes(Number(body.yearLevel)) ? Number(body.yearLevel) : 7;
          const full = await getFullPuzzle(db, dateStr, yr, 'target24');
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
          const dateStr = String(body.date || getTodayDateString());
          const yr = [7, 8, 9].includes(Number(body.yearLevel)) ? Number(body.yearLevel) : 7;
          const full = await getFullPuzzle(db, dateStr, yr, 'calcudoku');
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
          const dateStr = String(body.date || getTodayDateString());
          const yr = [7, 8, 9].includes(Number(body.yearLevel)) ? Number(body.yearLevel) : 7;
          const full = await getFullPuzzle(db, dateStr, yr, 'murdoku');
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

          const today = getTodayDateString();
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
                  student.className,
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
          const peers = peerRows.map(rowToSubmission);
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
          const dateStr = url.searchParams.get('date') || getTodayDateString();

          const { results: stuRows } = await db
            .prepare('SELECT * FROM students WHERE year_level = ?')
            .bind(yearLevel)
            .all();
          const students = stuRows.map(rowToStudent);

          if (scope === 'today') {
            const { results: subRows } = await db
              .prepare('SELECT * FROM submissions WHERE date = ? AND year_level = ? AND is_archive = 0')
              .bind(dateStr, yearLevel)
              .all();
            const subs = subRows
              .map(rowToSubmission)
              .filter((s) => puzzle === 'all' || s.puzzleType === puzzle);

            const map = new Map();
            for (const s of subs) {
              const stu = students.find((x) => x.id === s.studentId);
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
            return json({ yearLevel, scope, puzzle, sort, date: dateStr, entries });
          }

          // Overall
          const { results: allSubRows } = await db
            .prepare('SELECT * FROM submissions WHERE year_level = ? AND is_archive = 0 AND won = 1')
            .bind(yearLevel)
            .all();
          const allSubs = allSubRows.map(rowToSubmission);

          const entries = students.map((s) => {
            const mine = allSubs.filter((x) => x.studentId === s.id);
            const avgTimeSec =
              mine.length > 0 ? Math.round(mine.reduce((a, b) => a + b.timeSec, 0) / mine.length) : 0;
            return {
              studentId: s.id,
              name: s.name,
              className: s.className,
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
            const dateStr = url.searchParams.get('date') || getTodayDateString();
            const previews = {};
            for (const pt of PUZZLE_TYPES) {
              previews[pt] = {
                7: await getFullPuzzle(db, dateStr, 7, pt),
                8: await getFullPuzzle(db, dateStr, 8, pt),
                9: await getFullPuzzle(db, dateStr, 9, pt),
              };
            }
            const { results: stuRows } = await db.prepare('SELECT * FROM students ORDER BY year_level ASC, total_score DESC').all();
            const { results: subRows } = await db.prepare('SELECT * FROM submissions ORDER BY timestamp DESC LIMIT 60').all();
            return json({
              date: dateStr,
              todayDate: getTodayDateString(),
              settings,
              puzzleMeta: PUZZLE_META,
              previews,
              students: stuRows.map(rowToStudent),
              recentSubmissions: subRows.map(rowToSubmission),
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
                } else {
                  settings[k] = patch[k];
                }
              }
            }
            await saveSettings(db, settings);
            return json({ settings });
          }

          if (method === 'POST' && pathname === '/api/admin/puzzle/reroll') {
            const body = await request.json().catch(() => ({}));
            const { date, yearLevel, puzzleType } = body;
            if (!PUZZLE_TYPES.includes(puzzleType)) return json({ error: 'Invalid puzzle type.' }, 400);
            const dateStr = String(date || getTodayDateString());
            const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;
            const key = `${dateStr}|Y${yr}|${puzzleType}`;
            const cur = await db.prepare('SELECT seed_offset FROM puzzle_configs WHERE key = ?').bind(key).first();
            const nextOffset = Number(cur?.seed_offset || 0) + 1;
            await db
              .prepare(
                `INSERT OR REPLACE INTO puzzle_configs (key, seed_offset, custom_override_json, updated_at)
                 VALUES (?, ?, NULL, ?)`
              )
              .bind(key, nextOffset, new Date().toISOString())
              .run();
            const puzzle = await getFullPuzzle(db, dateStr, yr, puzzleType);
            return json({ puzzle });
          }

          if (method === 'PUT' && pathname === '/api/admin/puzzle/override') {
            const body = await request.json().catch(() => ({}));
            const { date, yearLevel, puzzleType, customOverride } = body;
            if (!PUZZLE_TYPES.includes(puzzleType)) return json({ error: 'Invalid puzzle type.' }, 400);
            const dateStr = String(date || getTodayDateString());
            const yr = [7, 8, 9].includes(Number(yearLevel)) ? Number(yearLevel) : 7;

            if (customOverride && puzzleType === 'equationle' && customOverride.solution) {
              const check = evaluateEquationleGuess(customOverride.solution, customOverride.solution);
              if (!check.ok) return json({ error: `Invalid equation: ${check.error}` }, 400);
            }

            const key = `${dateStr}|Y${yr}|${puzzleType}`;
            const cur = await db.prepare('SELECT seed_offset FROM puzzle_configs WHERE key = ?').bind(key).first();
            const seedOffset = Number(cur?.seed_offset || 0);
            await db
              .prepare(
                `INSERT OR REPLACE INTO puzzle_configs (key, seed_offset, custom_override_json, updated_at)
                 VALUES (?, ?, ?, ?)`
              )
              .bind(key, seedOffset, customOverride ? JSON.stringify(customOverride) : null, new Date().toISOString())
              .run();
            const puzzle = await getFullPuzzle(db, dateStr, yr, puzzleType);
            return json({ puzzle });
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
              let className = row.class_name;
              let yearLevel = Number(row.year_level);

              if (body.name !== undefined) {
                const clean = sanitizeName(body.name);
                if (clean.length < 2) return json({ error: 'Name too short.' }, 400);
                name = clean;
              }
              if (body.className !== undefined) className = String(body.className).trim().slice(0, 12);
              if ([7, 8, 9].includes(Number(body.yearLevel))) yearLevel = Number(body.yearLevel);

              await db.batch([
                db
                  .prepare('UPDATE students SET name = ?, class_name = ?, year_level = ? WHERE id = ?')
                  .bind(name, className, yearLevel, id),
                db.prepare('UPDATE submissions SET student_name = ? WHERE student_id = ?').bind(name, id),
              ]);
              const updated = await db.prepare('SELECT * FROM students WHERE id = ?').bind(id).first();
              return json({ student: rowToStudent(updated) });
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
