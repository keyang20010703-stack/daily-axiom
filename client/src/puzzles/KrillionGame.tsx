import {useProgress} from '../utils/useProgress';
import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Waves,
  Send,
  Sparkles,
  SkipForward,
  CheckCircle2,
  AlertCircle,
  Volume2,
  VolumeX,
  Compass,
} from 'lucide-react';
import { api, formatTime } from '../api';
import type { KrillionPuzzle, PublicSettings, Student, SubmitResponse } from '../types';
import { CompletionModal } from '../components/CompletionModal';
import { OceanDiveScene, getOceanZone } from '../components/OceanDiveScene';
import { diveSfx } from '../utils/diveSfx';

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
  aiVerified?: boolean;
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

  // Dive scene choreography states
  const [isDiving, setIsDiving] = useState(false);
  const [burstCounter, setBurstCounter] = useState(0);
  const [lastPlungeBurst, setLastPlungeBurst] = useState<{
    id: number;
    delta: number;
    label: string;
    isUnique: boolean;
  } | null>(null);
  const [wobbleTrigger, setWobbleTrigger] = useState(0);
  const [muted, setMuted] = useState(diveSfx.isMuted());

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.getPuzzle<KrillionPuzzle>('krillion', date, student.yearLevel).then((res) => {
      setPuzzle(res.puzzle);
    });
  }, [date, student.yearLevel]);

  useProgress([student.id,student.yearLevel,date,'Krillion'].join(':'),puzzle,Boolean(finished),{stepIdx, logs, lastResult, input},saved=>{
    setStepIdx(saved.stepIdx);
    setLogs(saved.logs);
    setLastResult(saved.lastResult);
    setInput(saved.input);
  },setElapsedSec);

  // Fixed 60-second countdown per question (configurable in Teacher Studio, default 60s)
  const promptTimerLimit = Math.max(15, Number(settings.krillionTimerSec) || 60);

  useEffect(() => {
    if (!puzzle || finished || lastResult) {
      setPromptCountdown(null);
      return;
    }
    setPromptCountdown(promptTimerLimit);
    const t = window.setInterval(() => {
      setPromptCountdown((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          window.clearInterval(t);
          handleSkipPrompt(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [stepIdx, puzzle, finished, lastResult, promptTimerLimit]);

  useEffect(() => {
    if (!lastResult && !finished) {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [stepIdx, lastResult, finished]);

  const totalDepth = logs.reduce((acc, l) => acc + l.depth, 0);
  const currentZone = getOceanZone(totalDepth);
  const journalKey='axiom.ocean.'+student.id+'.'+student.yearLevel;
  const [bestDive,setBestDive]=useState(()=>{try{return Number(localStorage.getItem(journalKey))||0}catch{return 0}});
  useEffect(()=>{
    if(totalDepth>bestDive){
      setBestDive(totalDepth);
      try{localStorage.setItem(journalKey,String(totalDepth))}catch{}
    }
  },[bestDive,totalDepth,journalKey]);

  const finalizeDive = async (finalLogs: PromptLog[]) => {
    diveSfx.completeFanfare();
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
          zoneReached: getOceanZone(depthSum).name,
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

  const handleSkipPrompt = (timedOut = false) => {
    if (!puzzle || lastResult) return;
    diveSfx.surfaceBounce();
    const p = puzzle.prompts[stepIdx];
    const entry: PromptLog = {
      promptId: p.id,
      tier: p.tier,
      answer: timedOut ? '(Time up)' : '(Skipped)',
      valid: false,
      depth: 0,
      rarityLabel: timedOut ? 'Time Up' : 'Skipped',
      reason: timedOut
        ? `60-second timer expired — stayed at current depth for this layer.`
        : 'Stayed at current depth for this layer.',
      peerMatches: 0,
    };
    setLogs((prev) => [...prev, entry]);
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
        diveSfx.surfaceBounce();
        setWobbleTrigger((w) => w + 1);
        setInlineError(res.reason);
        setBusy(false);
        return;
      }

      const isUnique = res.peerMatches === 0 || res.rarityLabel.includes('DISCOVERY');
      diveSfx.plunge(isUnique || res.rarityLabel === 'Rare Answer');

      const nextId = burstCounter + 1;
      setBurstCounter(nextId);
      setIsDiving(true);
      setLastPlungeBurst({
        id: nextId,
        delta: res.depth,
        label: res.rarityLabel,
        isUnique,
      });
      window.setTimeout(() => setIsDiving(false), 1600);

      const entry: PromptLog = {
        promptId: p.id,
        tier: p.tier,
        answer: res.normalized || input.trim(),
        valid: true,
        depth: res.depth,
        rarityLabel: res.rarityLabel,
        reason: res.reason,
        peerMatches: res.peerMatches,
        aiVerified: res.aiVerified,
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
    return <div className="container" style={{ textAlign: 'center', padding: 60 }}>Preparing Research Submersible...</div>;
  }

  const currentPrompt = puzzle.prompts[stepIdx];

  // Full-page atmospheric ocean backdrop smoothly deepens as you descend!
  const depthTier = totalDepth < 700 ? 0 : totalDepth < 1500 ? 1 : totalDepth < 2500 ? 2 : 3;

  const shareBars = logs
    .map((l) => (l.depth >= 750 ? '🌊' : l.depth >= 500 ? '🔵' : l.valid ? '🩵' : '⚪'))
    .join('');
  const shareText = `Maths Daily • Math Krillion (${date})\nYear ${student.yearLevel} • ${currentZone.name} (${totalDepth}m) • ⏱ ${formatTime(elapsedSec)}\n${shareBars}`;

  const milestones = logs
    .filter((l) => l.valid)
    .map((l) => ({
      depth: l.depth,
      label: l.rarityLabel,
      answer: l.answer,
      isUnique: l.peerMatches === 0,
    }));

  return (
    <div className="krillion-stage" data-depth-tier={depthTier}>
      <div className="container" style={{ maxWidth: 880 }}>
        {/* Header Bar */}
        <div
          className="paper-card"
          style={{
            padding: '14px 18px',
            marginBottom: 16,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            borderTop: '4px solid #1A6B8A',
            background: 'var(--krillion-card-bg)',
            backdropFilter: 'blur(8px)',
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
                No single right answer — rare valid math plunges your submersible deeper into the abyss!
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setMuted(diveSfx.toggleMute())}
              title={muted ? 'Unmute Ocean SFX' : 'Mute Ocean SFX'}
            >
              {muted ? <VolumeX size={14} /> : <Volume2 size={14} color="var(--teal)" />}
            </button>
            <span className="tag tag-teal font-mono" style={{ fontSize: 13 }}>
              <Waves size={13} /> {totalDepth.toLocaleString()}m
            </span>
            <span className="tag font-mono" style={{ fontSize: 13 }}>
              <Clock size={13} /> {formatTime(elapsedSec)}
            </span>
          </div>
        </div>

        {/* EXQUISITE ILLUSTRATED OCEAN DIVE VIEWPORT */}
        <OceanDiveScene
          targetDepth={totalDepth}
          isDiving={isDiving}
          lastPlungeBurst={lastPlungeBurst}
          wobbleTrigger={wobbleTrigger}
          milestones={milestones}
        />

        <details className="journal">
          <summary>Ocean journal · Deepest dive on this device {bestDive.toLocaleString()} m</summary>
          <p>Explore further to collect all five sightings. Depth bonuses reflect earlier answers in your year group.</p>
          <div>{[[150,'Reef fish'],[700,'Moon jelly'],[1500,'Lanternfish'],[2500,'Glass squid'],[3500,'Dumbo octopus']].map(([metres,creature])=>
            <span key={metres}><b>{Number(metres)<=bestDive?'✓ '+creature:'Undiscovered'}</b> · {metres} m</span>)}</div>
        </details>
        {/* Active Prompt Card */}
        {!finished && currentPrompt && (
          <div
            className="paper-card anim-pop"
            style={{
              padding: '24px 26px',
              marginBottom: 18,
              background: 'var(--krillion-card-bg)',
              boxShadow: '0 8px 28px rgba(10, 35, 62, 0.14)',
              overflow: 'hidden',
              position: 'relative',
            }}
          >
            {/* 60-Second Countdown Progress Bar */}
            {promptCountdown !== null && !lastResult && (
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: 5,
                  background: 'var(--border)',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${Math.max(0, Math.min(100, (promptCountdown / promptTimerLimit) * 100))}%`,
                    background:
                      promptCountdown <= 10
                        ? '#e11d48'
                        : promptCountdown <= 20
                          ? '#d97706'
                          : '#1A6B8A',
                    transition: 'width 0.9s linear, background 0.3s ease',
                  }}
                />
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="tag tag-teal">
                  <Compass size={12} /> DIVE {stepIdx + 1} OF {puzzle.prompts.length} • {currentPrompt.tier}
                </span>
                {(currentPrompt.isShortAnswer || currentPrompt.family === 'concept_short_answer') && (
                  <span className="tag tag-amber">
                    <Sparkles size={11} /> Short Answer · AI Judge
                  </span>
                )}
                {/* Step dots */}
                <div style={{ display: 'flex', gap: 5 }}>
                  {puzzle.prompts.map((_, i) => (
                    <span
                      key={i}
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: '50%',
                        background:
                          i < logs.length
                            ? logs[i].valid
                              ? 'var(--teal)'
                              : 'var(--krillion-dot-skip)'
                            : i === stepIdx
                              ? 'var(--amber)'
                              : 'var(--krillion-dot-idle)',
                      }}
                    />
                  ))}
                </div>
              </div>
              {promptCountdown !== null && (
                <span
                  className={`tag font-mono ${
                    promptCountdown <= 10 ? 'tag-crimson' : promptCountdown <= 20 ? 'tag-amber' : 'tag-teal'
                  }`}
                  style={{ fontSize: 13, fontWeight: 800 }}
                >
                  ⏱ {promptCountdown}s left
                </span>
              )}
            </div>

            <h2 className="font-serif" style={{ margin: '0 0 6px', fontSize: 23, lineHeight: 1.35 }}>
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
                    style={{ padding: '0 24px', whiteSpace: 'nowrap', fontSize: 15 }}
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
                      background: 'var(--tint-crimson-bg)',
                      color: 'var(--tint-crimson-fg)',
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
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => handleSkipPrompt(false)}>
                    <SkipForward size={14} /> Skip Layer (0m)
                  </button>
                </div>
              </form>
            ) : (
              <div
                className="anim-pop"
                style={{
                  padding: '18px 20px',
                  borderRadius: 12,
                  background:
                    lastResult.valid && lastResult.peerMatches === 0
                      ? 'var(--krillion-unique-bg)'
                      : lastResult.valid
                        ? 'var(--krillion-valid-bg)'
                        : 'var(--paper-alt)',
                  border: `1.5px solid ${
                    lastResult.valid && lastResult.peerMatches === 0
                      ? 'var(--amber)'
                      : lastResult.valid
                        ? 'var(--teal)'
                        : 'var(--border)'
                  }`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, color: 'var(--tint-teal-fg)', fontSize: 15, flexWrap: 'wrap' }}>
                      {lastResult.valid ? <CheckCircle2 size={18} color="var(--emerald)" /> : null}
                      <span>{lastResult.rarityLabel}</span>
                      {lastResult.valid && lastResult.aiVerified && (
                        <span className="tag tag-emerald">
                          <Sparkles size={11} /> AI Verified
                        </span>
                      )}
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
                  <div className="font-mono" style={{ fontSize: 30, fontWeight: 800, color: 'var(--teal)' }}>
                    +{lastResult.depth}m
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-teal"
                  style={{ marginTop: 14, width: '100%', padding: '11px 16px' }}
                  onClick={advanceStep}
                >
                  {stepIdx + 1 >= puzzle.prompts.length
                    ? 'Surface & Log Expedition Score'
                    : 'Dive Deeper → Next Ocean Layer'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Expedition Log */}
        {logs.length > 0 && (
          <div className="paper-card" style={{ padding: 18, background: 'var(--krillion-card-bg)' }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--ink-muted)', marginBottom: 10, letterSpacing: '0.05em' }}>
              EXPEDITION DEPTH LOG
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {logs.map((l, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '9px 12px',
                    borderRadius: 10,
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
                  <span className="font-mono" style={{ fontWeight: 800, color: 'var(--teal)' }}>
                    +{l.depth}m
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {finished && (
          <CompletionModal
            title={`${currentZone.name} Reached!`}
            subtitle={`Your submersible descended ${totalDepth.toLocaleString()} metres across ${puzzle.prompts.length} open-ended maths challenges!`}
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
    </div>
  );
};
