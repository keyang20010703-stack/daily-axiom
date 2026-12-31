// Build & audit the pre-generated, strictly non-repeating ICE-EM Year 7–9 Question Bank
// Run: node scripts/buildBank.mjs [daysPerYear=30]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import {
  PUZZLE_TYPES,
  generateEquationle,
  generateTarget24,
  generateCalcudoku,
  generateMurdoku,
  countCalcudokuSolutions,
  evaluateEquationleGuess,
  validateTarget24Expression,
  computePuzzleHash,
  buildKrillionYearBank,
} from '../shared/puzzleEngine.js';
import { CURIOSITY_BANK } from '../shared/curiosityBank.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DAYS = Number(process.argv[2] || 30);
const YEARS = [7, 8, 9];

const globalHashes = new Set();
const bank = {
  version: '2026.1',
  daysPerYear: DAYS,
  puzzles: { 7: {}, 8: {}, 9: {} },
  curiosities: [],
};

for (const yr of YEARS) {
  for (const pt of PUZZLE_TYPES) {
    bank.puzzles[yr][pt] = [];
  }

  // 1. Numble (equationle): 30 unique equations per year (globally unique across all years!)
  let seed = 0;
  while (bank.puzzles[yr].equationle.length < DAYS) {
    const dStr = `bank-y${yr}-eq-${seed++}`;
    const p = generateEquationle(dStr, yr, seed * 7);
    const check = evaluateEquationleGuess(p.solution, p.solution);
    assert(check.ok && check.won, `Invalid Numble equation: ${p.solution}`);
    const hash = computePuzzleHash('equationle', p);
    if (globalHashes.has(hash)) continue;
    globalHashes.add(hash);
    const idx = bank.puzzles[yr].equationle.length + 1;
    delete p.date;
    bank.puzzles[yr].equationle.push({
      bankItemId: `numble-y${yr}-${String(idx).padStart(3, '0')}`,
      hash,
      puzzle: p,
    });
  }

  // 2. Math Krillion: 30 unique 5-prompt sets per year (150 unique prompts per year!)
  const krDays = buildKrillionYearBank(yr, DAYS);
  for (const item of krDays) {
    const hash = computePuzzleHash('krillion', item);
    assert(!globalHashes.has(hash), `Duplicate Krillion hash: ${item.bankItemId}`);
    globalHashes.add(hash);
    const { bankItemId, ...puzzle } = item;
    bank.puzzles[yr].krillion.push({ bankItemId, hash, puzzle });
  }

  // 3. Target 24: 30 unique 3-round sets per year (each verified solvable!)
  seed = 0;
  while (bank.puzzles[yr].target24.length < DAYS) {
    const dStr = `bank-y${yr}-t24-${seed++}`;
    const p = generateTarget24(dStr, yr, seed * 13);
    let allValid = true;
    for (const r of p.rounds) {
      if (!r.sampleSolution) {
        allValid = false;
        break;
      }
      const ev = validateTarget24Expression(r.sampleSolution, r.cards, r.target);
      if (!ev.valid) {
        allValid = false;
        break;
      }
    }
    if (!allValid) continue;
    const hash = computePuzzleHash('target24', p);
    if (globalHashes.has(hash)) continue;
    globalHashes.add(hash);
    const idx = bank.puzzles[yr].target24.length + 1;
    delete p.date;
    bank.puzzles[yr].target24.push({
      bankItemId: `t24-y${yr}-${String(idx).padStart(3, '0')}`,
      hash,
      puzzle: p,
    });
  }

  // 4. Calcudoku: 30 unique verified unique-solution grids per year!
  seed = 0;
  while (bank.puzzles[yr].calcudoku.length < DAYS) {
    const dStr = `bank-y${yr}-cd-${seed++}`;
    const p = generateCalcudoku(dStr, yr, seed * 17);
    assert.equal(countCalcudokuSolutions(p.size, p.cages, 2), 1, 'Calcudoku must have unique solution');
    const hash = computePuzzleHash('calcudoku', p);
    if (globalHashes.has(hash)) continue;
    globalHashes.add(hash);
    const idx = bank.puzzles[yr].calcudoku.length + 1;
    delete p.date;
    bank.puzzles[yr].calcudoku.push({
      bankItemId: `calc-y${yr}-${String(idx).padStart(3, '0')}`,
      hash,
      puzzle: p,
    });
  }

  // 5. Murdoku Mystery: 30 unique cases per year (clean repeatable Chairs/Sofas/Bookcases/Vases/Tables, >=2 MATH clues, >=1 SEAT clue!)
  const usedTitles = new Set();
  seed = 0;
  while (bank.puzzles[yr].murdoku.length < DAYS) {
    const dStr = `bank-y${yr}-md2-${seed++}`;
    const p = generateMurdoku(dStr, yr, seed * 23);
    // Prefer distinct case titles across the 30 days
    if (usedTitles.has(p.caseTitle) && seed < 600) continue;
    // Audit zero singleton furniture types & zero ambiguous duplicate object references
    let bad = false;
    const furnCounts = {};
    for (const obj of p.objects) {
      if (obj.isArtifact) continue;
      furnCounts[obj.icon] = (furnCounts[obj.icon] || 0) + 1;
    }
    if (Object.values(furnCounts).some((cnt) => cnt < 2)) bad = true;
    const seatClues = (p.clueItems || []).filter((c) => c.tag === 'SEAT').length;
    const mathClues = (p.clueItems || []).filter((c) => c.tag === 'MATH').length;
    if (seatClues < 1 || mathClues < 2) bad = true;
    for (const obj of p.objects) {
      if (p.objects.filter((o) => o.name === obj.name).length < 2) continue;
      for (const cl of p.clues) {
        if (cl.includes('the ' + obj.name + '.')) bad = true;
      }
    }
    if (bad) continue;
    const hash = computePuzzleHash('murdoku', p);
    if (globalHashes.has(hash)) continue;
    globalHashes.add(hash);
    usedTitles.add(p.caseTitle);
    const idx = bank.puzzles[yr].murdoku.length + 1;
    delete p.date;
    bank.puzzles[yr].murdoku.push({
      bankItemId: `murd2-y${yr}-${String(idx).padStart(3, '0')}`,
      hash,
      puzzle: p,
    });
  }

  console.log(`Year ${yr} built: 5 games × ${DAYS} unique puzzles verified!`);
}

// 6. Curiosities bank (60 non-repeating daily curiosities)
for (const c of CURIOSITY_BANK) {
  const hash = computePuzzleHash('curiosity', c);
  assert(!globalHashes.has(hash), `Duplicate curiosity hash: ${c.id}`);
  globalHashes.add(hash);
  bank.curiosities.push({ bankItemId: c.id, hash, curiosity: c });
}

const outPath = path.join(__dirname, '..', 'shared', 'generatedBank.js');
const content =
  '// AUTO-GENERATED & AUDITED ICE-EM YEAR 7–9 NON-REPEATING PUZZLE BANK\n' +
  '// Regenerate or replenish via: node scripts/buildBank.mjs\n' +
  `export const GENERATED_BANK = ${JSON.stringify(bank)};\n`;

fs.writeFileSync(outPath, content, 'utf8');
const kb = (Buffer.byteLength(content, 'utf8') / 1024).toFixed(1);
console.log(`Wrote ${outPath} (${kb} KB) — ${globalHashes.size} globally unique puzzle/curiosity hashes!`);
