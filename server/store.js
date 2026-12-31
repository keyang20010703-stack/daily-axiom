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
      platformName: 'Maths Daily',
      schoolSubtitle: 'Year 7–9 Daily Maths Quiz',
      teacherPin: '2026',
      enabledPuzzles: [...PUZZLE_TYPES],
      allowArchive: true,
      allowCustomNames: true,
      profanityFilter: true,
      krillionTimerSec: 60,
    },
    dailyAssignments: {},
    usedPuzzleHashes: {},
    puzzleConfigs: {},
    students: [],
    submissions: [],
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
    if (!dbCache.settings) dbCache = createInitialDb();
    if (!dbCache.dailyAssignments) dbCache.dailyAssignments = {};
    if (!dbCache.usedPuzzleHashes) dbCache.usedPuzzleHashes = {};
    if (dbCache.settings.platformName === 'THE DAILY AXIOM') {
      dbCache.settings.platformName = 'Maths Daily';
      dbCache.settings.schoolSubtitle = 'Year 7–9 Daily Maths Quiz';
    }
    if (!dbCache.settings.krillionTimerSec) dbCache.settings.krillionTimerSec = 60;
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
