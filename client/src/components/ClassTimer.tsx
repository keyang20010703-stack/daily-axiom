import { useEffect, useState } from 'react';
import type { AdminOverview, YearLevel, PuzzleType } from '../types';
import { api, formatTime } from '../api';

export function ClassTimer({ data }: { data: AdminOverview }) {
  const [year, setYear] = useState<YearLevel>(7);
  const [puzzle, setPuzzle] = useState<PuzzleType>(data.settings.enabledPuzzles[0] || 'equationle');
  const [minutes, setMinutes] = useState(5);
  const [end, setEnd] = useState(0);
  const [now, setNow] = useState(0);
  const [solved, setSolved] = useState<number | null>(null);
  const [offline, setOffline] = useState(false);
  const remaining = Math.max(0, Math.ceil((end - now) / 1000));
  const running = end > 0 && remaining > 0;

  useEffect(() => {
    if (!running) return;
    const watch = window.setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(watch);
  }, [running]);

  useEffect(() => {
    if (!end) return;
    let active = true;
    async function poll() {
      try {
        const res = await api.getLeaderboard({ year, puzzle, date: data.todayDate, sort: 'score', scope: 'today' });
        if (active) {
          setOffline(false);
          setSolved(res.entries.filter((r) => r.puzzlesSolved > 0).length);
        }
      } catch {
        if (active) setOffline(true);
      }
    }
    void poll();
    const watch = running ? window.setInterval(poll, 10000) : undefined;
    return () => {
      active = false;
      clearInterval(watch);
    };
  }, [year, puzzle, end, running, data.todayDate]);

  if (end) {
    return (
      <section className="projector">
        <strong>YEAR {year} · {data.todayDate}</strong>
        <h1 className="font-serif">{data.puzzleMeta[puzzle].title}</h1>
        <div className="font-mono">{remaining ? formatTime(remaining) : 'Time’s up!'}</div>
        <p>{offline ? 'Update paused. Check the connection.' : solved === null ? 'Checking progress…' : `${solved} solved today in Year ${year}`}</p>
        <button className="btn btn-outline" onClick={() => setEnd(0)}>Exit projector</button>
      </section>
    );
  }

  return (
    <section className="paper-card class-timer">
      <h2 className="font-serif">Class warm-up</h2>
      <p>Project a countdown and the number of Year {year} students who solved this puzzle today. Names stay hidden. This timer does not lock student devices.</p>
      <div>
        <label>
          Year
          <select value={year} onChange={(e) => setYear(Number(e.target.value) as YearLevel)}>
            {[7, 8, 9].map((n) => (
              <option key={n} value={n}>Year {n}</option>
            ))}
          </select>
        </label>
        <label>
          Puzzle
          <select value={puzzle} onChange={(e) => setPuzzle(e.target.value as PuzzleType)}>
            {data.settings.enabledPuzzles.map((id) => (
              <option key={id} value={id}>{data.puzzleMeta[id].title}</option>
            ))}
          </select>
        </label>
        <label>
          Minutes
          <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
            {[2, 3, 5, 8, 10, 15].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
        <button
          className="btn btn-ink"
          disabled={!data.settings.enabledPuzzles.includes(puzzle)}
          onClick={() => {
            const t = Date.now();
            setSolved(null);
            setNow(t);
            setEnd(t + 60000 * minutes);
          }}
        >
          Start projector
        </button>
      </div>
    </section>
  );
}
