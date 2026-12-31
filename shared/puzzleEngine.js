// Maths Daily — Deterministic Daily Maths & Logic Puzzle Engine + Evaluators
// Pure ESM module (zero Node-only imports) so Express, Cloudflare Workers, and Client can all share it.

import { validateKrillionAnswer as validateKrillionFromBank, buildKrillionYearBank } from './krillionBank.js';

export const PUZZLE_TYPES = ['equationle', 'krillion', 'target24', 'calcudoku', 'murdoku'];

export const PUZZLE_META = {
  equationle: {
    id: 'equationle',
    title: 'Numble',
    tagline: 'Wordle for equations — crack the hidden daily maths equation in 6 tries.',
    badge: 'DEDUCTION',
    accent: '#1E7F5C',
    estTime: '2–4 min',
  },
  krillion: {
    id: 'krillion',
    title: 'Math Krillion',
    tagline: '5 open-ended maths & concept prompts, 60s each — rarer answers dive deeper!',
    badge: 'OPEN-ENDED • RARITY',
    accent: '#1A6B8A',
    estTime: '3–5 min',
  },
  target24: {
    id: 'target24',
    title: 'Target 24',
    tagline: '3 escalating rounds — build the target number your own way.',
    badge: 'MULTI-SOLUTION',
    accent: '#B8323B',
    estTime: '3–6 min',
  },
  calcudoku: {
    id: 'calcudoku',
    title: 'Calcudoku Grid',
    tagline: 'Sudoku rows & columns meet arithmetic cage logic.',
    badge: 'NUMBER GRID',
    accent: '#6D4C9E',
    estTime: '4–7 min',
  },
  murdoku: {
    id: 'murdoku',
    title: 'Murdoku Mystery',
    tagline: 'Cozy floor-plan whodunit using rich spatial & maths clues.',
    badge: 'LOGIC MYSTERY',
    accent: '#C47A1C',
    estTime: '4–8 min',
  },
};

// ==================== DETERMINISTIC PRNG ====================

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRng(dateStr, yearLevel, puzzleType, seedOffset = 0) {
  return mulberry32(hashString(`${dateStr}|Y${yearLevel}|${puzzleType}|v${seedOffset}`));
}

function randInt(rng, min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function shuffleWith(rng, arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ==================== SAFE ARITHMETIC PARSER (NO eval) ====================

export function safeEvalArithmetic(expr) {
  const cleaned = String(expr || '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−|–/g, '-')
    .replace(/\s+/g, '');

  if (!cleaned || !/^[0-9+\-*/().^]+$/.test(cleaned)) {
    return { ok: false, error: 'Only numbers and + − × ÷ ( ) ^ are allowed.' };
  }

  let pos = 0;

  function peek() {
    return cleaned[pos];
  }

  function parseExpr() {
    let left = parseTerm();
    if (!left.ok) return left;
    let val = left.value;
    while (peek() === '+' || peek() === '-') {
      const op = cleaned[pos++];
      const right = parseTerm();
      if (!right.ok) return right;
      val = op === '+' ? val + right.value : val - right.value;
    }
    return { ok: true, value: val };
  }

  function parseTerm() {
    let left = parsePower();
    if (!left.ok) return left;
    let val = left.value;
    while (peek() === '*' || peek() === '/') {
      const op = cleaned[pos++];
      const right = parsePower();
      if (!right.ok) return right;
      if (op === '/') {
        if (Math.abs(right.value) < 1e-12) return { ok: false, error: 'Division by zero.' };
        val /= right.value;
      } else {
        val *= right.value;
      }
    }
    return { ok: true, value: val };
  }

  function parsePower() {
    let left = parseUnary();
    if (!left.ok) return left;
    let val = left.value;
    if (peek() === '^') {
      pos++;
      const right = parsePower();
      if (!right.ok) return right;
      if (Math.abs(right.value) > 20) return { ok: false, error: 'Exponent too large.' };
      val = Math.pow(val, right.value);
    }
    return { ok: true, value: val };
  }

  function parseUnary() {
    if (peek() === '-') {
      pos++;
      const inner = parseUnary();
      if (!inner.ok) return inner;
      return { ok: true, value: -inner.value };
    }
    if (peek() === '+') {
      pos++;
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary() {
    if (peek() === '(') {
      pos++;
      const inner = parseExpr();
      if (!inner.ok) return inner;
      if (peek() !== ')') return { ok: false, error: 'Unclosed parenthesis.' };
      pos++;
      return inner;
    }
    const start = pos;
    let hasDot = false;
    while (pos < cleaned.length && (/[0-9]/.test(cleaned[pos]) || (cleaned[pos] === '.' && !hasDot))) {
      if (cleaned[pos] === '.') hasDot = true;
      pos++;
    }
    if (pos === start) return { ok: false, error: 'Invalid expression syntax.' };
    const num = Number(cleaned.slice(start, pos));
    if (!Number.isFinite(num)) return { ok: false, error: 'Invalid number.' };
    return { ok: true, value: num };
  }

  const res = parseExpr();
  if (!res.ok) return res;
  if (pos !== cleaned.length) return { ok: false, error: 'Unexpected token in expression.' };
  if (!Number.isFinite(res.value)) return { ok: false, error: 'Result is not finite.' };
  return res;
}

// ==================== 1. NUMBLE (EQUATIONLE) GENERATOR & EVALUATOR ====================

function buildEquationlePool(yearLevel) {
  const equations = new Set();
  const targetLen = yearLevel === 7 ? 7 : 8;

  if (yearLevel === 7) {
    // ICE-EM Year 7 Challenge: 7-char multi-step order of operations (×/÷ with +/-) & division!
    for (let a = 3; a <= 9; a++) {
      for (let b = 3; b <= 9; b++) {
        for (let c = 2; c <= 9; c++) {
          const r1 = a * b + c;
          if (r1 >= 12 && r1 <= 99) {
            const s = `${a}*${b}+${c}=${r1}`;
            if (s.length === targetLen) equations.add(s);
          }
          const r2 = a * b - c;
          if (r2 >= 11 && r2 <= 99) {
            const s = `${a}*${b}-${c}=${r2}`;
            if (s.length === targetLen) equations.add(s);
          }
        }
      }
    }
    for (let b = 3; b <= 9; b++) {
      for (let q = 4; q <= 9; q++) {
        const a = b * q;
        for (let c = 2; c <= 9; c++) {
          if (a >= 12 && a <= 81 && q + c >= 10 && q + c <= 18) {
            const s = `${a}/${b}+${c}=${q + c}`;
            if (s.length === targetLen) equations.add(s);
          }
          if (a >= 18 && a <= 81 && q - c >= 1 && q - c <= 9) {
            const s2 = `${a}/${b}-${c}=${q - c}`;
            if (s2.length === targetLen) equations.add(s2);
          }
        }
      }
    }
    for (let a = 24; a <= 89; a++) {
      for (let b = 3; b <= 9; b++) {
        if (a % b === 0 && a / b >= 10) {
          const s = `${a}/${b}=${a / b}`;
          if (s.length === targetLen) equations.add(s);
        }
      }
    }
  } else if (yearLevel === 8) {
    // ICE-EM Year 8 Challenge: 8-char BODMAS, negative integers, multi-digit products & quotients
    for (let a = 4; a <= 9; a++) {
      for (let b = 4; b <= 9; b++) {
        for (let c = 12; c <= 39; c++) {
          const r1 = a * b + c;
          if (r1 >= 25 && r1 <= 99) {
            const s = `${a}*${b}+${c}=${r1}`;
            if (s.length === targetLen) equations.add(s);
          }
          const r2 = a * b - c;
          if (r2 >= 11 && r2 <= 85) {
            const s = `${a}*${b}-${c}=${r2}`;
            if (s.length === targetLen) equations.add(s);
          }
        }
      }
    }
    for (let b = 3; b <= 9; b++) {
      for (let q = 6; q <= 18; q++) {
        const a = b * q;
        for (let c = 3; c <= 9; c++) {
          if (a >= 24 && a <= 99 && q + c >= 11 && q + c <= 99) {
            const s = `${a}/${b}+${c}=${q + c}`;
            if (s.length === targetLen) equations.add(s);
          }
          if (a >= 24 && a <= 99 && q - c >= 1 && q - c <= 9 && `${a}/${b}-${c}=${q - c}`.length === targetLen) {
            equations.add(`${a}/${b}-${c}=${q - c}`);
          }
        }
      }
    }
    for (let a = 2; a <= 9; a++) {
      for (let b = 3; b <= 9; b++) {
        for (let c = 2; c <= 9; c++) {
          const r = a * b - c * 4;
          if (r >= 1 && r <= 9) {
            const s = `${a}*${b}-${c}*4=${r}`;
            if (s.length === targetLen) equations.add(s);
          }
        }
      }
    }
  } else {
    // ICE-EM Year 9 Challenge: 8-char multi-op BODMAS, negative solutions, 2-digit factors & division
    for (let a = 12; a <= 19; a++) {
      for (let b = 4; b <= 9; b++) {
        for (let c = 3; c <= 9; c++) {
          const r1 = a * b - c;
          if (r1 >= 35 && r1 <= 99) {
            const s = `${a}*${b}-${c}=${r1}`;
            if (s.length === targetLen) equations.add(s);
          }
          const r2 = a * b + c;
          if (r2 >= 45 && r2 <= 99) {
            const s = `${a}*${b}+${c}=${r2}`;
            if (s.length === targetLen) equations.add(s);
          }
        }
      }
    }
    for (let b = 4; b <= 9; b++) {
      for (let q = 7; q <= 18; q++) {
        const a = b * q;
        if (a >= 28 && a <= 99) {
          for (let c = 12; c <= 29; c++) {
            const r = q - c;
            if (r <= -2 && r >= -9) {
              const s = `${a}/${b}-${c}=${r}`;
              if (s.length === targetLen) equations.add(s);
            }
          }
        }
      }
    }
    for (let a = 13; a <= 39; a++) {
      for (let b = 6; b <= 9; b++) {
        const p = a * b;
        if (p >= 112 && p <= 350) {
          const s = `${a}*${b}=${p}`;
          if (s.length === targetLen) equations.add(s);
        }
      }
    }
  }

  return Array.from(equations);
}

const EQUATION_POOLS = {
  7: buildEquationlePool(7),
  8: buildEquationlePool(8),
  9: buildEquationlePool(9),
};

export function generateEquationle(dateStr, yearLevel, seedOffset = 0, customOverride = null) {
  if (customOverride?.solution) {
    return {
      type: 'equationle',
      date: dateStr,
      yearLevel,
      length: customOverride.solution.length,
      maxAttempts: 6,
      solution: customOverride.solution,
      hint: customOverride.hint || `A valid ${customOverride.solution.length}-character equation using standard order of operations.`,
      isCustom: true,
    };
  }
  const rng = makeRng(dateStr, yearLevel, 'equationle', seedOffset);
  const pool = EQUATION_POOLS[yearLevel] || EQUATION_POOLS[8];
  const solution = pick(rng, pool);
  const hasMulDiv = /[*\/]/.test(solution);
  const hasNeg = /=-/.test(solution);
  const hint = hasNeg
    ? 'Tip: Watch out — the right-hand side is a negative integer!'
    : hasMulDiv
      ? 'Tip: Uses × or ÷ with standard BIDMAS order of operations.'
      : 'Tip: Uses addition or subtraction with 2-digit numbers.';

  return {
    type: 'equationle',
    date: dateStr,
    yearLevel,
    length: solution.length,
    maxAttempts: 6,
    solution,
    hint,
    isCustom: false,
  };
}

export function evaluateEquationleGuess(rawGuess, solution) {
  const guess = String(rawGuess || '').replace(/\s+/g, '');
  if (guess.length !== solution.length) {
    return { ok: false, error: `Equation must be exactly ${solution.length} characters.` };
  }
  if (!/^[0-9+\-*/=]+$/.test(guess)) {
    return { ok: false, error: 'Use only digits 0–9 and symbols + - * / =' };
  }
  const parts = guess.split('=');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, error: 'Equation must contain exactly one "=" sign.' };
  }
  const lhs = safeEvalArithmetic(parts[0]);
  const rhs = safeEvalArithmetic(parts[1]);
  if (!lhs.ok || !rhs.ok) {
    return { ok: false, error: 'Invalid mathematical syntax.' };
  }
  if (Math.abs(lhs.value - rhs.value) > 1e-6) {
    return { ok: false, error: `Not a true equation (${Number(lhs.value.toFixed(2))} ≠ ${Number(rhs.value.toFixed(2))}).` };
  }

  // Wordle exact + present duplicate-safe scoring
  const states = new Array(solution.length).fill('absent');
  const remaining = {};

  for (let i = 0; i < solution.length; i++) {
    if (guess[i] === solution[i]) {
      states[i] = 'correct';
    } else {
      remaining[solution[i]] = (remaining[solution[i]] || 0) + 1;
    }
  }
  for (let i = 0; i < solution.length; i++) {
    if (states[i] === 'correct') continue;
    const ch = guess[i];
    if (remaining[ch] > 0) {
      states[i] = 'present';
      remaining[ch]--;
    }
  }

  const won = states.every((s) => s === 'correct');
  return { ok: true, guess, states, won };
}

// ==================== 2. MATH KRILLION (OPEN-ENDED RARITY DIVE) ====================

function isPrime(n) {
  if (!Number.isInteger(n) || n < 2) return false;
  if (n === 2) return true;
  if (n % 2 === 0) return false;
  for (let i = 3; i * i <= n; i += 2) {
    if (n % i === 0) return false;
  }
  return true;
}

function countFactors(n) {
  if (!Number.isInteger(n) || n < 1) return 0;
  let c = 0;
  for (let i = 1; i * i <= n; i++) {
    if (n % i === 0) c += i * i === n ? 1 : 2;
  }
  return c;
}

function gcd(a, b) {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b) {
    [a, b] = [b, a % b];
  }
  return a;
}

function digitSum(n) {
  return String(Math.abs(Math.trunc(n)))
    .split('')
    .reduce((acc, ch) => acc + Number(ch), 0);
}

// Builds 5 escalating open-ended prompts sharing the same daily families across Y7/Y8/Y9, calibrated in difficulty!
export function generateKrillion(dateStr, yearLevel, seedOffset = 0, customOverride = null) {
  if (customOverride?.prompts && Array.isArray(customOverride.prompts)) {
    return {
      type: 'krillion',
      date: dateStr,
      yearLevel,
      prompts: customOverride.prompts,
      isCustom: true,
    };
  }

  // Use a SHARED date seed for choosing today's 5 prompt families so Y7, Y8, Y9 share the same daily theme!
  const themeRng = mulberry32(hashString(`${dateStr}|KRILLION_THEME|v${seedOffset}`));
  const yrRng = makeRng(dateStr, yearLevel, 'krillion', seedOffset);

  const easyFamilies = ['prime_range', 'multiple_not', 'digit_sum'];
  const midFamilies = ['equiv_fraction', 'factor_rich', 'palindrome_prop', 'decimal_between'];
  const hardFamilies = ['make_expression', 'algebra_solution', 'coprime_number', 'square_offset'];

  const chosen = [
    pick(themeRng, easyFamilies),
    ...shuffleWith(themeRng, midFamilies).slice(0, 2),
    ...shuffleWith(themeRng, hardFamilies).slice(0, 2),
  ];

  // Deterministic parameters calibrated per year
  const prompts = chosen.map((family, idx) => {
    const tier = idx === 0 ? 'Warm-Up' : idx <= 2 ? 'Mid-Depth' : idx === 3 ? 'Deep Zone' : 'Abyss Challenge';

    if (family === 'prime_range') {
      const lo = yearLevel === 7 ? randInt(yrRng, 12, 24) : yearLevel === 8 ? randInt(yrRng, 45, 75) : randInt(yrRng, 110, 160);
      const hi = yearLevel === 7 ? lo + 75 : yearLevel === 8 ? lo + 160 : lo + 290;
      const endsIn = yearLevel === 9 ? pick(yrRng, [1, 3, 7, 9]) : null;
      return {
        id: `k-${idx + 1}`,
        tier,
        family,
        prompt: endsIn
          ? `Name ANY prime number between ${lo} and ${hi} that ends in the digit ${endsIn}.`
          : `Name ANY prime number between ${lo} and ${hi}.`,
        placeholder: 'Type a prime number...',
        params: { lo, hi, endsIn },
        hint: 'Avoid obvious small primes — rarer valid primes dive much deeper!',
      };
    }

    if (family === 'multiple_not') {
      const m = yearLevel === 7 ? pick(yrRng, [3, 4, 6]) : yearLevel === 8 ? pick(yrRng, [6, 7, 8]) : pick(yrRng, [7, 9, 11]);
      // Ensure ban NEVER divides m (so multiples of m not divisible by ban are guaranteed plentiful!)
      const rawBans = yearLevel === 7 ? [m * 2] : yearLevel === 8 ? [4, 5, 9] : [2, 3, 5, 4];
      const validBans = rawBans.filter((x) => m % x !== 0);
      const ban = pick(yrRng, validBans);
      const lo = yearLevel === 7 ? 20 : yearLevel === 8 ? 50 : 120;
      const hi = yearLevel === 7 ? 120 : yearLevel === 8 ? 280 : 550;
      return {
        id: `k-${idx + 1}`,
        tier,
        family,
        prompt: `Name ANY multiple of ${m} between ${lo} and ${hi} that is NOT divisible by ${ban}.`,
        placeholder: 'Type a valid integer...',
        params: { m, ban, lo, hi },
        hint: `Must divide evenly by ${m}, but leave a remainder when divided by ${ban}.`,
      };
    }

    if (family === 'digit_sum') {
      const lo = yearLevel === 7 ? 10 : yearLevel === 8 ? 100 : 200;
      const hi = yearLevel === 7 ? 99 : yearLevel === 8 ? 999 : 999;
      const sum = yearLevel === 7 ? randInt(yrRng, 7, 13) : yearLevel === 8 ? randInt(yrRng, 11, 17) : randInt(yrRng, 13, 21);
      const parity = yearLevel === 9 ? pick(yrRng, ['odd', 'even']) : null;
      return {
        id: `k-${idx + 1}`,
        tier,
        family,
        prompt: parity
          ? `Name ANY ${parity} integer between ${lo} and ${hi} whose digits add up to ${sum}.`
          : `Name ANY integer between ${lo} and ${hi} whose digits add up to ${sum}.`,
        placeholder: 'Type a whole number...',
        params: { lo, hi, sum, parity },
        hint: 'Plenty of numbers work — pick an unusual combination of digits!',
      };
    }

    if (family === 'equiv_fraction') {
      const baseFracs = [
        [2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [5, 6], [3, 7], [5, 8],
      ];
      const [num, den] = pick(yrRng, baseFracs);
      const minDen = yearLevel === 7 ? den * 3 : yearLevel === 8 ? den * 5 : den * 9;
      const maxDen = yearLevel === 7 ? den * 18 : yearLevel === 8 ? den * 32 : den * 60;
      return {
        id: `k-${idx + 1}`,
        tier,
        family,
        prompt: `Write ANY fraction equivalent to ${num}/${den} with a denominator between ${minDen} and ${maxDen}.`,
        placeholder: 'Type a fraction like a/b...',
        params: { num, den, minDen, maxDen },
        hint: 'Multiply numerator and denominator by an uncommon integer.',
      };
    }

    if (family === 'factor_rich') {
      const minFactors = yearLevel === 7 ? 6 : yearLevel === 8 ? 8 : 10;
      const lo = yearLevel === 7 ? 18 : yearLevel === 8 ? 36 : 72;
      const hi = yearLevel === 7 ? 96 : yearLevel === 8 ? 190 : 360;
      return {
        id: `k-${idx + 1}`,
        tier,
        family,
        prompt: `Name ANY whole number between ${lo} and ${hi} that has at least ${minFactors} factors.`,
        placeholder: 'Type a whole number...',
        params: { minFactors, lo, hi },
        hint: 'Composite numbers with lots of small prime factors work best!',
      };
    }

    if (family === 'palindrome_prop') {
      const lo = yearLevel === 7 ? 100 : yearLevel === 8 ? 200 : 1000;
      const hi = yearLevel === 7 ? 999 : yearLevel === 8 ? 999 : 9999;
      const divBy = yearLevel === 7 ? null : yearLevel === 8 ? pick(yrRng, [2, 3, 5]) : pick(yrRng, [3, 4, 6]);
      return {
        id: `k-${idx + 1}`,
        tier,
        family,
        prompt: divBy
          ? `Name ANY palindrome number (reads same backwards) between ${lo} and ${hi} that is divisible by ${divBy}.`
          : `Name ANY palindrome number (reads same backwards) between ${lo} and ${hi}.`,
        placeholder: 'Type a palindrome...',
        params: { lo, hi, divBy },
        hint: 'Avoid super common ones like 101 or 222 to dive deeper.',
      };
    }

    if (family === 'decimal_between') {
      const pairs = [
        { loLabel: '1/4', lo: 0.25, hiLabel: '1/2', hi: 0.5 },
        { loLabel: '1/3', lo: 1 / 3, hiLabel: '2/3', hi: 2 / 3 },
        { loLabel: '3/5', lo: 0.6, hiLabel: '4/5', hi: 0.8 },
        { loLabel: '3/8', lo: 0.375, hiLabel: '5/8', hi: 0.625 },
      ];
      const p = pick(yrRng, pairs);
      const minDp = yearLevel === 7 ? 2 : yearLevel === 8 ? 3 : 4;
      return {
        id: `k-${idx + 1}`,
        tier,
        family,
        prompt: `Write ANY decimal strictly between ${p.loLabel} and ${p.hiLabel} with at least ${minDp} decimal places.`,
        placeholder: 'Type a decimal like 0.xxxx...',
        params: { ...p, minDp },
        hint: 'Longer, quirky non-round decimals are far less likely to match classmates!',
      };
    }

    if (family === 'make_expression') {
      const target = yearLevel === 7 ? randInt(yrRng, 15, 35) : yearLevel === 8 ? randInt(yrRng, 28, 65) : randInt(yrRng, 40, 95);
      const minOps = yearLevel === 7 ? 2 : yearLevel === 8 ? 2 : 3;
      const mustInclude = yearLevel >= 8 ? pick(yrRng, ['*', '/']) : null;
      return {
        id: `k-${idx + 1}`,
        tier,
        family,
        prompt: mustInclude
          ? `Write ANY math expression equal to ${target} using at least ${minOps} operations (must include "${mustInclude}") without using the number ${target}.`
          : `Write ANY math expression equal to ${target} using at least ${minOps} operations without using the number ${target}.`,
        placeholder: 'Type an expression using + - * / ( )...',
        params: { target, minOps, mustInclude },
        hint: 'Be creative! Uncommon combinations of operations dive much deeper.',
      };
    }

    if (family === 'algebra_solution') {
      const sol = yearLevel === 7 ? randInt(yrRng, 3, 12) : yearLevel === 8 ? randInt(yrRng, -6, 14) || 7 : randInt(yrRng, -9, 15) || -4;
      const bothSides = yearLevel === 9;
      return {
        id: `k-${idx + 1}`,
        tier,
        family,
        prompt: bothSides
          ? `Write ANY linear equation with "x" on BOTH sides whose exact solution is x = ${sol}.`
          : `Write ANY linear equation in "x" (with a coefficient other than 1) whose exact solution is x = ${sol}.`,
        placeholder: bothSides ? 'Format: ax + b = cx + d' : 'Format: ax + b = c',
        params: { sol, bothSides },
        hint: 'Verify by plugging x back into both sides!',
      };
    }

    if (family === 'coprime_number') {
      const base = yearLevel === 7 ? pick(yrRng, [12, 15, 18]) : yearLevel === 8 ? pick(yrRng, [24, 30, 36]) : pick(yrRng, [42, 60, 70]);
      const lo = yearLevel === 7 ? 15 : yearLevel === 8 ? 35 : 80;
      const hi = yearLevel === 7 ? 80 : yearLevel === 8 ? 160 : 320;
      return {
        id: `k-${idx + 1}`,
        tier,
        family,
        prompt: `Name ANY integer between ${lo} and ${hi} that shares NO common factor (other than 1) with ${base}.`,
        placeholder: 'Type a coprime integer...',
        params: { base, lo, hi },
        hint: `Check the prime factors of ${base} and avoid any multiples of them!`,
      };
    }

    // square_offset
    const offset = yearLevel === 7 ? pick(yrRng, [1, 2]) : yearLevel === 8 ? pick(yrRng, [3, 5]) : pick(yrRng, [7, 11]);
    const lo = yearLevel === 7 ? 20 : yearLevel === 8 ? 50 : 120;
    const hi = yearLevel === 7 ? 160 : yearLevel === 8 ? 380 : 900;
    return {
      id: `k-${idx + 1}`,
      tier,
      family: 'square_offset',
      prompt: `Name ANY number between ${lo} and ${hi} that is exactly ${offset} more than a perfect square (n² + ${offset}).`,
      placeholder: 'Type a valid integer...',
      params: { offset, lo, hi },
      hint: `Pick any integer n, square it, and add ${offset}!`,
    };
  });

  return {
    type: 'krillion',
    date: dateStr,
    yearLevel,
    prompts,
    isCustom: false,
  };
}

export function validateKrillionAnswer(promptObj, rawInput) {
  return validateKrillionFromBank(promptObj, rawInput);
}

// ==================== 3. TARGET 24 (3 ESCALATING ROUNDS, MULTI-SOLUTION) ====================

const T24_EASY = [
  { cards: [2, 3, 4, 6], target: 24, sample: '4 * 6 * (3 - 2)', hint: 'Try making 1 from 3 and 2.' },
  { cards: [1, 2, 4, 6], target: 24, sample: '(6 - 2) * (4 + 2) -> wait', sampleFix: '4 * 6 * (2 - 1)', hint: '4 × 6 is already 24!' },
  { cards: [2, 4, 5, 6], target: 24, sample: '(5 - 2 + 1)? -> (6 - 2) * 5 + 4', hint: 'Try multiplying 4 × 5 first.' },
  { cards: [3, 4, 5, 6], target: 24, sample: '(5 + 3 - 4) * 6', hint: 'Can you make 4 to multiply by 6?' },
  { cards: [2, 3, 6, 8], target: 24, sample: '(8 - 2) * (6 - 2)? -> 8 * (6 - 3) * ... -> (8 + 6 - 2) * 2', hint: 'Try 6 × (8 ÷ 2) or combine with 3.' },
  { cards: [1, 3, 6, 8], target: 24, sample: '(8 - 6 + 1) * 8? -> 6 * (8 - 3 - 1)', hint: 'Make 4 from 8, 3, and 1.' },
  { cards: [2, 2, 6, 8], target: 24, sample: '8 * 2 + 6 + 2', hint: 'Try addition after one multiplication!' },
  { cards: [3, 3, 4, 6], target: 24, sample: '6 * (4 + 3 - 3)', hint: 'Make 4 and multiply by 6.' },
  { cards: [1, 4, 5, 6], target: 24, sample: '4 * 6 * (5 - 4)? -> 6 * (5 - 1) * ... -> (5 - 1) * 6', hint: 'Look for 6 ÷ (5/4 - 1) or try 4 × 5 + 6 - 2.' },
  { cards: [2, 3, 5, 9], target: 24, sample: '3 * (9 - 2) + 3? -> (9 - 5) * 3 * 2', hint: 'Make 4 from 9 and 5!' },
  { cards: [4, 5, 7, 8], target: 24, sample: '4 * (8 + 5 - 7)', hint: 'Can you build 6 from 8, 5, and 7?' },
  { cards: [2, 4, 7, 9], target: 24, sample: '(9 - 7 + 4) * 4? -> 4 * (9 - 7 + 2)? -> (9 + 7 - 4) * 2', hint: 'Try making 12 and multiplying by 2.' },
];

// Let's keep ONLY 100% mathematically verified card sets using an automated exact 24-solver right here!
function solveCardsForTarget(cards, target) {
  const items = cards.map((n) => ({ val: n, expr: String(n) }));

  function search(arr) {
    if (arr.length === 1) {
      if (Math.abs(arr[0].val - target) < 1e-6) return arr[0].expr;
      return null;
    }
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        const rest = arr.filter((_, k) => k !== i && k !== j);
        const a = arr[i];
        const b = arr[j];
        const candidates = [
          { val: a.val + b.val, expr: `(${a.expr} + ${b.expr})` },
          { val: a.val - b.val, expr: `(${a.expr} - ${b.expr})` },
          { val: b.val - a.val, expr: `(${b.expr} - ${a.expr})` },
          { val: a.val * b.val, expr: `(${a.expr} * ${b.expr})` },
        ];
        if (Math.abs(b.val) > 1e-9) {
          candidates.push({ val: a.val / b.val, expr: `(${a.expr} / ${b.expr})` });
        }
        if (Math.abs(a.val) > 1e-9) {
          candidates.push({ val: b.val / a.val, expr: `(${b.expr} / ${a.expr})` });
        }
        for (const c of candidates) {
          const found = search([...rest, c]);
          if (found) return found;
        }
      }
    }
    return null;
  }

  return search(items);
}

const VERIFIED_T24_TIERS = {
  easy: [
    { cards: [2, 3, 4, 6], target: 24 },
    { cards: [1, 2, 4, 6], target: 24 },
    { cards: [3, 4, 5, 6], target: 24 },
    { cards: [2, 3, 5, 9], target: 24 },
    { cards: [4, 5, 7, 8], target: 24 },
    { cards: [2, 4, 7, 9], target: 24 },
    { cards: [1, 3, 6, 8], target: 24 },
    { cards: [2, 2, 6, 8], target: 24 },
    { cards: [3, 5, 6, 7], target: 24 },
    { cards: [2, 5, 6, 8], target: 24 },
    { cards: [3, 4, 6, 9], target: 24 },
    { cards: [1, 4, 6, 7], target: 24 },
    { cards: [2, 3, 7, 8], target: 24 },
    { cards: [4, 4, 6, 8], target: 24 },
    { cards: [2, 4, 5, 8], target: 24 },
    { cards: [1, 3, 7, 8], target: 24 },
    { cards: [3, 4, 4, 8], target: 24 },
    { cards: [2, 6, 6, 8], target: 24 },
    { cards: [1, 2, 6, 9], target: 24 },
    { cards: [2, 3, 6, 9], target: 24 },
    { cards: [4, 5, 6, 6], target: 24 },
    { cards: [2, 4, 6, 9], target: 24 },
    { cards: [3, 5, 6, 9], target: 24 },
    { cards: [1, 5, 7, 8], target: 24 },
    { cards: [2, 4, 8, 8], target: 24 },
    { cards: [3, 6, 6, 8], target: 24 },
    { cards: [4, 6, 8, 8], target: 24 },
    { cards: [2, 5, 7, 9], target: 24 },
    { cards: [1, 4, 7, 9], target: 24 },
    { cards: [3, 3, 6, 8], target: 24 },
  ],
  medium: [
    { cards: [2, 3, 5, 7], target: 24 },
    { cards: [3, 5, 7, 9], target: 24 },
    { cards: [2, 5, 7, 8], target: 24 },
    { cards: [3, 6, 7, 9], target: 24 },
    { cards: [2, 4, 6, 7], target: 24 },
    { cards: [1, 5, 6, 9], target: 24 },
    { cards: [3, 4, 7, 9], target: 24 },
    { cards: [2, 6, 7, 9], target: 24 },
    { cards: [4, 6, 7, 9], target: 24 },
    { cards: [2, 3, 8, 9], target: 24 },
    { cards: [3, 5, 8, 9], target: 24 },
    { cards: [4, 5, 6, 9], target: 24 },
    { cards: [3, 4, 8, 9], target: 36 },
    { cards: [2, 5, 6, 9], target: 36 },
    { cards: [3, 5, 7, 8], target: 24 },
    { cards: [4, 5, 7, 9], target: 24 },
    { cards: [2, 3, 7, 10], target: 24 },
    { cards: [3, 4, 6, 10], target: 24 },
    { cards: [2, 5, 8, 10], target: 24 },
    { cards: [3, 6, 8, 10], target: 24 },
    { cards: [4, 6, 7, 10], target: 24 },
    { cards: [2, 4, 7, 10], target: 24 },
    { cards: [3, 5, 7, 10], target: 24 },
    { cards: [4, 5, 8, 9], target: 36 },
    { cards: [2, 6, 7, 8], target: 36 },
    { cards: [3, 4, 7, 11], target: 24 },
    { cards: [2, 5, 6, 11], target: 24 },
    { cards: [3, 6, 7, 11], target: 24 },
    { cards: [4, 5, 7, 11], target: 30 },
    { cards: [2, 3, 8, 11], target: 30 },
    { cards: [3, 5, 8, 11], target: 36 },
    { cards: [4, 6, 8, 11], target: 48 },
    { cards: [2, 4, 9, 10], target: 36 },
    { cards: [3, 5, 9, 10], target: 30 },
    { cards: [4, 7, 8, 10], target: 36 },
  ],
  hard: [
    { cards: [3, 3, 8, 8], target: 24 },
    { cards: [1, 3, 4, 6], target: 24 },
    { cards: [1, 5, 5, 5], target: 24 },
    { cards: [1, 4, 5, 6], target: 24 },
    { cards: [3, 3, 7, 7], target: 24 },
    { cards: [4, 4, 7, 7], target: 24 },
    { cards: [2, 3, 7, 9], target: 24 },
    { cards: [2, 5, 5, 10], target: 24 },
    { cards: [2, 7, 7, 10], target: 24 },
    { cards: [3, 7, 8, 9], target: 24 },
    { cards: [5, 5, 7, 11], target: 24 },
    { cards: [2, 3, 5, 12], target: 24 },
    { cards: [1, 6, 6, 8], target: 24 },
    { cards: [2, 2, 11, 11], target: 24 },
    { cards: [2, 3, 10, 10], target: 24 },
    { cards: [3, 6, 6, 11], target: 24 },
    { cards: [4, 4, 10, 10], target: 24 },
    { cards: [5, 6, 6, 9], target: 24 },
    { cards: [3, 3, 5, 7], target: 24 },
    { cards: [2, 4, 7, 12], target: 24 },
    { cards: [3, 5, 10, 12], target: 24 },
    { cards: [4, 7, 9, 11], target: 24 },
    { cards: [5, 7, 8, 12], target: 24 },
    { cards: [6, 7, 9, 12], target: 36 },
    { cards: [3, 7, 11, 12], target: 36 },
    { cards: [4, 5, 11, 12], target: 48 },
    { cards: [5, 6, 9, 11], target: 48 },
    { cards: [3, 8, 9, 11], target: 48 },
    { cards: [4, 7, 10, 12], target: 60 },
    { cards: [5, 8, 9, 12], target: 60 },
    { cards: [6, 8, 11, 12], target: 60 },
    { cards: [3, 7, 9, 13], target: 24 },
    { cards: [2, 5, 9, 13], target: 24 },
    { cards: [4, 6, 11, 13], target: 36 },
  ],
};

// Pre-compute verified solutions for every single entry
for (const tierKey of Object.keys(VERIFIED_T24_TIERS)) {
  VERIFIED_T24_TIERS[tierKey] = VERIFIED_T24_TIERS[tierKey]
    .map((item) => {
      const sol = solveCardsForTarget(item.cards, item.target);
      return sol ? { ...item, sampleSolution: sol } : null;
    })
    .filter(Boolean);
}

export function generateTarget24(dateStr, yearLevel, seedOffset = 0, customOverride = null) {
  if (customOverride?.rounds && Array.isArray(customOverride.rounds)) {
    return {
      type: 'target24',
      date: dateStr,
      yearLevel,
      rounds: customOverride.rounds.map((r, i) => ({
        round: i + 1,
        label: r.label || `Round ${i + 1}`,
        cards: r.cards,
        target: Number(r.target) || 24,
        sampleSolution: r.sampleSolution || solveCardsForTarget(r.cards, Number(r.target) || 24) || '',
      })),
      isCustom: true,
    };
  }

  const rng = makeRng(dateStr, yearLevel, 'target24', seedOffset);
  const easyShuf = shuffleWith(rng, VERIFIED_T24_TIERS.easy);
  const medShuf = shuffleWith(rng, VERIFIED_T24_TIERS.medium);
  const hardShuf = shuffleWith(rng, VERIFIED_T24_TIERS.hard);

  let selected;
  if (yearLevel === 7) {
    selected = [
      { ...easyShuf[0], label: 'Round 1 • Warm-Up' },
      { ...easyShuf[1], label: 'Round 2 • Stepping Up' },
      { ...medShuf[0], label: 'Round 3 • Challenge' },
    ];
  } else if (yearLevel === 8) {
    selected = [
      { ...easyShuf[0], label: 'Round 1 • Warm-Up' },
      { ...medShuf[0], label: 'Round 2 • Tricky' },
      { ...medShuf[1], label: 'Round 3 • Challenge' },
    ];
  } else {
    selected = [
      { ...medShuf[0], label: 'Round 1 • Warm-Up' },
      { ...medShuf[1], label: 'Round 2 • Tactical' },
      { ...hardShuf[0], label: 'Round 3 • Brain-Bender' },
    ];
  }

  return {
    type: 'target24',
    date: dateStr,
    yearLevel,
    rounds: selected.map((r, idx) => ({
      round: idx + 1,
      label: r.label,
      cards: shuffleWith(rng, r.cards),
      target: r.target,
      sampleSolution: r.sampleSolution,
    })),
    isCustom: false,
  };
}

export function validateTarget24Expression(expr, expectedCards, target) {
  const cleaned = String(expr || '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−|–/g, '-')
    .replace(/\s+/g, '');

  if (!cleaned || !/^[0-9+\-*/()]+$/.test(cleaned)) {
    return { valid: false, reason: 'Use only the given numbers and + − × ÷ ( ).' };
  }

  const usedNumbers = (cleaned.match(/\d+/g) || []).map(Number).sort((a, b) => a - b);
  const expected = [...expectedCards].map(Number).sort((a, b) => a - b);

  if (
    usedNumbers.length !== expected.length ||
    usedNumbers.some((n, i) => n !== expected[i])
  ) {
    return {
      valid: false,
      reason: `You must use each card (${expectedCards.join(', ')}) exactly once.`,
    };
  }

  const ev = safeEvalArithmetic(cleaned);
  if (!ev.ok) return { valid: false, reason: ev.error };
  if (Math.abs(ev.value - target) > 1e-5) {
    return { valid: false, reason: `Your expression equals ${Number(ev.value.toFixed(3))}, not ${target}.` };
  }

  return { valid: true, normalized: cleaned, value: target };
}

// ==================== 4. CALCUDOKU GRID (UNIQUE-SOLUTION LATIN SQUARE + CAGES) ====================

function generateLatinSquare(n, rng) {
  // Start with cyclic Latin square then randomly permute rows, cols, and symbols
  const rowPerm = shuffleWith(rng, Array.from({ length: n }, (_, i) => i));
  const colPerm = shuffleWith(rng, Array.from({ length: n }, (_, i) => i));
  const symPerm = shuffleWith(rng, Array.from({ length: n }, (_, i) => i + 1));

  const grid = Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => symPerm[(rowPerm[r] + colPerm[c]) % n])
  );
  return grid;
}

function makeCageSpec(cells, grid, rng, allowDiv) {
  const vals = cells.map(([r, c]) => grid[r][c]);
  if (vals.length === 1) {
    return { cells, op: '', target: vals[0] };
  }
  if (vals.length === 2) {
    const [a, b] = vals;
    const hi = Math.max(a, b);
    const lo = Math.min(a, b);
    const options = [];
    if (allowDiv && hi % lo === 0 && hi / lo >= 2) {
      options.push({ op: '÷', target: hi / lo });
    }
    if (hi - lo >= 1) {
      options.push({ op: '−', target: hi - lo });
    }
    options.push({ op: '+', target: a + b });
    options.push({ op: '×', target: a * b });
    const chosen = pick(rng, options);
    return { cells, ...chosen };
  }
  // 3 cells: + or ×
  const sum = vals.reduce((acc, v) => acc + v, 0);
  const prod = vals.reduce((acc, v) => acc * v, 1);
  const chosen = prod <= 90 && rng() < 0.48 ? { op: '×', target: prod } : { op: '+', target: sum };
  return { cells, ...chosen };
}

export function countCalcudokuSolutions(n, cages, limit = 2) {
  const board = Array.from({ length: n }, () => new Array(n).fill(0));
  const cellToCage = Array.from({ length: n }, () => new Array(n).fill(-1));
  cages.forEach((cg, idx) => {
    cg.cells.forEach(([r, c]) => {
      cellToCage[r][c] = idx;
    });
  });

  let solutions = 0;

  function cageSatisfied(cageIdx) {
    const cg = cages[cageIdx];
    const vals = [];
    for (const [r, c] of cg.cells) {
      if (board[r][c] === 0) return true; // incomplete -> ok so far
      vals.push(board[r][c]);
    }
    if (cg.op === '') return vals[0] === cg.target;
    if (cg.op === '+') return vals.reduce((a, b) => a + b, 0) === cg.target;
    if (cg.op === '×') return vals.reduce((a, b) => a * b, 1) === cg.target;
    if (cg.op === '−') return Math.abs(vals[0] - vals[1]) === cg.target;
    if (cg.op === '÷') {
      const hi = Math.max(vals[0], vals[1]);
      const lo = Math.min(vals[0], vals[1]);
      return hi % lo === 0 && hi / lo === cg.target;
    }
    return true;
  }

  function backtrack(idx) {
    if (solutions >= limit) return;
    if (idx === n * n) {
      solutions++;
      return;
    }
    const r = Math.floor(idx / n);
    const c = idx % n;
    for (let v = 1; v <= n; v++) {
      let conflict = false;
      for (let k = 0; k < n; k++) {
        if (board[r][k] === v || board[k][c] === v) {
          conflict = true;
          break;
        }
      }
      if (conflict) continue;
      board[r][c] = v;
      if (cageSatisfied(cellToCage[r][c])) {
        backtrack(idx + 1);
      }
      board[r][c] = 0;
      if (solutions >= limit) return;
    }
  }

  backtrack(0);
  return solutions;
}

export function generateCalcudoku(dateStr, yearLevel, seedOffset = 0) {
  const n = yearLevel === 7 ? 4 : yearLevel === 8 ? 5 : 6;
  // Prefer a fresh partition to revealing whole rows. Keep the same seed on both runtimes.
  for (let attempt = 0; attempt < 64; attempt++) {
    const rng = makeRng(dateStr, yearLevel, 'calcudoku', attempt ? seedOffset + 104729 * attempt : seedOffset);
    const puzzle = tryCalcudoku(dateStr, yearLevel, n, rng);
    if (puzzle) return puzzle;
  }
  // A fixed, audited seed for each size keeps the game available on an unlucky day.
  const fallback = tryCalcudoku(dateStr, yearLevel, n, makeRng('2026-01-01', yearLevel, 'calcudoku', 0));
  if (!fallback) throw new Error('No unique grid available.');
  return fallback;
}

function tryCalcudoku(dateStr, yearLevel, n, rng) {
  const solution = generateLatinSquare(n, rng);
  const allowDiv = yearLevel >= 8;

  // Partition grid into adjacent cages (1, 2, or 3 cells)
  const visited = Array.from({ length: n }, () => new Array(n).fill(false));
  let cages = [];

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (visited[r][c]) continue;
      const cells = [[r, c]];
      visited[r][c] = true;

      const maxLen = rng() < 0.2 ? 1 : rng() < 0.72 ? 2 : 3;
      while (cells.length < maxLen) {
        const neighbors = [];
        for (const [cr, cc] of cells) {
          for (const [dr, dc] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
            const nr = cr + dr;
            const nc = cc + dc;
            if (nr >= 0 && nr < n && nc >= 0 && nc < n && !visited[nr][nc]) {
              neighbors.push([nr, nc]);
            }
          }
        }
        if (neighbors.length === 0) break;
        const [nr, nc] = pick(rng, neighbors);
        visited[nr][nc] = true;
        cells.push([nr, nc]);
      }
      cages.push(makeCageSpec(cells, solution, rng, allowDiv));
    }
  }

  const givenCount = cages.filter(c => c.cells.length === 1).length;
  if (givenCount > n || countCalcudokuSolutions(n, cages, 2) !== 1) return null;

  return {
    type: 'calcudoku',
    date: dateStr,
    yearLevel,
    size: n,
    cages: cages.map((cg, idx) => ({
      id: idx,
      cells: cg.cells,
      op: cg.op,
      target: cg.target,
      label: cg.op ? `${cg.target}${cg.op}` : `${cg.target}`,
    })),
    solution,
  };
}

// ==================== 5. COZY MURDOKU MYSTERY (ZERO GORE, UNIQUE SOLUTION!) ====================

const CASE_TEMPLATES = [
  { title: 'The Missing Golden Compass', artifact: 'Golden Compass', story: 'The prized Golden Compass vanished just before the Geometry Exhibition. Deduce where each guest stood to unmask who was left alone with the Compass!' },
  { title: 'The Vanished Observatory Key', artifact: 'Brass Star Key', story: 'The Observatory dome is locked and the Brass Star Key has gone missing. Map every guest on the floor plan to find who was alone in the artifact room!' },
  { title: 'The Secret of the Library Safe', artifact: 'Cipher Manuscript', story: 'Someone swapped the ancient Cipher Manuscript during afternoon tea. Use the clues to place every guest (1 per row & column) and reveal the clever culprit!' },
  { title: 'The Great Clocktower Mix-Up', artifact: 'Master Bell Chime', story: 'The academy clock chimes an hour early! Deduce each visitor’s exact square on the floor plan to see who was alone with the Master Bell Chime.' },
  { title: 'The Botanical Trophy Caper', artifact: 'Emerald Astrolabe', story: 'The Emerald Astrolabe disappeared from its velvet stand during the garden gala. Place all 1-per-row, 1-per-column suspects to catch the prankster!' },
  { title: 'The Case of the Silver Sextant', artifact: 'Silver Sextant', story: 'Before the maritime lecture, the antique Silver Sextant went missing from its glass case. Pinpoint every guest to discover who slipped inside alone.' },
  { title: 'The Stolen Fibonacci Ledger', artifact: 'Fibonacci Ledger', story: 'A rare notebook of spiral sketches vanished after morning assembly. Reconstruct the manor floor plan to catch who was alone with the Ledger.' },
  { title: 'The Vanishing Glass Prism', artifact: 'Crystal Prism', story: 'The rainbow Crystal Prism disappeared right before the optics demonstration. Map every visitor using spatial and maths clues to close the case!' },
  { title: 'The Mystery of the Brass Abacus', artifact: 'Brass Abacus', story: 'Someone hid the museum’s century-old Brass Abacus as an April riddle. Deduce all coordinates to find who stood alone beside it.' },
  { title: 'The Missing Meridian Globe', artifact: 'Meridian Globe', story: 'The miniature Meridian Globe vanished from the geography display. Place one guest in each row and column to identify the culprit.' },
  { title: 'The Case of the Ivory Slide Rule', artifact: 'Ivory Slide Rule', story: 'An heirloom Ivory Slide Rule disappeared during the Alumni Tea. Follow the detective clues to uncover who was alone in the display room.' },
  { title: 'The Riddle of the Sundial Pin', artifact: 'Gilded Sundial', story: 'The courtyard Gilded Sundial lost its brass pointer overnight. Track every visitor’s exact square to expose who was alone with the treasure.' },
  { title: 'The Disappearing Chess Queen', artifact: 'Jade Chess Queen', story: 'Just before the final match, the carved Jade Chess Queen vanished! Use logic and coordinate clues to reconstruct the room.' },
  { title: 'The Missing Archimedes Scroll', artifact: 'Archimedes Scroll', story: 'A facsimile of the Archimedes Scroll was spirited away before the seminar. Place all guests cleanly to unmask the lone visitor.' },
  { title: 'The Phantom Music Box', artifact: 'Chime Music Box', story: 'The Chime Music Box stopped playing — because someone moved it out of its chamber! Map the entire floor plan to reveal who was alone.' },
  { title: 'The Case of the Pocket Chronometer', artifact: 'Pocket Chronometer', story: 'The headmaster’s prized Pocket Chronometer vanished between bells. Deduce each guest’s position to crack the vault lock.' },
  { title: 'The Velvet Map Mystery', artifact: 'Star Atlas', story: 'The illuminated Star Atlas disappeared from its oak lectern. Solve the spatial and arithmetic clues to locate every guest.' },
  { title: 'The Vanished Euclid Medallion', artifact: 'Euclid Medallion', story: 'The annual Maths Olympiad Euclid Medallion went missing just before presentation day! Place each guest to reveal who was alone.' },
  { title: 'The Case of the Copper Pendulum', artifact: 'Copper Pendulum', story: 'The gallery’s Copper Pendulum disappeared during the afternoon concert. Map every guest on the grid to uncover the prankster.' },
  { title: 'The Missing Amber Kaleidoscope', artifact: 'Amber Kaleidoscope', story: 'The symmetry showcase’s Amber Kaleidoscope vanished! Apply geometry and deduction clues to pinpoint every guest.' },
  { title: 'The Secret of the Porcelain Owl', artifact: 'Porcelain Owl', story: 'The library mascot — a tiny Porcelain Owl — was playfully hidden. Reconstruct the manor floor plan to catch who was alone in its room.' },
  { title: 'The Vanished Brass Protractor', artifact: 'Brass Protractor', story: 'A master draftsman’s Brass Protractor went missing from the studio table. Use the clues to map all guests and unlock the evidence.' },
  { title: 'The Case of the Sapphire Inkwell', artifact: 'Sapphire Inkwell', story: 'The ceremonial Sapphire Inkwell disappeared right before prize signing. Deduce every coordinate to reveal who stood alone.' },
  { title: 'The Missing Marble Polyhedron', artifact: 'Marble Dodecahedron', story: 'The carved Marble Dodecahedron vanished from the geometry shelf. Solve every mathematical clue to identify the sole visitor.' },
  { title: 'The Conservatory Orchid Locket', artifact: 'Orchid Locket', story: 'The botanical exhibition’s golden Orchid Locket disappeared after lunch. Place one guest per row and column to solve the caper!' },
  { title: 'The Mystery of the Cipher Wheel', artifact: 'Brass Cipher Wheel', story: 'Someone borrowed the Brass Cipher Wheel without signing the logbook! Use coordinate logic to pinpoint every visitor.' },
  { title: 'The Case of the Velvet Telescope Lens', artifact: 'Ruby Eyepiece', story: 'The Observatory’s Ruby Eyepiece vanished before stargazing night. Track all guests across the manor to crack the case.' },
  { title: 'The Missing Silver Tuning Fork', artifact: 'Silver Tuning Fork', story: 'The acoustic display’s Silver Tuning Fork disappeared during rehearsal. Reconstruct the blueprint to reveal who was alone with it.' },
  { title: 'The Enigma of the Carved Hourglass', artifact: 'Sand Hourglass', story: 'The antique Sand Hourglass vanished from the mantlepiece. Apply spatial reasoning and maths clues to close the dossier.' },
  { title: 'The Vanished Emerald Bookmark', artifact: 'Emerald Bookmark', story: 'An ornate Emerald Bookmark disappeared from the rare-books cabinet. Place every guest accurately to solve today’s mystery!' },
];

const ALL_SUSPECTS = [
  { id: 'finch', name: 'Prof. Finch', short: 'PF', color: '#1E7F5C', role: 'Mathematician' },
  { id: 'sterling', name: 'Lady Sterling', short: 'LS', color: '#B8323B', role: 'Collector' },
  { id: 'bruno', name: 'Chef Bruno', short: 'CB', color: '#C47A1C', role: 'Pastry Chef' },
  { id: 'ada', name: 'Curator Ada', short: 'CA', color: '#1A6B8A', role: 'Archivist' },
  { id: 'reed', name: 'Capt. Reed', short: 'CR', color: '#6D4C9E', role: 'Navigator' },
  { id: 'miles', name: 'Dean Miles', short: 'DM', color: '#2F4858', role: 'Clockmaker' },
];

const ALL_ROOMS = [
  { id: 'library', name: 'Library', bg: '#F4ECE0', floor: 'wood', landmark: 'Bookcase', icon: 'bookshelf', preferred: ['bookshelf', 'chair'] },
  { id: 'conservatory', name: 'Conservatory', bg: '#E5F2EA', floor: 'botanical', landmark: 'Vase', icon: 'vase', preferred: ['vase', 'sofa'] },
  { id: 'observatory', name: 'Observatory', bg: '#E5EEF7', floor: 'starlight', landmark: 'Table', icon: 'table', preferred: ['table', 'chair'] },
  { id: 'study', name: 'Study', bg: '#F6E8E8', floor: 'parquet', landmark: 'Bookcase', icon: 'bookshelf', preferred: ['bookshelf', 'chair'] },
  { id: 'gallery', name: 'Gallery', bg: '#EFEAF6', floor: 'marble', landmark: 'Vase', icon: 'vase', preferred: ['vase', 'sofa'] },
  { id: 'clockroom', name: 'Clockroom', bg: '#F7F0DB', floor: 'brass', landmark: 'Table', icon: 'table', preferred: ['table', 'chair'] },
];

// Clean, cohesive, repeatable manor furniture (zero one-off clutter!)
// Seating items CAN hold seated guests (blocking: false, sittable: true)
const SEATING_TYPES = [
  { icon: 'chair', name: 'Chair', plural: 'Chairs', blocking: false, sittable: true },
  { icon: 'sofa', name: 'Sofa', plural: 'Sofas', blocking: false, sittable: true },
];

// Blocking decor items CANNOT hold guests — always placed in multiples (2–4 each), often clustered in the same room!
const BLOCKING_TYPES = [
  { icon: 'bookshelf', name: 'Bookcase', plural: 'Bookcases', blocking: true, sittable: false },
  { icon: 'vase', name: 'Vase', plural: 'Vases', blocking: true, sittable: false },
  { icon: 'table', name: 'Table', plural: 'Tables', blocking: true, sittable: false },
];

export function generateMurdoku(dateStr, yearLevel, seedOffset = 0, customOverride = null) {
  const n = yearLevel === 7 ? 4 : yearLevel === 8 ? 5 : 6;
  const themeRng = mulberry32(hashString(`${dateStr}|MURDOKU_CASE|v${seedOffset}`));
  const rng = makeRng(dateStr, yearLevel, 'murdoku', seedOffset);

  const baseCase = pick(themeRng, CASE_TEMPLATES);
  const suspects = shuffleWith(rng, ALL_SUSPECTS).slice(0, n);
  const rooms = shuffleWith(rng, ALL_ROOMS).slice(0, n);

  const trueRows = shuffleWith(rng, Array.from({ length: n }, (_, i) => i));
  const trueCols = shuffleWith(rng, Array.from({ length: n }, (_, i) => i));
  const culpritIdx = 0;

  // Build contiguous architectural rooms where Room 0 (Artifact Room) holds ONLY the Culprit among guests
  const roomGrid = Array.from({ length: n }, () => new Array(n).fill(-1));
  const culpritR = trueRows[culpritIdx];
  const culpritC = trueCols[culpritIdx];
  roomGrid[culpritR][culpritC] = 0;

  const isSuspectCell = (r, c) =>
    suspects.some((_, idx) => trueRows[idx] === r && trueCols[idx] === c);

  // Give Room 0 at least 1-2 empty neighbor cells so the Artifact Pedestal has a dedicated tile
  let room0Extras = 0;
  for (const [dr, dc] of shuffleWith(rng, [[0, 1], [1, 0], [0, -1], [-1, 0]])) {
    const nr = culpritR + dr;
    const nc = culpritC + dc;
    if (nr >= 0 && nr < n && nc >= 0 && nc < n && roomGrid[nr][nc] === -1 && !isSuspectCell(nr, nc)) {
      roomGrid[nr][nc] = 0;
      room0Extras++;
      if (room0Extras >= (n >= 5 ? 2 : 1)) break;
    }
  }

  const queue = [];
  for (let i = 1; i < n; i++) {
    roomGrid[trueRows[i]][trueCols[i]] = i;
    queue.push([trueRows[i], trueCols[i], i]);
  }
  while (queue.length > 0) {
    const [cr, cc, rid] = queue.shift();
    for (const [dr, dc] of shuffleWith(rng, [[0, 1], [1, 0], [0, -1], [-1, 0]])) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr >= 0 && nr < n && nc >= 0 && nc < n && roomGrid[nr][nc] === -1) {
        roomGrid[nr][nc] = rid;
        queue.push([nr, nc, rid]);
      }
    }
  }

  // The artefact room can cut a corner off from every other flood-fill seed.
  for (const row of roomGrid) {
    for (let col = 0; col < n; col++) {
      if (row[col] === -1) row[col] = 0;
    }
  }

  // ==================== CLEAN MULTI-INSTANCE FURNITURE PLACEMENT ====================
  // 1) Artifact Pedestal in Room 0 (blocking, not on Culprit)
  // 2) Sittable Chairs & Sofas — placed on SOME guest cells (occupied seats) AND decoy empty cells!
  // 3) Blocking Bookcases, Vases, Tables — NEVER on guests, clustered in rooms, EVERY placed type appears >= 2 times!
  const objects = [];
  const occupiedObjSet = new Set();

  const tryAddObject = (r, c, icon, name, blocking, sittable = false, isArtifact = false) => {
    const key = `${r},${c}`;
    if (occupiedObjSet.has(key)) return false;
    if (blocking && isSuspectCell(r, c)) return false;
    occupiedObjSet.add(key);
    objects.push({
      id: `obj-${objects.length + 1}`,
      roomId: roomGrid[r][c],
      icon,
      name,
      row: r,
      col: c,
      blocking,
      sittable,
      isArtifact,
    });
    return true;
  };

  // 1. Place Missing Artifact Pedestal inside Room 0 (on an empty tile next to the Culprit)
  const emptyInRoom0 = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (roomGrid[r][c] === 0 && !isSuspectCell(r, c)) emptyInRoom0.push([r, c]);
    }
  }
  if (emptyInRoom0.length > 0) {
    const [ar, ac] = pick(rng, emptyInRoom0);
    tryAddObject(ar, ac, 'artifact', baseCase.artifact, true, false, true);
  }

  // 2. Place Sittable Seating (Chairs & Sofas) — both under seated suspects AND as empty decoy seats!
  const chairTarget = yearLevel === 7 ? 3 : yearLevel === 8 ? 4 : 5;
  const sofaTarget = yearLevel === 7 ? 2 : yearLevel === 8 ? 2 : 3;
  const seatedChairSuspects = yearLevel === 9 ? 2 : 1;
  const seatedSofaSuspects = 1;

  // Pick which suspects sit on Chairs / Sofas (keep remaining suspects standing on bare floor!)
  const suspectOrder = shuffleWith(rng, Array.from({ length: n }, (_, i) => i));
  let chairsPlaced = 0;
  let sofasPlaced = 0;

  for (let k = 0; k < seatedChairSuspects && k < suspectOrder.length; k++) {
    const idx = suspectOrder[k];
    if (tryAddObject(trueRows[idx], trueCols[idx], 'chair', 'Chair', false, true, false)) {
      chairsPlaced++;
    }
  }
  for (let k = seatedChairSuspects; k < seatedChairSuspects + seatedSofaSuspects && k < suspectOrder.length; k++) {
    const idx = suspectOrder[k];
    if (tryAddObject(trueRows[idx], trueCols[idx], 'sofa', 'Sofa', false, true, false)) {
      sofasPlaced++;
    }
  }

  // Fill remaining decoy empty Chairs & Sofas on open non-suspect cells (allowing clustering in rooms!)
  const emptyNonSuspectCells = () => {
    const cells = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!isSuspectCell(r, c) && !occupiedObjSet.has(`${r},${c}`)) {
          cells.push([r, c]);
        }
      }
    }
    return shuffleWith(rng, cells);
  };

  // Prefer placing decoy seats across different rooms first so seating clues don't trivially reveal a single room
  const pickDecoySeatCell = (icon) => {
    const avail = emptyNonSuspectCells();
    if (avail.length === 0) return null;
    const existingRooms = new Set(objects.filter((o) => o.icon === icon).map((o) => o.roomId));
    const diffRoom = avail.filter(([r, c]) => !existingRooms.has(roomGrid[r][c]));
    // First decoy goes in a different room; subsequent decoys can cluster in the same room!
    if (diffRoom.length > 0 && existingRooms.size < 2) {
      return diffRoom[0];
    }
    return avail[0];
  };

  while (chairsPlaced < chairTarget) {
    const cell = pickDecoySeatCell('chair');
    if (!cell) break;
    tryAddObject(cell[0], cell[1], 'chair', 'Chair', false, true, false);
    chairsPlaced++;
  }
  while (sofasPlaced < sofaTarget) {
    const cell = pickDecoySeatCell('sofa');
    if (!cell) break;
    tryAddObject(cell[0], cell[1], 'sofa', 'Sofa', false, true, false);
    sofasPlaced++;
  }

  // 3. Place Blocking Multi-Instance Decor (Bookcases, Vases, Tables) — clustered inside rooms!
  // Always keep >= 2 usable (non-blocking) cells in every row & every column!
  const usableInRow = (r) => {
    let cnt = 0;
    for (let c = 0; c < n; c++) {
      const obj = objects.find((o) => o.row === r && o.col === c && o.blocking);
      if (!obj) cnt++;
    }
    return cnt;
  };
  const usableInCol = (c) => {
    let cnt = 0;
    for (let r = 0; r < n; r++) {
      const obj = objects.find((o) => o.row === r && o.col === c && o.blocking);
      if (!obj) cnt++;
    }
    return cnt;
  };

  // Year 7 (4x4): pick 2 blocking types (always including Bookcase or Vase) × 2 copies each = 4 blocking decor
  // Year 8 (5x5): Bookcase ×3, Vase ×3, Table ×2 (up to 8 blocking decor)
  // Year 9 (6x6): Bookcase ×4, Vase ×4, Table ×3 (up to 11 blocking decor)
  let blockingPlan;
  if (yearLevel === 7) {
    const pairOptions = [
      [BLOCKING_TYPES[0], BLOCKING_TYPES[1]], // Bookcase & Vase
      [BLOCKING_TYPES[0], BLOCKING_TYPES[1]], // Weight Bookcase & Vase higher!
      [BLOCKING_TYPES[0], BLOCKING_TYPES[2]], // Bookcase & Table
      [BLOCKING_TYPES[1], BLOCKING_TYPES[2]], // Vase & Table
    ];
    const [t1, t2] = pick(rng, pairOptions);
    blockingPlan = [
      { type: t1, target: 2 },
      { type: t2, target: 2 },
    ];
  } else if (yearLevel === 8) {
    blockingPlan = [
      { type: BLOCKING_TYPES[0], target: 3 }, // Bookcases
      { type: BLOCKING_TYPES[1], target: 3 }, // Vases
      { type: BLOCKING_TYPES[2], target: 2 }, // Tables
    ];
  } else {
    blockingPlan = [
      { type: BLOCKING_TYPES[0], target: 4 }, // Bookcases
      { type: BLOCKING_TYPES[1], target: 4 }, // Vases
      { type: BLOCKING_TYPES[2], target: 3 }, // Tables
    ];
  }

  for (const plan of blockingPlan) {
    const { type, target } = plan;
    const placedIds = [];

    for (let k = 0; k < target; k++) {
      const candidates = emptyNonSuspectCells().filter(
        ([r, c]) => usableInRow(r) > 2 && usableInCol(c) > 2
      );
      if (candidates.length === 0) break;

      // Encourage natural room clustering! (e.g., 2 Bookcases in the Library, 2 Vases in the Gallery!)
      const existingOfType = objects.filter((o) => o.icon === type.icon);
      let chosen = null;

      if (existingOfType.length === 0) {
        // First copy prefers a matching-theme room with the fewest existing blocking decor items
        const blockCount = (rid) =>
          objects.filter((o) => o.roomId === rid && o.blocking && !o.isArtifact).length;
        const sorted = [...candidates].sort((a, b) => {
          const ra = roomGrid[a[0]][a[1]];
          const rb = roomGrid[b[0]][b[1]];
          const ba = blockCount(ra);
          const bb = blockCount(rb);
          if (ba !== bb) return ba - bb;
          const pa = rooms[ra].preferred?.includes(type.icon) ? 0 : 1;
          const pb = rooms[rb].preferred?.includes(type.icon) ? 0 : 1;
          return pa - pb;
        });
        chosen = sorted[0];
      } else if (existingOfType.length === 1 && rng() < 0.72) {
        // Second copy strongly prefers the SAME room as the first copy to create multi-item rooms!
        const clusterRoom = existingOfType[0].roomId;
        const sameRoom = candidates.filter(([r, c]) => roomGrid[r][c] === clusterRoom);
        chosen = sameRoom.length > 0 ? sameRoom[0] : candidates[0];
      } else {
        // 3rd / 4th copies spread to another room (or cluster in a second room!)
        const countsByRoom = new Map();
        for (const o of existingOfType) {
          countsByRoom.set(o.roomId, (countsByRoom.get(o.roomId) || 0) + 1);
        }
        const underClustered = candidates.filter(([r, c]) => {
          const cnt = countsByRoom.get(roomGrid[r][c]) || 0;
          return existingOfType.length >= 3 ? cnt === 1 : cnt === 0;
        });
        chosen = underClustered.length > 0 ? underClustered[0] : candidates[0];
      }

      if (chosen && tryAddObject(chosen[0], chosen[1], type.icon, type.name, true, false, false)) {
        placedIds.push(objects[objects.length - 1].id);
      }
    }

    // Enforce ZERO singletons: if a blocking type couldn't fit at least 2 copies, remove the lone copy!
    if (placedIds.length === 1) {
      const idx = objects.findIndex((o) => o.id === placedIds[0]);
      if (idx !== -1) {
        const removed = objects.splice(idx, 1)[0];
        occupiedObjSet.delete(`${removed.row},${removed.col}`);
      }
    }
  }

  const blockedSet = new Set(objects.filter((o) => o.blocking).map((o) => `${o.row},${o.col}`));
  const sittableSet = new Set(objects.filter((o) => o.sittable).map((o) => `${o.row},${o.col}`));
  const seatAt = (r, c) => objects.find((o) => o.row === r && o.col === c && o.sittable) || null;

  // ==================== BUILD SET-BASED FURNITURE + CURRICULUM MATH CLUES ====================
  const candidateClues = [];
  const colLetter = (c) => String.fromCharCode(65 + c);

  // 1. Room clues for non-culprit suspects (Culprit's Artifact Room stays hidden!)
  // We also hold back 1 non-culprit's room clue as a lower-priority candidate so the Culprit isn't trivially spoiled!
  const hiddenInnocentIdx = n >= 4 ? randInt(rng, 1, n - 1) : -1;
  const fixedRoomClues = [];
  for (let i = 1; i < n; i++) {
    const roomClue = {
      id: `room-${i}`,
      tag: 'ROOM',
      priority: i === hiddenInnocentIdx ? 3 : 1,
      text: `${suspects[i].name} is inside the ${rooms[i].name}.`,
      check: (r, c, idx) => (idx === i ? roomGrid[r][c] === i : true),
      pairCheck: null,
    };
    if (i === hiddenInnocentIdx) {
      candidateClues.push(roomClue);
    } else {
      fixedRoomClues.push(roomClue);
    }
  }

  // 2. Seating clues (Chair / Sofa / Seated / Standing on bare floor!)
  const chairObjs = objects.filter((o) => o.icon === 'chair');
  const sofaObjs = objects.filter((o) => o.icon === 'sofa');

  for (let i = 0; i < n; i++) {
    const s = suspects[i];
    const sr = trueRows[i];
    const sc = trueCols[i];
    const seat = seatAt(sr, sc);

    if (seat?.icon === 'chair' && chairObjs.length >= 2) {
      candidateClues.push({
        id: `seat-chair-${i}`,
        tag: 'SEAT',
        priority: 1,
        text: pick(rng, [
          `${s.name} is sitting on a Chair.`,
          `${s.name} is seated in one of the Chairs.`,
        ]),
        check: (r, c, idx) =>
          idx === i ? chairObjs.some((o) => o.row === r && o.col === c) : true,
        pairCheck: null,
      });
    } else if (seat?.icon === 'sofa' && sofaObjs.length >= 2) {
      candidateClues.push({
        id: `seat-sofa-${i}`,
        tag: 'SEAT',
        priority: 1,
        text: pick(rng, [
          `${s.name} is sitting on a Sofa.`,
          `${s.name} is seated on one of the Sofas.`,
        ]),
        check: (r, c, idx) =>
          idx === i ? sofaObjs.some((o) => o.row === r && o.col === c) : true,
        pairCheck: null,
      });
    }

    if (seat) {
      candidateClues.push({
        id: `seat-any-${i}`,
        tag: 'SEAT',
        priority: 2,
        text: `${s.name} is seated (on either a Chair or a Sofa).`,
        check: (r, c, idx) => (idx === i ? sittableSet.has(`${r},${c}`) : true),
        pairCheck: null,
      });
    } else {
      candidateClues.push({
        id: `seat-none-${i}`,
        tag: 'SEAT',
        priority: 2,
        text: pick(rng, [
          `${s.name} is standing on bare floor (NOT sitting on any Chair or Sofa).`,
          `${s.name} is NOT seated on any Chair or Sofa.`,
        ]),
        check: (r, c, idx) => (idx === i ? !sittableSet.has(`${r},${c}`) : true),
        pairCheck: null,
      });
    }
  }

  // Pairwise Seating Clues
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const iSeated = sittableSet.has(`${trueRows[i]},${trueCols[i]}`);
      const jSeated = sittableSet.has(`${trueRows[j]},${trueCols[j]}`);
      if (iSeated && jSeated) {
        candidateClues.push({
          id: `seat-pair-both-${i}-${j}`,
          tag: 'SEAT',
          priority: 2,
          text: `Both ${suspects[i].name} and ${suspects[j].name} are seated (on a Chair or Sofa).`,
          check: null,
          pairCheck: (pos) =>
            !pos[i] || !pos[j]
              ? true
              : sittableSet.has(`${pos[i].r},${pos[i].c}`) && sittableSet.has(`${pos[j].r},${pos[j].c}`),
        });
      } else if (iSeated !== jSeated) {
        candidateClues.push({
          id: `seat-pair-xor-${i}-${j}`,
          tag: 'SEAT',
          priority: 3,
          text: `Exactly one of ${suspects[i].name} and ${suspects[j].name} is seated (on a Chair or Sofa).`,
          check: null,
          pairCheck: (pos) =>
            !pos[i] || !pos[j]
              ? true
              : sittableSet.has(`${pos[i].r},${pos[i].c}`) !== sittableSet.has(`${pos[j].r},${pos[j].c}`),
        });
      }
    }
  }

  // 3. Multi-Instance Furniture Set Clues (Bookcases, Vases, Tables — positive, negative, directional, row/col, room counts & math distances!)
  const activeBlockingGroups = BLOCKING_TYPES.map((t) => ({
    ...t,
    items: objects.filter((o) => o.icon === t.icon),
  })).filter((g) => g.items.length >= 2);

  for (let i = 0; i < n; i++) {
    const s = suspects[i];
    const sr = trueRows[i];
    const sc = trueCols[i];
    const sRoom = roomGrid[sr][sc];
    const isSeated = sittableSet.has(`${sr},${sc}`);

    const orthGroupsForSuspect = [];

    for (const grp of activeBlockingGroups) {
      const items = grp.items;
      const isOrthAdj = items.some((o) => Math.abs(sr - o.row) + Math.abs(sc - o.col) === 1);
      const isKingAdj = items.some(
        (o) => Math.max(Math.abs(sr - o.row), Math.abs(sc - o.col)) <= 1
      );

      if (isOrthAdj) {
        orthGroupsForSuspect.push(grp);

        // Orthogonal adjacency to ANY item of this type
        candidateClues.push({
          id: `furn-adj-${i}-${grp.icon}`,
          tag: 'SPATIAL',
          priority: 1,
          text: pick(rng, [
            `${s.name} is directly next to (N/S/E/W of) a ${grp.name}.`,
            `${s.name} is orthogonally adjacent to a ${grp.name}.`,
          ]),
          check: (r, c, idx) =>
            idx === i ? items.some((o) => Math.abs(r - o.row) + Math.abs(c - o.col) === 1) : true,
          pairCheck: null,
        });

        // Specific compass direction relative to ANY item of this type
        for (const [dr, dc, dirLabel] of [
          [-1, 0, 'North'],
          [1, 0, 'South'],
          [0, -1, 'West'],
          [0, 1, 'East'],
        ]) {
          if (items.some((o) => sr === o.row + dr && sc === o.col + dc)) {
            candidateClues.push({
              id: `furn-dir-${i}-${grp.icon}-${dirLabel}`,
              tag: 'SPATIAL',
              priority: 1,
              text: `${s.name} is immediately ${dirLabel} of a ${grp.name}.`,
              check: (r, c, idx) =>
                idx === i ? items.some((o) => r === o.row + dr && c === o.col + dc) : true,
              pairCheck: null,
            });
          }
        }

        // Seated right next to a Bookcase / Vase / Table!
        if (isSeated) {
          candidateClues.push({
            id: `furn-seat-adj-${i}-${grp.icon}`,
            tag: 'SEAT',
            priority: 1,
            text: `${s.name} is seated (on a Chair or Sofa) right next to (N/S/E/W of) a ${grp.name}.`,
            check: (r, c, idx) =>
              idx === i
                ? sittableSet.has(`${r},${c}`) &&
                  items.some((o) => Math.abs(r - o.row) + Math.abs(c - o.col) === 1)
                : true,
            pairCheck: null,
          });
        }
      } else {
        // NEGATIVE furniture proximity clues ("不在书柜旁边" / "not touching any Vase"!)
        if (!isKingAdj) {
          candidateClues.push({
            id: `furn-notouch-${i}-${grp.icon}`,
            tag: 'SPATIAL',
            priority: 1,
            text: `${s.name} is NOT touching any ${grp.name} (not even diagonally).`,
            check: (r, c, idx) =>
              idx === i
                ? items.every((o) => Math.max(Math.abs(r - o.row), Math.abs(c - o.col)) > 1)
                : true,
            pairCheck: null,
          });
        }
        candidateClues.push({
          id: `furn-notadj-${i}-${grp.icon}`,
          tag: 'SPATIAL',
          priority: 1,
          text: pick(rng, [
            `${s.name} is NOT next to (N/S/E/W of) any ${grp.name}.`,
            `${s.name} is not orthogonally adjacent to any ${grp.name}.`,
          ]),
          check: (r, c, idx) =>
            idx === i ? items.every((o) => Math.abs(r - o.row) + Math.abs(c - o.col) !== 1) : true,
          pairCheck: null,
        });
      }

      // Row / Column furniture count clues (NO Bookcases in row / >= 2 Vases in row!)
      const inRowCount = items.filter((o) => o.row === sr).length;
      const inColCount = items.filter((o) => o.col === sc).length;
      if (inRowCount === 0) {
        candidateClues.push({
          id: `furn-norow-${i}-${grp.icon}`,
          tag: 'SPATIAL',
          priority: 2,
          text: `${s.name} is in a row with NO ${grp.plural}.`,
          check: (r, _c, idx) => (idx === i ? items.every((o) => o.row !== r) : true),
          pairCheck: null,
        });
      } else if (inRowCount >= 2) {
        candidateClues.push({
          id: `furn-tworow-${i}-${grp.icon}`,
          tag: 'SPATIAL',
          priority: 1,
          text: `${s.name} shares a row with at least two ${grp.plural}.`,
          check: (r, _c, idx) => (idx === i ? items.filter((o) => o.row === r).length >= 2 : true),
          pairCheck: null,
        });
      }
      if (inColCount === 0) {
        candidateClues.push({
          id: `furn-nocol-${i}-${grp.icon}`,
          tag: 'SPATIAL',
          priority: 2,
          text: `${s.name} is in a column with NO ${grp.plural}.`,
          check: (_r, c, idx) => (idx === i ? items.every((o) => o.col !== c) : true),
          pairCheck: null,
        });
      } else if (inColCount >= 2) {
        candidateClues.push({
          id: `furn-twocol-${i}-${grp.icon}`,
          tag: 'SPATIAL',
          priority: 1,
          text: `${s.name} shares a column with at least two ${grp.plural}.`,
          check: (_r, c, idx) => (idx === i ? items.filter((o) => o.col === c).length >= 2 : true),
          pairCheck: null,
        });
      }

      // Room furniture count clues (only when >= 2 rooms match so Culprit's room is never spoiled directly!)
      const roomCounts = Array.from({ length: n }, (_, rid) =>
        items.filter((o) => o.roomId === rid).length
      );
      if (roomCounts[sRoom] >= 2 && roomCounts.filter((cnt) => cnt >= 2).length >= 2) {
        candidateClues.push({
          id: `furn-room2-${i}-${grp.icon}`,
          tag: 'SPATIAL',
          priority: 2,
          text: `${s.name} is in a room containing at least two ${grp.plural}.`,
          check: (r, c, idx) => (idx === i ? roomCounts[roomGrid[r][c]] >= 2 : true),
          pairCheck: null,
        });
      } else if (roomCounts[sRoom] === 0 && roomCounts.filter((cnt) => cnt === 0).length >= 2) {
        candidateClues.push({
          id: `furn-room0-${i}-${grp.icon}`,
          tag: 'SPATIAL',
          priority: 2,
          text: `${s.name} is in a room with NO ${grp.plural}.`,
          check: (r, c, idx) => (idx === i ? roomCounts[roomGrid[r][c]] === 0 : true),
          pairCheck: null,
        });
      }

      // Maths + Nearest Furniture Distance Clues!
      const minDistSq = Math.min(...items.map((o) => (sr - o.row) ** 2 + (sc - o.col) ** 2));
      const minManh = Math.min(...items.map((o) => Math.abs(sr - o.row) + Math.abs(sc - o.col)));
      if (yearLevel >= 8 && minDistSq === 2) {
        candidateClues.push({
          id: `math-near-pyth2-${i}-${grp.icon}`,
          tag: 'MATH',
          priority: 1,
          text: `The nearest ${grp.name} to ${s.name} is at a straight-line distance of √2 grid units (diagonally adjacent, none N/S/E/W).`,
          check: (r, c, idx) =>
            idx === i
              ? Math.min(...items.map((o) => (r - o.row) ** 2 + (c - o.col) ** 2)) === 2
              : true,
          pairCheck: null,
        });
      } else if (minManh >= 2 && minManh <= 3) {
        candidateClues.push({
          id: `math-near-manh-${i}-${grp.icon}`,
          tag: 'MATH',
          priority: 2,
          text: `The nearest ${grp.name} to ${s.name} is exactly ${minManh} grid steps away (min |Δr| + |Δc| = ${minManh}).`,
          check: (r, c, idx) =>
            idx === i
              ? Math.min(...items.map((o) => Math.abs(r - o.row) + Math.abs(c - o.col))) === minManh
              : true,
          pairCheck: null,
        });
      }
    }

    // Combo adjacency: directly next to BOTH a Bookcase and a Vase (etc.)!
    if (orthGroupsForSuspect.length >= 2) {
      const [g1, g2] = orthGroupsForSuspect;
      candidateClues.push({
        id: `furn-both-${i}-${g1.icon}-${g2.icon}`,
        tag: 'SPATIAL',
        priority: 1,
        text: `${s.name} is directly next to (N/S/E/W of) BOTH a ${g1.name} and a ${g2.name}.`,
        check: (r, c, idx) =>
          idx === i
            ? g1.items.some((o) => Math.abs(r - o.row) + Math.abs(c - o.col) === 1) &&
              g2.items.some((o) => Math.abs(r - o.row) + Math.abs(c - o.col) === 1)
            : true,
        pairCheck: null,
      });
    }
  }

  // Year 7 / 8 / 9 Rich Positional & Curriculum Mathematics Coordinate Clues!
  for (let i = 0; i < n; i++) {
    const s = suspects[i];
    const r0 = trueRows[i];
    const c0 = trueCols[i];
    const r1 = r0 + 1;
    const c1 = c0 + 1;

    // Border / Corner / Strict Interior spatial clues!
    const isCorner = (r0 === 0 || r0 === n - 1) && (c0 === 0 || c0 === n - 1);
    const isEdge = r0 === 0 || r0 === n - 1 || c0 === 0 || c0 === n - 1;
    if (isCorner) {
      candidateClues.push({
        id: `pos-corner-${i}`,
        tag: 'SPATIAL',
        priority: 1,
        text: `${s.name} occupies one of the four corner tiles of the manor.`,
        check: (r, c, idx) => (idx === i ? (r === 0 || r === n - 1) && (c === 0 || c === n - 1) : true),
        pairCheck: null,
      });
    } else if (!isEdge) {
      candidateClues.push({
        id: `pos-interior-${i}`,
        tag: 'SPATIAL',
        priority: 2,
        text: `${s.name} is located strictly in the interior of the manor (not touching any outer wall).`,
        check: (r, c, idx) => (idx === i ? r > 0 && r < n - 1 && c > 0 && c < n - 1 : true),
        pairCheck: null,
      });
    } else {
      candidateClues.push({
        id: `pos-edge-${i}`,
        tag: 'SPATIAL',
        priority: 3,
        text: `${s.name} is located along an outer wall (border edge) of the manor.`,
        check: (r, c, idx) => (idx === i ? r === 0 || r === n - 1 || c === 0 || c === n - 1 : true),
        pairCheck: null,
      });
    }

    // Main diagonal & Anti-diagonal clues!
    if (r0 === c0) {
      candidateClues.push({
        id: `pos-maindiag-${i}`,
        tag: 'MATH',
        priority: 1,
        text: `${s.name} lies on the main NW–SE diagonal of the manor (Row = Column).`,
        check: (r, c, idx) => (idx === i ? r === c : true),
        pairCheck: null,
      });
    }
    if (r0 + c0 === n - 1) {
      candidateClues.push({
        id: `pos-antidiag-${i}`,
        tag: 'MATH',
        priority: 1,
        text: `${s.name} lies on the NE–SW diagonal (Row + Column = ${n + 1}).`,
        check: (r, c, idx) => (idx === i ? r + c === n - 1 : true),
        pairCheck: null,
      });
    }

    // Compass half clues (Northern / Southern / Western / Eastern wings)
    const half = Math.floor(n / 2);
    if (r1 <= half) {
      candidateClues.push({
        id: `pos-north-${i}`,
        tag: 'SPATIAL',
        priority: 3,
        text: `${s.name} is in the Northern wing (Rows 1–${half}).`,
        check: (r, _c, idx) => (idx === i ? r + 1 <= half : true),
        pairCheck: null,
      });
    } else if (r1 > n - half) {
      candidateClues.push({
        id: `pos-south-${i}`,
        tag: 'SPATIAL',
        priority: 3,
        text: `${s.name} is in the Southern wing (Rows ${n - half + 1}–${n}).`,
        check: (r, _c, idx) => (idx === i ? r + 1 > n - half : true),
        pairCheck: null,
      });
    }

    // Coordinate difference & parity clues
    const diffCR = c1 - r1;
    if (diffCR !== 0) {
      candidateClues.push({
        id: `math-diff-${i}`,
        tag: 'MATH',
        priority: 2,
        text: diffCR > 0
          ? `${s.name}'s column number exceeds their row number by ${diffCR} (c − r = ${diffCR}).`
          : `${s.name}'s row number exceeds their column number by ${-diffCR} (r − c = ${-diffCR}).`,
        check: (r, c, idx) => (idx === i ? (c + 1) - (r + 1) === diffCR : true),
        pairCheck: null,
      });
    }
    if ((r1 + c1) % 2 === 0) {
      candidateClues.push({
        id: `math-par-${i}`,
        tag: 'MATH',
        priority: 3,
        text: `${s.name}'s Row and Column have the same parity (both odd or both even).`,
        check: (r, c, idx) => (idx === i ? (r + c) % 2 === 0 : true),
        pairCheck: null,
      });
    }

    // Product clue (Row × Col)
    const prod = r1 * c1;
    candidateClues.push({
      id: `math-prod-${i}`,
      tag: 'MATH',
      priority: 1,
      text: `For ${s.name}, Row × Column = ${prod} (using A=1, B=2...).`,
      check: (r, c, idx) => (idx === i ? (r + 1) * (c + 1) === prod : true),
      pairCheck: null,
    });

    // Sum clue (Row + Col)
    const sum = r1 + c1;
    candidateClues.push({
      id: `math-sum-${i}`,
      tag: 'MATH',
      priority: 2,
      text: `For ${s.name}, Row + Column = ${sum} (using A=1, B=2...).`,
      check: (r, c, idx) => (idx === i ? r + 1 + (c + 1) === sum : true),
      pairCheck: null,
    });

    // Prime row/col (Year 7-9 Number Properties)
    if (isPrime(r1)) {
      candidateClues.push({
        id: `math-prime-r-${i}`,
        tag: 'MATH',
        priority: 2,
        text: `${s.name} is in a prime-numbered row (${n <= 4 ? '2 or 3' : '2, 3, or 5'}).`,
        check: (r, _c, idx) => (idx === i ? isPrime(r + 1) : true),
        pairCheck: null,
      });
    }
    if (isPrime(c1)) {
      candidateClues.push({
        id: `math-prime-c-${i}`,
        tag: 'MATH',
        priority: 2,
        text: `${s.name} is in a prime-numbered column (A=1, B=2...).`,
        check: (_r, c, idx) => (idx === i ? isPrime(c + 1) : true),
        pairCheck: null,
      });
    }

    // Year 7: Factor clue
    if (yearLevel === 7 && 12 % c1 === 0) {
      candidateClues.push({
        id: `math-fac-c-${i}`,
        tag: 'MATH',
        priority: 2,
        text: `${s.name}'s column number (A=1..D=4) is a factor of 12.`,
        check: (_r, c, idx) => (idx === i ? 12 % (c + 1) === 0 : true),
        pairCheck: null,
      });
    }

    // Year 8 & Year 9: Linear equation clues for exact Row r or Col c!
    if (yearLevel >= 8) {
      const m = pick(rng, [2, 3, 4]);
      const k = randInt(rng, 1, 7);
      const rhsRow = m * r1 - k;
      candidateClues.push({
        id: `math-eq-r-${i}`,
        tag: 'MATH',
        priority: 1,
        text: `Solve ${m}r − ${k} = ${rhsRow} to find ${s.name}'s row number r.`,
        check: (r, _c, idx) => (idx === i ? r + 1 === r1 : true),
        pairCheck: null,
      });

      const mc = pick(rng, [2, 3]);
      const kc = randInt(rng, 2, 6);
      const rhsCol = mc * c1 + kc;
      candidateClues.push({
        id: `math-eq-c-${i}`,
        tag: 'MATH',
        priority: 1,
        text: `Solve ${mc}c + ${kc} = ${rhsCol} to find ${s.name}'s column c (A=1, B=2...).`,
        check: (_r, c, idx) => (idx === i ? c + 1 === c1 : true),
        pairCheck: null,
      });
    }

    // Year 9: Perfect square coordinate clue
    if (yearLevel === 9 && (c1 === 1 || c1 === 4)) {
      candidateClues.push({
        id: `math-sq-c-${i}`,
        tag: 'MATH',
        priority: 2,
        text: `${s.name}'s column number (A=1..F=6) is a perfect square (1 or 4).`,
        check: (_r, c, idx) => (idx === i ? c + 1 === 1 || c + 1 === 4 : true),
        pairCheck: null,
      });
    }

    // Direct fallback clues (lowest priority so math/furniture/seating clues always win first!)
    candidateClues.push({
      id: `row-exact-${i}`,
      tag: 'SPATIAL',
      priority: 4,
      text: `${s.name} is in Row ${r1}.`,
      check: (r, _c, idx) => (idx === i ? r === trueRows[i] : true),
      pairCheck: null,
    });
    candidateClues.push({
      id: `col-exact-${i}`,
      tag: 'SPATIAL',
      priority: 4,
      text: `${s.name} is in Column ${colLetter(trueCols[i])} (Col ${c1}).`,
      check: (_r, c, idx) => (idx === i ? c === trueCols[i] : true),
      pairCheck: null,
    });
  }

  // Pairwise mathematical & directional relations between guests (wide variety!)
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const si = suspects[i];
      const sj = suspects[j];
      const ri = trueRows[i] + 1;
      const rj = trueRows[j] + 1;
      const ci = trueCols[i] + 1;
      const cj = trueCols[j] + 1;

      if (ri === 2 * rj) {
        candidateClues.push({
          id: `math-dbl-r-${i}-${j}`,
          tag: 'MATH',
          priority: 1,
          text: pick(rng, [
            `${si.name}'s row number is double ${sj.name}'s row number.`,
            `The ratio of ${si.name}'s row to ${sj.name}'s row is 2 : 1.`,
          ]),
          check: null,
          pairCheck: (pos) => (!pos[i] || !pos[j] ? true : pos[i].r + 1 === 2 * (pos[j].r + 1)),
        });
      }

      const dSq = (ri - rj) ** 2 + (ci - cj) ** 2;
      if (yearLevel >= 8 && dSq === 5) {
        candidateClues.push({
          id: `math-knight-${i}-${j}`,
          tag: 'MATH',
          priority: 1,
          text: `${si.name} and ${sj.name} are a chess knight's move apart (straight-line distance √5 grid units).`,
          check: null,
          pairCheck: (pos) =>
            !pos[i] || !pos[j] ? true : (pos[i].r - pos[j].r) ** 2 + (pos[i].c - pos[j].c) ** 2 === 5,
        });
      } else if (yearLevel === 9 && dSq === 8) {
        candidateClues.push({
          id: `math-pyth8-${i}-${j}`,
          tag: 'MATH',
          priority: 2,
          text: `The straight-line distance between ${si.name} and ${sj.name} is 2√2 (√8) grid units.`,
          check: null,
          pairCheck: (pos) =>
            !pos[i] || !pos[j] ? true : (pos[i].r - pos[j].r) ** 2 + (pos[i].c - pos[j].c) ** 2 === 8,
        });
      }

      if (Math.abs(ri - rj) === 1 && Math.abs(ci - cj) === 1) {
        const dVert = ri < rj ? 'North' : 'South';
        const dHorz = ci < cj ? 'West' : 'East';
        candidateClues.push({
          id: `guest-diag-${i}-${j}`,
          tag: 'SPATIAL',
          priority: 1,
          text: `${si.name} is diagonally adjacent (${dVert}-${dHorz}) to ${sj.name}.`,
          check: null,
          pairCheck: (pos) => (!pos[i] || !pos[j] ? true : pos[i].r - pos[j].r === ri - rj && pos[i].c - pos[j].c === ci - cj),
        });
      }

      if (Math.abs(ri - rj) === 2) {
        const vDir = ri > rj ? '2 rows South (below)' : '2 rows North (above)';
        candidateClues.push({
          id: `row-off2-${i}-${j}`,
          tag: 'SPATIAL',
          priority: 2,
          text: `${si.name} is exactly ${vDir} ${sj.name}.`,
          check: null,
          pairCheck: (pos) => (!pos[i] || !pos[j] ? true : pos[i].r - pos[j].r === ri - rj),
        });
      }

      const rSum = ri + rj;
      candidateClues.push({
        id: `math-rsum-${i}-${j}`,
        tag: 'MATH',
        priority: 2,
        text: `${si.name}'s row + ${sj.name}'s row = ${rSum}.`,
        check: null,
        pairCheck: (pos) => (!pos[i] || !pos[j] ? true : pos[i].r + 1 + (pos[j].r + 1) === rSum),
      });

      if (Math.abs(ci - cj) === 1) {
        const dir = ci > cj ? '1 column East (right)' : '1 column West (left)';
        candidateClues.push({
          id: `col-adj-${i}-${j}`,
          tag: 'SPATIAL',
          priority: 2,
          text: `${si.name} is ${dir} of ${sj.name}.`,
          check: null,
          pairCheck: (pos) => (!pos[i] || !pos[j] ? true : pos[i].c - pos[j].c === ci - cj),
        });
      } else {
        const dir = ci > cj ? 'East (to the right)' : 'West (to the left)';
        candidateClues.push({
          id: `col-ord-${i}-${j}`,
          tag: 'SPATIAL',
          priority: 3,
          text: `${si.name} is somewhere ${dir} of ${sj.name}.`,
          check: null,
          pairCheck: (pos) => (!pos[i] || !pos[j] ? true : ci > cj ? pos[i].c > pos[j].c : pos[i].c < pos[j].c),
        });
        const vRel = ri < rj ? 'North' : 'South';
        const hRel = ci < cj ? 'West' : 'East';
        candidateClues.push({
          id: `quad-ord-${i}-${j}`,
          tag: 'SPATIAL',
          priority: 2,
          text: `${si.name} is located strictly ${vRel}-${hRel} of ${sj.name}.`,
          check: null,
          pairCheck: (pos) => {
            if (!pos[i] || !pos[j]) return true;
            const cOk = ci > cj ? pos[i].c > pos[j].c : pos[i].c < pos[j].c;
            const rOk = ri < rj ? pos[i].r < pos[j].r : pos[i].r > pos[j].r;
            return cOk && rOk;
          },
        });
      }
    }
  }

  // Fast MRV Backtracking CSP Uniqueness Solver (respects blocking furniture cells!)
  function countMurdokuSolutions(activeClues) {
    const domains = Array.from({ length: n }, (_, i) => {
      const cells = [];
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (blockedSet.has(`${r},${c}`)) continue;
          let ok = true;
          for (const cl of activeClues) {
            if (cl.check && !cl.check(r, c, i)) {
              ok = false;
              break;
            }
          }
          if (ok) cells.push({ r, c });
        }
      }
      return cells;
    });

    const order = Array.from({ length: n }, (_, i) => i).sort(
      (a, b) => domains[a].length - domains[b].length
    );
    const pairClues = activeClues.filter((c) => c.pairCheck);
    const pos = new Array(n).fill(null);
    const usedRow = new Array(n).fill(false);
    const usedCol = new Array(n).fill(false);
    let count = 0;

    function dfs(step) {
      if (count >= 2) return;
      if (step === n) {
        count++;
        return;
      }
      const idx = order[step];
      for (const cell of domains[idx]) {
        if (usedRow[cell.r] || usedCol[cell.c]) continue;
        pos[idx] = cell;
        let ok = true;
        for (const pc of pairClues) {
          if (!pc.pairCheck(pos)) {
            ok = false;
            break;
          }
        }
        if (ok) {
          usedRow[cell.r] = true;
          usedCol[cell.c] = true;
          dfs(step + 1);
          usedRow[cell.r] = false;
          usedCol[cell.c] = false;
        }
        pos[idx] = null;
        if (count >= 2) return;
      }
    }

    dfs(0);
    return count;
  }

  // Select balanced clues: Room anchors + Seating (Chair/Sofa) + Multi-Item Furniture (Bookcase/Vase/Table) + Rich Maths!
  const chosenClues = [...fixedRoomClues];
  const fixedRoomCount = fixedRoomClues.length;

  const isFurnClue = (c) => c.id.startsWith('furn-');
  const isFurnNegClue = (c) =>
    c.id.startsWith('furn-notadj-') ||
    c.id.startsWith('furn-notouch-') ||
    c.id.startsWith('furn-norow-') ||
    c.id.startsWith('furn-nocol-') ||
    c.id.startsWith('furn-room0-');

  const seatP1 = shuffleWith(rng, candidateClues.filter((c) => c.tag === 'SEAT' && c.priority === 1));
  const seatP2 = shuffleWith(rng, candidateClues.filter((c) => c.tag === 'SEAT' && c.priority === 2));
  const furnNeg = shuffleWith(rng, candidateClues.filter((c) => isFurnNegClue(c)));
  const furnPosP1 = shuffleWith(rng, candidateClues.filter((c) => isFurnClue(c) && !isFurnNegClue(c) && c.priority === 1));
  const mathP1 = shuffleWith(rng, candidateClues.filter((c) => c.tag === 'MATH' && c.priority === 1));
  const otherSpatialP1 = shuffleWith(
    rng,
    candidateClues.filter((c) => c.tag === 'SPATIAL' && !isFurnClue(c) && c.priority === 1)
  );
  const mixedP2 = shuffleWith(
    rng,
    candidateClues.filter((c) => c.priority === 2 && !isFurnNegClue(c) && c.tag !== 'SEAT')
  );
  const mixedP3 = shuffleWith(rng, candidateClues.filter((c) => c.priority === 3));
  const fallbackP4 = shuffleWith(rng, candidateClues.filter((c) => c.priority >= 4));

  const clueSubjectKey = (cl) => {
    const m = cl.id.match(/-(\d+)(?:-|$)/);
    return m ? m[1] : null;
  };

  const tryPushClue = (cl, avoidDupMathSubject = false) => {
    if (!cl || chosenClues.some((x) => x.id === cl.id)) return false;
    // Never give a second linear equation for the same person
    if (cl.id.startsWith('math-eq-')) {
      const personIdx = cl.id.split('-').pop();
      if (chosenClues.some((x) => x.id.startsWith('math-eq-') && x.id.split('-').pop() === personIdx)) {
        return false;
      }
    }
    if (avoidDupMathSubject && cl.tag === 'MATH') {
      const subj = clueSubjectKey(cl);
      if (subj !== null && chosenClues.some((x) => x.tag === 'MATH' && clueSubjectKey(x) === subj)) {
        return false;
      }
    }
    chosenClues.push(cl);
    return true;
  };

  // Seed 1 Chair/Sofa seating clue + 1 negative furniture clue (e.g. NOT next to any Bookcase) up front!
  if (seatP1[0]) tryPushClue(seatP1[0]);
  if (furnNeg[0]) tryPushClue(furnNeg[0]);

  // Interleave Math, Seating, Positive/Negative Furniture, and Spatial clues for crisp variety!
  const interleaved = [];
  const buckets = [mathP1, seatP1.slice(1), furnPosP1, furnNeg.slice(1), seatP2, otherSpatialP1];
  const maxLen = Math.max(...buckets.map((b) => b.length));
  for (let k = 0; k < maxLen; k++) {
    for (const b of buckets) {
      if (b[k]) interleaved.push(b[k]);
    }
  }
  const orderedPool = [...interleaved, ...mixedP2, ...mixedP3, ...fallbackP4];

  // Pass 1: prefer spreading MATH clues across distinct suspects
  for (const cl of orderedPool) {
    if (countMurdokuSolutions(chosenClues) === 1) break;
    tryPushClue(cl, true);
  }
  // Pass 2: if still >1 solution, allow any remaining candidate clue
  if (countMurdokuSolutions(chosenClues) !== 1) {
    for (const cl of orderedPool) {
      if (countMurdokuSolutions(chosenClues) === 1) break;
      tryPushClue(cl, false);
    }
  }

  // Guarantee minimum richness: >= 2 MATH clues (prefer distinct suspects), >= 1 SEAT clue, >= 1 multi-item furniture clue!
  const targetMath = yearLevel >= 8 ? 3 : 2;
  for (const mc of [...mathP1, ...mixedP2.filter((c) => c.tag === 'MATH')]) {
    if (chosenClues.filter((c) => c.tag === 'MATH').length >= targetMath) break;
    tryPushClue(mc, true);
  }
  for (const mc of [...mathP1, ...mixedP2.filter((c) => c.tag === 'MATH')]) {
    if (chosenClues.filter((c) => c.tag === 'MATH').length >= 2) break;
    tryPushClue(mc, false);
  }
  if (chosenClues.filter((c) => c.tag === 'SEAT').length < 1) {
    tryPushClue(seatP1[0] || seatP2[0]);
  }
  if (chosenClues.filter((c) => isFurnClue(c)).length < 1) {
    tryPushClue(furnNeg[0] || furnPosP1[0]);
  }

  // Prune strictly redundant non-essential clues while protecting our core mix (>=2 MATH, >=1 SEAT, >=1 furniture)
  for (let i = chosenClues.length - 1; i >= fixedRoomCount; i--) {
    const item = chosenClues[i];
    if (item.tag === 'MATH' && chosenClues.filter((c) => c.tag === 'MATH').length <= 2) continue;
    if (item.tag === 'SEAT' && chosenClues.filter((c) => c.tag === 'SEAT').length <= 1) continue;
    if (isFurnClue(item) && chosenClues.filter((c) => isFurnClue(c)).length <= 1) continue;
    const without = chosenClues.filter((_, idx) => idx !== i);
    if (countMurdokuSolutions(without) === 1) {
      chosenClues.splice(i, 1);
    }
  }

  // Algebraic Vault Code Finale using Culprit's true 1-indexed (col c, row r)!
  const cVal = culpritC + 1;
  const rVal = culpritR + 1;
  let vaultFormula = '';
  let vaultAnswer = 0;
  if (yearLevel === 7) {
    const variants = [
      { f: '2c + r', v: 2 * cVal + rVal },
      { f: 'c + 2r', v: cVal + 2 * rVal },
      { f: '3c + r', v: 3 * cVal + rVal },
    ];
    const chosenV = pick(rng, variants);
    vaultFormula = chosenV.f;
    vaultAnswer = chosenV.v;
  } else if (yearLevel === 8) {
    const variants = [
      { f: '3c + 2r − 1', v: 3 * cVal + 2 * rVal - 1 },
      { f: '4c − r + 5', v: 4 * cVal - rVal + 5 },
      { f: '2(c + r) + 3', v: 2 * (cVal + rVal) + 3 },
    ];
    const chosenV = pick(rng, variants);
    vaultFormula = chosenV.f;
    vaultAnswer = chosenV.v;
  } else {
    const variants = [
      { f: 'c² + 2r', v: cVal * cVal + 2 * rVal },
      { f: 'r² + 3c', v: rVal * rVal + 3 * cVal },
      { f: '2c² − r + 4', v: 2 * cVal * cVal - rVal + 4 },
    ];
    const chosenV = pick(rng, variants);
    vaultFormula = chosenV.f;
    vaultAnswer = chosenV.v;
  }

  const clueItems = [
    {
      tag: 'RULE',
      text: `Place 1 guest per row and 1 per column. Guests can sit on Chairs & Sofas, but cannot stand on Bookcases, Vases, Tables, or the Artifact.`,
    },
    {
      tag: 'RULE',
      text: `The Culprit is the ONLY guest inside the ${rooms[0].name} (with the ${baseCase.artifact}).`,
    },
    ...chosenClues.map((c) => ({ tag: c.tag, text: c.text })),
  ];

  return {
    type: 'murdoku',
    date: dateStr,
    yearLevel,
    size: n,
    caseTitle: customOverride?.caseTitle || baseCase.title,
    caseStory: customOverride?.caseStory || baseCase.story,
    artifactName: baseCase.artifact,
    artifactRoomName: rooms[0].name,
    suspects,
    rooms,
    roomGrid,
    objects,
    landmarks: objects.filter((o) => o.isArtifact || o.blocking),
    clues: clueItems.map((c) => c.text),
    clueItems,
    vaultFormula,
    vaultAnswer,
    solution: suspects.map((s, idx) => ({
      suspectId: s.id,
      row: trueRows[idx],
      col: trueCols[idx],
    })),
    culpritId: suspects[culpritIdx].id,
    isCustom: Boolean(customOverride),
  };
}

// ==================== MASTER DAILY GENERATOR ====================

export function generateDailyPuzzle(dateStr, yearLevel, puzzleType, seedOffset = 0, customOverride = null) {
  switch (puzzleType) {
    case 'equationle':
      return generateEquationle(dateStr, yearLevel, seedOffset, customOverride);
    case 'krillion':
      return generateKrillion(dateStr, yearLevel, seedOffset, customOverride);
    case 'target24':
      return generateTarget24(dateStr, yearLevel, seedOffset, customOverride);
    case 'calcudoku':
      return generateCalcudoku(dateStr, yearLevel, seedOffset);
    case 'murdoku':
      return generateMurdoku(dateStr, yearLevel, seedOffset, customOverride);
    default:
      throw new Error(`Unknown puzzle type: ${puzzleType}`);
  }
}

export function shiftDateStr(dateStr, deltaDays) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  const yr = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const da = String(dt.getUTCDate()).padStart(2, '0');
  return `${yr}-${mo}-${da}`;
}

export function computePuzzleHash(puzzleType, puzzle) {
  let canonical = '';
  if (puzzleType === 'equationle') {
    canonical = `eq|${String(puzzle?.solution || '').replace(/\s+/g, '')}`;
  } else if (puzzleType === 'krillion') {
    const prompts = Array.isArray(puzzle?.prompts)
      ? puzzle.prompts.map((p) => String(p.prompt || '').trim().toLowerCase()).sort().join('||')
      : '';
    canonical = `kr|${prompts}`;
  } else if (puzzleType === 'target24') {
    const rounds = Array.isArray(puzzle?.rounds)
      ? puzzle.rounds
          .map((r) => `${[...(r.cards || [])].map(Number).sort((a, b) => a - b).join(',')}=${r.target}`)
          .sort()
          .join('|')
      : '';
    canonical = `t24|${rounds}`;
  } else if (puzzleType === 'calcudoku') {
    const sol = Array.isArray(puzzle?.solution) ? puzzle.solution.map((r) => r.join('')).join('/') : '';
    const cages = Array.isArray(puzzle?.cages)
      ? puzzle.cages.map((c) => `${c.target}${c.op}:${c.cells.map(([r, col]) => `${r}${col}`).sort().join('.')}`).sort().join('|')
      : '';
    canonical = `cd|${puzzle?.size}|${sol}|${cages}`;
  } else if (puzzleType === 'murdoku') {
    const sol = Array.isArray(puzzle?.solution)
      ? [...puzzle.solution].sort((a, b) => a.row - b.row || a.col - b.col).map((s) => `${s.suspectId}@${s.row},${s.col}`).join('|')
      : '';
    canonical = `md|${puzzle?.size}|${String(puzzle?.caseTitle || '').trim().toLowerCase()}|${sol}|${puzzle?.vaultFormula || ''}`;
  } else if (puzzleType === 'curiosity') {
    canonical = `cur|${String(puzzle?.q || '').trim().toLowerCase()}`;
  } else {
    canonical = JSON.stringify(puzzle || {});
  }
  const h1 = hashString(canonical).toString(16).padStart(8, '0');
  const h2 = hashString(`salt2|${canonical}|${canonical.length}`).toString(16).padStart(8, '0');
  return `${puzzleType}-${h1}${h2}`;
}

export function getTodayDateString() {
  // Always roll over daily puzzles at midnight Melbourne time (Australia/Melbourne)
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Australia/Melbourne',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    const d = new Date();
    const yr = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    const da = String(d.getDate()).padStart(2, '0');
    return `${yr}-${mo}-${da}`;
  }
}

export { buildKrillionYearBank };
