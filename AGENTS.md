# AGENTS.md — AI Collaboration Guide for THE DAILY AXIOM

**THE DAILY AXIOM** is a **100% English**, NYT-Games-inspired Daily Math & Logic Puzzle platform built for Year 7, Year 8, and Year 9 secondary math classrooms.

## Core Design Principles
1. **100% English UI & Content**: Every student-facing page, puzzle prompt, clue, leaderboard, share card, and Teacher Studio screen must remain strictly English.
2. **Cozy, School-Safe Mystery**: Murdoku Mystery puzzles use classic zero-gore detective whodunits (e.g., Missing Golden Compass, Vanished Observatory Key) — never violence or horror.
3. **Strict Year 7 / Year 8 / Year 9 Separation**:
   - Separate daily puzzles & separate leaderboards per Year level.
   - Same puzzle structure/theme each day across Year 7 & Year 8 (and Year 9), calibrated in mathematical & logical difficulty.
4. **Single Source of Truth**: `shared/puzzleEngine.js` and `shared/profanity.js` are pure ESM modules imported by BOTH `server/index.js` (local Express dev) and `worker/index.js` (Cloudflare Workers + D1 production). Daily rollover uses `Australia/Melbourne` midnight.

## Project Structure
- `shared/puzzleEngine.js` — Deterministic daily puzzle generators, uniqueness solvers (Calcudoku & Murdoku CSP), safe arithmetic parser, and open-ended Krillion math validators.
- `client/src/puzzles/` — `EquationleGame.tsx`, `KrillionGame.tsx`, `Target24Game.tsx`, `CalcudokuGame.tsx`, `MurdokuGame.tsx`
- `client/src/components/` — `DailyHub.tsx`, `LeaderboardView.tsx`, `TeacherStudio.tsx`, `CompletionModal.tsx`, `SignInView.tsx`, `Navbar.tsx`
- `server/` — Local Express 5 dev server (`:3060`)
- `worker/` — Cloudflare Worker (`worker/index.js`) + D1 SQLite schema (`worker/schema.sql`)

## Key Commands
```bash
npm run install:all   # Install all dependencies
npm run dev           # Local Express (:3060) + Vite (:5174)
npm run build         # Type-check & build client/dist
npm run deploy        # Build frontend & deploy to Cloudflare Workers + D1
```
