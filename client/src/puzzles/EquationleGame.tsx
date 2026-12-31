import { useProgress } from '../utils/useProgress';
import React, { useEffect, useState } from 'react';
import { ArrowLeft, Clock, Delete, Lightbulb, CornerDownLeft, HelpCircle, X } from 'lucide-react';
import { api, formatTime } from '../api';
import type { EquationlePuzzle, Student, SubmitResponse } from '../types';
import { CompletionModal } from '../components/CompletionModal';

interface Props {
  student: Student;
  date: string;
  onBack: () => void;
  onCompleted: (student: Student) => void;
  onOpenLeaderboard: () => void;
}

type TileState = 'correct' | 'present' | 'absent';
interface GuessRow {
  guess: string;
  states: TileState[];
}

const KEYS_ROW_1 = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const KEYS_ROW_2 = ['+', '-', '*', '/', '='];

function DemoTile({
  char,
  state,
}: {
  char: string;
  state?: TileState;
}) {
  const style: React.CSSProperties =
    state === 'correct'
      ? { background: '#1E7F5C', borderColor: '#1E7F5C', color: '#ffffff' }
      : state === 'present'
        ? { background: '#D99B26', borderColor: '#D99B26', color: '#241c10' }
        : state === 'absent'
          ? { background: 'var(--eq-absent-bg)', borderColor: 'var(--eq-absent-bg)', color: '#ffffff' }
          : { background: 'var(--eq-empty-bg)', borderColor: 'var(--eq-empty-border)', color: 'var(--ink)' };

  return (
    <div
      className="font-mono"
      style={{
        width: 40,
        height: 44,
        borderRadius: 9,
        border: '2px solid',
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 18,
        fontWeight: 800,
        paddingBottom: state ? 5 : 0,
        paddingRight: state ? 5 : 0,
        ...style,
      }}
    >
      {char}
      {state && (
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            bottom: 2,
            right: 4,
            fontSize: 13,
            fontWeight: 900,
            lineHeight: 1,
          }}
        >
          {state === 'correct' ? '✓' : state === 'present' ? '↔' : '×'}
        </span>
      )}
    </div>
  );
}

export const EquationleGame: React.FC<Props> = ({
  student,
  date,
  onBack,
  onCompleted,
  onOpenLeaderboard,
}) => {
  const [puzzle, setPuzzle] = useState<EquationlePuzzle | null>(null);
  const [rows, setRows] = useState<GuessRow[]>([]);
  const [current, setCurrent] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const [hintUsed, setHintUsed] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [finished, setFinished] = useState<{ won: boolean; solution: string; score: number } | null>(null);
  const [submitRes, setSubmitRes] = useState<SubmitResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.getPuzzle<EquationlePuzzle>('equationle', date, student.yearLevel).then((res) => {
      setPuzzle(res.puzzle);
    });
  }, [date, student.yearLevel]);

  useProgress(
    [student.id, student.yearLevel, date, 'Equationle'].join(':'),
    puzzle,
    Boolean(finished),
    { rows, current, showHint, hintUsed },
    (saved) => {
      setRows(saved.rows);
      setCurrent(saved.current);
      setShowHint(saved.showHint);
      setHintUsed(saved.hintUsed);
    },
    setElapsedSec
  );

  const keyBestState: Record<string, TileState> = {};
  const priority: Record<TileState, number> = { absent: 1, present: 2, correct: 3 };
  rows.forEach((r) => {
    r.guess.split('').forEach((ch, idx) => {
      const st = r.states[idx];
      if (!keyBestState[ch] || priority[st] > priority[keyBestState[ch]]) {
        keyBestState[ch] = st;
      }
    });
  });

  const handleChar = (ch: string) => {
    if (!puzzle || finished || busy || showTutorial) return;
    if (current.length < puzzle.length) {
      setError('');
      setCurrent((prev) => prev + ch);
    }
  };

  const handleDelete = () => {
    if (finished || busy || showTutorial) return;
    setError('');
    setCurrent((prev) => prev.slice(0, -1));
  };

  const handleSubmit = async () => {
    if (!puzzle || finished || busy || showTutorial) return;
    if (current.length !== puzzle.length) {
      setError(`Fill all ${puzzle.length} tiles first.`);
      setShake(true);
      window.setTimeout(() => setShake(false), 320);
      return;
    }

    setBusy(true);
    setError('');
    try {
      const attemptNum = rows.length + 1;
      const res = await api.checkEquationle({
        date,
        yearLevel: student.yearLevel,
        guess: current,
        attemptNumber: attemptNum,
      });

      const nextRows = [...rows, { guess: res.guess, states: res.states }];
      setRows(nextRows);
      setCurrent('');

      if (res.won || attemptNum >= puzzle.maxAttempts) {
        const speedBonus = res.won ? Math.max(0, 200 - Math.floor(elapsedSec * 0.8)) : 0;
        const attemptScore = res.won ? (7 - attemptNum) * 140 : 120;
        const hintPenalty = hintUsed ? 60 : 0;
        const finalScore = Math.max(100, attemptScore + speedBonus - hintPenalty);

        setFinished({
          won: res.won,
          solution: res.revealedSolution || res.guess,
          score: finalScore,
        });

        setSubmitting(true);
        try {
          const sub = await api.submitCompletion({
            studentId: student.id,
            date,
            puzzleType: 'equationle',
            score: finalScore,
            timeSec: Math.max(1, elapsedSec),
            attempts: attemptNum,
            won: res.won,
            details: { attempts: attemptNum, usedHint: hintUsed },
          });
          setSubmitRes(sub);
          onCompleted(sub.student);
        } finally {
          setSubmitting(false);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid equation.');
      setShake(true);
      window.setTimeout(() => setShake(false), 320);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showTutorial) {
        setShowTutorial(false);
        return;
      }
      if (finished || showTutorial || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Enter' && e.target instanceof HTMLElement && e.target.matches('button:focus-visible,summary')) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      } else if (e.key === 'Backspace') {
        handleDelete();
      } else if (/^[0-9+\-*/=]$/.test(e.key)) {
        handleChar(e.key);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!puzzle) {
    return <div className="container" style={{ textAlign: 'center', padding: 60 }}>Loading Numble...</div>;
  }

  const tileStyle = (state?: TileState): React.CSSProperties => {
    if (state === 'correct') return { background: '#1E7F5C', borderColor: '#1E7F5C', color: '#fff' };
    if (state === 'present') return { background: '#D99B26', borderColor: '#D99B26', color: '#241c10' };
    if (state === 'absent') return { background: 'var(--eq-absent-bg)', borderColor: 'var(--eq-absent-bg)', color: '#fff' };
    return { background: 'var(--eq-empty-bg)', borderColor: 'var(--eq-empty-border)', color: 'var(--ink)' };
  };

  const shareGrid = rows
    .map((r) => r.states.map((s) => (s === 'correct' ? '🟩' : s === 'present' ? '🟨' : '⬜')).join(''))
    .join('\n');

  const shareText = `Maths Daily • Numble (${date})\nYear ${student.yearLevel} • ${
    finished?.won ? `${rows.length}/6` : 'X/6'
  } • ⏱ ${formatTime(elapsedSec)}\n${shareGrid}`;

  return (
    <div className="container" style={{ maxWidth: 680 }}>
      {/* Header */}
      <div
        className="paper-card"
        style={{
          padding: '14px 18px',
          marginBottom: 14,
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          borderTop: '4px solid #1E7F5C',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={onBack}>
            <ArrowLeft size={15} /> Daily Hub
          </button>
          <div>
            <div className="font-serif" style={{ fontSize: 20, fontWeight: 800 }}>
              Numble <span className="tag tag-emerald">Year {student.yearLevel}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>
              Guess the hidden {puzzle.length}-tile maths equation in 6 tries.
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setShowTutorial(true)}
            title="Visual guide & example"
          >
            <HelpCircle size={14} /> How to Play
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              setHintUsed(true);
              setShowHint((h) => !h);
            }}
          >
            <Lightbulb size={14} /> {showHint ? 'Hide hint' : hintUsed ? 'Show hint' : 'Hint (−60)'}
          </button>
          <span className="tag font-mono" style={{ fontSize: 13 }}>
            <Clock size={13} /> {formatTime(elapsedSec)}
          </span>
        </div>
      </div>

      {/* Color-Coded Legend Bar (always clear at a glance!) */}
      <div
        className="paper-card"
        style={{
          padding: '10px 14px',
          marginBottom: 14,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          fontSize: 12.5,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '4px 10px',
              borderRadius: 8,
              background: '#1E7F5C',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: 12,
            }}
          >
            <span style={{ fontSize: 14 }}>✓</span> Right spot
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '4px 10px',
              borderRadius: 8,
              background: '#D99B26',
              color: '#241c10',
              fontWeight: 800,
              fontSize: 12,
            }}
          >
            <span style={{ fontSize: 14 }}>↔</span> Wrong place
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '4px 10px',
              borderRadius: 8,
              background: 'var(--eq-absent-bg)',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: 12,
            }}
          >
            <span style={{ fontSize: 14 }}>×</span> Not in equation
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowTutorial(true)}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--emerald)',
            fontWeight: 700,
            fontSize: 12,
            cursor: 'pointer',
            textDecoration: 'underline',
            padding: 0,
          }}
        >
          View visual example →
        </button>
      </div>

      {showHint && (
        <div
          className="paper-card anim-pop"
          style={{
            padding: '10px 14px',
            marginBottom: 14,
            background: 'var(--tint-amber-bg)',
            borderColor: 'var(--tint-amber-border)',
            color: 'var(--tint-amber-fg)',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {puzzle.hint}
        </div>
      )}

      {/* Tile Board */}
      <div className="paper-card" style={{ padding: '22px 16px', marginBottom: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
          {Array.from({ length: puzzle.maxAttempts }).map((_, rowIdx) => {
            const submitted = rows[rowIdx];
            const isActive = rowIdx === rows.length && !finished;
            const chars = submitted ? submitted.guess.split('') : isActive ? current.split('') : [];

            return (
              <div
                key={rowIdx}
                className={isActive && shake ? 'anim-shake' : undefined}
                style={{
                  display: 'grid',
                  width: '100%',
                  justifyContent: 'center',
                  gridTemplateColumns: `repeat(${puzzle.length}, minmax(0, 56px))`,
                  gap: 7,
                }}
              >
                {Array.from({ length: puzzle.length }).map((__, colIdx) => {
                  const ch = chars[colIdx] || '';
                  const st = submitted?.states[colIdx];
                  const pretty = ch === '*' ? '×' : ch === '/' ? '÷' : ch;
                  return (
                    <div
                      key={colIdx}
                      className={`font-mono ${submitted ? 'anim-flip' : ''}`}
                      style={{
                        width: '100%',
                        minWidth: 0,
                        position: 'relative',
                        height: 'clamp(44px,11vw,58px)',
                        borderRadius: 10,
                        border: '2px solid',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 23,
                        fontWeight: 800,
                        paddingBottom: st ? 6 : 0,
                        paddingRight: st ? 6 : 0,
                        ...tileStyle(st),
                        borderColor: isActive && ch ? 'var(--ink)' : tileStyle(st).borderColor,
                      }}
                    >
                      {pretty}
                      {st && (
                        <span
                          aria-label={st === 'correct' ? 'Right spot' : st === 'present' ? 'Wrong place' : 'Not in equation'}
                          style={{
                            position: 'absolute',
                            bottom: 2,
                            right: 4,
                            fontSize: 15,
                            fontWeight: 900,
                            lineHeight: 1,
                            opacity: 0.95,
                          }}
                        >
                          {st === 'correct' ? '✓' : st === 'present' ? '↔' : '×'}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>

        {error && (
          <div
            style={{
              marginTop: 14,
              textAlign: 'center',
              color: 'var(--tint-crimson-fg)',
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            {error}
          </div>
        )}
      </div>

      {/* On-Screen Math Keyboard */}
      <div className="paper-card eq-keys" style={{ padding: 14 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 6, marginBottom: 8 }}>
          {KEYS_ROW_1.map((k) => {
            const st = keyBestState[k];
            return (
              <button
                key={k}
                type="button"
                onClick={() => handleChar(k)}
                className="font-mono"
                style={{
                  position: 'relative',
                  height: 46,
                  borderRadius: 8,
                  border: '1.5px solid',
                  fontSize: 16,
                  fontWeight: 800,
                  cursor: 'pointer',
                  ...tileStyle(st),
                  background: st ? tileStyle(st).background : 'var(--paper)',
                }}
              >
                {k}
                {st && (
                  <span
                    aria-hidden="true"
                    style={{ position: 'absolute', top: 2, right: 3, fontSize: 10, fontWeight: 900, lineHeight: 1 }}
                  >
                    {st === 'correct' ? '✓' : st === 'present' ? '↔' : '×'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr) 1.5fr 1.8fr', gap: 6 }}>
          {KEYS_ROW_2.map((k) => {
            const st = keyBestState[k];
            const label = k === '*' ? '×' : k === '/' ? '÷' : k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => handleChar(k)}
                className="font-mono"
                style={{
                  position: 'relative',
                  height: 46,
                  borderRadius: 8,
                  border: '1.5px solid',
                  fontSize: 18,
                  fontWeight: 800,
                  cursor: 'pointer',
                  ...tileStyle(st),
                  background: st ? tileStyle(st).background : 'var(--paper-alt)',
                }}
              >
                {label}
                {st && (
                  <span
                    aria-hidden="true"
                    style={{ position: 'absolute', top: 2, right: 4, fontSize: 10, fontWeight: 900, lineHeight: 1 }}
                  >
                    {st === 'correct' ? '✓' : st === 'present' ? '↔' : '×'}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            className="btn btn-outline"
            style={{ height: 46, padding: 0 }}
            onClick={handleDelete}
          >
            <Delete size={17} /> Del
          </button>
          <button
            type="button"
            className="btn btn-emerald"
            style={{ height: 46, padding: 0 }}
            disabled={busy || finished !== null}
            onClick={handleSubmit}
          >
            <CornerDownLeft size={16} /> Enter
          </button>
        </div>
      </div>

      {/* Optional Visual Tutorial / Guide Modal (only opens when clicked!) */}
      {showTutorial && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="How to Play Numble"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 200,
            background: 'rgba(15, 20, 30, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowTutorial(false);
          }}
        >
          <div
            className="paper-card anim-pop"
            style={{ maxWidth: 520, width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '24px 24px 22px', borderTop: '5px solid #1E7F5C' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 className="font-serif" style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>
                How to Play Numble
              </h2>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ padding: '5px 8px' }}
                onClick={() => setShowTutorial(false)}
                aria-label="Close guide"
              >
                <X size={16} />
              </button>
            </div>

            <ul style={{ margin: '0 0 18px', paddingLeft: 18, fontSize: 13.5, lineHeight: 1.55, color: 'var(--ink-soft)' }}>
              <li>Crack the hidden <strong>{puzzle.length}-tile maths equation</strong> in 6 tries.</li>
              <li>Every guess must be a <strong>mathematically true equation</strong> with one <code>=</code> sign.</li>
              <li>Standard <strong>BIDMAS</strong> order of operations applies (<code>×</code> and <code>÷</code> before <code>+</code> and <code>−</code>).</li>
            </ul>

            <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--ink-muted)', marginBottom: 10 }}>
              Visual Examples
            </div>

            {/* Example 1: Green Right Spot */}
            <div style={{ padding: 12, borderRadius: 12, background: 'var(--paper)', border: '1px solid var(--border)', marginBottom: 10 }}>
              <div style={{ display: 'flex', gap: 5, marginBottom: 8, flexWrap: 'wrap' }}>
                <DemoTile char="8" />
                <DemoTile char="×" state="correct" />
                <DemoTile char="4" />
                <DemoTile char="+" />
                <DemoTile char="5" />
                <DemoTile char="=" state="correct" />
                <DemoTile char="3" />
                <DemoTile char="7" />
              </div>
              <div style={{ fontSize: 13, lineHeight: 1.45 }}>
                <strong style={{ color: '#1E7F5C' }}>Green (✓) — Right spot:</strong>{' '}
                <code>×</code> and <code>=</code> are in the hidden equation and in the <strong>exact right tiles</strong>.
              </div>
            </div>

            {/* Example 2: Amber Wrong Place */}
            <div style={{ padding: 12, borderRadius: 12, background: 'var(--paper)', border: '1px solid var(--border)', marginBottom: 10 }}>
              <div style={{ display: 'flex', gap: 5, marginBottom: 8, flexWrap: 'wrap' }}>
                <DemoTile char="6" />
                <DemoTile char="×" />
                <DemoTile char="7" state="present" />
                <DemoTile char="−" />
                <DemoTile char="9" />
                <DemoTile char="=" />
                <DemoTile char="3" state="present" />
                <DemoTile char="3" />
              </div>
              <div style={{ fontSize: 13, lineHeight: 1.45 }}>
                <strong style={{ color: '#D99B26' }}>Amber (↔) — Wrong place:</strong>{' '}
                <code>7</code> and <code>3</code> are in the equation, but belong in <strong>different positions</strong>.
              </div>
            </div>

            {/* Example 3: Grey Not in Equation */}
            <div style={{ padding: 12, borderRadius: 12, background: 'var(--paper)', border: '1px solid var(--border)', marginBottom: 16 }}>
              <div style={{ display: 'flex', gap: 5, marginBottom: 8, flexWrap: 'wrap' }}>
                <DemoTile char="9" state="absent" />
                <DemoTile char="6" />
                <DemoTile char="÷" />
                <DemoTile char="8" state="absent" />
                <DemoTile char="+" />
                <DemoTile char="2" />
                <DemoTile char="=" />
                <DemoTile char="1" />
                <DemoTile char="4" />
              </div>
              <div style={{ fontSize: 13, lineHeight: 1.45 }}>
                <strong style={{ color: 'var(--ink-soft)' }}>Grey (×) — Not in equation:</strong>{' '}
                <code>9</code> and <code>8</code> do not appear anywhere in today’s hidden equation (or no extra copies remain).
              </div>
            </div>

            <button type="button" className="btn btn-emerald" style={{ width: '100%' }} onClick={() => setShowTutorial(false)}>
              Got it — Back to Numble
            </button>
          </div>
        </div>
      )}

      {finished && (
        <CompletionModal
          title={finished.won ? 'Equation Cracked!' : 'Out of Guesses'}
          subtitle={
            finished.won
              ? `Solved in ${rows.length} of ${puzzle.maxAttempts} attempts! Equation: ${finished.solution.replace('*', '×').replace('/', '÷')}`
              : `Today's equation was: ${finished.solution.replace('*', '×').replace('/', '÷')}`
          }
          accentColor="#1E7F5C"
          score={finished.score}
          timeSec={elapsedSec}
          shareText={shareText}
          submitRes={submitRes}
          submitting={submitting}
          onBackToDaily={onBack}
          onOpenLeaderboard={onOpenLeaderboard}
        />
      )}
    </div>
  );
};
