import { EditionArt } from './EditionArt';
import React, { useState } from 'react';
import { Shuffle, ArrowRight, Sparkles, BookOpen, Lock, AlertCircle, CheckCircle2 } from 'lucide-react';
import { api } from '../api';
import type { PublicSettings, Student, YearLevel } from '../types';

interface SignInViewProps {
  settings: PublicSettings;
  onSignedIn: (student: Student) => void;
  onOpenAdmin: () => void;
}

const ADJ = ['Clever', 'Swift', 'Sharp', 'Prime', 'Bright', 'Golden', 'Noble', 'Keen', 'Bold', 'Crisp'];
const NOUN = ['Euler', 'Gauss', 'Hypatia', 'Pascal', 'Noether', 'Finch', 'Owl', 'Compass', 'Solver', 'Axiom'];
const randomName = () =>
  `${ADJ[Math.floor(Math.random() * ADJ.length)]}${NOUN[Math.floor(Math.random() * NOUN.length)]}${Math.floor(10 + Math.random() * 89)}`;

const REAL_NAME_REGEX = /^[A-Z]{2}[0-9][A-Z]{2}$/;

export const SignInView: React.FC<SignInViewProps> = ({ settings, onSignedIn, onOpenAdmin }) => {
  const [yearLevel, setYearLevel] = useState<YearLevel>(8);
  const [realName, setRealName] = useState('');
  const [realNameTouched, setRealNameTouched] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const trimmedReal = realName.trim();
  const isRealValid = REAL_NAME_REGEX.test(trimmedReal);
  const showFormatError = realNameTouched && trimmedReal.length > 0 && !isRealValid;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setRealNameTouched(true);

    if (!isRealValid) {
      setError(
        'Invalid "Your Name" format. Must be 2 CAPITAL letters + 1 digit + 2 CAPITAL letters (e.g., HP7RF for Harry Potter in 7RF).'
      );
      return;
    }

    if (settings.allowCustomNames && name.trim().length < 2) {
      setError('Nickname must be at least 2 characters.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.signIn({
        realName: trimmedReal,
        name: settings.allowCustomNames ? name : '',
        yearLevel,
        forceRandom: !settings.allowCustomNames,
      });
      onSignedIn(res.student);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: 'calc(100vh - 70px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div className="paper-card anim-pop sign-paper" style={{ maxWidth: 490, width: '100%', padding: '32px 30px' }}>
        <div style={{ textAlign: 'center', marginBottom: 22 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 14,
              background: 'var(--btn-ink-bg)',
              color: 'var(--btn-ink-fg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 14px',
            }}
          >
            <BookOpen size={26} />
          </div>
          <h1 className="font-serif" style={{ margin: 0, fontSize: 30, fontWeight: 800 }}>
            {settings.platformName}
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--ink-soft)' }}>
            Five daily puzzles.
          </p>
        </div>

        <div className="frontispiece">
          {(['equationle', 'krillion', 'target24', 'calcudoku', 'murdoku'] as const).map((id) => (
            <div key={id}>
              <EditionArt id={id} />
            </div>
          ))}
        </div>

        <form onSubmit={handleSubmit}>
          {/* Step 1: Year Level */}
          <div style={{ marginBottom: 18 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--ink-soft)', marginBottom: 8 }}>
              1. Choose your year level
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              {([7, 8, 9] as YearLevel[]).map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setYearLevel(yr)}
                  className={`btn ${yearLevel === yr ? 'btn-ink' : 'btn-outline'}`}
                  style={{ padding: '12px 8px', fontSize: 16 }}
                >
                  Year {yr}
                </button>
              ))}
            </div>
          </div>

          {/* Step 2: Your Name (Private Initials + Class, strictly ^[A-Z]{2}[0-9][A-Z]{2}$) */}
          <div style={{ marginBottom: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
              <label
                htmlFor="your-name-input"
                style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}
              >
                2. Your Name
              </label>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--ink-muted)', fontWeight: 600 }}>
                <Lock size={11} /> Teacher only
              </span>
            </div>
            <div style={{ position: 'relative' }}>
              <input
                id="your-name-input"
                aria-label="Your Name"
                type="text"
                className="input font-mono"
                maxLength={12}
                placeholder="Initials + Class (e.g. HP7RF)"
                value={realName}
                onChange={(e) => {
                  setRealName(e.target.value);
                  setError('');
                }}
                onBlur={() => setRealNameTouched(true)}
                autoFocus
                style={{
                  letterSpacing: '0.08em',
                  fontWeight: 700,
                  paddingRight: 36,
                  borderColor: showFormatError
                    ? 'var(--crimson)'
                    : isRealValid
                      ? 'var(--emerald)'
                      : undefined,
                }}
              />
              {isRealValid && (
                <CheckCircle2
                  size={17}
                  color="var(--emerald)"
                  style={{ position: 'absolute', right: 11, top: '50%', transform: 'translateY(-50%)' }}
                />
              )}
              {showFormatError && (
                <AlertCircle
                  size={17}
                  color="var(--crimson)"
                  style={{ position: 'absolute', right: 11, top: '50%', transform: 'translateY(-50%)' }}
                />
              )}
            </div>
            <div style={{ marginTop: 6, fontSize: 12, lineHeight: 1.45, color: 'var(--ink-muted)' }}>
              Enter <strong>Initials + Class</strong> (2 CAPITAL letters + 1 digit + 2 CAPITAL letters). Example: Harry Potter in 7RF → <strong className="font-mono" style={{ color: 'var(--ink)' }}>HP7RF</strong>. Hidden from other students.
            </div>
            {showFormatError && (
              <div style={{ marginTop: 5, fontSize: 12, fontWeight: 700, color: 'var(--tint-crimson-fg)' }}>
                Format error: use exactly 2 CAPITAL letters + 1 digit + 2 CAPITAL letters (e.g., HP7RF).
              </div>
            )}
          </div>

          {/* Step 3: Public Nickname */}
          <div style={{ marginBottom: 20 }}>
            <label
              htmlFor="nickname-input"
              style={{ display: 'block', fontSize: 12, fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--ink-soft)', marginBottom: 7 }}
            >
              3. Nickname
            </label>
            {settings.allowCustomNames ? (
              <>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    id="nickname-input"
                    style={{ minWidth: 0 }}
                    aria-label="Nickname"
                    type="text"
                    className="input"
                    maxLength={22}
                    placeholder="Appropriate name only"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setError('');
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ whiteSpace: 'nowrap' }}
                    onClick={() => {
                      setName(randomName());
                      setError('');
                    }}
                  >
                    <Shuffle size={15} /> Random
                  </button>
                </div>
                <div style={{ marginTop: 5, fontSize: 11.5, color: 'var(--ink-muted)' }}>
                  Only your nickname is shown to other students and on the leaderboard.
                </div>
              </>
            ) : (
              <div className="tag tag-teal" style={{ padding: '10px 12px', textTransform: 'none', fontSize: 13 }}>
                <Sparkles size={15} /> Safe Random Name Mode is active — we will assign a clever nickname!
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              style={{
                marginBottom: 14,
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--tint-crimson-bg)',
                border: '1px solid var(--tint-crimson-border)',
                color: 'var(--tint-crimson-fg)',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-ink"
            style={{ width: '100%', padding: '13px 18px', fontSize: 15 }}
            disabled={loading}
          >
            {loading ? 'Checking & Opening Quiz...' : `Open Today's Year ${yearLevel} Quiz`} <ArrowRight size={17} />
          </button>
        </form>

        <div style={{ marginTop: 20, paddingTop: 14, borderTop: '1px solid var(--border)', textAlign: 'center', fontSize: 12, color: 'var(--ink-muted)' }}>
          Teacher?{' '}
          <button
            type="button"
            onClick={onOpenAdmin}
            style={{ background: 'none', border: 'none', color: 'var(--crimson)', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
          >
            Open Teacher Studio
          </button>
        </div>
      </div>
    </div>
  );
};
