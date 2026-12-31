import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Clock, Waves, Send, Sparkles, SkipForward, CheckCircle2, AlertCircle } from 'lucide-react';
import { api, formatTime } from '../api';
import type { KrillionPuzzle, PublicSettings, Student, SubmitResponse } from '../types';
import { CompletionModal } from '../components/CompletionModal';

interface Props {
  student: Student;
  date: string;
  settings: PublicSettings;
  onBack: () => void;
  onCompleted: (student: Student) => void;
  onOpenLeaderboard: () => void;
}

interface PromptLog {
  promptId: string;
  tier: string;
  answer: string;
  valid: boolean;
  depth: number;
  rarityLabel: string;
  reason: string;
  peerMatches: number;
}

export const KrillionGame: React.FC<Props> = ({
  student,
  date,
  settings,
  onBack,
  onCompleted,
  onOpenLeaderboard,
}) => {
  const [puzzle, setPuzzle] = useState<KrillionPuzzle | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [input, setInput] = useState('');
  const [logs, setLogs] = useState<PromptLog[]>([]);
  const [lastResult, setLastResult] = useState<PromptLog | null>(null);
  const [inlineError, setInlineError] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [promptCountdown, setPromptCountdown] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  const [submitRes, setSubmitRes] = useState<SubmitResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.getPuzzle<KrillionPuzzle>('krillion', date, student.yearLevel).then((res) => {
      setPuzzle(res.puzzle);
    });
  }, [date, student.yearLevel]);

  useEffect(() => {
    if (!puzzle || finished) return;
    const t = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [puzzle, finished]);

  // Optional Teacher-configured per-prompt Blitz timer
  useEffect(() => {
    if (!puzzle || finished || lastResult || !settings.krillionTimerSec) {
      setPromptCountdown(null);
      return;
    }
    setPromptCountdown(settings.krillionTimerSec);
    const t = window.setInterval(() => {
      setPromptCountdown((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          window.clearInterval(t);
          handleSkipPrompt();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [stepIdx, puzzle, finished, lastResult, settings.krillionTimerSec]);

  useEffect(() => {
    if (!lastResult && !finished) {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [stepIdx, lastResult, finished]);

  const totalDepth = logs.reduce((acc, l) => acc + l.depth, 0);

  const finalizeDive = async (finalLogs: PromptLog[]) => {
    setFinished(true);
    const depthSum = finalLogs.reduce((acc, l) => acc + l.depth, 0);
    const validCount = finalLogs.filter((l) => l.valid).length;
    setSubmitting(true);
    try {
      const sub = await api.submitCompletion({
        studentId: student.id,
        date,
        puzzleType: 'krillion',
        score: depthSum,
        timeSec: Math.max(1, elapsedSec),
        attempts: finalLogs.length,
        won: validCount > 0,
        details: {
          totalDepth: depthSum,
          validCount,
          answers: finalLogs.map((l) => ({
            tier: l.tier,
            answer: l.answer,
            depth: l.depth,
            rarity: l.rarityLabel,
          })),
        },
      });
      setSubmitRes(sub);
      onCompleted(sub.student);
    } finally {
      setSubmitting(false);
    }
  };

  const advanceStep = () => {
    if (!puzzle) return;
    setLastResult(null);
    setInput('');
    setInlineError('');
    if (stepIdx + 1 >= puzzle.prompts.length) {
      finalizeDive(logs);
    } else {
      setStepIdx((i) => i + 1);
    }
  };

  const handleSkipPrompt = () => {
    if (!puzzle || lastResult) return;
    const p = puzzle.prompts[stepIdx];
    const entry: PromptLog = {
      promptId: p.id,
      tier: p.tier,
      answer: '(Skipped)',
      valid: false,
      depth: 0,
      rarityLabel: 'Skipped',
      reason: 'Skipped this dive layer.',
      peerMatches: 0,
    };
    const nextLogs = [...logs, entry];
    setLogs(nextLogs);
    setLastResult(entry);
  };

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!puzzle || busy || lastResult) return;
    if (!input.trim()) return;
    setBusy(true);
    setInlineError('');
    const p = puzzle.prompts[stepIdx];
    try {
      const res = await api.checkKrillion({
        date,
        yearLevel: student.yearLevel,
        promptId: p.id,
        answer: input,
      });

      if (!res.valid) {
        // Give the student immediate feedback so they can refine a valid math answer!
        setInlineError(res.reason);
        setBusy(false);
        return;
      }

      const entry: PromptLog = {
        promptId: p.id,
        tier: p.tier,
        answer: res.normalized || input.trim(),
        valid: true,
        depth: res.depth,
        rarityLabel: res.rarityLabel,
        reason: res.reason,
        peerMatches: res.peerMatches,
      };
      setLogs((prev) => [...prev, entry]);
      setLastResult(entry);
    } catch (err) {
      setInlineError(err instanceof Error ? err.message : 'Check failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!puzzle) {
    return <div className="container" style={{ textAlign: 'center', padding: 60 }}>Loading Math Krillion...</div>;
  }

  const currentPrompt = puzzle.prompts[stepIdx];
  const depthPct = Math.min(100, (totalDepth / 4500) * 100);

  const shareBars = logs
    .map((l) => (l.depth >= 750 ? '🌊' : l.depth >= 500 ? '🔵' : l.valid ? '🩵' : '⚪'))
    .join('');
  const shareText = `THE DAILY AXIOM • Math Krillion (${date})\nYear ${student.yearLevel} • Dive Depth: ${totalDepth}m • ⏱ ${formatTime(elapsedSec)}\n${shareBars}`;

  return (
    <div className="container" style={{ maxWidth: 820 }}>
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
          borderTop: '4px solid #1A6B8A',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={onBack}>
            <ArrowLeft size={15} /> Daily Hub
          </button>
          <div>
            <div className="font-serif" style={{ fontSize: 20, fontWeight: 800 }}>
              Math Krillion <span className="tag tag-teal">Year {student.yearLevel}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>
              No single right answer — think outside the box! Rarer valid answers sink you deeper.
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="tag tag-teal font-mono" style={{ fontSize: 13 }}>
            <Waves size={13} /> {totalDepth}m Deep
          </span>
          <span className="tag font-mono" style={{ fontSize: 13 }}>
            <Clock size={13} /> {formatTime(elapsedSec)}
          </span>
        </div>
      </div>

      {/* Ocean Depth Meter */}
      <div
        className="paper-card"
        style={{
          padding: '14px 18px',
          marginBottom: 18,
          background: 'linear-gradient(90deg, #e4f1f6, #1a6b8a 65%, #0d2b45)',
          color: '#ffffff',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 800, marginBottom: 6 }}>
          <span style={{ color: '#0e3647' }}>SURFACE (0m)</span>
          <span>CURRENT DIVE: {totalDepth}m ({logs.length}/{puzzle.prompts.length})</span>
          <span>ABYSS (4500m+)</span>
        </div>
        <div style={{ height: 10, borderRadius: 99, background: 'rgba(255,255,255,0.28)', overflow: 'hidden' }}>
          <div
            style={{
              width: `${depthPct}%`,
              height: '100%',
              background: '#ffffff',
              borderRadius: 99,
              transition: 'width 0.4s ease',
            }}
          />
        </div>
      </div>

      {/* Active Prompt Card */}
      {!finished && currentPrompt && (
        <div className="paper-card anim-pop" style={{ padding: '26px 26px', marginBottom: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span className="tag tag-teal">
              PROMPT {stepIdx + 1} OF {puzzle.prompts.length} • {currentPrompt.tier}
            </span>
            {promptCountdown !== null && (
              <span className={`tag font-mono ${promptCountdown <= 8 ? 'tag-crimson' : 'tag-amber'}`}>
                ⏱ {promptCountdown}s left
              </span>
            )}
          </div>

          <h2 className="font-serif" style={{ margin: '0 0 8px', fontSize: 24, lineHeight: 1.35 }}>
            {currentPrompt.prompt}
          </h2>
          <p style={{ margin: '0 0 18px', fontSize: 13, color: 'var(--ink-muted)' }}>
            {currentPrompt.hint}
          </p>

          {!lastResult ? (
            <form onSubmit={handleSubmitAnswer}>
              <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
                <input
                  ref={inputRef}
                  type="text"
                  className="input font-mono"
                  style={{ fontSize: 18, padding: '12px 14px' }}
                  placeholder={currentPrompt.placeholder}
                  value={input}
                  disabled={busy}
                  onChange={(e) => {
                    setInlineError('');
                    setInput(e.target.value);
                  }}
                />
                <button
                  type="submit"
                  className="btn btn-teal"
                  disabled={busy || !input.trim()}
                  style={{ padding: '0 22px', whiteSpace: 'nowrap' }}
                >
                  <Send size={16} /> Dive!
                </button>
              </div>

              {inlineError && (
                <div
                  className="anim-shake"
                  style={{
                    padding: '9px 12px',
                    borderRadius: 9,
                    background: '#fae9eb',
                    color: '#9e262e',
                    fontSize: 13,
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    marginBottom: 10,
                  }}
                >
                  <AlertCircle size={15} /> {inlineError} — Try another valid answer!
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleSkipPrompt}
                >
                  <SkipForward size={14} /> Skip Prompt (0m)
                </button>
              </div>
            </form>
          ) : (
            <div
              className="anim-pop"
              style={{
                padding: '18px 20px',
                borderRadius: 12,
                background: lastResult.valid ? '#e4f1f6' : 'var(--paper-alt)',
                border: `1.5px solid ${lastResult.valid ? '#1A6B8A' : 'var(--border)'}`,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, color: '#12536b', fontSize: 15 }}>
                    {lastResult.valid ? <CheckCircle2 size={18} /> : null}
                    <span>{lastResult.rarityLabel}</span>
                    {lastResult.valid && lastResult.peerMatches === 0 && (
                      <span className="tag tag-amber">
                        <Sparkles size={11} /> 0 Classmates Picked This!
                      </span>
                    )}
                  </div>
                  <div style={{ marginTop: 4, fontSize: 14 }}>
                    Your answer <strong className="font-mono">{lastResult.answer}</strong> — {lastResult.reason}
                    {lastResult.valid && lastResult.peerMatches > 0 && (
                      <span style={{ color: 'var(--ink-soft)' }}>
                        {' '}({lastResult.peerMatches} classmate{lastResult.peerMatches === 1 ? '' : 's'} also picked this today)
                      </span>
                    )}
                  </div>
                </div>
                <div className="font-mono" style={{ fontSize: 28, fontWeight: 800, color: '#1A6B8A' }}>
                  +{lastResult.depth}m
                </div>
              </div>

              <button
                type="button"
                className="btn btn-teal"
                style={{ marginTop: 14, width: '100%' }}
                onClick={advanceStep}
              >
                {stepIdx + 1 >= puzzle.prompts.length ? 'Finish Dive & See Rank' : 'Dive Deeper → Next Prompt'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Dive Log History */}
      {logs.length > 0 && (
        <div className="paper-card" style={{ padding: 18 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--ink-muted)', marginBottom: 10, letterSpacing: '0.05em' }}>
            DIVE LOG
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {logs.map((l, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '8px 12px',
                  borderRadius: 9,
                  background: 'var(--paper)',
                  border: '1px solid var(--border)',
                  fontSize: 13,
                }}
              >
                <div>
                  <span className="tag" style={{ marginRight: 8 }}>{l.tier}</span>
                  <strong className="font-mono">{l.answer}</strong>{' '}
                  <span style={{ color: 'var(--ink-muted)' }}>({l.rarityLabel})</span>
                </div>
                <span className="font-mono" style={{ fontWeight: 800, color: '#1A6B8A' }}>
                  +{l.depth}m
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {finished && (
        <CompletionModal
          title="Dive Complete!"
          subtitle={`You reached ${totalDepth} metres across ${puzzle.prompts.length} open-ended math challenges!`}
          accentColor="#1A6B8A"
          score={totalDepth}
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
