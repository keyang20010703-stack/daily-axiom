import React from 'react';
import { CalendarDays, Trophy, ShieldCheck, LogOut, Flame, BookOpen } from 'lucide-react';
import type { Student } from '../types';
import { ThemeToggle } from './ThemeToggle';

export type PageView = 'daily' | 'leaderboard' | 'admin' | 'puzzle';

interface NavbarProps {
  platformName: string;
  subtitle: string;
  activeView: PageView;
  student: Student | null;
  onNavigate: (view: 'daily' | 'leaderboard' | 'admin') => void;
  onSwitchStudent: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  platformName,
  subtitle,
  activeView,
  student,
  onNavigate,
  onSwitchStudent,
}) => {
  return (
    <header
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 60,
        background: 'var(--header-bg)',
        backdropFilter: 'blur(10px)',
        borderBottom: '1.5px solid var(--border)',
      }}
    >
      <div
        style={{
          maxWidth: 1160,
          margin: '0 auto',
          padding: '12px 20px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        {/* Newspaper Masthead Brand */}
        <button
          type="button"
          onClick={() => onNavigate('daily')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 11,
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: 0,
            textAlign: 'left',
            color: 'var(--ink)',
          }}
        >
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              background: 'var(--btn-ink-bg)',
              color: 'var(--btn-ink-fg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <BookOpen size={20} />
          </div>
          <div>
            <div className="font-serif" style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.05 }}>
              {platformName}
            </div>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)', fontWeight: 600 }}>{subtitle}</div>
          </div>
        </button>

        {/* Navigation */}
        <nav style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className={`btn btn-sm ${activeView === 'daily' || activeView === 'puzzle' ? 'btn-ink' : 'btn-outline'}`}
            onClick={() => onNavigate('daily')}
          >
            <CalendarDays size={15} /> Daily Puzzles
          </button>
          <button
            type="button"
            className={`btn btn-sm ${activeView === 'leaderboard' ? 'btn-ink' : 'btn-outline'}`}
            onClick={() => onNavigate('leaderboard')}
          >
            <Trophy size={15} /> Leaderboards
          </button>
          <button
            type="button"
            className={`btn btn-sm ${activeView === 'admin' ? 'btn-ink' : 'btn-outline'}`}
            onClick={() => onNavigate('admin')}
          >
            <ShieldCheck size={15} /> Teacher Studio
          </button>
        </nav>

        {/* Right Controls: Theme Toggle + Student Pill */}
        <div className="header-right" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ThemeToggle />
          {student && (
            <div
              className="student-pill"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '5px 10px 5px 12px',
                borderRadius: 10,
                background: 'var(--card)',
                border: '1.5px solid var(--border)',
              }}
            >
              <div style={{ lineHeight: 1.2 }}>
                <div className="student-pill-name" style={{ fontSize: 13, fontWeight: 800 }}>{student.name}</div>
                <div style={{ fontSize: 11, color: 'var(--ink-soft)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span>Year {student.yearLevel} ({student.className})</span>
                  <span>•</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: 'var(--crimson)', fontWeight: 700 }}>
                    <Flame size={12} /> {student.streak}d
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ padding: '4px 7px' }}
                onClick={onSwitchStudent}
                title="Switch Student / Year"
              >
                <LogOut size={14} />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
