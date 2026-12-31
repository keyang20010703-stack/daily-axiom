import React, { useEffect, useState } from 'react';
import { Trophy, Clock, Flame, RefreshCw, Award, Zap } from 'lucide-react';
import { api, formatTime } from '../api';
import type { LeaderboardRow, PuzzleMeta, PuzzleType, Student, YearLevel } from '../types';

interface Props {
  student: Student | null;
  todayDate: string;
  puzzleMeta: Record<PuzzleType, PuzzleMeta>;
}

export const LeaderboardView: React.FC<Props> = ({ student, todayDate, puzzleMeta }) => {
  const [year, setYear] = useState<YearLevel>(student?.yearLevel || 8);
  const [scope, setScope] = useState<'today' | 'overall'>('today');
  const [puzzle, setPuzzle] = useState<string>('all');
  const [sort, setSort] = useState<'score' | 'speed'>('score');
  const [entries, setEntries] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getLeaderboard({ year, scope, puzzle, sort, date: todayDate });
      setEntries(res.entries);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [year, scope, puzzle, sort, todayDate]);

  return (
    <div className="container">
      {/* Header */}
      <div
        className="paper-card"
        style={{
          padding: '22px 26px',
          marginBottom: 18,
          borderTop: '4px solid var(--ink)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 14,
        }}
      >
        <div>
          <h1 className="font-serif" style={{ margin: 0, fontSize: 28, fontWeight: 800 }}>
            Year {year} Leaderboard
          </h1>
          <p style={{ margin: '5px 0 0', fontSize: 14, color: 'var(--ink-soft)' }}>
            Year 7, Year 8, and Year 9 compete in completely separate divisions — switch between{' '}
            <strong>Top Score</strong> and <strong>Fastest Speed</strong>!
          </p>
        </div>

        {/* Strict Year 7 / 8 / 9 Switcher */}
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {([7, 8, 9] as YearLevel[]).map((yr) => (
            <button
              key={yr}
              type="button"
              className={`btn btn-sm ${year === yr ? 'btn-ink' : 'btn-outline'}`}
              onClick={() => setYear(yr)}
            >
              Year {yr}
            </button>
          ))}
          <button type="button" className="btn btn-outline btn-sm" onClick={load} title="Refresh">
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {/* Filter Strip: Scope + Sort Mode + Specific Puzzle */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            className={`btn btn-sm ${scope === 'today' ? 'btn-emerald' : 'btn-outline'}`}
            onClick={() => setScope('today')}
          >
            Today ({todayDate})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${scope === 'overall' ? 'btn-emerald' : 'btn-outline'}`}
            onClick={() => setScope('overall')}
          >
            Season Overall
          </button>

          {scope === 'today' && (
            <select
              className="select"
              style={{ width: 'auto', padding: '6px 12px', fontSize: 13 }}
              value={puzzle}
              onChange={(e) => setPuzzle(e.target.value)}
            >
              <option value="all">All Today's Puzzles Combined</option>
              {Object.values(puzzleMeta).map((pm) => (
                <option key={pm.id} value={pm.id}>
                  {pm.title}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Dual Metric Sort: Score vs Speed */}
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className={`btn btn-sm ${sort === 'score' ? 'btn-ink' : 'btn-outline'}`}
            onClick={() => setSort('score')}
          >
            <Trophy size={14} /> Rank by Score
          </button>
          <button
            type="button"
            className={`btn btn-sm ${sort === 'speed' ? 'btn-teal' : 'btn-outline'}`}
            onClick={() => setSort('speed')}
          >
            <Zap size={14} /> Rank by Speed
          </button>
        </div>
      </div>

      {sort === 'speed' && <p role="status" className="rules">{scope === 'today' ? 'Most puzzles solved first. Ties are broken by the shortest total time across all attempts.' : 'Fastest average time per solved puzzle. Players without a solve appear last.'}</p>}
      {/* Top 3 Highlight Cards */}
      {entries.length > 0 && (
        <div className="grid-3" style={{ marginBottom: 18 }}>
          {entries.slice(0, 3).map((row, idx) => {
            const medalColor = idx === 0 ? '#D99B26' : idx === 1 ? '#64748B' : '#B86B35';
            const isMe = student?.id === row.studentId;
            return (
              <div
                key={row.studentId}
                className="paper-card"
                style={{
                  padding: '18px 20px',
                  borderTop: `4px solid ${medalColor}`,
                  background: isMe ? 'var(--card-me-bg)' : 'var(--card)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span className="tag" style={{ color: medalColor, borderColor: `${medalColor}55` }}>
                    <Award size={12} /> #{idx + 1} IN YEAR {year}
                  </span>
                  <span className="tag">{row.className} · {row.puzzlesSolved} solved</span>
                </div>
                <div className="font-serif" style={{ fontSize: 21, fontWeight: 800 }}>
                  {row.name} {isMe && <span className="tag tag-emerald">YOU</span>}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 10 }}>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)', fontWeight: 700 }}>
                      {sort === 'speed' ? (scope === 'today' ? 'TOTAL TIME' : 'AVERAGE TIME') : 'TOTAL SCORE'}
                    </div>
                    <div className="font-mono" style={{ fontSize: 24, fontWeight: 800, color: sort === 'speed' ? 'var(--teal)' : 'var(--ink)' }}>
                      {sort === 'speed'
                        ? row.totalTimeSec > 0
                          ? formatTime(row.totalTimeSec)
                          : '—'
                        : row.score.toLocaleString()}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', fontSize: 12, color: 'var(--ink-soft)' }}>
                    <div className="font-mono">
                      {sort === 'speed' ? `${row.score} pts` : row.totalTimeSec > 0 ? `⏱ ${formatTime(row.totalTimeSec)}` : '—'}
                    </div>
                    <div style={{ color: 'var(--crimson)', fontWeight: 700 }}>
                      <Flame size={12} style={{ verticalAlign: 'middle' }} /> {row.streak}d streak
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Table */}
      <div className="paper-card" style={{ overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: 36, textAlign: 'center', color: 'var(--ink-muted)' }}>Loading rankings...</div>
        ) : entries.length === 0 ? (
          <div style={{ padding: 36, textAlign: 'center', color: 'var(--ink-muted)' }}>
            No entries yet for Year {year} under this filter. Complete a puzzle to claim #1!
          </div>
        ) : (
          <table className="ed-table">
            <thead>
              <tr>
                <th style={{ width: 70 }}>Rank</th>
                <th>Student</th>
                <th>Class</th>
                <th>Score</th>
                <th>{scope === 'today' ? 'Total time' : 'Average time'}</th>
                <th>Puzzles Solved</th>
                <th>Daily Streak</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((row, idx) => {
                const isMe = student?.id === row.studentId;
                return (
                  <tr key={row.studentId} style={isMe ? { background: 'var(--row-me-bg)' } : undefined}>
                    <td className="font-mono" style={{ fontWeight: 800 }}>#{idx + 1}</td>
                    <td>
                      <strong>{row.name}</strong>{' '}
                      {isMe && <span className="tag tag-emerald">YOU</span>}
                    </td>
                    <td><span className="tag">{row.className}</span></td>
                    <td className="font-mono" style={{ fontWeight: 800, color: 'var(--ink)' }}>
                      {row.score.toLocaleString()}
                    </td>
                    <td className="font-mono" style={{ color: 'var(--teal)', fontWeight: 700 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={13} /> {row.totalTimeSec > 0 ? formatTime(row.totalTimeSec) : '—'}
                      </span>
                    </td>
                    <td className="font-mono">{row.puzzlesSolved}</td>
                    <td className="font-mono" style={{ color: 'var(--crimson)', fontWeight: 700 }}>
                      <Flame size={13} style={{ verticalAlign: 'middle' }} /> {row.streak}d
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
