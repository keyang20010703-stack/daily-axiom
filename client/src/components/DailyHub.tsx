import React from 'react';
import {
  CheckCircle2,
  Clock,
  Trophy,
  ChevronLeft,
  ChevronRight,
  Play,
  Flame,
  Sparkles,
  Calendar,
} from 'lucide-react';
import type { DailyOverview, PublicSettings, PuzzleType, Student } from '../types';
import { formatTime } from '../api';

interface DailyHubProps {
  daily: DailyOverview;
  settings: PublicSettings;
  student: Student;
  onChangeDate: (dateStr: string) => void;
  onOpenPuzzle: (puzzleType: PuzzleType) => void;
  onOpenLeaderboard: () => void;
}

function shiftDate(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + days);
  const yr = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  return `${yr}-${mo}-${da}`;
}

function formatReadableDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString('en-AU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export const DailyHub: React.FC<DailyHubProps> = ({
  daily,
  settings,
  student,
  onChangeDate,
  onOpenPuzzle,
  onOpenLeaderboard,
}) => {
  const solvedCount = daily.cards.filter((c) => c.mySubmission?.won).length;
  const canGoForward = daily.date < daily.todayDate;

  return (
    <div className="container">
      {/* Editorial Newspaper Masthead */}
      <div
        className="paper-card"
        style={{
          padding: '26px 28px',
          marginBottom: 22,
          borderTop: '4px solid var(--ink)',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span className="tag" style={{ background: 'var(--ink)', color: '#fff', borderColor: 'var(--ink)' }}>
                YEAR {student.yearLevel} EDITION
              </span>
              {daily.isArchive ? (
                <span className="tag tag-amber">ARCHIVE PRACTICE (UNRANKED)</span>
              ) : (
                <span className="tag tag-emerald">
                  <Sparkles size={11} /> TODAY'S OFFICIAL EDITION
                </span>
              )}
              <span className="tag">
                {solvedCount} / {daily.cards.length} Completed
              </span>
            </div>

            <h1 className="font-serif" style={{ margin: 0, fontSize: 32, fontWeight: 800 }}>
              {formatReadableDate(daily.date)}
            </h1>
            <p style={{ margin: '6px 0 0', color: 'var(--ink-soft)', fontSize: 14 }}>
              Welcome, <strong>{student.name}</strong>! Every puzzle below is freshly generated for{' '}
              <strong>Year {student.yearLevel}</strong> and ranks both your <strong>Score</strong> and{' '}
              <strong>Solve Speed</strong>.
            </p>
          </div>

          {/* Archive Date Navigation + Streak */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span className="tag tag-crimson" style={{ fontSize: 12, padding: '5px 11px' }}>
                <Flame size={13} /> {student.streak} Day Streak
              </span>
              <span className="tag tag-amber font-mono" style={{ fontSize: 12, padding: '5px 11px' }}>
                {student.totalScore.toLocaleString()} pts
              </span>
            </div>

            {settings.allowArchive && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => onChangeDate(shiftDate(daily.date, -1))}
                  title="Previous Day Archive"
                >
                  <ChevronLeft size={15} /> Prev Day
                </button>
                <span className="font-mono" style={{ fontSize: 12, color: 'var(--ink-soft)', padding: '0 4px', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Calendar size={13} /> {daily.date}
                </span>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={!canGoForward}
                  onClick={() => onChangeDate(shiftDate(daily.date, 1))}
                  title="Next Day"
                >
                  Next <ChevronRight size={15} />
                </button>
                {daily.isArchive && (
                  <button
                    type="button"
                    className="btn btn-ink btn-sm"
                    onClick={() => onChangeDate(daily.todayDate)}
                  >
                    Today
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Active Daily Puzzles Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
          gap: 18,
          marginBottom: 24,
        }}
      >
        {daily.cards.map((card) => {
          const done = Boolean(card.mySubmission);
          return (
            <div key={card.id} className="puzzle-card">
              {/* Top Accent Band */}
              <div style={{ height: 6, background: card.accent }} />

              <div style={{ padding: '20px 22px 18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span
                    className="tag"
                    style={{ background: `${card.accent}15`, color: card.accent, borderColor: `${card.accent}44` }}
                  >
                    {card.badge}
                  </span>
                  {done ? (
                    <span className="tag tag-emerald">
                      <CheckCircle2 size={12} /> {card.mySubmission?.won ? 'SOLVED' : 'PLAYED'}
                    </span>
                  ) : (
                    <span style={{ fontSize: 12, color: 'var(--ink-muted)', fontWeight: 600 }}>
                      ~{card.estTime}
                    </span>
                  )}
                </div>

                <h2 className="font-serif" style={{ margin: '0 0 6px', fontSize: 24, fontWeight: 800 }}>
                  {card.title}
                </h2>
                <p style={{ margin: '0 0 16px', fontSize: 14, color: 'var(--ink-soft)', lineHeight: 1.5 }}>
                  {card.tagline}
                </p>

                {/* Today's Year Highlights */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 8,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--paper)',
                    border: '1px solid var(--border)',
                    marginBottom: 16,
                    fontSize: 12,
                  }}
                >
                  <div>
                    <div style={{ color: 'var(--ink-muted)', fontSize: 11, fontWeight: 600 }}>
                      Year {student.yearLevel} Top Score
                    </div>
                    <div className="font-mono" style={{ fontWeight: 700, marginTop: 2 }}>
                      {card.topScoreRecord
                        ? `${card.topScoreRecord.score} (${card.topScoreRecord.name})`
                        : 'Be the first!'}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--ink-muted)', fontSize: 11, fontWeight: 600 }}>
                      Fastest Solve
                    </div>
                    <div className="font-mono" style={{ fontWeight: 700, marginTop: 2, color: card.accent }}>
                      {card.fastestRecord
                        ? `${formatTime(card.fastestRecord.timeSec)} (${card.fastestRecord.name})`
                        : '—'}
                    </div>
                  </div>
                </div>

                {done && card.mySubmission && (
                  <div
                    style={{
                      marginBottom: 14,
                      padding: '8px 12px',
                      borderRadius: 9,
                      background: '#e5f5ee',
                      color: '#136145',
                      fontSize: 13,
                      fontWeight: 700,
                      display: 'flex',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span>Your Score: {card.mySubmission.score}</span>
                    <span className="font-mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={13} /> {formatTime(card.mySubmission.timeSec)}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onOpenPuzzle(card.id)}
                  className="btn"
                  style={{
                    width: '100%',
                    background: done ? 'var(--paper-alt)' : card.accent,
                    color: done ? 'var(--ink)' : '#ffffff',
                    borderColor: done ? 'var(--border)' : card.accent,
                    padding: '11px 16px',
                  }}
                >
                  <Play size={15} fill="currentColor" /> {done ? 'Replay / Practice' : `Play ${card.title}`}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Leaderboard CTA */}
      <div
        className="paper-card"
        style={{
          padding: '16px 22px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div style={{ fontSize: 14, color: 'var(--ink-soft)' }}>
          See how you rank in <strong>Year {student.yearLevel}</strong> by <strong>Score</strong> and{' '}
          <strong>Fastest Speed</strong>!
        </div>
        <button type="button" className="btn btn-ink btn-sm" onClick={onOpenLeaderboard}>
          <Trophy size={15} /> Open Year {student.yearLevel} Leaderboard
        </button>
      </div>
    </div>
  );
};
