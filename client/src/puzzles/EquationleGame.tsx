import {useProgress} from '../utils/useProgress';
import React, { useEffect, useState } from 'react';
import { ArrowLeft, Clock, Delete, Lightbulb, CornerDownLeft } from 'lucide-react';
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
  const [hintUsed,setHintUsed]=useState(false);
  const [showHint, setShowHint] = useState(false);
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

  useProgress([student.id,student.yearLevel,date,'Equationle'].join(':'),puzzle,Boolean(finished),{rows, current, showHint, hintUsed},saved=>{
    setRows(saved.rows);
    setCurrent(saved.current);
    setShowHint(saved.showHint);
    setHintUsed(saved.hintUsed);
  },setElapsedSec);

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
    if (!puzzle || finished || busy) return;
    if (current.length < puzzle.length) {
      setError('');
      setCurrent((prev) => prev + ch);
    }
  };

  const handleDelete = () => {
    if (finished || busy) return;
    setError('');
    setCurrent((prev) => prev.slice(0, -1));
  };

  const handleSubmit = async () => {
    if (!puzzle || finished || busy) return;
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
      if (finished || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key==='Enter' && e.target instanceof HTMLElement && e.target.matches('button:focus-visible,summary')) return;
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
    return <div className="container" style={{ textAlign: 'center', padding: 60 }}>Loading Equationle...</div>;
  }

  const tileStyle = (state?: TileState): React.CSSProperties => {
    if (state === 'correct') return { background: '#1E7F5C', borderColor: '#1E7F5C', color: '#fff' };
    if (state === 'present') return { background: '#D99B26', borderColor: '#D99B26', color: '#241c10' };
    if (state === 'absent') return { background: 'var(--eq-absent-bg)', borderColor: 'var(--eq-absent-bg)', color: '#fff' };
    return { background: 'var(--eq-empty-bg)', borderColor: 'var(--eq-empty-border)', color: 'var(--ink)' };
  };

  const shareGrid = rows
    .map((r) =>
      r.states.map((s) => (s === 'correct' ? '🟩' : s === 'present' ? '🟨' : '⬜')).join('')
    )
    .join('\n');

  const shareText = `THE DAILY AXIOM • Equationle (${date})\nYear ${student.yearLevel} • ${
    finished?.won ? `${rows.length}/6` : 'X/6'
  } • ⏱ ${formatTime(elapsedSec)}\n${shareGrid}`;

  return (
    <div className="container" style={{ maxWidth: 680 }}>
      {/* Header */}
      <div
        className="paper-card"
        style={{
          padding: '14px 18px',
          marginBottom: 18,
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
              Equationle <span className="tag tag-emerald">Year {student.yearLevel}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>
              Guess the hidden {puzzle.length}-tile maths equation in 6 tries.
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {setHintUsed(true);setShowHint(h=>!h)}}
          >
            <Lightbulb size={14} /> {showHint ? "Hide hint" : hintUsed ? "Show hint" : "Hint (−60 pts)"}
          </button>
          <span className="tag font-mono" style={{ fontSize: 13 }}>
            <Clock size={13} /> {formatTime(elapsedSec)}
          </span>
        </div>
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

      <details className="rules" style={{cursor:'pointer'}}><summary>How to play · Tile key</summary><p>Enter a true equation using all {puzzle.length} tiles, including the equals sign. Multiplication and division come first.</p><b>✓ Right place</b> · ↔ Right symbol, wrong place · × No further match</details>
      {/* Tile Board */}
      <div className="paper-card" style={{ padding: '22px 16px', marginBottom: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
          {Array.from({ length: puzzle.maxAttempts }).map((_, rowIdx) => {
            const submitted = rows[rowIdx];
            const isActive = rowIdx === rows.length && !finished;
            const chars = submitted
              ? submitted.guess.split('')
              : isActive
                ? current.split('')
                : [];

            return (
              <div
                key={rowIdx}
                className={isActive && shake ? 'anim-shake' : undefined}
                style={{
                  display: 'grid',
                  width:"100%",justifyContent:"center",gridTemplateColumns: `repeat(${puzzle.length}, minmax(0, 52px))`,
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
                        width: '100%', minWidth:0, position:'relative',
                        height: 'clamp(39px,10vw,54px)',
                        borderRadius: 10,
                        border: '2px solid',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 22,
                        fontWeight: 800,
                        ...tileStyle(st),
                        borderColor:
                          isActive && ch ? 'var(--ink)' : tileStyle(st).borderColor,
                      }}
                    >
                      {pretty}{st && <small aria-label={st} style={{position:"absolute",bottom:1,right:3,fontSize:10}}>{st==="correct"?"✓":st==="present"?"↔":"×"}</small>}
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
                  height: 44,
                  borderRadius: 8,
                  border: '1.5px solid',
                  fontSize: 16,
                  fontWeight: 700,
                  cursor: 'pointer',
                  ...tileStyle(st),
                  background: st ? tileStyle(st).background : 'var(--paper)',
                }}
              >
                {k}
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
