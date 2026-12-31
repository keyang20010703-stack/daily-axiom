// THE DAILY AXIOM — Deterministic Daily Math & Logic Puzzle Generator + Evaluators
// Pure ESM module (zero Node-only imports) so Express, Cloudflare Workers, and Client can all share it.

export const PUZZLE_TYPES = ['equationle', 'krillion', 'target24', 'calcudoku', 'murdoku'];

export const PUZZLE_META = {
  equationle: {
    id: 'equationle',
    title: 'Equationle',
    tagline: 'Crack the hidden daily math equation in 6 tries.',
    badge: 'DEDUCTION',
    accent: '#1E7F5C',
    estTime: '2–4 min',
  },
  krillion: {
    id: 'krillion',
    title: 'Math Krillion',
    tagline: 'No single right answer — dive deeper with rarer valid math!',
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
    tagline: 'Cozy floor-plan whodunit using spatial & number clues.',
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

// ==================== 1. EQUATIONLE GENERATOR & EVALUATOR ====================

function buildEquationlePool(yearLevel) {
  const equations = [];
  const targetLen = yearLevel === 7 ? 7 : 8;

  if (yearLevel === 7) {
    // 7-char friendly equations: ab+cd=ef (too long = 8), so a+bc=de, ab+c=de, a*b+c=d, ab/c=d, ab-c=de
    for (let a = 2; a <= 9; a++) {
      for (let b = 2; b <= 9; b++) {
        for (let c = 1; c <= 9; c++) {
          const r1 = a * b + c;
          if (r1 >= 10 && r1 <= 99) {
            const s = `${a}*${b}+${c}=${r1}`;
            if (s.length === targetLen) equations.push(s);
          }
          const r2 = a * b - c;
          if (r2 >= 10 && r2 <= 99) {
            const s = `${a}*${b}-${c}=${r2}`;
            if (s.length === targetLen) equations.push(s);
          }
        }
      }
    }
    for (let a = 12; a <= 68; a++) {
      for (let b = 3; b <= 9; b++) {
        const s1 = `${a}+${b}=${a + b}`;
        if (s1.length === targetLen) equations.push(s1);
        if (a - b >= 10) {
          const s2 = `${a}-${b}=${a - b}`;
          if (s2.length === targetLen) equations.push(s2);
        }
      }
    }
    for (let b = 2; b <= 9; b++) {
      for (let q = 3; q <= 9; q++) {
        const a = b * q;
        for (let c = 1; c <= 9; c++) {
          if (a >= 10 && a <= 81 && q + c >= 10 && q + c <= 18) {
            const s = `${a}/${b}+${c}=${q + c}`;
            if (s.length === targetLen) equations.push(s);
          }
        }
      }
    }
  } else if (yearLevel === 8) {
    // 8-char equations: closely mirrors Y7 but 1 tile longer + BIDMAS / 2-digit ops
    for (let a = 3; a <= 9; a++) {
      for (let b = 3; b <= 9; b++) {
        for (let c = 11; c <= 29; c++) {
          const r1 = a * b + c;
          if (r1 >= 10 && r1 <= 99) {
            const s = `${a}*${b}+${c}=${r1}`;
            if (s.length === targetLen) equations.push(s);
          }
          const r2 = a * b - c;
          if (r2 >= 10 && r2 <= 99) {
            const s = `${a}*${b}-${c}=${r2}`;
            if (s.length === targetLen) equations.push(s);
          }
        }
      }
    }
    for (let a = 12; a <= 59; a++) {
      for (let b = 12; b <= 49; b++) {
        if (a + b <= 99) {
          const s = `${a}+${b}=${a + b}`;
          if (s.length === targetLen) equations.push(s);
        }
        if (a - b >= 11) {
          const s = `${a}-${b}=${a - b}`;
          if (s.length === targetLen) equations.push(s);
        }
      }
    }
    for (let b = 3; b <= 9; b++) {
      for (let q = 4; q <= 15; q++) {
        const a = b * q;
        for (let c = 2; c <= 9; c++) {
          if (a >= 12 && a <= 99 && q + c >= 10 && q + c <= 99) {
            const s = `${a}/${b}+${c}=${q + c}`;
            if (s.length === targetLen) equations.push(s);
          }
        }
      }
    }
  } else {
    // Year 9: 8-char challenging BIDMAS, larger factors, division+subtraction, 3-digit answers
    for (let a = 11; a <= 19; a++) {
      for (let b = 4; b <= 9; b++) {
        for (let c = 2; c <= 9; c++) {
          const r1 = a * b - c;
          if (r1 >= 10 && r1 <= 99) {
            const s = `${a}*${b}-${c}=${r1}`;
            if (s.length === targetLen) equations.push(s);
          }
          const r2 = a * b + c;
          if (r2 >= 10 && r2 <= 99) {
            const s = `${a}*${b}+${c}=${r2}`;
            if (s.length === targetLen) equations.push(s);
          }
        }
      }
    }
    for (let b = 4; b <= 9; b++) {
      for (let q = 6; q <= 16; q++) {
        const a = b * q;
        if (a >= 24 && a <= 99) {
          for (let c = 11; c <= 25; c++) {
            const r = q - c;
            if (r <= -1 && r >= -9) {
              const s = `${a}/${b}-${c}=${r}`;
              if (s.length === targetLen) equations.push(s);
            }
          }
        }
      }
    }
    for (let a = 12; a <= 39; a++) {
      for (let b = 4; b <= 9; b++) {
        const p = a * b;
        if (p >= 100 && p <= 350) {
          const s = `${a}*${b}=${p}`;
          if (s.length === targetLen) equations.push(s);
        }
      }
    }
  }

  return equations;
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
        placeholder: 'e.g. 73',
        params: { lo, hi, endsIn },
        hint: 'Avoid obvious small primes — rarer valid primes dive much deeper!',
      };
    }

    if (family === 'multiple_not') {
      const m = yearLevel === 7 ? pick(yrRng, [3, 4, 6]) : yearLevel === 8 ? pick(yrRng, [6, 7, 8]) : pick(yrRng, [7, 9, 11]);
      const ban = yearLevel === 7 ? m * 2 : yearLevel === 8 ? pick(yrRng, [4, 5, 9].filter((x) => x !== m)) : pick(yrRng, [2, 3, 5]);
      const lo = yearLevel === 7 ? 20 : yearLevel === 8 ? 50 : 120;
      const hi = yearLevel === 7 ? 120 : yearLevel === 8 ? 280 : 550;
      return {
        id: `k-${idx + 1}`,
        tier,
        family,
        prompt: `Name ANY multiple of ${m} between ${lo} and ${hi} that is NOT divisible by ${ban}.`,
        placeholder: `e.g. ${m * 7}`,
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
        placeholder: yearLevel === 7 ? 'e.g. 47' : 'e.g. 358',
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
        placeholder: `e.g. ${num * 6}/${den * 6}`,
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
        placeholder: 'e.g. 72',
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
        placeholder: yearLevel === 9 ? 'e.g. 4224' : 'e.g. 383',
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
        placeholder: 'e.g. 0.417',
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
        placeholder: 'e.g. (7*4)+2',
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
        placeholder: bothSides ? `e.g. 5x - ${2 * sol} = 3x` : `e.g. 3x + 4 = ${3 * sol + 4}`,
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
        placeholder: 'e.g. 49',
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
      placeholder: `e.g. ${36 + offset}`,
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

// Evaluates any open-ended Krillion math answer + computes intrinsic obscurity depth (220m - 880m)
export function validateKrillionAnswer(promptObj, rawInput) {
  const raw = String(rawInput || '').trim();
  if (!raw) return { valid: false, normalized: '', reason: 'Please enter an answer.', baseDepth: 0 };

  const { family, params } = promptObj;

  if (family === 'prime_range') {
    if (!/^-?\d+$/.test(raw)) return { valid: false, normalized: raw, reason: 'Must be a whole integer.', baseDepth: 0 };
    const n = Number(raw);
    if (n < params.lo || n > params.hi) return { valid: false, normalized: raw, reason: `Must be between ${params.lo} and ${params.hi}.`, baseDepth: 0 };
    if (!isPrime(n)) return { valid: false, normalized: raw, reason: `${n} is not a prime number.`, baseDepth: 0 };
    if (params.endsIn !== null && Math.abs(n) % 10 !== params.endsIn) {
      return { valid: false, normalized: raw, reason: `Must end in the digit ${params.endsIn}.`, baseDepth: 0 };
    }
    const ratio = (n - params.lo) / Math.max(1, params.hi - params.lo);
    const depth = Math.round(340 + ratio * 420 + (hashString(String(n)) % 95));
    return { valid: true, normalized: String(n), reason: `${n} is prime!`, baseDepth: depth };
  }

  if (family === 'multiple_not') {
    if (!/^-?\d+$/.test(raw)) return { valid: false, normalized: raw, reason: 'Must be a whole integer.', baseDepth: 0 };
    const n = Number(raw);
    if (n < params.lo || n > params.hi) return { valid: false, normalized: raw, reason: `Must be between ${params.lo} and ${params.hi}.`, baseDepth: 0 };
    if (n % params.m !== 0) return { valid: false, normalized: raw, reason: `${n} is not a multiple of ${params.m}.`, baseDepth: 0 };
    if (n % params.ban === 0) return { valid: false, normalized: raw, reason: `${n} is divisible by ${params.ban} (not allowed).`, baseDepth: 0 };
    const ratio = (n - params.lo) / Math.max(1, params.hi - params.lo);
    const depth = Math.round(320 + ratio * 390 + (hashString(String(n)) % 120));
    return { valid: true, normalized: String(n), reason: `Valid multiple of ${params.m}!`, baseDepth: depth };
  }

  if (family === 'digit_sum') {
    if (!/^\d+$/.test(raw)) return { valid: false, normalized: raw, reason: 'Must be a positive whole integer.', baseDepth: 0 };
    const n = Number(raw);
    if (n < params.lo || n > params.hi) return { valid: false, normalized: raw, reason: `Must be between ${params.lo} and ${params.hi}.`, baseDepth: 0 };
    if (digitSum(n) !== params.sum) return { valid: false, normalized: raw, reason: `Digits of ${n} sum to ${digitSum(n)}, not ${params.sum}.`, baseDepth: 0 };
    if (params.parity === 'odd' && n % 2 === 0) return { valid: false, normalized: raw, reason: `${n} is even — must be odd.`, baseDepth: 0 };
    if (params.parity === 'even' && n % 2 !== 0) return { valid: false, normalized: raw, reason: `${n} is odd — must be even.`, baseDepth: 0 };
    const distinctDigits = new Set(String(n).split('')).size;
    const depth = Math.round(330 + distinctDigits * 85 + (hashString(String(n)) % 220));
    return { valid: true, normalized: String(n), reason: `Digits sum to ${params.sum}!`, baseDepth: depth };
  }

  if (family === 'equiv_fraction') {
    const m = raw.replace(/\s+/g, '').match(/^(-?\d+)\/(-?\d+)$/);
    if (!m) return { valid: false, normalized: raw, reason: 'Write a fraction like a/b.', baseDepth: 0 };
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (b < params.minDen || b > params.maxDen) {
      return { valid: false, normalized: raw, reason: `Denominator must be between ${params.minDen} and ${params.maxDen}.`, baseDepth: 0 };
    }
    if (a * params.den !== b * params.num) {
      return { valid: false, normalized: raw, reason: `${a}/${b} is not equivalent to ${params.num}/${params.den}.`, baseDepth: 0 };
    }
    const mult = b / params.den;
    const nicePenalty = mult % 10 === 0 || mult % 5 === 0 ? -90 : 75;
    const ratio = (b - params.minDen) / Math.max(1, params.maxDen - params.minDen);
    const depth = Math.round(380 + ratio * 330 + nicePenalty + (hashString(`${a}/${b}`) % 90));
    return { valid: true, normalized: `${a}/${b}`, reason: `Equivalent to ${params.num}/${params.den}!`, baseDepth: Math.max(220, depth) };
  }

  if (family === 'factor_rich') {
    if (!/^\d+$/.test(raw)) return { valid: false, normalized: raw, reason: 'Must be a positive integer.', baseDepth: 0 };
    const n = Number(raw);
    if (n < params.lo || n > params.hi) return { valid: false, normalized: raw, reason: `Must be between ${params.lo} and ${params.hi}.`, baseDepth: 0 };
    const fc = countFactors(n);
    if (fc < params.minFactors) return { valid: false, normalized: raw, reason: `${n} only has ${fc} factors (need at least ${params.minFactors}).`, baseDepth: 0 };
    const depth = Math.round(340 + Math.min(10, fc - params.minFactors) * 35 + (n % 10 === 0 ? -60 : 80) + (hashString(String(n)) % 140));
    return { valid: true, normalized: String(n), reason: `${n} has ${fc} factors!`, baseDepth: Math.max(240, depth) };
  }

  if (family === 'palindrome_prop') {
    if (!/^\d+$/.test(raw)) return { valid: false, normalized: raw, reason: 'Must be a positive integer.', baseDepth: 0 };
    const n = Number(raw);
    if (n < params.lo || n > params.hi) return { valid: false, normalized: raw, reason: `Must be between ${params.lo} and ${params.hi}.`, baseDepth: 0 };
    const str = String(n);
    if (str !== str.split('').reverse().join('')) {
      return { valid: false, normalized: raw, reason: `${n} is not a palindrome.`, baseDepth: 0 };
    }
    if (params.divBy && n % params.divBy !== 0) {
      return { valid: false, normalized: raw, reason: `${n} is not divisible by ${params.divBy}.`, baseDepth: 0 };
    }
    const allSame = new Set(str.split('')).size === 1;
    const depth = Math.round((allSame ? 290 : 480) + (hashString(str) % 310));
    return { valid: true, normalized: str, reason: `Valid palindrome!`, baseDepth: depth };
  }

  if (family === 'decimal_between') {
    if (!/^\d*\.\d+$/.test(raw)) return { valid: false, normalized: raw, reason: 'Write a decimal like 0.417.', baseDepth: 0 };
    const dp = raw.split('.')[1].replace(/0+$/, '').length;
    if (dp < params.minDp) {
      return { valid: false, normalized: raw, reason: `Needs at least ${params.minDp} significant decimal places.`, baseDepth: 0 };
    }
    const val = Number(raw);
    if (!(val > params.lo && val < params.hi)) {
      return { valid: false, normalized: raw, reason: `${val} is not strictly between ${params.loLabel} and ${params.hiLabel}.`, baseDepth: 0 };
    }
    const depth = Math.round(380 + Math.min(4, dp - params.minDp) * 65 + (hashString(raw) % 240));
    return { valid: true, normalized: String(val), reason: `Valid decimal in range!`, baseDepth: depth };
  }

  if (family === 'make_expression') {
    const cleaned = raw.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\s+/g, '');
    const nums = cleaned.match(/\d+/g) || [];
    if (nums.some((x) => Number(x) === params.target)) {
      return { valid: false, normalized: cleaned, reason: `Cannot directly use the number ${params.target}!`, baseDepth: 0 };
    }
    const ops = cleaned.match(/[+\-*/^]/g) || [];
    if (ops.length < params.minOps) {
      return { valid: false, normalized: cleaned, reason: `Use at least ${params.minOps} operations.`, baseDepth: 0 };
    }
    if (params.mustInclude && !cleaned.includes(params.mustInclude)) {
      return { valid: false, normalized: cleaned, reason: `Expression must include "${params.mustInclude}".`, baseDepth: 0 };
    }
    const ev = safeEvalArithmetic(cleaned);
    if (!ev.ok) return { valid: false, normalized: cleaned, reason: ev.error, baseDepth: 0 };
    if (Math.abs(ev.value - params.target) > 1e-6) {
      return { valid: false, normalized: cleaned, reason: `Evaluates to ${Number(ev.value.toFixed(3))}, not ${params.target}.`, baseDepth: 0 };
    }
    const uniqueOps = new Set(ops).size;
    const depth = Math.round(420 + uniqueOps * 95 + Math.min(4, nums.length) * 35 + (hashString(cleaned) % 130));
    return { valid: true, normalized: cleaned, reason: `Equals ${params.target}!`, baseDepth: Math.min(920, depth) };
  }

  if (family === 'algebra_solution') {
    const cleaned = raw.toLowerCase().replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\s+/g, '');
    const parts = cleaned.split('=');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return { valid: false, normalized: cleaned, reason: 'Write an equation with "=" (e.g. 3x + 2 = 17).', baseDepth: 0 };
    }
    if (!cleaned.includes('x')) {
      return { valid: false, normalized: cleaned, reason: 'Equation must contain the variable x.', baseDepth: 0 };
    }
    if (params.bothSides && (!parts[0].includes('x') || !parts[1].includes('x'))) {
      return { valid: false, normalized: cleaned, reason: 'Variable x must appear on BOTH sides of "=".', baseDepth: 0 };
    }
    if (!params.bothSides && /^(x|1x)=/.test(cleaned)) {
      return { valid: false, normalized: cleaned, reason: 'Use a coefficient other than 1 (not just x = ...).', baseDepth: 0 };
    }
    const sub = (side, xVal) =>
      side
        .replace(/(\d)x/g, `$1*(${xVal})`)
        .replace(/\)x/g, `)*(${xVal})`)
        .replace(/x/g, `(${xVal})`);

    const lAtSol = safeEvalArithmetic(sub(parts[0], params.sol));
    const rAtSol = safeEvalArithmetic(sub(parts[1], params.sol));
    if (!lAtSol.ok || !rAtSol.ok) {
      return { valid: false, normalized: cleaned, reason: 'Could not parse your algebra equation.', baseDepth: 0 };
    }
    if (Math.abs(lAtSol.value - rAtSol.value) > 1e-5) {
      return { valid: false, normalized: cleaned, reason: `At x = ${params.sol}, LHS = ${Number(lAtSol.value.toFixed(2))} ≠ RHS = ${Number(rAtSol.value.toFixed(2))}.`, baseDepth: 0 };
    }
    // Ensure not an identity like 2x = 2x
    const lAtOther = safeEvalArithmetic(sub(parts[0], params.sol + 1));
    const rAtOther = safeEvalArithmetic(sub(parts[1], params.sol + 1));
    if (lAtOther.ok && rAtOther.ok && Math.abs(lAtOther.value - rAtOther.value) < 1e-5) {
      return { valid: false, normalized: cleaned, reason: 'That equation is true for ALL x (an identity), not uniquely x = ' + params.sol, baseDepth: 0 };
    }
    const depth = Math.round(450 + Math.min(20, cleaned.length) * 14 + (hashString(cleaned) % 160));
    return { valid: true, normalized: cleaned, reason: `Solved uniquely by x = ${params.sol}!`, baseDepth: Math.min(930, depth) };
  }

  if (family === 'coprime_number') {
    if (!/^\d+$/.test(raw)) return { valid: false, normalized: raw, reason: 'Must be a positive integer.', baseDepth: 0 };
    const n = Number(raw);
    if (n < params.lo || n > params.hi) return { valid: false, normalized: raw, reason: `Must be between ${params.lo} and ${params.hi}.`, baseDepth: 0 };
    const g = gcd(n, params.base);
    if (g !== 1) return { valid: false, normalized: raw, reason: `${n} and ${params.base} share common factor ${g}.`, baseDepth: 0 };
    const compositeBonus = !isPrime(n) ? 140 : 0; // Composite coprimes are cleverer & rarer!
    const depth = Math.round(370 + compositeBonus + (hashString(String(n)) % 270));
    return { valid: true, normalized: String(n), reason: `gcd(${n}, ${params.base}) = 1!`, baseDepth: depth };
  }

  if (family === 'square_offset') {
    if (!/^\d+$/.test(raw)) return { valid: false, normalized: raw, reason: 'Must be a positive integer.', baseDepth: 0 };
    const n = Number(raw);
    if (n < params.lo || n > params.hi) return { valid: false, normalized: raw, reason: `Must be between ${params.lo} and ${params.hi}.`, baseDepth: 0 };
    const baseSq = n - params.offset;
    const rt = Math.round(Math.sqrt(baseSq));
    if (baseSq < 1 || rt * rt !== baseSq) {
      return { valid: false, normalized: raw, reason: `${n} - ${params.offset} = ${baseSq}, which is not a perfect square.`, baseDepth: 0 };
    }
    const ratio = (n - params.lo) / Math.max(1, params.hi - params.lo);
    const depth = Math.round(340 + ratio * 410 + (hashString(String(n)) % 100));
    return { valid: true, normalized: String(n), reason: `${rt}² + ${params.offset} = ${n}!`, baseDepth: depth };
  }

  // Fallback for custom freeform teacher prompts
  return { valid: true, normalized: raw.toLowerCase(), reason: 'Accepted!', baseDepth: 500 };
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

function countCalcudokuSolutions(n, cages, limit = 2) {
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
  const rng = makeRng(dateStr, yearLevel, 'calcudoku', seedOffset);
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

  // Guarantee UNIQUE solution by splitting multi-cell cages into givens if needed
  let guard = 0;
  while (countCalcudokuSolutions(n, cages, 2) > 1 && guard < n * n) {
    guard++;
    const splittableIdx = cages.findIndex((cg) => cg.cells.length > 1);
    if (splittableIdx === -1) break;
    const oldCage = cages[splittableIdx];
    const singles = oldCage.cells.map(([r, c]) => ({
      cells: [[r, c]],
      op: '',
      target: solution[r][c],
    }));
    cages.splice(splittableIdx, 1, ...singles);
  }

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
  { id: 'library', name: 'Library', bg: '#F4EDE1', landmark: 'Bookshelf' },
  { id: 'conservatory', name: 'Conservatory', bg: '#E6F2EB', landmark: 'Fountain' },
  { id: 'observatory', name: 'Observatory', bg: '#E7EEF6', landmark: 'Telescope' },
  { id: 'study', name: 'Study', bg: '#F6E8E8', landmark: 'Fireplace' },
  { id: 'gallery', name: 'Gallery', bg: '#F1EAF7', landmark: 'Globe' },
  { id: 'clockroom', name: 'Clockroom', bg: '#F7F1DC', landmark: 'Pendulum' },
];

// Generate all permutations of [0..n-1] (n <= 6 -> max 720, runs in <0.5ms!)
function allPermutations(n) {
  const res = [];
  const arr = Array.from({ length: n }, (_, i) => i);
  function perm(k) {
    if (k === n) {
      res.push([...arr]);
      return;
    }
    for (let i = k; i < n; i++) {
      [arr[k], arr[i]] = [arr[i], arr[k]];
      perm(k + 1);
      [arr[k], arr[i]] = [arr[i], arr[k]];
    }
  }
  perm(0);
  return res;
}

const PERM_CACHE = {
  4: allPermutations(4),
  5: allPermutations(5),
  6: allPermutations(6),
};

export function generateMurdoku(dateStr, yearLevel, seedOffset = 0, customOverride = null) {
  const n = yearLevel === 7 ? 4 : yearLevel === 8 ? 5 : 6;
  const themeRng = mulberry32(hashString(`${dateStr}|MURDOKU_CASE|v${seedOffset}`));
  const rng = makeRng(dateStr, yearLevel, 'murdoku', seedOffset);

  const baseCase = pick(themeRng, CASE_TEMPLATES);
  const suspects = shuffleWith(rng, ALL_SUSPECTS).slice(0, n);
  const rooms = shuffleWith(rng, ALL_ROOMS).slice(0, n);

  // Ground truth: suspect i is placed at row = rowOfSuspect[i], col = colOfSuspect[i]
  // To make solving clean: row i has suspect i? No, let each suspect i have unique row r[i] AND unique col c[i]!
  //Wait: in Murdoku, EVERY row has 1 suspect and EVERY column has 1 suspect!
  // Let's index suspects by their TRUE ROW or map suspect i -> (row=i? No, row shouldn't be fixed to suspect index, or else players know each suspect's row!)
  // Better: assign suspect[i] to cell (trueRow[i], trueCol[i]) where trueRow is a permutation of 0..n-1 AND trueCol is a permutation of 0..n-1!
  // Wait: to keep the solver instant (<5ms) even for n=6, each suspect is placed on a specific (row, col). Wait: (n!)^2 for n=6 is 518,400 — still huge if naive!
  // SUPER CLEAN MURDOKU STRUCTURE:
  // Just like authentic Murdoku, each ROW represents 1 suspect's coordinate? No — in Murdoku each cell on the N×N floor plan has a Room, and the suspects are placed on the N×N grid (1 per row, 1 per col).
  // How do we solve uniqueness cleanly for N=4,5,6?
  // Put suspects on fixed labeled rows? NO, that's too easy! Instead:
  // Fix 1 coordinate per clue? Even better: our backtracking CSP solver over (suspect i -> (r, c)) with forward-checking solves N=6 in ~2ms!! Let's check!
  // Actually, let's build a clean room layout where each of the N rooms is a clean rectangular/L-shaped region on the N×N grid, AND each suspect occupies a unique row & unique column!
  // Let's assign rooms neatly so the floor plan looks like a gorgeous architectural blueprint:

  // Build N contiguous rectangular/band rooms covering the N×N grid, where Room 0 is the "Artifact Room"
  // and ONLY the Culprit (suspect 0) stands inside Room 0!
  const trueRows = shuffleWith(rng, Array.from({ length: n }, (_, i) => i));
  const trueCols = shuffleWith(rng, Array.from({ length: n }, (_, i) => i));
  const culpritIdx = 0; // suspects[0] is the Culprit

  // Create architectural rooms via Voronoi / nearest-seed assignment from N room anchors,
  // ensuring the Artifact Room (room 0) contains ONLY culprit's cell among true suspect cells!
  // Simplest clean architectural partition:
  // Make Room 0 a 2×2 corner or 1×2 alcove around the culprit's cell that contains NO other suspect!
  const roomGrid = Array.from({ length: n }, () => new Array(n).fill(-1));
  const culpritR = trueRows[culpritIdx];
  const culpritC = trueCols[culpritIdx];

  // Mark culprit cell as Room 0 (Artifact Room)
  roomGrid[culpritR][culpritC] = 0;
  // Give Room 0 one or two empty adjacent cells (no other suspects!) so it's a real multi-cell room
  const isOtherSuspect = (r, c) =>
    suspects.some((_, idx) => idx !== culpritIdx && trueRows[idx] === r && trueCols[idx] === c);

  for (const [dr, dc] of shuffleWith(rng, [[0, 1], [1, 0], [0, -1], [-1, 0]])) {
    const nr = culpritR + dr;
    const nc = culpritC + dc;
    if (nr >= 0 && nr < n && nc >= 0 && nc < n && roomGrid[nr][nc] === -1 && !isOtherSuspect(nr, nc)) {
      roomGrid[nr][nc] = 0;
      if (rng() < 0.65) break;
    }
  }

  // Assign remaining cells to rooms 1..(n-1) by growing from the remaining suspects' cells (guarantees contiguous nice rooms!)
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

  // Place 1 Landmark icon in each room (on an empty cell if possible, else on a room cell)
  const landmarks = rooms.map((rm, rid) => {
    const cellsInRoom = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (roomGrid[r][c] === rid) cellsInRoom.push([r, c]);
      }
    }
    const emptyPreferred = cellsInRoom.filter(([r, c]) => !suspects.some((_, i) => trueRows[i] === r && trueCols[i] === c));
    const [lr, lc] = pick(rng, emptyPreferred.length > 0 ? emptyPreferred : cellsInRoom);
    return {
      roomId: rid,
      name: rid === 0 ? baseCase.artifact : rm.landmark,
      isArtifact: rid === 0,
      row: lr,
      col: lc,
    };
  });

  // Notice: because each room rid (0..n-1) contains EXACTLY ONE suspect (suspect i is in room i!),
  // we can give room clues, row/col math clues, relative direction clues, and landmark clues!
  // Let's build a rich pool of TRUE clues and verify via fast backtracking CSP that the selected clues uniquely determine EVERY suspect's exact (row, col)!

  // Each clue has: { id, text, category, test(pos) } where pos[i] = { r, c } (or null if unassigned)
  const candidateClues = [];
  const colLetter = (c) => String.fromCharCode(65 + c); // A, B, C, D...

  // Type A: Room clues for each suspect (except we hide the Culprit's direct room clue so the player has to deduce who's in the Artifact Room!)
  for (let i = 1; i < n; i++) {
    const s = suspects[i];
    const rm = rooms[i];
    candidateClues.push({
      id: `room-${i}`,
      priority: 1,
      text: `${s.name} is inside the ${rm.name}.`,
      check: (r, c, idx) => (idx === i ? roomGrid[r][c] === i : true),
      pairCheck: null,
    });
  }

  // Type B: Row/Col math & parity clues (great for Year 7-9 math flavor!)
  for (let i = 0; i < n; i++) {
    const s = suspects[i];
    const r1 = trueRows[i] + 1;
    const c1 = trueCols[i] + 1;

    candidateClues.push({
      id: `row-exact-${i}`,
      priority: 3,
      text: `${s.name} is standing in Row ${r1}.`,
      check: (r, _c, idx) => (idx === i ? r === trueRows[i] : true),
      pairCheck: null,
    });

    candidateClues.push({
      id: `col-exact-${i}`,
      priority: 3,
      text: `${s.name} is standing in Column ${colLetter(trueCols[i])} (Col ${c1}).`,
      check: (_r, c, idx) => (idx === i ? c === trueCols[i] : true),
      pairCheck: null,
    });

    candidateClues.push({
      id: `parity-row-${i}`,
      priority: 2,
      text: `${s.name} is in an ${r1 % 2 === 0 ? 'even' : 'odd'}-numbered row.`,
      check: (r, _c, idx) => (idx === i ? (r + 1) % 2 === r1 % 2 : true),
      pairCheck: null,
    });

    candidateClues.push({
      id: `parity-col-${i}`,
      priority: 2,
      text: `${s.name} is in an ${c1 % 2 === 0 ? 'even' : 'odd'}-numbered column (A=1, B=2...).`,
      check: (_r, c, idx) => (idx === i ? (c + 1) % 2 === c1 % 2 : true),
      pairCheck: null,
    });

    if (r1 + c1 > 2) {
      const rcSum = r1 + c1;
      candidateClues.push({
        id: `rc-sum-${i}`,
        priority: 2,
        text: `For ${s.name}, Row number + Column number = ${rcSum} (using A=1, B=2...).`,
        check: (r, c, idx) => (idx === i ? r + 1 + (c + 1) === rcSum : true),
        pairCheck: null,
      });
    }
  }

  // Type C: Pairwise spatial & mathematical relations between suspects!
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const si = suspects[i];
      const sj = suspects[j];
      const rowDiff = trueRows[i] - trueRows[j];
      const colDiff = trueCols[i] - trueCols[j];

      if (Math.abs(colDiff) === 1) {
        const dir = colDiff > 0 ? 'immediately East (1 col right)' : 'immediately West (1 col left)';
        candidateClues.push({
          id: `col-adj-${i}-${j}`,
          priority: 1,
          text: `${si.name} is ${dir} of ${sj.name}.`,
          check: null,
          pairCheck: (pos) => {
            if (!pos[i] || !pos[j]) return true;
            return pos[i].c - pos[j].c === colDiff;
          },
        });
      }

      if (Math.abs(rowDiff) === 1) {
        const dir = rowDiff > 0 ? '1 row South (below)' : '1 row North (above)';
        candidateClues.push({
          id: `row-adj-${i}-${j}`,
          priority: 1,
          text: `${si.name} is ${dir} of ${sj.name}.`,
          check: null,
          pairCheck: (pos) => {
            if (!pos[i] || !pos[j]) return true;
            return pos[i].r - pos[j].r === rowDiff;
          },
        });
      }

      const rowSum = trueRows[i] + 1 + (trueRows[j] + 1);
      candidateClues.push({
        id: `row-sum-${i}-${j}`,
        priority: 2,
        text: `${si.name}'s row number + ${sj.name}'s row number = ${rowSum}.`,
        check: null,
        pairCheck: (pos) => {
          if (!pos[i] || !pos[j]) return true;
          return pos[i].r + 1 + (pos[j].r + 1) === rowSum;
        },
      });

      const colDir = colDiff > 0 ? 'East (to the right)' : 'West (to the left)';
      candidateClues.push({
        id: `col-ord-${i}-${j}`,
        priority: 2,
        text: `${si.name} is somewhere ${colDir} of ${sj.name}.`,
        check: null,
        pairCheck: (pos) => {
          if (!pos[i] || !pos[j]) return true;
          return colDiff > 0 ? pos[i].c > pos[j].c : pos[i].c < pos[j].c;
        },
      });
    }
  }

  // Fast CSP solver counting solutions (up to 2) for a given list of active clues
  function countMurdokuSolutions(activeClues) {
    // Pre-compute allowed (r, c) domains per suspect using unary clues
    const domains = Array.from({ length: n }, (_, i) => {
      const cells = [];
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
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

    // Order suspects by smallest domain first (MRV heuristic -> instant!)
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

  // Greedily select interesting clues (prefer rooms + math/spatial relations over bare exact row/col!)
  const chosenClues = [];
  // Always start with the non-culprit room clues so the architectural map really shines!
  const roomClues = candidateClues.filter((c) => c.id.startsWith('room-'));
  chosenClues.push(...roomClues);

  // Shuffle remaining clues: Year 7 gets slightly more direct hints; Year 8/9 prefer math & spatial relations!
  const nonRoom = candidateClues.filter((c) => !c.id.startsWith('room-'));
  const relClues = shuffleWith(rng, nonRoom.filter((c) => c.priority <= 2));
  const exactClues = shuffleWith(rng, nonRoom.filter((c) => c.priority === 3));
  const poolOrder = yearLevel === 7 ? [...exactClues.slice(0, 2), ...relClues, ...exactClues.slice(2)] : [...relClues, ...exactClues];

  for (const cl of poolOrder) {
    if (countMurdokuSolutions(chosenClues) === 1) break;
    chosenClues.push(cl);
  }

  // Prune redundant clues (except room clues) so the clue list stays crisp and rewarding!
  for (let i = chosenClues.length - 1; i >= roomClues.length; i--) {
    const without = chosenClues.filter((_, idx) => idx !== i);
    if (countMurdokuSolutions(without) === 1) {
      chosenClues.splice(i, 1);
    }
  }

  // Add the overarching mystery rule at the top (human-readable!)
  const clueTexts = [
    `Exactly 1 guest stands in each row and 1 in each column.`,
    `The Culprit is the ONLY guest inside the ${rooms[0].name} (with the ${baseCase.artifact}).`,
    ...chosenClues.map((c) => c.text),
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
    landmarks,
    clues: clueTexts,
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
