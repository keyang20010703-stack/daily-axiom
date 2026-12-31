# THE DAILY AXIOM — Year 7–9 Daily Math & Logic Puzzles

**Live Public Site:** https://daily-axiom.loud-eals-v48.workers.dev  
**GitHub Repository:** https://github.com/keyang20010703-stack/daily-axiom

A 100% English daily mathematics & logic puzzle club inspired by **Wordle**, **Krillion**, **Target 24**, **Calcudoku**, and cozy school-safe **Murdoku Mystery**, hosted on Cloudflare Workers + D1 SQLite (Melbourne/Oceania region, rolling over at midnight Melbourne time).

> **For AI Assistants:** Read [AGENTS.md](./AGENTS.md) first for design rules, puzzle generator architecture, and deploy commands.

## 5 Daily Puzzle Engines
1. **Equationle** — Guess the hidden valid daily math equation in 6 tries.
2. **Math Krillion** — Open-ended math dive with **no single right answer**; rarer valid answers compared to same-year classmates dive deeper!
3. **Target 24** — 3 escalating rounds of multi-solution arithmetic card puzzles.
4. **Calcudoku Grid** — Verified unique-solution 4×4 (Year 7), 5×5 (Year 8), and 6×6 (Year 9) arithmetic Sudoku grids with Pencil Notes.
5. **Murdoku Mystery** — Cozy, zero-gore detective floor-plan deduction with spatial & math-logic clues (4×4 / 5×5 / 6×6).

## Year 7 / Year 8 / Year 9 Separation & Teacher Studio
- Strict separate puzzle tracks & separate leaderboards (ranking both **Score** and **Fastest Solve Speed**) for Year 7, Year 8, and Year 9.
- **Teacher Studio** (Default PIN: `2026`): toggle which puzzles are open today, preview Year 7/8/9 side-by-side for any date, 1-click **Re-Roll**, **Custom Override**, moderate nicknames, and review creative student submissions.

## Commands
```bash
npm run install:all   # Install all packages
npm run dev           # Local Express (:3060) + Vite (:5174)
npm run build         # Type-check & build production frontend
npm run deploy        # Build & deploy to Cloudflare Workers + D1
```
