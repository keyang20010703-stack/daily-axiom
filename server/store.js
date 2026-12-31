import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PUZZLE_TYPES } from '../shared/puzzleEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function createInitialDb() {
  return {
    settings: {
      platformName: 'THE DAILY AXIOM',
      schoolSubtitle: 'Year 7–9 Daily Maths & Logic Club',
      teacherPin: '2026',
      enabledPuzzles: [...PUZZLE_TYPES], // Teacher can toggle any subset on/off!
      allowArchive: true,
      allowCustomNames: true,
      profanityFilter: true,
      krillionTimerSec: 0, // 0 = untimed/speed-tracked, or 25/45 for Krillion blitz clock
    },
    // Key format: `${date}|Y${yearLevel}|${puzzleType}` -> { seedOffset, customOverride }
    puzzleConfigs: {},
    students: [],
    submissions: [],
    // Key format: `${date}|Y${yearLevel}|${promptId}` -> { [normalizedAnswer]: count }
    krillionCounts: {},
  };
}

let dbCache = null;

export function loadDb() {
  ensureDir();
  if (dbCache) return dbCache;
  if (!fs.existsSync(DB_PATH)) {
    dbCache = createInitialDb();
    saveDb(dbCache);
    return dbCache;
  }
  try {
    dbCache = JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
    if (!dbCache.settings) {
      dbCache = createInitialDb();
      saveDb(dbCache);
    }
    return dbCache;
  } catch {
    dbCache = createInitialDb();
    saveDb(dbCache);
    return dbCache;
  }
}

export function saveDb(db = dbCache) {
  ensureDir();
  dbCache = db;
  const tmp = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmp, DB_PATH);
}

export function getPublicSettings(db) {
  const { teacherPin, ...pub } = db.settings;
  return pub;
}
