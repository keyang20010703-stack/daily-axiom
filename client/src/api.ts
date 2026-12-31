import type {
  AdminOverview,
  AdminSettings,
  BootstrapData,
  DailyOverview,
  LeaderboardRow,
  PuzzleType,
  Student,
  SubmitResponse,
  YearLevel,
} from './types';

async function req<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  bootstrap: () => req<BootstrapData>('/api/bootstrap'),

  signIn: (payload: { name: string; realName: string; yearLevel: YearLevel; forceRandom?: boolean }) =>
    req<{ student: Student }>('/api/students/signin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getStudent: (id: string) => req<{ student: Student }>(`/api/students/${id}`),

  getDaily: (date: string, year: YearLevel, studentId = '') =>
    req<DailyOverview>(
      `/api/daily?date=${encodeURIComponent(date)}&year=${year}&studentId=${encodeURIComponent(studentId)}`
    ),

  getPuzzle: <T>(puzzleType: PuzzleType, date: string, year: YearLevel) =>
    req<{ puzzle: T }>(`/api/puzzle/${puzzleType}?date=${encodeURIComponent(date)}&year=${year}`),

  checkEquationle: (payload: { date: string; yearLevel: YearLevel; guess: string; attemptNumber: number }) =>
    req<{
      ok: boolean;
      guess: string;
      states: Array<'correct' | 'present' | 'absent'>;
      won: boolean;
      revealedSolution?: string;
    }>('/api/puzzle/equationle/guess', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  checkKrillion: (payload: { date: string; yearLevel: YearLevel; promptId: string; answer: string }) =>
    req<{
      valid: boolean;
      normalized?: string;
      reason: string;
      depth: number;
      rarityLabel: string;
      peerMatches: number;
      totalPeers: number;
      aiVerified?: boolean;
    }>('/api/puzzle/krillion/check', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  checkTarget24: (payload: { date: string; yearLevel: YearLevel; roundIndex: number; expression: string }) =>
    req<{ valid: boolean; reason?: string; normalized?: string }>('/api/puzzle/target24/check', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  hintTarget24: (payload: { date: string; yearLevel: YearLevel; roundIndex: number }) =>
    req<{ hint: string; sampleSolution: string }>('/api/puzzle/target24/hint', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  checkCalcudoku: (payload: { date: string; yearLevel: YearLevel; board: number[][] }) =>
    req<{ solved: boolean; wrongCells: Array<[number, number]>; complete: boolean }>('/api/puzzle/calcudoku/check', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyMurdoku: (payload: {
    date: string;
    yearLevel: YearLevel;
    placements: Array<{ suspectId: string; row: number; col: number }>;
    accusedCulpritId: string;
    vaultCode: string;
  }) =>
    req<{
      solved: boolean;
      correctPlacements: number;
      totalSuspects: number;
      culpritRight: boolean;
      vaultRight: boolean;
      wrongSuspectIds: string[];
      culpritName?: string;
    }>('/api/puzzle/murdoku/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitCompletion: (payload: {
    studentId: string;
    date: string;
    puzzleType: PuzzleType;
    score: number;
    timeSec: number;
    attempts: number;
    won: boolean;
    details?: Record<string, unknown>;
  }) =>
    req<SubmitResponse>('/api/submissions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getLeaderboard: (params: {
    year: YearLevel;
    scope: 'today' | 'overall';
    puzzle: string;
    sort: 'score' | 'speed';
    date: string;
  }) =>
    req<{ entries: LeaderboardRow[] }>(
      `/api/leaderboard?year=${params.year}&scope=${params.scope}&puzzle=${encodeURIComponent(params.puzzle)}&sort=${params.sort}&date=${encodeURIComponent(params.date)}`
    ),

  // Admin
  verifyAdmin: (pin: string) =>
    req<{ ok: boolean }>('/api/admin/verify', { method: 'POST', body: JSON.stringify({ pin }) }),

  getAdminOverview: (pin: string, date: string) =>
    req<AdminOverview>(`/api/admin/overview?date=${encodeURIComponent(date)}`, {
      headers: { 'x-teacher-pin': pin },
    }),

  updateAdminSettings: (pin: string, patch: Partial<AdminSettings>) =>
    req<{ settings: AdminSettings }>('/api/admin/settings', {
      method: 'PUT',
      headers: { 'x-teacher-pin': pin },
      body: JSON.stringify(patch),
    }),

  rerollPuzzle: (pin: string, payload: { date: string; yearLevel: YearLevel; puzzleType: PuzzleType }) =>
    req<{ puzzle: Record<string, unknown> }>('/api/admin/puzzle/reroll', {
      method: 'POST',
      headers: { 'x-teacher-pin': pin },
      body: JSON.stringify(payload),
    }),

  overridePuzzle: (
    pin: string,
    payload: {
      date: string;
      yearLevel: YearLevel;
      puzzleType: PuzzleType;
      customOverride: Record<string, unknown> | null;
    }
  ) =>
    req<{ puzzle: Record<string, unknown> }>('/api/admin/puzzle/override', {
      method: 'PUT',
      headers: { 'x-teacher-pin': pin },
      body: JSON.stringify(payload),
    }),

  updateStudent: (pin: string, id: string, patch: { name?: string; className?: string; yearLevel?: YearLevel }) =>
    req<{ student: Student }>(`/api/admin/students/${id}`, {
      method: 'PUT',
      headers: { 'x-teacher-pin': pin },
      body: JSON.stringify(patch),
    }),

  deleteStudent: (pin: string, id: string) =>
    req<{ ok: boolean }>(`/api/admin/students/${id}`, {
      method: 'DELETE',
      headers: { 'x-teacher-pin': pin },
    }),

  bulkDeleteStudents: (pin: string, ids: string[]) =>
    req<{ ok: boolean; deletedCount: number }>('/api/admin/students/bulk-delete', {
      method: 'POST',
      headers: { 'x-teacher-pin': pin },
      body: JSON.stringify({ ids }),
    }),

  resetLeaderboard: (pin: string, yearLevel: 'ALL' | YearLevel) =>
    req<{ ok: boolean }>('/api/admin/leaderboard/reset', {
      method: 'POST',
      headers: { 'x-teacher-pin': pin },
      body: JSON.stringify({ yearLevel }),
    }),
};

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}
