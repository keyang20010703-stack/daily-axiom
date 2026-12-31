// High-strength multilingual profanity & inappropriate nickname filter + Real Name (Initials + Class) validator
// Layer 1: Deterministic multi-script, mixed-language, leetspeak & separator-resistant filter (0ms)
// Layer 2: Cloudflare Workers AI strict school-safety moderator (all languages & coded slang)

export const REAL_NAME_REGEX = /^[A-Z]{2}[0-9][A-Z]{2}$/;

export function isValidRealName(raw) {
  return REAL_NAME_REGEX.test(String(raw ?? ''));
}

// Substring-matched Latin words (unambiguous inappropriate / profane / sexual / slur / hate / drug terms across languages)
const LATIN_SUBSTRINGS = [
  // English profanity, sexual, anatomical, slurs, violence, drugs
  'fuck', 'fukc', 'fcku', 'phuck', 'fuq', 'shit', 'shyt', 'bitch', 'biatch', 'asshole', 'arsehole',
  'bastard', 'cunt', 'kunt', 'dick', 'd1ck', 'cock', 'c0ck', 'pussy', 'pussies', 'slut', 'whore',
  'faggot', 'fagot', 'nigger', 'nigga', 'niga', 'chink', 'spic', 'kike', 'wetback', 'gook', 'retard',
  'penis', 'vagina', 'vulva', 'clitoris', 'scrotum', 'testicle', 'ballsack', 'boob', 'boobs', 'titties',
  'nipple', 'dildo', 'vibrator', 'orgasm', 'ejaculat', 'masturbat', 'blowjob', 'handjob', 'rimjob',
  'footjob', 'deepthroat', 'cumshot', 'jizz', 'semen', 'sperm', 'horny', 'porn', 'pornhub', 'xvideos',
  'xnxx', 'onlyfans', 'brazzers', 'hentai', 'ecchi', 'bdsm', 'fetish', 'milf', 'dilf', 'thot',
  'prostitut', 'hooker', 'stripper', 'escort', 'incest', 'pedophil', 'paedophil', 'molest', 'rapist',
  'rape', 'nazi', 'hitler', 'holocaust', 'swastika', 'suicide', 'killyourself', 'cocaine', 'heroin',
  'methamphet', 'wanker', 'bollocks', 'bellend', 'twat', 'prick', 'skank', 'douchebag', 'dumbass',
  'jackass', 'motherf', 'mofo', 'stfu', 'lmfao', 'butthole', 'buttplug', 'analsex', 'fisting',
  // Chinese Pinyin & mixed slang
  'caonima', 'cnmb', 'wcnm', 'mlgb', 'nmsl', 'shabi', 'shaobi', 'shadiao', 'jiba', 'dajiba', 'xiaojiba',
  'dajj', 'xiaojj', 'changjj', 'cujj', 'heijj', 'chijj', 'niubi', 'zhuangbi', 'doubi', 'erbi', 'sibi',
  'diaosi', 'diaomao', 'maobi', 'gouri', 'ganni', 'gansi', 'caoni', 'caosi', 'rini', 'sima', 'qusi',
  'gundan', 'chishi', 'lashi', 'goushi', 'naocan', 'zhizhang', 'ruozhi', 'baichi', 'feiwu', 'wangbadan',
  'chusheng', 'zazhong', 'biaozi', 'jianren', 'jianhuo', 'saohuo', 'jinv', 'piaochang', 'shejing',
  'dafeiji', 'luguan', 'shouyin', 'ziwei', 'zuoai', 'xingjiao', 'koujiao', 'gangjiao', 'rufang', 'naizi',
  'danai', 'piyan', 'yinjing', 'yindao', 'gaowan', 'seqing', 'huangpian', 'yuepao', 'guitou', 'baopi',
  'yangwei', 'zaoxie', 'wocao', 'wocao', 'tamade', 'nimade', 'nimabi', 'mabi', 'qnmd', 'ctmd', 'mdzz',
  // Spanish / Portuguese
  'puta', 'puto', 'putita', 'mierda', 'cono', 'verga', 'pendejo', 'cabron', 'joder', 'chinga',
  'chingar', 'polla', 'zorra', 'maricon', 'culero', 'pinche', 'caralho', 'porra', 'buceta', 'foder',
  // French
  'merde', 'putain', 'salope', 'connard', 'connasse', 'encule', 'enculer', 'chatte', 'foutre', 'nique',
  'niquer', 'bordel', 'couille', 'branleur', 'petasse',
  // German
  'scheisse', 'scheiss', 'arschloch', 'hurensohn', 'ficken', 'fotze', 'wichser', 'schwanz', 'nutte', 'schlampe',
  // Italian
  'cazzo', 'puttana', 'vaffanculo', 'stronzo', 'coglione', 'troia', 'minchia',
  // Japanese Romaji
  'chinko', 'chinchin', 'manko', 'oppai', 'kuso', 'yariman', 'kichigai', 'ecchi', 'bukkake', 'ahegao',
  // Korean Romaji
  'sibal', 'ssibal', 'shibal', 'byeongsin', 'byungsin', 'gaesaekki', 'jonna', 'boji', 'jaji', 'yadong',
  // Russian Romaji
  'blyat', 'blyad', 'cyka', 'suka', 'pizda', 'pizdec', 'nahui', 'nakhui', 'pidor', 'ebat', 'mudak',
  // Hindi / South Asian Romaji
  'madarchod', 'bhenchod', 'behenchod', 'chutiya', 'bhosdike', 'gandu', 'randi', 'harami', 'lund', 'chut',
];

// Short / token-bounded inappropriate slang (matched as standalone tokens, separated by punctuation/digits, or adjacent to CJK)
const SHORT_TOKENS = [
  'jj', 'jb', 'j8', 'sb', '2b', 'cnm', 'tmd', 'nmb', 'rnm', 'gnm', 'wtf', 'fuk', 'fck', 'fuc',
  'sht', 'dik', 'cok', 'cnt', 'cum', 'tit', 'tits', 'fap', 'sex', 'ass', 'arse', 'kkk', 'bbc',
  'anal', 'oral', 'nude', 'sexy', 'piss', 'poop', 'crap', 'turd', 'suck', 'hoe', 'pimp', 'thot',
  'weed', 'meth', 'bong', 'vape', 'porn', 'xxx', '69', '420', 'kys', 'nsfw', 'r34', 's3x',
];

// Non-Latin script blocklist (Chinese Simplified/Traditional, Japanese, Korean, Cyrillic, Arabic)
const MULTILINGUAL_SCRIPTS = [
  // Chinese (Simplified & Traditional)
  '傻逼', '傻比', '傻b', '沙雕', '煞笔', '煞b', '草泥马', '操你', '肏', '妈逼', '妈的', '他妈', '你妈',
  '死妈', '死全家', '全家死', '孤儿', '鸡巴', '鸡鸡', '鸡儿', '几把', '寄吧', '屌', '吊毛', '屄',
  '骚货', '贱人', '贱货', '婊子', '绿茶婊', '妓女', '嫖娼', '射精', '打飞机', '撸管', '手淫', '自慰',
  '做爱', '性交', '口交', '肛交', '乳房', '奶子', '大奶', '巨乳', '屁眼', '菊花', '阴茎', '阴道',
  '睾丸', '蛋蛋', '蛋疼', '裸体', '色情', '黄片', '约炮', '绿帽', '龟头', '包皮', '阳痿', '早泄',
  '白痴', '智障', '弱智', '脑残', '废物', '滚蛋', '滚粗', '去死', '吃屎', '拉屎', '狗屎', '王八蛋',
  '杂种', '畜生', '狗日', '干你', '干死', '草你', '草死', '操死', '日你', '日了狗', '逼样', '牛逼',
  '装逼', '吹牛逼', '撕逼', '逗逼', '二逼', '蠢货', '混蛋', '杂碎', '变态', '色狼', '淫荡', '高潮',
  '喷水', '肉棒', '大雕', '小雕', '操蛋', '他娘', '妈卖批', '卧槽', '我操', '我草', '我日', '我靠',
  '去你妈', '臭逼', '烂逼', '黑逼', '骚逼', '贱逼', '母狗', '公狗', '臭婊', '窑子', '卖淫', '吸毒',
  '大麻', '冰毒', '自杀', '杀人', '强奸', '轮奸', '猥亵', '痴汉', '老色批', '色批', '下头', '逼', '操',
  // Traditional Chinese variants
  '傻屄', '幹你', '幹死', '靠北', '靠腰', '雞巴', '雞雞', '幾把', '陰莖', '陰道', '睪丸', '色情', '黃片',
  '強姦', '猥褻', '賤人', '婊子', '廢物', '腦殘', '智障', '白癡', '滾蛋', '去死', '變態', '淫蕩', '約炮',
  // Japanese
  'ちんこ', 'ちんちん', 'チンコ', 'チンチン', 'まんこ', 'マンコ', 'おっぱい', 'オッパイ', 'くそ', 'クソ',
  'ばか', 'バカ', 'あほ', 'アホ', '死ね', 'しね', 'シネ', 'ファック', 'セックス', 'エロ', '変態',
  'きちがい', 'キチガイ', 'ぶす', 'ブス', '射精', '自慰', 'フェラ', 'アナル', 'レイプ', 'やりまん',
  // Korean
  '씨발', '시발', '씨빨', '병신', '개새끼', '새끼', '존나', '졸라', '미친', '보지', '자지', '섹스',
  '야동', 'ㅅㅂ', 'ㅆㅂ', 'ㅂㅅ', 'ㅈㄴ', '꺼져', '죽어', '창녀', '걸레', '느금마', '애미', '좆', '꼬추',
  // Russian / Cyrillic
  'бляд', 'блять', 'сука', 'пизд', 'хуй', 'хуя', 'хуе', 'ебат', 'ебан', 'нахуй', 'пидор', 'мудак',
  'гандон', 'шлюх', 'дроч', 'член', 'сиськ', 'жопа', 'дерьм',
  // Arabic
  'كس', 'زب', 'شرموط', 'قحب', 'طيز', 'نيك', 'منيك', 'عرص', 'خول', 'عاهر', 'زبي', 'كسك', 'ابن الكلب',
  // Explicit suggestive emojis
  '🍆', '🍑', '💦', '🖕', '🔞', '💩',
];

// Mixed CJK + Latin vulgar patterns (e.g. 大jj, 小jj, 大JB, 傻b, 操u, 吃d, etc.)
const MIXED_SCRIPT_REGEXES = [
  /[\u4e00-\u9fff]\s*(?:jj|jb|j8|d|b|bi|sb|cock|dick|sex|av)/i,
  /(?:jj|jb|j8|sb|cnm|nmsl|tmd)\s*[\u4e00-\u9fff]/i,
  /(?:da|xiao|chang|duan|cu|hei|ying|chi|tian)[\s._-]*(?:jj|jb|j8|jiba|diao)/i,
  /(?:j[\s._-]*j|j[\s._-]*b|j[\s._-]*8|s[\s._-]*b|c[\s._-]*n[\s._-]*m|n[\s._-]*m[\s._-]*s[\s._-]*l)(?:$|[^a-z])/i,
  /f[\s._*-]*u[\s._*-]*c[\s._*-]*k/i,
  /s[\s._*-]*h[\s._*-]*[i1!][\s._*-]*t/i,
  /b[\s._*-]*[i1!][\s._*-]*t[\s._*-]*c[\s._*-]*h/i,
  /c[\s._*-]*[o0][\s._*-]*c[\s._*-]*k/i,
  /d[\s._*-]*[i1!][\s._*-]*c[\s._*-]*k/i,
  /c[\s._*-]*u[\s._*-]*n[\s._*-]*t/i,
  /n[\s._*-]*[i1!][\s._*-]*g[\s._*-]*g/i,
  /p[\s._*-]*[o0][\s._*-]*r[\s._*-]*n/i,
];

const LEET = {
  '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g',
  '@': 'a', '$': 's', '!': 'i', '|': 'i', '+': 't',
};

function toHalfWidth(str) {
  return str.replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}

function normalizeBase(raw) {
  return toHalfWidth(String(raw || ''))
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .toLowerCase();
}

function stripLatinAccents(str) {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function containsProfanity(raw) {
  const base = normalizeBase(raw);
  if (!base.trim()) return false;

  const compact = base.replace(/[\s._\-*`~'"/\\|()[\]{}]+/g, '');
  const latinBase = stripLatinAccents(base);
  const latinCompact = stripLatinAccents(compact);

  // 1. Non-Latin script checks (Chinese, Japanese, Korean, Cyrillic, Arabic, suggestive emojis — NFC/NFKC preserved!)
  for (const term of MULTILINGUAL_SCRIPTS) {
    if (base.includes(term) || compact.includes(term)) return true;
  }

  // 2. Mixed CJK + Latin & spaced-out evasion patterns (e.g. 大jj, 小jb, f.u.c.k)
  for (const rx of MIXED_SCRIPT_REGEXES) {
    if (rx.test(base) || rx.test(compact) || rx.test(latinBase) || rx.test(latinCompact)) return true;
  }

  // 3. Leetspeak-decoded Latin substring checks (also collapse 3+ repeated letters e.g. fuuuuck)
  const decoded = latinBase.replace(/[01345789@$!|+]/g, (c) => LEET[c] || c);
  const asciiCompact = decoded.replace(/[^a-z]/g, '');
  const asciiCollapsed = asciiCompact.replace(/(.)\1{2,}/g, '$1$1');
  const asciiSingle = asciiCompact.replace(/(.)\1+/g, '$1');

  for (const w of LATIN_SUBSTRINGS) {
    if (asciiCompact.includes(w) || asciiCollapsed.includes(w) || (w.length >= 4 && asciiSingle.includes(w))) {
      return true;
    }
  }

  // 4. Token-bounded short slang (catches standalone "jj", "sb", "69", "420", "sex", "fuk", "cum", etc. without false positives inside normal English names)
  const rawTokens = base
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const decodedTokens = decoded
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const tokenSet = new Set([...rawTokens, ...decodedTokens]);

  for (const tok of SHORT_TOKENS) {
    if (tokenSet.has(tok)) return true;
  }

  // Also catch explicit 69 or 420 standalone or glued to vulgar suffixes, or pure "jj" embedded at end of a non-word like "bigjj"
  if (/(?:^|[^a-z])(big|small|long|huge|fat|tiny|my|ur|your)(jj|jb|pp|peepee|d|cock|dick)(?:$|[^a-z])/i.test(base)) {
    return true;
  }

  return false;
}

// Layer 2: Strict Multilingual Workers AI Moderator (catches novel coded slang across ALL languages!)
export async function moderateNicknameWithAI(aiBinding, rawNickname) {
  if (!aiBinding) return { safe: true, checkedByAI: false };
  const nick = String(rawNickname || '').trim().slice(0, 30);
  if (!nick) return { safe: false, reason: 'Nickname is empty.', checkedByAI: false };

  const systemPrompt = [
    'You are a VERY STRICT school-safety nickname moderator for a Year 7–9 secondary school (ages 12–15, Scotch College Melbourne).',
    'Evaluate the nickname across ALL languages and scripts (English, Chinese Simplified/Traditional, Pinyin, mixed Chinese-English slang like "大jj", "小jb", "大吊", "sb", Japanese, Korean, Spanish, French, German, Italian, Russian, Arabic, Hindi, leetspeak, homophones, numbers like 69/420, disguised sexual/anatomical/toilet/profane/slur/hate/drug/violent/bullying references).',
    'Be STRICT: if there is ANY sexual innuendo, anatomical slang, profanity, insult, slur, drug reference, or coded rude joke in ANY language or mixed language, mark safe=false.',
    'Allow clean ordinary names, math puns, animal/space/fantasy handles, and normal classroom-safe nicknames (e.g. "CleverEuler42", "HarryP", "MathsKing", "StarryFox").',
    'Return ONLY raw JSON: {"safe": true|false, "reason": "short 6-word reason"}',
  ].join('\n');

  const extractText = (res) => {
    if (typeof res === 'string') return res;
    if (res && typeof res === 'object') {
      if (typeof res.response === 'string') return res.response;
      if (Array.isArray(res.choices) && res.choices[0]?.message?.content) return res.choices[0].message.content;
    }
    return '';
  };

  try {
    const res = await aiBinding.run('@cf/meta/llama-3.1-8b-instruct', {
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Check this student nickname: "${nick}"` },
      ],
      max_tokens: 80,
    });
    const text = extractText(res).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end <= start) return { safe: true, checkedByAI: false };
    const parsed = JSON.parse(text.slice(start, end + 1));
    return {
      safe: Boolean(parsed.safe),
      reason: String(parsed.reason || ''),
      checkedByAI: true,
    };
  } catch {
    return { safe: true, checkedByAI: false };
  }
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
