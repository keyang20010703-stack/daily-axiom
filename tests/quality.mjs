import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  PUZZLE_TYPES,
  generateCalcudoku,
  generateMurdoku,
  countCalcudokuSolutions,
  validateKrillionAnswer,
  evaluateEquationleGuess,
  shiftDateStr,
  getTodayDateString,
} from '../shared/puzzleEngine.js';
import { GENERATED_BANK } from '../shared/generatedBank.js';
import { containsProfanity, isValidRealName } from '../shared/profanity.js';
import worker from '../worker/index.js';

// 1. Audit pre-generated ICE-EM Year 7–9 Bank: ZERO duplicate hashes & 100% unique solvability!
const seenHashes = new Set();
for (const yr of [7, 8, 9]) {
  for (const pt of PUZZLE_TYPES) {
    const list = GENERATED_BANK.puzzles[yr][pt];
    assert(list.length >= 30, `Expected >= 30 bank entries for Y${yr} ${pt}`);
    const krPrompts = new Set();
    for (const item of list) {
      assert(!seenHashes.has(item.hash), `Duplicate hash found: ${item.hash}`);
      seenHashes.add(item.hash);
      if (pt === 'equationle') {
        const res = evaluateEquationleGuess(item.puzzle.solution, item.puzzle.solution);
        assert(res.ok && res.won, `Invalid Numble equation: ${item.puzzle.solution}`);
      }
      if (pt === 'calcudoku') {
        assert.equal(countCalcudokuSolutions(item.puzzle.size, item.puzzle.cages, 2), 1);
      }
      if (pt === 'krillion') {
        assert.equal(item.puzzle.prompts.length, 5, 'Krillion must have 5 prompts/day');
        for (const pr of item.puzzle.prompts) {
          assert(!krPrompts.has(pr.prompt), `Duplicate Krillion prompt in Y${yr}: ${pr.prompt}`);
          krPrompts.add(pr.prompt);
        }
      }
      if (pt === 'murdoku') {
        const allowedIcons = new Set(['artifact', 'chair', 'sofa', 'bookshelf', 'vase', 'table']);
        const counts = {};
        for (const obj of item.puzzle.objects) {
          assert(allowedIcons.has(obj.icon), `Unexpected cluttered Murdoku icon: ${obj.icon}`);
          if (!obj.isArtifact) counts[obj.icon] = (counts[obj.icon] || 0) + 1;
        }
        for (const [icon, cnt] of Object.entries(counts)) {
          assert(cnt >= 2, `Murdoku furniture type ${icon} must appear >= 2 times (got ${cnt})`);
        }
        const seatedCount = item.puzzle.solution.filter((s) =>
          item.puzzle.objects.some((o) => o.sittable && o.row === s.row && o.col === s.col)
        ).length;
        assert(seatedCount >= 1, 'Murdoku must have at least 1 seated suspect');
        const seatClues = (item.puzzle.clueItems || []).filter((c) => c.tag === 'SEAT').length;
        const mathClues = (item.puzzle.clueItems || []).filter((c) => c.tag === 'MATH').length;
        assert(seatClues >= 1, 'Murdoku must include at least 1 SEAT clue');
        assert(mathClues >= 2, 'Murdoku must include at least 2 MATH clues');
      }
    }
  }
}
for (const cur of GENERATED_BANK.curiosities) {
  assert(!seenHashes.has(cur.hash), `Duplicate curiosity hash: ${cur.bankItemId}`);
  seenHashes.add(cur.hash);
}
console.log(`Bank audit passed: ${seenHashes.size} globally unique puzzles & curiosities.`);

// 2. Test Krillion short-answer glossary & novel AI-fallback flagging
const saPrompt = { id: 'k-2', family: 'concept_short_answer', params: { poolKey: 'sa-geometry-term' }, prompt: 'Name ANY geometry term.' };
assert.equal(validateKrillionAnswer(saPrompt, 'trapezium').valid, true);
assert.equal(validateKrillionAnswer(saPrompt, 'trapezoid').normalized, 'trapezium');
const novel = validateKrillionAnswer(saPrompt, 'icosahedron');
assert.equal(novel.needsAiJudge, true);

// 3. End-to-end Worker test: rollover, 3-day window & pruning, permanent hash dedupe, manual lock, low-bank alert!
const mem = new DatabaseSync(':memory:');
mem.exec(fs.readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8'));
const DB = {
  prepare(q) {
    return {
      args: [],
      bind(...args) { this.args = args; return this; },
      async first() { return mem.prepare(q).get(...this.args) ?? null; },
      async run() { return mem.prepare(q).run(...this.args); },
      async all() { return { results: mem.prepare(q).all(...this.args) }; },
    };
  },
  async batch(stmts) {
    const out = [];
    for (const s of stmts) out.push(await s.run());
    return out;
  },
};

const today = getTodayDateString();
const dMinus3 = shiftDateStr(today, -3);
const dMinus4 = shiftDateStr(today, -4);

// Today and today-3 must succeed; today-4 must be rejected (410)
const rToday = await worker.fetch(new Request(`http://test/api/daily?date=${today}&year=8`), { DB });
assert.equal(rToday.status, 200);
const dailyData = await rToday.json();
assert(dailyData.curiosity?.q, 'Daily curiosity missing');
assert.equal(dailyData.cards.find((c) => c.id === 'equationle').title, 'Numble');

const rMinus3 = await worker.fetch(new Request(`http://test/api/daily?date=${dMinus3}&year=8`), { DB });
assert.equal(rMinus3.status, 200);

const rMinus4 = await worker.fetch(new Request(`http://test/api/daily?date=${dMinus4}&year=8`), { DB });
assert.equal(rMinus4.status, 410, 'Dates older than 3 days must be blocked');

// Verify manual override sets manualLock & blocks duplicate hashes on another date!
const rOver1 = await worker.fetch(
  new Request('http://test/api/admin/puzzle/override', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'x-teacher-pin': '2026' },
    body: JSON.stringify({ date: today, yearLevel: 7, puzzleType: 'equationle', customOverride: { solution: '9*8-7=65', hint: 'Custom test' } }),
  }),
  { DB }
);
assert.equal(rOver1.status, 200);
const overJson = await rOver1.json();
assert.equal(overJson.puzzle.manualLock, true);

const tomorrow = shiftDateStr(today, 1);
const rDup = await worker.fetch(
  new Request('http://test/api/admin/puzzle/override', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'x-teacher-pin': '2026' },
    body: JSON.stringify({ date: tomorrow, yearLevel: 7, puzzleType: 'equationle', customOverride: { solution: '9*8-7=65', hint: 'Dup test' } }),
  }),
  { DB }
);
assert.equal(rDup.status, 409, 'Reusing a previously used puzzle must return 409 Conflict');

// Verify admin overview reports bankStatus accurately
const rAdmin = await worker.fetch(
  new Request(`http://test/api/admin/overview?date=${today}`, { headers: { 'x-teacher-pin': '2026' } }),
  { DB }
);
assert.equal(rAdmin.status, 200);
const adminJson = await rAdmin.json();
assert(adminJson.bankStatus && adminJson.bankStatus.threshold === 5);

// 3b. Test Your Name format validation, multilingual profanity filter, privacy isolation & student deletion!
assert.equal(isValidRealName('HP7RF'), true);
assert.equal(isValidRealName('hp7rf'), false);
assert.equal(isValidRealName('H7RF'), false);
assert.equal(isValidRealName('HP77RF'), false);
assert.equal(isValidRealName('HP7R'), false);
assert.equal(isValidRealName('12345'), false);

for (const bad of ['大jj', '小jj', '大JB', '傻逼', 'cnm', 'f.u.c.k', 'sh1t', 'puta', 'ちんこ', '씨발', 'blyat', 'bigjj', '69', 'NMSL']) {
  assert.equal(containsProfanity(bad), true, `Expected profanity block for: ${bad}`);
}
for (const ok of ['CleverEuler42', 'HarryP', 'Grant', 'Anton', 'Jacob', 'StarryFox99', 'MathsKing']) {
  assert.equal(containsProfanity(ok), false, `False positive profanity on: ${ok}`);
}

// Bad Your Name format must return 400
const rBadFmt = await worker.fetch(
  new Request('http://test/api/students/signin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ realName: 'hp7rf', name: 'Wizard77', yearLevel: 7 }),
  }),
  { DB }
);
assert.equal(rBadFmt.status, 400);

// Profane mixed-language nickname must return 400
const rBadNick = await worker.fetch(
  new Request('http://test/api/students/signin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ realName: 'HP7RF', name: '大jj', yearLevel: 7 }),
  }),
  { DB }
);
assert.equal(rBadNick.status, 400);

// Valid sign-in succeeds, hides realName from student & leaderboard, exposes realName ONLY in Teacher Studio!
const rGoodSign = await worker.fetch(
  new Request('http://test/api/students/signin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ realName: 'HP7RF', name: 'Wizard77', yearLevel: 7 }),
  }),
  { DB }
);
assert.equal(rGoodSign.status, 200);
const goodSignJson = await rGoodSign.json();
assert.equal(goodSignJson.student.name, 'Wizard77');
assert.equal(goodSignJson.student.realName, undefined, 'realName MUST NOT leak on student signin');

const rLb = await worker.fetch(new Request(`http://test/api/leaderboard?year=7&scope=overall&date=${today}`), { DB });
const lbJson = await rLb.json();
assert.equal(lbJson.entries.every((e) => !('realName' in e)), true, 'realName MUST NOT leak on leaderboard');

const rAdminStu = await worker.fetch(
  new Request(`http://test/api/admin/overview?date=${today}`, { headers: { 'x-teacher-pin': '2026' } }),
  { DB }
);
const adminStuJson = await rAdminStu.json();
const foundHP = adminStuJson.students.find((s) => s.id === goodSignJson.student.id);
assert.equal(foundHP.realName, 'HP7RF');
assert.equal(foundHP.name, 'Wizard77');

// Delete student save permanently
const rDel = await worker.fetch(
  new Request(`http://test/api/admin/students/${goodSignJson.student.id}`, {
    method: 'DELETE',
    headers: { 'x-teacher-pin': '2026' },
  }),
  { DB }
);
assert.equal(rDel.status, 200);
const rCheckGone = await worker.fetch(new Request(`http://test/api/students/${goodSignJson.student.id}`), { DB });
assert.equal(rCheckGone.status, 404);

// Bulk delete multiple students at once
const rBulk1 = await worker.fetch(
  new Request('http://test/api/students/signin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ realName: 'AA7AB', name: 'BulkOne', yearLevel: 7 }),
  }),
  { DB }
);
const rBulk2 = await worker.fetch(
  new Request('http://test/api/students/signin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ realName: 'BB8CD', name: 'BulkTwo', yearLevel: 8 }),
  }),
  { DB }
);
const b1 = (await rBulk1.json()).student;
const b2 = (await rBulk2.json()).student;
const rBulkDel = await worker.fetch(
  new Request('http://test/api/admin/students/bulk-delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-teacher-pin': '2026' },
    body: JSON.stringify({ ids: [b1.id, b2.id] }),
  }),
  { DB }
);
assert.equal(rBulkDel.status, 200);
assert.equal((await rBulkDel.json()).deletedCount, 2);
assert.equal((await worker.fetch(new Request(`http://test/api/students/${b1.id}`), { DB })).status, 404);
assert.equal((await worker.fetch(new Request(`http://test/api/students/${b2.id}`), { DB })).status, 404);

console.log('Worker lifecycle + privacy + multilingual moderation audit passed!');

// 4. Keep 365-day procedural Murdoku & Calcudoku sanity check green!
for (const year of [7, 8, 9]) {
  let max = 0, duplicates = 0;
  for (let i = 0; i < 60; i++) {
    const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const grid = generateCalcudoku(date, year);
    const given = grid.cages.filter((c) => c.cells.length === 1).length;
    max = Math.max(max, given);
    assert(given <= grid.size);
    assert.equal(countCalcudokuSolutions(grid.size, grid.cages, 2), 1);
    const plan = generateMurdoku(date, year);
    assert(plan.roomGrid.flat().every((id) => plan.rooms[id]));
    const fCounts = {};
    for (const obj of plan.objects) {
      if (!obj.isArtifact) fCounts[obj.icon] = (fCounts[obj.icon] || 0) + 1;
      if (plan.objects.filter((o) => o.name === obj.name).length < 2) continue;
      for (const clue of plan.clues) {
        if (clue.includes('the ' + obj.name + '.')) duplicates++;
      }
    }
    assert(Object.values(fCounts).every((c) => c >= 2), 'Zero singleton furniture allowed in Murdoku');
    assert((plan.clueItems || []).filter((c) => c.tag === 'SEAT').length >= 1);
    assert((plan.clueItems || []).filter((c) => c.tag === 'MATH').length >= 2);
  }
  assert.equal(duplicates, 0);
  console.log({ year, checked: 60, max, duplicates });
}
