// Maths Daily — Shared Bank Status, Deduplication & Date Window Helpers
// Pure ESM module used by both worker/index.js and server/index.js.

import { GENERATED_BANK } from './generatedBank.js';
import { PUZZLE_TYPES, PUZZLE_META, shiftDateStr } from './puzzleEngine.js';

export const MAX_ARCHIVE_DAYS = 3;
export const LOW_BANK_THRESHOLD = 5;

export function getMinArchiveDate(todayDate) {
  return shiftDateStr(todayDate, -MAX_ARCHIVE_DAYS);
}

export function isDateInStudentWindow(dateStr, todayDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return false;
  const minDate = getMinArchiveDate(todayDate);
  return dateStr >= minDate && dateStr <= todayDate;
}

export function getBankEntries(yearLevel, puzzleType) {
  if (puzzleType === 'curiosity') return GENERATED_BANK.curiosities || [];
  return GENERATED_BANK.puzzles?.[yearLevel]?.[puzzleType] || [];
}

export function pickNextUnusedBankEntry(yearLevel, puzzleType, usedHashesSet, usedItemIdsSet) {
  const entries = getBankEntries(yearLevel, puzzleType);
  for (const entry of entries) {
    if (usedHashesSet.has(entry.hash)) continue;
    if (entry.bankItemId && usedItemIdsSet.has(entry.bankItemId)) continue;
    return entry;
  }
  return null;
}

export function computeBankStatus(usedHashSet, usedItemIdSet) {
  const byGame = { 7: {}, 8: {}, 9: {} };
  const alerts = [];

  for (const yr of [7, 8, 9]) {
    for (const pt of PUZZLE_TYPES) {
      const entries = getBankEntries(yr, pt);
      const total = entries.length;
      let used = 0;
      for (const e of entries) {
        if (usedHashSet.has(e.hash) || (e.bankItemId && usedItemIdSet.has(e.bankItemId))) {
          used++;
        }
      }
      const remaining = Math.max(0, total - used);
      const lowAlert = remaining < LOW_BANK_THRESHOLD;
      byGame[yr][pt] = { total, used, remaining, lowAlert };
      if (lowAlert) {
        alerts.push({
          key: `Y${yr}|${pt}`,
          yearLevel: yr,
          puzzleType: pt,
          title: `Year ${yr} ${PUZZLE_META[pt].title}`,
          remaining,
          total,
        });
      }
    }
  }

  const curEntries = getBankEntries(0, 'curiosity');
  let curUsed = 0;
  for (const e of curEntries) {
    if (usedHashSet.has(e.hash) || (e.bankItemId && usedItemIdSet.has(e.bankItemId))) {
      curUsed++;
    }
  }
  const curRemaining = Math.max(0, curEntries.length - curUsed);
  const curLowAlert = curRemaining < LOW_BANK_THRESHOLD;
  if (curLowAlert) {
    alerts.push({
      key: 'curiosity',
      yearLevel: 0,
      puzzleType: 'curiosity',
      title: 'Daily Maths Curiosity',
      remaining: curRemaining,
      total: curEntries.length,
    });
  }

  return {
    threshold: LOW_BANK_THRESHOLD,
    hasLowAlert: alerts.length > 0,
    alerts,
    byGame,
    curiosity: {
      total: curEntries.length,
      used: curUsed,
      remaining: curRemaining,
      lowAlert: curLowAlert,
    },
  };
}
