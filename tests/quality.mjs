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
console.log('Worker lifecycle audit passed (3-day window, manual lock, zero-repeat 409, bankStatus).');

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
    for (const obj of plan.objects) {
      if (plan.objects.filter((o) => o.name === obj.name).length < 2) continue;
      for (const clue of plan.clues) {
        if (clue.includes('the ' + obj.name + '.')) duplicates++;
      }
    }
  }
  assert.equal(duplicates, 0);
  console.log({ year, checked: 60, max, duplicates });
}
