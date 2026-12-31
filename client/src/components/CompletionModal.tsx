import React, { useState } from 'react';
import { Trophy, Copy, Check, ArrowLeft, Clock, Flame, Award } from 'lucide-react';
import type { SubmitResponse } from '../types';
import { formatTime } from '../api';

interface CompletionModalProps {
  title: string;
  subtitle: string;
  accentColor: string;
  score: number;
  timeSec: number;
  shareText: string;
  submitRes: SubmitResponse | null;
  submitting: boolean;
  onBackToDaily: () => void;
  onOpenLeaderboard: () => void;
}

export const CompletionModal: React.FC<CompletionModalProps> = ({
  title,
  subtitle,
  accentColor,
  score,
  timeSec,
  shareText,
  submitRes,
  submitting,
  onBackToDaily,
  onOpenLeaderboard,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {}
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 180,
        background: 'rgba(22, 29, 43, 0.58)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 18,
      }}
    >
      <div
        className="paper-card anim-pop"
        style={{
          maxWidth: 480,
          width: '100%',
          padding: '28px 26px',
          textAlign: 'center',
          borderTop: `5px solid ${accentColor}`,
        }}
      >
        <div
          style={{
            width: 54,
            height: 54,
            borderRadius: 14,
            background: `${accentColor}1a`,
            color: accentColor,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 12px',
          }}
        >
          <Award size={28} />
        </div>

        <h2 className="font-serif" style={{ margin: 0, fontSize: 27, fontWeight: 800 }}>
          {title}
        </h2>
        <p style={{ margin: '6px 0 18px', fontSize: 14, color: 'var(--ink-soft)' }}>{subtitle}</p>

        {/* Score + Speed Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 16 }}>
          <div style={{ padding: 12, borderRadius: 12, background: 'var(--paper)', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)', fontWeight: 700 }}>SCORE</div>
            <div className="font-mono" style={{ fontSize: 22, fontWeight: 800, color: accentColor }}>
              {score}
            </div>
          </div>
          <div style={{ padding: 12, borderRadius: 12, background: 'var(--paper)', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)', fontWeight: 700 }}>SPEED</div>
            <div className="font-mono" style={{ fontSize: 22, fontWeight: 800, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 4 }}>
              <Clock size={16} /> {formatTime(timeSec)}
            </div>
          </div>
          <div style={{ padding: 12, borderRadius: 12, background: 'var(--paper)', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)', fontWeight: 700 }}>STREAK</div>
            <div className="font-mono" style={{ fontSize: 22, fontWeight: 800, color: 'var(--crimson)', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 4 }}>
              <Flame size={16} /> {submitRes?.student.streak ?? 1}d
            </div>
          </div>
        </div>

        {/* Live Year Rank Pills */}
        <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {submitting && <span className="tag">Saving to Year Leaderboard...</span>}
          {submitRes?.scoreRank && (
            <span className="tag tag-emerald">
              Year {submitRes.student.yearLevel} Score Rank: #{submitRes.scoreRank} / {submitRes.totalInYear}
            </span>
          )}
          {submitRes?.speedRank && (
            <span className="tag tag-teal">
              Speed Rank: #{submitRes.speedRank} Fastest
            </span>
          )}
          {submitRes?.alreadySubmitted && (
            <span className="tag tag-amber">Practice Replay (First Official Attempt Kept)</span>
          )}
        </div>

        {/* Spoiler-Free Share Preview */}
        <pre
          className="font-mono"
          style={{
            background: 'var(--paper)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: '10px 12px',
            fontSize: 12,
            textAlign: 'left',
            whiteSpace: 'pre-wrap',
            margin: '0 0 16px',
            color: 'var(--ink)',
          }}
        >
          {shareText}
        </pre>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={handleCopy}>
            {copied ? <Check size={15} color="var(--emerald)" /> : <Copy size={15} />}
            {copied ? 'Copied!' : 'Share Result'}
          </button>
          <button type="button" className="btn btn-ink btn-sm" onClick={onOpenLeaderboard}>
            <Trophy size={15} /> Leaderboard
          </button>
          <button type="button" className="btn btn-emerald btn-sm" onClick={onBackToDaily}>
            <ArrowLeft size={15} /> Daily Hub
          </button>
        </div>
      </div>
    </div>
  );
};
