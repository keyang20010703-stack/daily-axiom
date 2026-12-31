# AGENTS.md — AI Collaboration & Engineering Rules for Maths Daily

**Maths Daily** (repo: `daily-axiom`) is a **100% English**, NYT-Games-inspired Daily Maths & Logic Quiz platform built for Scotch College Year 7, Year 8, and Year 9 Mathematics classrooms.

## Non-Negotiable Engineering & Content Rules (All AI Agents Must Follow)

1. **ZERO REPEAT PUZZLES — EVER (Strict Global Invariant)**:
   - **No puzzle may EVER be repeated** across any of the 5 games (`Numble` [`equationle`], `Math Krillion` [`krillion`], `Target 24` [`target24`], `Calcudoku Grid` [`calcudoku`], `Murdoku Mystery` [`murdoku`]) or `Maths Curiosity` (`curiosity`), for any year level.
   - Every puzzle has a canonical deduplication hash stored permanently in the `used_puzzle_hashes` table.
   - **NEVER delete rows from `used_puzzle_hashes`**, even when expired daily puzzle payloads older than 3 days are pruned from `daily_assignments`.
   - Whenever replenishing or adding questions to the question banks (`shared/iceemBank.js`, `shared/krillionBank.js`, `shared/curiosityBank.js`), always generate **completely new items** and verify zero hash collisions against both existing bank entries and any previously used hashes.

2. **Midnight Auto-Rollover & Manual Teacher Lock**:
   - Daily puzzles automatically roll over at **00:00 `Australia/Melbourne` time**, drawing the next unused puzzle per `(yearLevel, puzzleType)` from the pre-built curriculum bank.
   - If a teacher manually edits, replaces, or locks a date's puzzle in Teacher Studio (`manual_lock = 1`), automatic midnight rollover **MUST NEVER overwrite** that date's assignment.

3. **3-Day Playable Archive & Auto-Pruning**:
   - Students may play **today + the past 3 days** only (`[today - 3 days, today]`).
   - Full puzzle payloads older than 3 days in `daily_assignments` (and expired `krillion_counts` / `puzzle_configs`) are automatically pruned, while `used_puzzle_hashes` is retained permanently for deduplication and `students` / `submissions` remain intact for season leaderboards.

4. **Low Question Bank Alert (< 5 Days Remaining)**:
   - Teacher Studio must continuously monitor remaining unused days for every `(yearLevel, puzzleType)` and `curiosity`.
   - Whenever **fewer than 5 days** remain in any bank queue, Teacher Studio must prominently display a low-bank warning badge/banner prompting bank replenishment.

5. **ICE-EM Year 7–9 Curriculum Alignment (Challenging, Never Off-Syllabus)**:
   - Every puzzle is strictly aligned to **ICE-EM Mathematics 4th Edition (Year 7, Year 8, Year 9)** — calibrated **above standard textbook routine exercises** (like ICE-EM Challenge Exercises) while **never exceeding the year level's syllabus**.
   - Separate puzzles and separate leaderboards per Year level (Year 7, Year 8, Year 9).
   - **Student Identity & Privacy**: Students sign in with Year Level + **`Your Name`** (strictly `^[A-Z]{2}[0-9][A-Z]{2}$` = 2 uppercase letters + 1 digit + 2 uppercase letters, e.g., `HP7RF` for Harry Potter in 7RF) + **`Nickname`** (`Appropriate name only`, protected by high-strength multilingual deterministic + Cloudflare Workers AI moderation). `Your Name` (`realName`) is strictly private — **NEVER returned on public/student/leaderboard endpoints**, visible **ONLY** inside Teacher Studio where teachers can inspect every Year 7/8/9 student's `Your Name` ↔ `Nickname` mapping and delete any student's saved account at any time.

6. **Game-Specific Rules**:
   - **Numble** (internal key `equationle`): Wordle-style daily maths equation deduction. Includes an optional interactive visual tutorial modal (never forced on entry), clear color-coded feedback (Green = Right spot, Amber = Wrong place, Slate = Not in equation) AND enlarged high-contrast status symbols (`✓`, `↔`, `×`) on tiles.
   - **Math Krillion** (internal key `krillion`): **5 unique prompts per day**, **60-second countdown timer per question**, wide variety of prompt archetypes (numeric, algebraic, geometric, statistical, probability, logic, and open-ended conceptual short-answer questions). Uses a **3-tier Hybrid Judge**: deterministic math evaluator → curated ICE-EM glossary → Cloudflare Workers AI (`env.AI`) verifier with answer normalization for rarity depth scoring.
   - **Murdoku Mystery** (internal key `murdoku`): Cozy, zero-gore school-safe whodunit using a clean, uncluttered set of repeatable manor furniture (**sittable** `Chair` & `Sofa` that guests can sit on; **blocking** `Bookcase`, `Vase`, `Table` clustered in multiples per room; zero one-off decorative clutter) + set-based positive/negative seating & furniture clues (`sitting on a Chair`, `NOT next to any Bookcase`, `row with NO Vases`) combined with rich ICE-EM mathematical coordinate, symmetry, divisibility, parity, Pythagorean distance, and algebraic vault lock clues.
   - **Maths Curiosity**: Daily non-repeating mathematical curiosity aligned with Years 7–9 (drawn from the non-repeating curiosity bank, never cycling every 5 days).

7. **100% English UI & Single Source of Truth**:
   - Every student-facing and teacher-facing string, tooltip, prompt, and share card must remain strictly English (Australian English preferred: `maths`, `trapezium`, `factorise`, `metres`).
   - `shared/` pure ESM modules are shared by BOTH `worker/index.js` (Cloudflare Workers + D1 + Workers AI) and `server/index.js` (local Express dev).

## Project Structure
- `shared/puzzleEngine.js` — Evaluators, uniqueness solvers, canonical puzzle hashing, Melbourne date helpers, and Murdoku/Calcudoku/Target 24/Numble builders.
- `shared/krillionBank.js` — Wide-variety ICE-EM Y7–9 Math Krillion bank (numeric + conceptual short-answer prompts, glossary matcher, and AI judge prompt builder).
- `shared/iceemBank.js` — Pre-built, non-repeating ICE-EM Y7–9 daily puzzle banks (Numble, Target 24, Calcudoku, Murdoku) + `curiosity` bank.
- `shared/profanity.js` & `shared/standings.js` — Safe nickname filtering and ranked standings helpers.
- `client/src/puzzles/` — `EquationleGame.tsx` (Numble), `KrillionGame.tsx`, `Target24Game.tsx`, `CalcudokuGame.tsx`, `MurdokuGame.tsx`.
- `worker/` — Cloudflare Worker (`worker/index.js`) + D1 SQLite schema (`worker/schema.sql`).
- `server/` — Local Express dev server (`:3060`).

## Key Commands
```bash
npm run install:all          # Install all dependencies
npm run dev                  # Local Express (:3060) + Vite (:5174)
npm run build                # Type-check & build client/dist
node tests/quality.mjs       # Audit puzzle uniqueness, solvability & zero-repeat invariants
npm run deploy               # Build frontend & deploy to Cloudflare Workers + D1
```
