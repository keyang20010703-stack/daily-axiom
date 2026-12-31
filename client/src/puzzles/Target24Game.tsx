import {useProgress} from '../utils/useProgress';
import React, { useEffect, useState } from 'react';
import { ArrowLeft, Clock, Delete, RotateCcw, Lightbulb, CheckCircle2, Sparkles } from 'lucide-react';
import { api, formatTime } from '../api';
import type { Student, SubmitResponse, Target24Puzzle } from '../types';
import { CompletionModal } from '../components/CompletionModal';

interface Props {
  student: Student;
  date: string;
  onBack: () => void;
  onCompleted: (student: Student) => void;
  onOpenLeaderboard: () => void;
}

interface Token {
  kind: 'card' | 'op';
  value: string;
  cardIndex?: number;
}

const OPS = ['+', '-', '*', '/', '(', ')'];

export const Target24Game: React.FC<Props> = ({
  student,
  date,
  onBack,
  onCompleted,
  onOpenLeaderboard,
}) => {
  const [puzzle, setPuzzle] = useState<Target24Puzzle | null>(null);
  const [roundIdx, setRoundIdx] = useState(0);
  const [tokens, setTokens] = useState<Token[]>([]);
  const [typedMode, setTypedMode] = useState(false);
  const [typedExpr, setTypedExpr] = useState('');
  const [error, setError] = useState('');
  const [hintText, setHintText] = useState('');
  const [hintsUsed, setHintsUsed] = useState(0);
  const [solvedSolutions, setSolvedSolutions] = useState<string[]>([]);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [finished, setFinished] = useState<{ score: number } | null>(null);
  const [submitRes, setSubmitRes] = useState<SubmitResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.getPuzzle<Target24Puzzle>('target24', date, student.yearLevel).then((res) => {
      setPuzzle(res.puzzle);
    });
  }, [date, student.yearLevel]);

  useProgress([student.id,student.yearLevel,date,'Target24'].join(':'),puzzle,Boolean(finished),{roundIdx, tokens, typedMode, typedExpr, hintText, hintsUsed, solvedSolutions},saved=>{
    setRoundIdx(saved.roundIdx);
    setTokens(saved.tokens);
    setTypedMode(saved.typedMode);
    setTypedExpr(saved.typedExpr);
    setHintText(saved.hintText);
    setHintsUsed(saved.hintsUsed);
    setSolvedSolutions(saved.solvedSolutions);
  },setElapsedSec);

  if (!puzzle) {
    return <div className="container" style={{ textAlign: 'center', padding: 60 }}>Loading Target 24...</div>;
  }

  const round = puzzle.rounds[roundIdx];
  const usedCardIndices = new Set(tokens.filter((t) => t.kind === 'card').map((t) => t.cardIndex));
  const activeExpr = typedMode ? typedExpr : tokens.map((t) => t.value).join(' ');

  const addCardToken = (idx: number, val: number) => {
    if (usedCardIndices.has(idx) || finished) return;
    setError('');
    setTokens((prev) => [...prev, { kind: 'card', value: String(val), cardIndex: idx }]);
  };

  const addOpToken = (op: string) => {
    if (finished) return;
    setError('');
    setTokens((prev) => [...prev, { kind: 'op', value: op }]);
  };

  const handleRequestHint = async () => {
    if (hintText) return;
    const res = await api.hintTarget24({ date, yearLevel: student.yearLevel, roundIndex: roundIdx });
    setHintText(res.hint);
    setHintsUsed((h) => h + 1);
  };

  const handleCheck = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeExpr.trim() || busy || finished) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.checkTarget24({
        date,
        yearLevel: student.yearLevel,
        roundIndex: roundIdx,
        expression: activeExpr,
      });

      if (!res.valid) {
        setError(res.reason || 'Expression does not match target.');
        setBusy(false);
        return;
      }

      const nextSolutions = [...solvedSolutions, res.normalized || activeExpr];
      setSolvedSolutions(nextSolutions);
      setTokens([]);
      setTypedExpr('');
      setHintText('');

      if (roundIdx + 1 >= puzzle.rounds.length) {
        const speedBonus = Math.max(0, 320 - Math.floor(elapsedSec * 0.9));
        const finalScore = Math.max(300, 900 + speedBonus - hintsUsed * 90);
        setFinished({ score: finalScore });

        setSubmitting(true);
        try {
          const sub = await api.submitCompletion({
            studentId: student.id,
            date,
            puzzleType: 'target24',
            score: finalScore,
            timeSec: Math.max(1, elapsedSec),
            attempts: puzzle.rounds.length,
            won: true,
            details: { expressions: nextSolutions, hintsUsed },
          });
          setSubmitRes(sub);
          onCompleted(sub.student);
        } finally {
          setSubmitting(false);
        }
      } else {
        setRoundIdx((i) => i + 1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check failed.');
    } finally {
      setBusy(false);
    }
  };

  const shareText = `THE DAILY AXIOM • Target 24 (${date})\nYear ${student.yearLevel} • 3/3 Escalating Rounds Solved! • ⏱ ${formatTime(elapsedSec)}\nScore: ${finished?.score ?? 0} 🎯🎯🎯`;

  return (
    <div className="container" style={{ maxWidth: 740 }}>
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
          borderTop: '4px solid #B8323B',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={onBack}>
            <ArrowLeft size={15} /> Daily Hub
          </button>
          <div>
            <div className="font-serif" style={{ fontSize: 20, fontWeight: 800 }}>
              Target 24 <span className="tag tag-crimson">Year {student.yearLevel}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>
              Use ALL 4 cards exactly once to make the Target. Many valid ways work!
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="tag tag-amber">
            Round {roundIdx + 1} / {puzzle.rounds.length}
          </span>
          <span className="tag font-mono" style={{ fontSize: 13 }}>
            <Clock size={13} /> {formatTime(elapsedSec)}
          </span>
        </div>
      </div>

      {/* Escalating Round Progress */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 18 }}>
        {puzzle.rounds.map((r, idx) => {
          const done = idx < solvedSolutions.length;
          const active = idx === roundIdx && !finished;
          return (
            <div
              key={idx}
              className="paper-card"
              style={{
                padding: '10px 12px',
                borderColor: done ? 'var(--emerald)' : active ? 'var(--crimson)' : 'var(--border)',
                background: done ? 'var(--tint-emerald-bg)' : 'var(--card)',
                fontSize: 12,
                fontWeight: 700,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span>{r.label}</span>
              {done && <CheckCircle2 size={15} color="#1E7F5C" />}
            </div>
          );
        })}
      </div>

      {/* Main Round Stage */}
      {!finished && round && (
        <div className="paper-card anim-pop" style={{ padding: '26px 24px' }}>
          <div style={{ textAlign: 'center', marginBottom: 22 }}>
            <span className="tag tag-crimson" style={{ marginBottom: 8 }}>{round.label}</span>
            <div style={{ fontSize: 13, color: 'var(--ink-muted)', fontWeight: 700, letterSpacing: '0.08em' }}>
              TARGET NUMBER
            </div>
            <div className="font-serif" style={{ fontSize: 54, fontWeight: 800, color: 'var(--crimson)', lineHeight: 1.05 }}>
              {round.target}
            </div>
          </div>

          {/* 4 Tactile Number Cards */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 110px))',
              justifyContent: 'center',
              gap: 12,
              marginBottom: 22,
            }}
          >
            {round.cards.map((num, idx) => {
              const used = !typedMode && usedCardIndices.has(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={used || typedMode}
                  onClick={() => addCardToken(idx, num)}
                  className="font-serif playing-card"
                  style={{
                    height: 104,
                    borderRadius: 14,
                    border: used ? '2px dashed var(--border)' : '2px solid var(--border-strong)',
                    background: used ? 'var(--paper)' : 'var(--t24-card-bg)',
                    color: used ? 'var(--ink-muted)' : 'var(--ink)',
                    fontSize: 34,
                    fontWeight: 800,
                    cursor: used || typedMode ? 'default' : 'pointer',
                    boxShadow: used ? 'none' : '0 4px 0 var(--t24-card-shadow)',
                    transition: 'transform 0.12s ease',
                  }}
                >
                  <small aria-hidden="true">{["♦","♣","♥","♠"][idx]}</small>{num}
                </button>
              );
            })}
          </div>

          {/* Expression Display / Type Toggle */}
          <div style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-soft)' }}>YOUR EXPRESSION</span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ padding: '3px 9px', fontSize: 11 }}
                onClick={() => {
                  setTypedMode((v) => !v);
                  setError('');
                }}
              >
                {typedMode ? 'Switch to Card Tap Mode' : 'Switch to Keyboard Type Mode'}
              </button>
            </div>

            {typedMode ? (
              <form onSubmit={handleCheck}>
                <input
                  type="text"
                  className="input font-mono"
                  style={{ fontSize: 20, textAlign: 'center', padding: 14 }}
                  placeholder={`e.g. (${round.cards[0]} + ${round.cards[1]}) * ...`}
                  value={typedExpr}
                  onChange={(e) => {
                    setError('');
                    setTypedExpr(e.target.value);
                  }}
                  autoFocus
                />
              </form>
            ) : (
              <div
                className="font-mono"
                style={{
                  minHeight: 58,
                  borderRadius: 12,
                  border: '2px solid var(--border)',
                  background: 'var(--paper)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 24,
                  fontWeight: 700,
                  padding: '8px 14px',
                  color: tokens.length ? 'var(--ink)' : 'var(--ink-muted)',
                }}
              >
                {tokens.length
                  ? tokens.map((t) => (t.value === '*' ? '×' : t.value === '/' ? '÷' : t.value)).join(' ')
                  : 'Tap number cards & operators below...'}
              </div>
            )}
          </div>

          {/* Operator Buttons (in Card Tap Mode) */}
          {!typedMode && (
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginBottom: 16 }}>
              {OPS.map((op) => (
                <button
                  key={op}
                  type="button"
                  className="btn btn-outline font-mono"
                  style={{ width: 52, height: 46, fontSize: 20, padding: 0 }}
                  onClick={() => addOpToken(op)}
                >
                  {op === '*' ? '×' : op === '/' ? '÷' : op}
                </button>
              ))}
              <button
                type="button"
                className="btn btn-outline"
                style={{ height: 46 }}
                onClick={() => setTokens((prev) => prev.slice(0, -1))}
              >
                <Delete size={16} /> Undo
              </button>
              <button
                type="button"
                className="btn btn-outline"
                style={{ height: 46 }}
                onClick={() => setTokens([])}
              >
                <RotateCcw size={15} /> Clear
              </button>
            </div>
          )}

          {hintText && (
            <div
              className="anim-pop"
              style={{
                marginBottom: 14,
                padding: '10px 14px',
                borderRadius: 10,
                background: 'var(--tint-amber-bg)',
                border: '1px solid var(--tint-amber-border)',
                color: 'var(--tint-amber-fg)',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <Sparkles size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              {hintText}
            </div>
          )}

          {error && (
            <div style={{ marginBottom: 14, textAlign: 'center', color: 'var(--tint-crimson-fg)', fontSize: 13, fontWeight: 700 }}>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button type="button" className="btn btn-outline" onClick={handleRequestHint}>
              <Lightbulb size={16} /> Hint (-90 pts)
            </button>
            <button
              type="button"
              className="btn btn-crimson"
              style={{ minWidth: 200, padding: '12px 24px', fontSize: 15 }}
              disabled={busy || !activeExpr.trim()}
              onClick={() => handleCheck()}
            >
              Check = {round.target}
            </button>
          </div>
        </div>
      )}

      {finished && (
        <CompletionModal
          title="All 3 Rounds Solved!"
          subtitle={`Creative arithmetic! Your winning expressions: ${solvedSolutions.join(' • ')}`}
          accentColor="#B8323B"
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
