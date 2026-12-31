import { EditionArt } from './EditionArt';
import React from 'react';
import { Trophy, ChevronLeft, ChevronRight, Play, Calendar } from 'lucide-react';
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

function hasProgress(id: string, year: number, date: string, game: PuzzleType) {
  const names = { equationle: 'Equationle', target24: 'Target24', calcudoku: 'Calcudoku', krillion: 'Krillion', murdoku: 'Murdoku' };
  try {
    return !!localStorage.getItem('axiom.progress.2:' + [id, year, date, names[game]].join(':'));
  } catch {
    return false;
  }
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
  const minArchiveDate = daily.minArchiveDate || shiftDate(daily.todayDate, -3);
  const canGoBack = daily.date > minArchiveDate;
  const canGoForward = daily.date < daily.todayDate;

  const curiosity = daily.curiosity || {
    id: 'fallback',
    q: 'Why is every multiple of 9 also a multiple of 3?',
    a: 'Write 9 as 3 × 3. Any whole number multiplied by 9 has a factor of 3.',
  };

  return (
    <main className="container edition">
      <div className="dateline">
        <span>Year {student.yearLevel} · {daily.isArchive ? 'Archive (past 3 days) • Practice only' : 'Daily edition'}</span>
        <strong>
          {daily.isArchive ? 'Archive practice' : `${solvedCount} of ${daily.cards.length} solved`} · {student.totalScore.toLocaleString()} pts
        </strong>
      </div>
      <div className="issue">
        <h1 className="font-serif">{formatReadableDate(daily.date)}</h1>
        {settings.allowArchive && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              className="btn btn-outline btn-sm"
              aria-label="Previous day"
              title={canGoBack ? 'Previous day (up to 3 days back)' : 'Only the past 3 days are kept in archive'}
              disabled={!canGoBack}
              onClick={() => onChangeDate(shiftDate(daily.date, -1))}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              className="btn btn-outline btn-sm"
              disabled={!canGoForward}
              onClick={() => onChangeDate(daily.todayDate)}
            >
              <Calendar size={14} /> Today
            </button>
            <button
              className="btn btn-outline btn-sm"
              aria-label="Next day"
              disabled={!canGoForward}
              onClick={() => onChangeDate(shiftDate(daily.date, 1))}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>

      <div className={'shelf count-' + daily.cards.length}>
        {daily.cards.map((card) => (
          <article className="cover" data-puzzle={card.id} key={card.id}>
            <div className="engraving">
              <EditionArt id={card.id} />
            </div>
            <div className="story">
              <div className="story-kicker">
                <span style={{ color: card.accent }}>{card.badge}</span>
                <span>{card.estTime}</span>
              </div>
              <h2 className="font-serif">{card.title}</h2>
              <p>{card.tagline}</p>
              <div className="records">
                {card.mySubmission && !daily.isArchive ? (
                  <b>
                    {card.mySubmission.won ? 'Solved' : 'Played'} · {card.mySubmission.score} pts · {formatTime(card.mySubmission.timeSec)}
                  </b>
                ) : daily.isArchive ? (
                  'Practice • No leaderboard points'
                ) : (
                  <>
                    <span>Best {card.topScoreRecord?.score ?? '—'}</span>
                    <span>Fastest {card.fastestRecord ? formatTime(card.fastestRecord.timeSec) : '—'}</span>
                  </>
                )}
              </div>
              <button
                type="button"
                className="btn"
                style={{ background: card.id === 'murdoku' ? '#96550b' : card.accent, color: 'white', width: '100%' }}
                onClick={() => onOpenPuzzle(card.id)}
              >
                <Play size={14} fill="currentColor" />
                {card.mySubmission && !daily.isArchive
                  ? 'Replay for practice'
                  : hasProgress(student.id, student.yearLevel, daily.date, card.id)
                    ? `Resume ${card.title}`
                    : `Play ${card.title}`}
              </button>
            </div>
          </article>
        ))}
      </div>

      {!daily.cards.length && <p>Today’s puzzles are closed. Check back with your teacher.</p>}

      <div className="issue footnote">
        <details key={daily.date}>
          <summary>
            <b>Daily Maths Curiosity</b> · {curiosity.q}
          </summary>
          <p>{curiosity.a}</p>
        </details>
        <button className="btn btn-ink btn-sm" onClick={onOpenLeaderboard}>
          <Trophy size={15} /> Year {student.yearLevel} leaderboard
        </button>
      </div>
    </main>
  );
};
