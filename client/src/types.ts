export type PuzzleType = 'equationle' | 'krillion' | 'target24' | 'calcudoku' | 'murdoku';
export type YearLevel = 7 | 8 | 9;

export interface PuzzleMeta {
  id: PuzzleType;
  title: string;
  tagline: string;
  badge: string;
  accent: string;
  estTime: string;
}

export interface PublicSettings {
  platformName: string;
  schoolSubtitle: string;
  enabledPuzzles: PuzzleType[];
  allowArchive: boolean;
  allowCustomNames: boolean;
  profanityFilter: boolean;
  krillionTimerSec: number;
}

export interface AdminSettings extends PublicSettings {
  teacherPin: string;
}

export interface BootstrapData {
  settings: PublicSettings;
  todayDate: string;
  minArchiveDate?: string;
  maxArchiveDays?: number;
  puzzleTypes: PuzzleType[];
  puzzleMeta: Record<PuzzleType, PuzzleMeta>;
}

export interface Student {
  id: string;
  name: string;
  realName?: string; // Teacher-only private identifier (never returned on student/public endpoints)
  yearLevel: YearLevel;
  className: string;
  totalScore: number;
  solvedCount: number;
  streak: number;
  lastPlayedDate: string;
}

export interface SubmissionRecord {
  id: string;
  date: string;
  yearLevel: YearLevel;
  puzzleType: PuzzleType;
  studentId: string;
  studentName: string;
  studentRealName?: string; // Teacher-only
  className: string;
  score: number;
  timeSec: number;
  attempts: number;
  won: boolean;
  isArchive: boolean;
  details: Record<string, unknown>;
  timestamp: string;
}

export interface DailyCard extends PuzzleMeta {
  solvedTodayCount: number;
  mySubmission: SubmissionRecord | null;
  fastestRecord: { name: string; timeSec: number } | null;
  topScoreRecord: { name: string; score: number } | null;
}

export interface DailyCuriosity {
  id: string;
  q: string;
  a: string;
  yearTag?: string;
}

export interface DailyOverview {
  date: string;
  todayDate: string;
  minArchiveDate?: string;
  isArchive: boolean;
  yearLevel: YearLevel;
  curiosity?: DailyCuriosity;
  cards: DailyCard[];
}

export interface SubmitResponse {
  submission: SubmissionRecord;
  student: Student;
  alreadySubmitted: boolean;
  scoreRank: number | null;
  speedRank: number | null;
  totalInYear: number;
}

export interface LeaderboardRow {
  studentId: string;
  name: string;
  className: string;
  yearLevel: YearLevel;
  score: number;
  totalTimeSec: number;
  avgTimeSec: number;
  puzzlesSolved: number;
  streak: number;
}

// Puzzle Payloads
export interface EquationlePuzzle {
  type: 'equationle';
  date: string;
  yearLevel: YearLevel;
  length: number;
  maxAttempts: number;
  hint: string;
  solution?: string;
  isCustom?: boolean;
}

export interface KrillionPrompt {
  id: string;
  tier: string;
  family: string;
  isShortAnswer?: boolean;
  prompt: string;
  placeholder: string;
  hint: string;
  params: Record<string, unknown>;
}

export interface KrillionPuzzle {
  type: 'krillion';
  date: string;
  yearLevel: YearLevel;
  prompts: KrillionPrompt[];
  isCustom?: boolean;
}

export interface Target24Round {
  round: number;
  label: string;
  cards: number[];
  target: number;
  hasHint?: boolean;
  sampleSolution?: string;
}

export interface Target24Puzzle {
  type: 'target24';
  date: string;
  yearLevel: YearLevel;
  rounds: Target24Round[];
  isCustom?: boolean;
}

export interface CalcudokuCage {
  id: number;
  cells: Array<[number, number]>;
  op: string;
  target: number;
  label: string;
}

export interface CalcudokuPuzzle {
  type: 'calcudoku';
  date: string;
  yearLevel: YearLevel;
  size: number;
  cages: CalcudokuCage[];
  solution?: number[][];
}

export interface MurdokuSuspect {
  id: string;
  name: string;
  short: string;
  color: string;
  role: string;
}

export interface MurdokuRoom {
  id: string;
  name: string;
  bg: string;
  floor?: string;
  landmark: string;
  icon?: string;
}

export interface MurdokuObject {
  id: string;
  roomId: number;
  icon: string;
  name: string;
  row: number;
  col: number;
  blocking: boolean;
  sittable?: boolean;
  isArtifact: boolean;
}

export interface MurdokuLandmark {
  roomId: number;
  name: string;
  isArtifact: boolean;
  row: number;
  col: number;
}

export interface MurdokuClueItem {
  tag: 'RULE' | 'ROOM' | 'SEAT' | 'SPATIAL' | 'MATH';
  text: string;
}

export interface MurdokuPuzzle {
  type: 'murdoku';
  date: string;
  yearLevel: YearLevel;
  size: number;
  caseTitle: string;
  caseStory: string;
  artifactName: string;
  artifactRoomName: string;
  suspects: MurdokuSuspect[];
  rooms: MurdokuRoom[];
  roomGrid: number[][];
  objects?: MurdokuObject[];
  landmarks: MurdokuLandmark[];
  clues: string[];
  clueItems?: MurdokuClueItem[];
  vaultFormula?: string;
  vaultAnswer?: number;
  solution?: Array<{ suspectId: string; row: number; col: number }>;
  culpritId?: string;
  isCustom?: boolean;
}

export interface BankCounter {
  total: number;
  used: number;
  remaining: number;
  lowAlert: boolean;
}

export interface BankAlertItem {
  key: string;
  yearLevel: number;
  puzzleType: string;
  title: string;
  remaining: number;
  total: number;
}

export interface BankStatus {
  threshold: number;
  hasLowAlert: boolean;
  alerts: BankAlertItem[];
  byGame: Record<YearLevel, Record<PuzzleType, BankCounter>>;
  curiosity: BankCounter;
}

export interface AdminOverview {
  date: string;
  todayDate: string;
  minArchiveDate?: string;
  settings: AdminSettings;
  puzzleMeta: Record<PuzzleType, PuzzleMeta>;
  previews: Record<PuzzleType, Record<YearLevel, Record<string, unknown>>>;
  curiosity?: DailyCuriosity;
  bankStatus?: BankStatus;
  students: Student[];
  recentSubmissions: SubmissionRecord[];
}
