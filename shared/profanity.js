// Shared profanity filter & school-safe nickname helper

const BLOCKED_WORDS = [
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'cunt', 'dick', 'cock',
  'pussy', 'slut', 'whore', 'fag', 'nigger', 'nigga', 'retard', 'penis',
  'vagina', 'boob', 'porn', 'sex', 'nazi', 'hitler', 'kill', 'suicide',
  'crap', 'damn', 'hell', 'wanker', 'bollocks', 'twat', 'prick', 'arse',
  'dumbass', 'jackass', 'stfu', 'wtf', 'lmfao', 'milf', 'bdsm', 'hentai',
];

const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i' };

export function containsProfanity(raw) {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[013457@$!]/g, (c) => LEET[c] || c)
    .replace(/[^a-z]/g, '');
  if (!cleaned) return false;
  return BLOCKED_WORDS.some((w) => cleaned.includes(w));
}

export function sanitizeName(raw) {
  return String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 22);
}

const ADJ = [
  'Clever', 'Swift', 'Sharp', 'Bright', 'Prime', 'Golden', 'Calm', 'Bold',
  'Keen', 'Noble', 'Clear', 'Lucky', 'Vivid', 'Smart', 'Sage', 'Crisp',
];
const NOUN = [
  'Euler', 'Gauss', 'Hypatia', 'Pascal', 'Noether', 'Fermat', 'Fox', 'Owl',
  'Finch', 'Falcon', 'Compass', 'Prism', 'Cipher', 'Solver', 'Vector', 'Axiom',
];

export function randomSafeName() {
  const a = ADJ[Math.floor(Math.random() * ADJ.length)];
  const b = NOUN[Math.floor(Math.random() * NOUN.length)];
  const n = Math.floor(10 + Math.random() * 89);
  return `${a}${b}${n}`;
}
