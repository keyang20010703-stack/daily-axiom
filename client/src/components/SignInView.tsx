import {EditionArt} from './EditionArt';
import React, { useState } from 'react';
import { Shuffle, ArrowRight, Sparkles, BookOpen } from 'lucide-react';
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

export const SignInView: React.FC<SignInViewProps> = ({ settings, onSignedIn, onOpenAdmin }) => {
  const [yearLevel, setYearLevel] = useState<YearLevel>(8);
  const [classSuffix, setClassSuffix] = useState('A');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const className = `${yearLevel}${classSuffix}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.signIn({
        name: settings.allowCustomNames ? name : '',
        yearLevel,
        className,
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
      <div className="paper-card anim-pop sign-paper" style={{ maxWidth: 480, width: '100%', padding: '32px 30px' }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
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
            Five daily puzzles. A separate edition for each year level.
          </p>
        </div>

        <div className="frontispiece">{(['equationle','krillion','target24','calcudoku','murdoku'] as const).map(id=><div key={id}><EditionArt id={id}/></div>)}</div><form onSubmit={handleSubmit}>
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
                  style={{ padding: '12px 8px', flexDirection: 'column', gap: 2 }}
                >
                  <span style={{ fontSize: 16 }}>Year {yr}</span>
                  <span style={{ fontSize: 11, opacity: 0.78, fontWeight: 500 }}>
                    {yr === 7 ? 'Foundation' : yr === 8 ? 'Core+' : 'Extension'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Step 2: Class Section */}
          <div style={{ marginBottom: 18 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--ink-soft)', marginBottom: 8 }}>
              2. Class Group
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
              {['A', 'B', 'C', 'D', 'E'].map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`btn btn-sm ${classSuffix === s ? 'btn-ink' : 'btn-outline'}`}
                  onClick={() => setClassSuffix(s)}
                >
                  {yearLevel}{s}
                </button>
              ))}
            </div>
          </div>

          {/* Step 3: Name */}
          <div style={{ marginBottom: 20 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--ink-soft)', marginBottom: 8 }}>
              3. Nickname
            </label>
            {settings.allowCustomNames ? (
              <div style={{ display: 'flex', gap: 8 }}>
                <input style={{minWidth:0}}
                  aria-label="Nickname" type="text"
                  className="input"
                  maxLength={22}
                  placeholder="Choose a nickname"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                />
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ whiteSpace: 'nowrap' }}
                  onClick={() => setName(randomName())}
                >
                  <Shuffle size={15} /> Random
                </button>
              </div>
            ) : (
              <div className="tag tag-teal" style={{ padding: '10px 12px', textTransform: 'none', fontSize: 13 }}>
                <Sparkles size={15} /> Safe Random Name Mode is active — we will assign a clever nickname!
              </div>
            )}
          </div>

          {error && (
            <div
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
            disabled={loading || (settings.allowCustomNames && name.trim().length < 2)}
          >
            {loading ? 'Opening Edition...' : `Open Today's Year ${yearLevel} Edition`} <ArrowRight size={17} />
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
