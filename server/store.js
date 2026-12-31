import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PUZZLE_TYPES, getTodayDateString } from '../shared/puzzleEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function createInitialDb() {
  const today = getTodayDateString();
  // Seed a few realistic demo students across Year 7, 8, and 9 so each Year's leaderboard feels alive immediately!
  const demoStudents = [
    { id: 'stu-y7-1', name: 'OliverK', yearLevel: 7, className: '7A', totalScore: 1840, solvedCount: 3, streak: 4, lastPlayedDate: today, createdAt: new Date().toISOString() },
    { id: 'stu-y7-2', name: 'MayaW', yearLevel: 7, className: '7B', totalScore: 1620, solvedCount: 3, streak: 2, lastPlayedDate: today, createdAt: new Date().toISOString() },
    { id: 'stu-y8-1', name: 'LiamT', yearLevel: 8, className: '8A', totalScore: 2150, solvedCount: 4, streak: 5, lastPlayedDate: today, createdAt: new Date().toISOString() },
    { id: 'stu-y8-2', name: 'ChloeH', yearLevel: 8, className: '8C', totalScore: 1930, solvedCount: 3, streak: 3, lastPlayedDate: today, createdAt: new Date().toISOString() },
    { id: 'stu-y9-1', name: 'EthanP', yearLevel: 9, className: '9A', totalScore: 2380, solvedCount: 4, streak: 6, lastPlayedDate: today, createdAt: new Date().toISOString() },
    { id: 'stu-y9-2', name: 'SiennaM', yearLevel: 9, className: '9B', totalScore: 2040, solvedCount: 3, streak: 4, lastPlayedDate: today, createdAt: new Date().toISOString() },
  ];

  const demoSubmissions = [
    { id: 'sub-d1', date: today, yearLevel: 7, puzzleType: 'equationle', studentId: 'stu-y7-1', studentName: 'OliverK', className: '7A', score: 850, timeSec: 94, attempts: 3, won: true, isArchive: false, details: { attempts: 3 }, timestamp: new Date().toISOString() },
    { id: 'sub-d2', date: today, yearLevel: 7, puzzleType: 'target24', studentId: 'stu-y7-1', studentName: 'OliverK', className: '7A', score: 990, timeSec: 128, attempts: 3, won: true, isArchive: false, details: { rounds: 3 }, timestamp: new Date().toISOString() },
    { id: 'sub-d3', date: today, yearLevel: 7, puzzleType: 'equationle', studentId: 'stu-y7-2', studentName: 'MayaW', className: '7B', score: 780, timeSec: 112, attempts: 4, won: true, isArchive: false, details: { attempts: 4 }, timestamp: new Date().toISOString() },
    { id: 'sub-d4', date: today, yearLevel: 8, puzzleType: 'equationle', studentId: 'stu-y8-1', studentName: 'LiamT', className: '8A', score: 920, timeSec: 81, attempts: 3, won: true, isArchive: false, details: { attempts: 3 }, timestamp: new Date().toISOString() },
    { id: 'sub-d5', date: today, yearLevel: 8, puzzleType: 'murdoku', studentId: 'stu-y8-1', studentName: 'LiamT', className: '8A', score: 1230, timeSec: 165, attempts: 1, won: true, isArchive: false, details: { solved: true }, timestamp: new Date().toISOString() },
    { id: 'sub-d6', date: today, yearLevel: 8, puzzleType: 'equationle', studentId: 'stu-y8-2', studentName: 'ChloeH', className: '8C', score: 840, timeSec: 103, attempts: 4, won: true, isArchive: false, details: { attempts: 4 }, timestamp: new Date().toISOString() },
    { id: 'sub-d7', date: today, yearLevel: 9, puzzleType: 'equationle', studentId: 'stu-y9-1', studentName: 'EthanP', className: '9A', score: 960, timeSec: 76, attempts: 2, won: true, isArchive: false, details: { attempts: 2 }, timestamp: new Date().toISOString() },
    { id: 'sub-d8', date: today, yearLevel: 9, puzzleType: 'calcudoku', studentId: 'stu-y9-1', studentName: 'EthanP', className: '9A', score: 1420, timeSec: 215, attempts: 1, won: true, isArchive: false, details: { size: 6 }, timestamp: new Date().toISOString() },
    { id: 'sub-d9', date: today, yearLevel: 9, puzzleType: 'equationle', studentId: 'stu-y9-2', studentName: 'SiennaM', className: '9B', score: 870, timeSec: 98, attempts: 3, won: true, isArchive: false, details: { attempts: 3 }, timestamp: new Date().toISOString() },
  ];

  return {
    settings: {
      platformName: 'THE DAILY AXIOM',
      schoolSubtitle: 'Year 7–9 Daily Math & Logic Club',
      teacherPin: '2026',
      enabledPuzzles: [...PUZZLE_TYPES], // Teacher can toggle any subset on/off!
      allowArchive: true,
      allowCustomNames: true,
      profanityFilter: true,
      krillionTimerSec: 0, // 0 = untimed/speed-tracked, or 25/45 for Krillion blitz clock
    },
    // Key format: `${date}|Y${yearLevel}|${puzzleType}` -> { seedOffset, customOverride }
    puzzleConfigs: {},
    students: demoStudents,
    submissions: demoSubmissions,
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
