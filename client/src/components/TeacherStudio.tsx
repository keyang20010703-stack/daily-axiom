import {ClassTimer} from './ClassTimer';
import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Sliders,
  Sparkles,
  Users,
  Save,
  RefreshCw,
  Dices,
  Edit3,
  RotateCcw,
  Trash2,
  Download,
  Lock,
  CheckCircle2,
  Calendar,
  AlertTriangle,
  Database,
  Clock,
} from 'lucide-react';
import { api, formatTime } from '../api';
import type { AdminOverview, AdminSettings, PuzzleType, YearLevel } from '../types';

interface Props {
  todayDate: string;
  onSettingsChanged: () => void;
}

type StudioTab = 'project' | 'control' | 'puzzles' | 'students';

export const TeacherStudio: React.FC<Props> = ({ todayDate, onSettingsChanged }) => {
  const [pin, setPin] = useState(() => sessionStorage.getItem('daily_axiom_pin') || '');
  const [pinInput, setPinInput] = useState('');
  const [authed, setAuthed] = useState(false);
  const [authErr, setAuthErr] = useState('');

  const [tab, setTab] = useState<StudioTab>('control');
  const [selectedDate, setSelectedDate] = useState(todayDate);
  const [selectedPuzzleType, setSelectedPuzzleType] = useState<PuzzleType>('equationle');
  const [data, setData] = useState<AdminOverview | null>(null);
  const [draft, setDraft] = useState<AdminSettings | null>(null);
  const [toast, setToast] = useState('');

  // Custom override modal state
  const [editTarget, setEditTarget] = useState<{ year: YearLevel; puzzleType: PuzzleType } | null>(null);
  const [customEq, setCustomEq] = useState('');
  const [customEqHint, setCustomEqHint] = useState('');
  const [customT24Cards, setCustomT24Cards] = useState('2, 3, 4, 6');
  const [customT24Target, setCustomT24Target] = useState('24');
  const [customCaseTitle, setCustomCaseTitle] = useState('');
  const [customCaseStory, setCustomCaseStory] = useState('');

  // Student roster filter, search, bulk selection & rename
  const [yearFilter, setYearFilter] = useState<'ALL' | YearLevel>('ALL');
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3200);
  };

  const loadOverview = async (activePin = pin, d = selectedDate) => {
    try {
      const ov = await api.getAdminOverview(activePin, d);
      setData(ov);
      setDraft(ov.settings);
      setAuthed(true);
      const validIds = new Set(ov.students.map((s) => s.id));
      setSelectedStudentIds((prev) => {
        const next = new Set<string>();
        prev.forEach((id) => {
          if (validIds.has(id)) next.add(id);
        });
        return next;
      });
    } catch (e) {
      setAuthed(false);
      sessionStorage.removeItem('daily_axiom_pin');
      setAuthErr(e instanceof Error ? e.message : 'Authentication failed.');
    }
  };

  useEffect(() => {
    if (pin) loadOverview(pin, selectedDate);
  }, [selectedDate]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    try {
      await api.verifyAdmin(pinInput);
      sessionStorage.setItem('daily_axiom_pin', pinInput);
      setPin(pinInput);
      await loadOverview(pinInput, selectedDate);
    } catch {
      setAuthErr('Incorrect Teacher PIN.');
    }
  };

  const saveSettings = async () => {
    if (!draft) return;
    try {
      const res = await api.updateAdminSettings(pin, draft);
      if (res.settings.teacherPin !== pin) {
        setPin(res.settings.teacherPin);
        sessionStorage.setItem('daily_axiom_pin', res.settings.teacherPin);
      }
      notify('Settings saved & live across all Year levels!');
      onSettingsChanged();
      await loadOverview(res.settings.teacherPin, selectedDate);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Save failed.');
    }
  };

  const handleReroll = async (yearLevel: YearLevel, puzzleType: PuzzleType) => {
    await api.rerollPuzzle(pin, { date: selectedDate, yearLevel, puzzleType });
    notify(`Generated a fresh ${puzzleType} puzzle for Year ${yearLevel} (${selectedDate})!`);
    await loadOverview(pin, selectedDate);
  };

  const openCustomOverride = (year: YearLevel, puzzleType: PuzzleType) => {
    const cur = data?.previews[puzzleType]?.[year] as Record<string, unknown> | undefined;
    setEditTarget({ year, puzzleType });
    if (puzzleType === 'equationle') {
      setCustomEq(String(cur?.solution || ''));
      setCustomEqHint(String(cur?.hint || ''));
    } else if (puzzleType === 'target24') {
      const rounds = (cur?.rounds as Array<{ cards: number[]; target: number }>) || [];
      setCustomT24Cards((rounds[0]?.cards || [2, 3, 4, 6]).join(', '));
      setCustomT24Target(String(rounds[0]?.target || 24));
    } else if (puzzleType === 'murdoku') {
      setCustomCaseTitle(String(cur?.caseTitle || ''));
      setCustomCaseStory(String(cur?.caseStory || ''));
    }
  };

  const saveCustomOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    let payload: Record<string, unknown> | null = null;
    if (editTarget.puzzleType === 'equationle') {
      payload = { solution: customEq.trim(), hint: customEqHint.trim() };
    } else if (editTarget.puzzleType === 'target24') {
      const cards = customT24Cards
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n));
      if (cards.length !== 4) {
        notify('Please enter exactly 4 comma-separated numbers (e.g. 2, 3, 4, 6).');
        return;
      }
      const cur = data?.previews.target24[editTarget.year] as { rounds: Array<Record<string, unknown>> };
      const rounds = [...(cur?.rounds || [])];
      rounds[0] = { ...(rounds[0] || {}), label: 'Round 1 • Custom', cards, target: Number(customT24Target) || 24 };
      payload = { rounds };
    } else if (editTarget.puzzleType === 'murdoku') {
      payload = { caseTitle: customCaseTitle.trim(), caseStory: customCaseStory.trim() };
    }

    try {
      await api.overridePuzzle(pin, {
        date: selectedDate,
        yearLevel: editTarget.year,
        puzzleType: editTarget.puzzleType,
        customOverride: payload,
      });
      setEditTarget(null);
      notify(`Custom puzzle saved for Year ${editTarget.year}!`);
      await loadOverview(pin, selectedDate);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Override failed.');
    }
  };

  const resetOverride = async (yearLevel: YearLevel, puzzleType: PuzzleType) => {
    await api.overridePuzzle(pin, { date: selectedDate, yearLevel, puzzleType, customOverride: null });
    notify(`Restored automatic daily generator for Year ${yearLevel}.`);
    await loadOverview(pin, selectedDate);
  };

  const exportCsv = () => {
    if (!data) return;
    const header = 'YourName,Nickname,Year,TotalScore,PuzzlesSolved,DailyStreak';
    const rows = data.students.map((s) =>
      [
        `"${(s.realName || '').replace(/"/g, '""')}"`,
        `"${s.name.replace(/"/g, '""')}"`,
        `Year ${s.yearLevel}`,
        s.totalScore,
        s.solvedCount,
        s.streak,
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `maths-daily-students-${selectedDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // PIN Gate
  if (!authed) {
    return (
      <div style={{ minHeight: 'calc(100vh - 76px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <div className="paper-card anim-pop" style={{ maxWidth: 420, width: '100%', padding: 30, textAlign: 'center', borderTop: '4px solid var(--ink)' }}>
          <div style={{ width: 50, height: 50, borderRadius: 12, background: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px' }}>
            <ShieldCheck size={26} />
          </div>
          <h1 className="font-serif" style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>
            Teacher Studio
          </h1>
          <p style={{ margin: '6px 0 18px', fontSize: 13, color: 'var(--ink-soft)' }}>
            Control which daily puzzles are open, preview & re-roll Year 7/8/9 puzzles side-by-side, and view student submissions.
          </p>
          <form onSubmit={handleUnlock}>
            <input
              type="password"
              className="input font-mono"
              style={{ textAlign: 'center', fontSize: 20, letterSpacing: '0.25em', marginBottom: 14 }}
              placeholder="PIN"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              autoFocus
            />
            {authErr && <div style={{ color: 'var(--tint-crimson-fg)', fontSize: 13, marginBottom: 10, fontWeight: 600 }}>{authErr}</div>}
            <button type="submit" className="btn btn-ink" style={{ width: '100%', padding: 12 }}>
              Unlock Teacher Studio
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!data || !draft) {
    return <div className="container" style={{ textAlign: 'center', padding: 60 }}>Loading Teacher Studio...</div>;
  }

  const searchQ = studentSearch.trim().toLowerCase();
  const visibleStudents = data.students.filter((s) => {
    if (yearFilter !== 'ALL' && s.yearLevel !== yearFilter) return false;
    if (searchQ) {
      return (
        s.name.toLowerCase().includes(searchQ) ||
        (s.realName || '').toLowerCase().includes(searchQ)
      );
    }
    return true;
  });

  const allVisibleSelected =
    visibleStudents.length > 0 && visibleStudents.every((s) => selectedStudentIds.has(s.id));
  const someVisibleSelected = visibleStudents.some((s) => selectedStudentIds.has(s.id));

  const toggleSelectAllVisible = () => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visibleStudents.forEach((s) => next.delete(s.id));
      } else {
        visibleStudents.forEach((s) => next.add(s.id));
      }
      return next;
    });
  };

  const toggleSelectStudent = (id: string) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedStudentIds);
    if (ids.length === 0 || bulkDeleting) return;
    const picked = data.students.filter((s) => selectedStudentIds.has(s.id));
    const previewNames = picked
      .slice(0, 5)
      .map((s) => (s.realName ? `${s.realName} (${s.name})` : s.name))
      .join(', ');
    const more = picked.length > 5 ? ` and ${picked.length - 5} more` : '';
    const ok = window.confirm(
      `Permanently delete ${ids.length} selected student save${ids.length === 1 ? '' : 's'} and all their scores & submissions?\n\n${previewNames}${more}`
    );
    if (!ok) return;

    setBulkDeleting(true);
    try {
      await api.bulkDeleteStudents(pin, ids);
      setSelectedStudentIds(new Set());
      notify(`Deleted ${ids.length} selected student save${ids.length === 1 ? '' : 's'}.`);
      await loadOverview();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Bulk delete failed.');
    } finally {
      setBulkDeleting(false);
    }
  };

  return (
    <div className="container">
      {/* Header */}
      <div
        className="paper-card"
        style={{
          padding: '20px 24px',
          marginBottom: 16,
          borderTop: '4px solid var(--ink)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div>
          <h1 className="font-serif" style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>
            Teacher Studio
          </h1>
          <div style={{ fontSize: 13, color: 'var(--ink-soft)' }}>
            Toggle today's active puzzles, compare Year 7/8/9 difficulty side-by-side, and review student creativity.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => loadOverview()}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              sessionStorage.removeItem('daily_axiom_pin');
              setAuthed(false);
              setPin('');
            }}
          >
            <Lock size={14} /> Lock
          </button>
        </div>
      </div>

      {/* Low Question Bank Alert Banner (< 5 days remaining) */}
      {data.bankStatus?.hasLowAlert && (
        <div
          role="alert"
          className="paper-card anim-pop"
          style={{
            padding: '14px 18px',
            marginBottom: 16,
            background: 'var(--tint-crimson-bg)',
            borderColor: 'var(--tint-crimson-border)',
            color: 'var(--tint-crimson-fg)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 12,
          }}
        >
          <AlertTriangle size={22} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 4 }}>
              Low Question Bank Warning (Fewer than {data.bankStatus.threshold} Days Left)
            </div>
            <div style={{ fontSize: 13, lineHeight: 1.5 }}>
              The following non-repeating puzzle banks are running low and need new questions soon:{' '}
              <strong>
                {data.bankStatus.alerts.map((a) => `${a.title} (${a.remaining} days left)`).join(' • ')}
              </strong>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className="paper-card anim-pop"
          style={{
            padding: '10px 16px',
            marginBottom: 14,
            background: 'var(--tint-emerald-bg)',
            borderColor: 'var(--tint-emerald-border)',
            color: 'var(--tint-emerald-fg)',
            fontWeight: 700,
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <CheckCircle2 size={16} /> {toast}
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
        <button type="button" className={`btn btn-sm ${tab === 'control' ? 'btn-ink' : 'btn-outline'}`} onClick={() => setTab('control')}>
          <Sliders size={15} /> Daily Puzzle Controls
        </button>
        <button type="button" className={`btn btn-sm ${tab === 'puzzles' ? 'btn-ink' : 'btn-outline'}`} onClick={() => setTab('puzzles')}>
          <Sparkles size={15} /> Year 7/8/9 Puzzle Studio
        </button>
        <button type="button" className={`btn btn-sm ${tab === 'project' ? 'btn-ink' : 'btn-outline'}`} onClick={() => setTab('project')}>
          <Clock size={15} /> Class Warm-Up
        </button>
        <button type="button" className={`btn btn-sm ${tab === 'students' ? 'btn-ink' : 'btn-outline'}`} onClick={() => setTab('students')}>
          <Users size={15} /> Students & Submissions ({data.students.length})
        </button>
      </div>

      {tab === 'project' && <ClassTimer data={data} />}
      {/* ==================== TAB 1: DAILY CONTROLS ==================== */}
      {tab === 'control' && (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <div className="paper-card" style={{ padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <h3 className="font-serif" style={{ margin: 0, fontSize: 20 }}>
                Open Puzzle Types Today
              </h3>
              <span
                className="tag"
                style={{
                  textTransform: 'none',
                  fontSize: 11.5,
                  fontWeight: 700,
                }}
              >
                {draft.enabledPuzzles.length} / {Object.keys(data.puzzleMeta).length} active
              </span>
            </div>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--ink-soft)' }}>
              Toggle which daily puzzles students can play today. Question banks automatically advance at midnight without repeats.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
              {Object.values(data.puzzleMeta).map((pm) => {
                const enabled = draft.enabledPuzzles.includes(pm.id);
                const bankY7 = data.bankStatus?.byGame?.[7]?.[pm.id];
                const bankY8 = data.bankStatus?.byGame?.[8]?.[pm.id];
                const bankY9 = data.bankStatus?.byGame?.[9]?.[pm.id];
                const threshold = data.bankStatus?.threshold ?? 5;
                const yearBanks = [
                  { yr: 7, rem: bankY7?.remaining },
                  { yr: 8, rem: bankY8?.remaining },
                  { yr: 9, rem: bankY9?.remaining },
                ].filter((x) => typeof x.rem === 'number') as Array<{ yr: number; rem: number }>;
                const minRem = yearBanks.length > 0 ? Math.min(...yearBanks.map((x) => x.rem)) : 99;
                const low = minRem < threshold;
                return (
                  <div
                    key={pm.id}
                    onClick={() => {
                      const next = enabled
                        ? draft.enabledPuzzles.filter((x) => x !== pm.id)
                        : [...draft.enabledPuzzles, pm.id];
                      if (next.length > 0) setDraft({ ...draft, enabledPuzzles: next });
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        const next = enabled
                          ? draft.enabledPuzzles.filter((x) => x !== pm.id)
                          : [...draft.enabledPuzzles, pm.id];
                        if (next.length > 0) setDraft({ ...draft, enabledPuzzles: next });
                      }
                    }}
                    style={{
                      padding: '13px 15px',
                      borderRadius: 12,
                      border: `1px solid ${low ? 'var(--tint-crimson-border)' : 'var(--border)'}`,
                      borderLeft: `4px solid ${low ? 'var(--crimson)' : enabled ? pm.accent : 'var(--border)'}`,
                      background: low ? 'var(--tint-crimson-bg)' : enabled ? 'var(--card)' : 'var(--paper)',
                      opacity: enabled ? 1 : 0.72,
                      cursor: 'pointer',
                      transition: 'all 0.14s ease',
                    }}
                  >
                    {/* Top row: Title + Toggle Switch */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <span style={{ fontWeight: 800, fontSize: 15.5, color: 'var(--ink)' }}>
                          {pm.title}
                        </span>
                        {low && (
                          <span
                            className="tag tag-crimson"
                            style={{ textTransform: 'none', fontSize: 11, padding: '2px 8px' }}
                          >
                            <AlertTriangle size={11} /> Low bank ({minRem} days left)
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        <span
                          style={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            color: enabled ? pm.accent : 'var(--ink-muted)',
                          }}
                        >
                          {enabled ? 'Open' : 'Hidden'}
                        </span>
                        <span
                          aria-checked={enabled}
                          role="switch"
                          style={{
                            width: 38,
                            height: 22,
                            borderRadius: 99,
                            background: enabled ? pm.accent : 'var(--border)',
                            padding: 2,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: enabled ? 'flex-end' : 'flex-start',
                            transition: 'background 0.15s ease',
                          }}
                        >
                          <span
                            style={{
                              width: 18,
                              height: 18,
                              borderRadius: '50%',
                              background: '#ffffff',
                              boxShadow: '0 1px 3px rgba(0,0,0,0.22)',
                            }}
                          />
                        </span>
                      </div>
                    </div>

                    {/* Middle row: Clean 1-line description */}
                    <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 4, lineHeight: 1.4 }}>
                      {pm.tagline}
                    </div>

                    {/* Bottom row: Clear human-readable remaining days per year (no cryptic uppercase D!) */}
                    {yearBanks.length > 0 && (
                      <div
                        style={{
                          marginTop: 9,
                          paddingTop: 8,
                          borderTop: '1px dashed var(--border)',
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          gap: '4px 12px',
                          fontSize: 11.5,
                          color: 'var(--ink-muted)',
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 700 }}>
                          <Database size={11} /> Bank remaining:
                        </span>
                        {yearBanks.map(({ yr, rem }) => {
                          const yrLow = rem < threshold;
                          return (
                            <span
                              key={yr}
                              style={{
                                fontWeight: yrLow ? 800 : 600,
                                color: yrLow ? 'var(--tint-crimson-fg)' : 'var(--ink-soft)',
                              }}
                            >
                              Year {yr}:{' '}
                              <span className="font-mono" style={{ fontWeight: 700 }}>
                                {rem}
                              </span>{' '}
                              {rem === 1 ? 'day' : 'days'}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {data.bankStatus?.curiosity && (
              <div
                style={{
                  padding: '11px 14px',
                  borderRadius: 10,
                  background: 'var(--paper)',
                  border: '1px solid var(--border)',
                  fontSize: 12.5,
                  marginBottom: 14,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <span style={{ color: 'var(--ink-soft)' }}>
                  <strong style={{ color: 'var(--ink)' }}>Daily Maths Curiosity</strong> · non-repeating queue
                </span>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: data.bankStatus.curiosity.lowAlert ? 'var(--tint-crimson-fg)' : 'var(--tint-teal-fg)',
                  }}
                >
                  {data.bankStatus.curiosity.remaining} of {data.bankStatus.curiosity.total} days left
                </span>
              </div>
            )}

            <button type="button" className="btn btn-emerald" style={{ width: '100%' }} onClick={saveSettings}>
              <Save size={16} /> Save Active Puzzles
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="paper-card" style={{ padding: 22 }}>
              <h3 className="font-serif" style={{ margin: '0 0 4px', fontSize: 20 }}>
                Classroom Options
              </h3>
              <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--ink-soft)' }}>
                Manage archive access, student nickname safety, timers, and teacher access.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', marginBottom: 16 }}>
                {[
                  {
                    key: 'allowArchive',
                    checked: draft.allowArchive,
                    title: '3-day practice archive',
                    desc: 'Students can replay the past 3 days; older puzzles prune automatically.',
                    onChange: (v: boolean) => setDraft({ ...draft, allowArchive: v }),
                  },
                  {
                    key: 'allowCustomNames',
                    checked: draft.allowCustomNames,
                    title: 'Allow custom nicknames',
                    desc: 'Turn off to assign random school-safe maths nicknames automatically.',
                    onChange: (v: boolean) => setDraft({ ...draft, allowCustomNames: v }),
                  },
                  {
                    key: 'profanityFilter',
                    checked: draft.profanityFilter,
                    title: 'Multilingual nickname safety filter',
                    desc: 'Blocks inappropriate names across all languages plus AI review.',
                    onChange: (v: boolean) => setDraft({ ...draft, profanityFilter: v }),
                  },
                ].map((opt, idx) => (
                  <label
                    key={opt.key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '10px 0',
                      borderTop: idx === 0 ? '1px solid var(--border)' : 'none',
                      borderBottom: '1px solid var(--border)',
                      cursor: 'pointer',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ink)' }}>{opt.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>{opt.desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => opt.onChange(e.target.checked)}
                      style={{ width: 18, height: 18, accentColor: 'var(--emerald)', flexShrink: 0, cursor: 'pointer' }}
                    />
                  </label>
                ))}
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-soft)', marginBottom: 6 }}>
                  Math Krillion Per-Prompt Clock
                </label>
                <select
                  className="select"
                  value={draft.krillionTimerSec || 60}
                  onChange={(e) => setDraft({ ...draft, krillionTimerSec: Number(e.target.value) })}
                >
                  <option value={60}>60 Seconds per Prompt (Standard)</option>
                  <option value={45}>45 Seconds per Prompt (Brisk)</option>
                  <option value={30}>30 Seconds Blitz</option>
                  <option value={90}>90 Seconds Extended</option>
                </select>
              </div>

              <div className="grid-2" style={{ marginBottom: 16 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-soft)', marginBottom: 5 }}>
                    Publication Title
                  </label>
                  <input
                    className="input"
                    value={draft.platformName}
                    onChange={(e) => setDraft({ ...draft, platformName: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-soft)', marginBottom: 5 }}>
                    Teacher PIN
                  </label>
                  <input
                    className="input font-mono"
                    value={draft.teacherPin}
                    onChange={(e) => setDraft({ ...draft, teacherPin: e.target.value })}
                  />
                </div>
              </div>

              <button type="button" className="btn btn-ink" style={{ width: '100%' }} onClick={saveSettings}>
                <Save size={16} /> Save Classroom Options
              </button>
            </div>

            <div className="paper-card" style={{ padding: 20, borderColor: 'var(--tint-crimson-border)' }}>
              <div style={{ fontWeight: 800, color: 'var(--tint-crimson-fg)', marginBottom: 6 }}>Reset Leaderboards</div>
              <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--ink-soft)' }}>
                Clear scores & submissions for a fresh week or term (per Year or All Years).
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {([7, 8, 9] as YearLevel[]).map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={async () => {
                      if (!window.confirm(`Reset Year ${yr} scores & submissions?`)) return;
                      await api.resetLeaderboard(pin, yr);
                      notify(`Year ${yr} leaderboard reset.`);
                      await loadOverview();
                    }}
                  >
                    Reset Year {yr}
                  </button>
                ))}
                <button
                  type="button"
                  className="btn btn-crimson btn-sm"
                  onClick={async () => {
                    if (!window.confirm('Reset ALL Year 7, 8, and 9 leaderboards?')) return;
                    await api.resetLeaderboard(pin, 'ALL');
                    notify('All leaderboards reset.');
                    await loadOverview();
                  }}
                >
                  Reset All Years
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: YEAR 7/8/9 SIDE-BY-SIDE PUZZLE STUDIO ==================== */}
      {tab === 'puzzles' && (
        <div>
          <div
            className="paper-card"
            style={{
              padding: '16px 20px',
              marginBottom: 18,
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Calendar size={17} />
              <label style={{ fontSize: 13, fontWeight: 700 }}>Schedule Date:</label>
              <input
                type="date"
                className="input font-mono"
                style={{ width: 'auto', padding: '7px 12px' }}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
              />
              {selectedDate !== data.todayDate && (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelectedDate(data.todayDate)}>
                  Jump to Today
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {Object.values(data.puzzleMeta).map((pm) => (
                <button
                  key={pm.id}
                  type="button"
                  className={`btn btn-sm ${selectedPuzzleType === pm.id ? 'btn-ink' : 'btn-outline'}`}
                  onClick={() => setSelectedPuzzleType(pm.id)}
                >
                  {pm.title}
                </button>
              ))}
            </div>
          </div>

          {/* 3 Side-by-Side Year Columns */}
          <div className="grid-3">
            {([7, 8, 9] as YearLevel[]).map((yr) => {
              const p = data.previews[selectedPuzzleType]?.[yr] as Record<string, unknown>;
              const meta = data.puzzleMeta[selectedPuzzleType];
              const bankInfo = data.bankStatus?.byGame?.[yr]?.[selectedPuzzleType];
              return (
                <div key={yr} className="paper-card" style={{ padding: 20, borderTop: `4px solid ${meta.accent}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 6, flexWrap: 'wrap' }}>
                    <h3 className="font-serif" style={{ margin: 0, fontSize: 21 }}>
                      Year {yr}
                    </h3>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {Boolean(p?.manualLock) || Boolean(p?.isCustom) ? (
                        <span className="tag tag-amber" title="Manually set — midnight auto-update will NOT overwrite this date">
                          <Lock size={11} /> Manual Lock
                        </span>
                      ) : (
                        <span className="tag tag-emerald">Auto Midnight Queue</span>
                      )}
                      {bankInfo && (
                        <span
                          className={`tag ${bankInfo.lowAlert ? 'tag-crimson' : 'tag-teal'}`}
                          style={{ textTransform: 'none' }}
                        >
                          {bankInfo.lowAlert ? <AlertTriangle size={11} /> : null}
                          {bankInfo.remaining} {bankInfo.remaining === 1 ? 'day' : 'days'} left
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Preview Content by Puzzle Type */}
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      background: 'var(--paper)',
                      border: '1px solid var(--border)',
                      fontSize: 13,
                      lineHeight: 1.5,
                      minHeight: 180,
                      marginBottom: 14,
                    }}
                  >
                    {selectedPuzzleType === 'equationle' && (
                      <div>
                        <div style={{ color: 'var(--ink-muted)', fontSize: 11, fontWeight: 700 }}>HIDDEN EQUATION ({String(p.length)} TILES)</div>
                        <div className="font-mono" style={{ fontSize: 22, fontWeight: 800, color: 'var(--emerald)', margin: '6px 0 10px' }}>
                          {String(p.solution)}
                        </div>
                        <div style={{ color: 'var(--ink-soft)' }}>{String(p.hint)}</div>
                      </div>
                    )}

                    {selectedPuzzleType === 'krillion' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {((p.prompts as Array<{ tier: string; prompt: string }>) || []).map((pr, i) => (
                          <div key={i} style={{ paddingBottom: 6, borderBottom: '1px solid var(--border)' }}>
                            <strong style={{ color: 'var(--teal)' }}>{i + 1}. [{pr.tier}]</strong> {pr.prompt}
                          </div>
                        ))}
                      </div>
                    )}

                    {selectedPuzzleType === 'target24' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {((p.rounds as Array<{ label: string; cards: number[]; target: number; sampleSolution: string }>) || []).map((rd, i) => (
                          <div key={i} style={{ paddingBottom: 8, borderBottom: '1px solid var(--border)' }}>
                            <div style={{ fontWeight: 700, color: 'var(--crimson)' }}>{rd.label} → Target {rd.target}</div>
                            <div className="font-mono">Cards: [{rd.cards.join(', ')}]</div>
                            <div className="font-mono" style={{ fontSize: 12, color: 'var(--emerald)' }}>
                              Sample: {rd.sampleSolution}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {selectedPuzzleType === 'calcudoku' && (
                      <div>
                        <div style={{ fontWeight: 700, color: 'var(--plum)', marginBottom: 8 }}>
                          {String(p.size)}×{String(p.size)} Unique-Solution Grid ({((p.cages as unknown[]) || []).length} cages)
                        </div>
                        <pre className="font-mono" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
                          {((p.solution as number[][]) || []).map((row) => row.join('  ')).join('\n')}
                        </pre>
                      </div>
                    )}

                    {selectedPuzzleType === 'murdoku' && (
                      <div>
                        <div style={{ fontWeight: 800, color: 'var(--ochre)', marginBottom: 4 }}>
                          {String(p.caseTitle)} ({String(p.size)}×{String(p.size)})
                        </div>
                        <div style={{ fontSize: 12, marginBottom: 6 }}>
                          Artifact Room: <strong>{String(p.artifactRoomName)}</strong> ({String(p.artifactName)})
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--emerald)', fontWeight: 700, marginBottom: 4 }}>
                          Culprit:{' '}
                          {((p.suspects as Array<{ id: string; name: string }>) || []).find((s) => s.id === p.culpritId)?.name}
                        </div>
                        <div className="font-mono" style={{ fontSize: 12, color: 'var(--plum)', fontWeight: 700, marginBottom: 6 }}>
                          Vault Code: {String(p.vaultFormula)} = {String(p.vaultAnswer)}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>
                          {((p.objects as unknown[]) || []).length} manor objects • {((p.clues as string[]) || []).length} math & logic clues.
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Controls */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => handleReroll(yr, selectedPuzzleType)}
                    >
                      <Dices size={14} /> Next Unused (Lock)
                    </button>
                    {['equationle', 'target24', 'murdoku'].includes(selectedPuzzleType) && (
                      <button
                        type="button"
                        className="btn btn-ink btn-sm"
                        onClick={() => openCustomOverride(yr, selectedPuzzleType)}
                      >
                        <Edit3 size={14} /> Custom
                      </button>
                    )}
                    {Boolean(p?.isCustom) && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => resetOverride(yr, selectedPuzzleType)}
                        title="Revert to Auto Daily Generator"
                      >
                        <RotateCcw size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== TAB 3: STUDENTS & CREATIVE SUBMISSIONS ==================== */}
      {tab === 'students' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="paper-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                {(['ALL', 7, 8, 9] as const).map((yr) => (
                  <button
                    key={String(yr)}
                    type="button"
                    className={`btn btn-sm ${yearFilter === yr ? 'btn-ink' : 'btn-outline'}`}
                    onClick={() => setYearFilter(yr)}
                  >
                    {yr === 'ALL'
                      ? `All Years (${data.students.length})`
                      : `Year ${yr} (${data.students.filter((s) => s.yearLevel === yr).length})`}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="input"
                  style={{ width: 220, padding: '6px 10px', fontSize: 13 }}
                  placeholder="Search Your Name (HP7RF) or Nickname..."
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                />
                <button type="button" className="btn btn-outline btn-sm" onClick={exportCsv}>
                  <Download size={14} /> Export CSV
                </button>
              </div>
            </div>

            <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 10 }}>
              <Lock size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              <strong>Teacher-only view:</strong> Students only see nicknames on leaderboards; <strong>Your Name (Initials + Class)</strong> is strictly private here. Deleting a student removes their entire saved profile and all submissions.
            </div>

            {selectedStudentIds.size > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 14px',
                  borderRadius: 10,
                  marginBottom: 12,
                  background: 'var(--tint-crimson-bg)',
                  border: '1px solid var(--tint-crimson-border)',
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--tint-crimson-fg)' }}>
                  {selectedStudentIds.size} student{selectedStudentIds.size === 1 ? '' : 's'} selected
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setSelectedStudentIds(new Set())}
                  >
                    Clear Selection
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={bulkDeleting}
                    style={{
                      background: 'var(--btn-crimson-bg)',
                      color: '#fff',
                      border: '1px solid var(--btn-crimson-bg)',
                    }}
                    onClick={handleBulkDelete}
                  >
                    <Trash2 size={14} />{' '}
                    {bulkDeleting ? 'Deleting...' : `Delete Selected (${selectedStudentIds.size})`}
                  </button>
                </div>
              </div>
            )}

            <div style={{ overflowX: 'auto' }}>
              <table className="ed-table">
                <thead>
                  <tr>
                    <th style={{ width: 38, textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        aria-label="Select all visible students"
                        checked={allVisibleSelected}
                        ref={(el) => {
                          if (el) el.indeterminate = someVisibleSelected && !allVisibleSelected;
                        }}
                        onChange={toggleSelectAllVisible}
                        disabled={visibleStudents.length === 0}
                        style={{ width: 16, height: 16, cursor: 'pointer', accentColor: 'var(--crimson)' }}
                      />
                    </th>
                    <th>Your Name (Private)</th>
                    <th>Nickname (Public)</th>
                    <th>Year</th>
                    <th>Total Score</th>
                    <th>Solved</th>
                    <th>Streak</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleStudents.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', color: 'var(--ink-muted)', padding: 24 }}>
                        No students match this filter.
                      </td>
                    </tr>
                  ) : (
                    visibleStudents.map((s) => {
                      const isSelected = selectedStudentIds.has(s.id);
                      return (
                      <tr
                        key={s.id}
                        style={isSelected ? { background: 'var(--tint-crimson-bg)' } : undefined}
                      >
                        <td style={{ textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            aria-label={`Select ${s.realName ? `${s.realName} (${s.name})` : s.name}`}
                            checked={isSelected}
                            onChange={() => toggleSelectStudent(s.id)}
                            style={{ width: 16, height: 16, cursor: 'pointer', accentColor: 'var(--crimson)' }}
                          />
                        </td>
                        <td>
                          {s.realName ? (
                            <span className="tag tag-teal font-mono" style={{ fontSize: 12, letterSpacing: '0.06em' }}>
                              {s.realName}
                            </span>
                          ) : (
                            <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>— (Legacy)</span>
                          )}
                        </td>
                        <td>
                          {renamingId === s.id ? (
                            <input
                              className="input"
                              style={{ width: 150, padding: '5px 8px' }}
                              value={renameText}
                              onChange={(e) => setRenameText(e.target.value)}
                            />
                          ) : (
                            <strong>{s.name}</strong>
                          )}
                        </td>
                        <td>
                          <span className="tag">Year {s.yearLevel}</span>
                        </td>
                        <td className="font-mono" style={{ fontWeight: 700 }}>{s.totalScore.toLocaleString()}</td>
                        <td className="font-mono">{s.solvedCount}</td>
                        <td className="font-mono">{s.streak}d</td>
                        <td>
                          {renamingId === s.id ? (
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                type="button"
                                className="btn btn-emerald btn-sm"
                                onClick={async () => {
                                  await api.updateStudent(pin, s.id, { name: renameText });
                                  setRenamingId(null);
                                  notify('Nickname updated.');
                                  await loadOverview();
                                }}
                              >
                                Save
                              </button>
                              <button type="button" className="btn btn-outline btn-sm" onClick={() => setRenamingId(null)}>
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => {
                                  setRenamingId(s.id);
                                  setRenameText(s.name);
                                }}
                              >
                                Rename
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                style={{ color: 'var(--tint-crimson-fg)', borderColor: 'var(--tint-crimson-border)' }}
                                title="Delete student save & all submissions"
                                onClick={async () => {
                                  const label = s.realName ? `${s.realName} (${s.name})` : s.name;
                                  if (!window.confirm(`Permanently delete all saved progress, scores, and submissions for ${label}?`)) return;
                                  await api.deleteStudent(pin, s.id);
                                  setSelectedStudentIds((prev) => {
                                    const next = new Set(prev);
                                    next.delete(s.id);
                                    return next;
                                  });
                                  notify(`Deleted saved account for ${label}.`);
                                  await loadOverview();
                                }}
                              >
                                <Trash2 size={14} /> Delete Save
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Creative Answers & Recent Submissions Log */}
          <div className="paper-card" style={{ padding: 20 }}>
            <h3 className="font-serif" style={{ margin: '0 0 12px', fontSize: 20 }}>
              Recent Submissions & Creative Student Answers
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.recentSubmissions.slice(0, 20).map((sub) => {
                const krillionAns = (sub.details?.answers as Array<{ answer: string; depth: number }>) || null;
                const t24Exprs = (sub.details?.expressions as string[]) || null;
                return (
                  <div
                    key={sub.id}
                    style={{
                      padding: '10px 14px',
                      borderRadius: 10,
                      background: 'var(--paper)',
                      border: '1px solid var(--border)',
                      fontSize: 13,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <div>
                        {sub.studentRealName && (
                          <span className="tag tag-teal font-mono" style={{ marginRight: 6 }}>
                            {sub.studentRealName}
                          </span>
                        )}
                        <strong>{sub.studentName}</strong> (Year {sub.yearLevel}) —{' '}
                        <strong>{data.puzzleMeta[sub.puzzleType]?.title}</strong> ({sub.date})
                      </div>
                      <div className="font-mono" style={{ fontWeight: 700 }}>
                        {sub.score} pts • ⏱ {formatTime(sub.timeSec)}
                      </div>
                    </div>
                    {krillionAns && (
                      <div style={{ marginTop: 6, fontSize: 12, color: 'var(--tint-teal-fg)' }}>
                        Krillion Answers:{' '}
                        {krillionAns.map((a, i) => (
                          <span key={i} className="tag tag-teal" style={{ marginRight: 5 }}>
                            {a.answer} ({a.depth}m)
                          </span>
                        ))}
                      </div>
                    )}
                    {t24Exprs && (
                      <div style={{ marginTop: 6, fontSize: 12, color: 'var(--tint-crimson-fg)' }}>
                        Expressions:{' '}
                        {t24Exprs.map((ex, i) => (
                          <span key={i} className="tag tag-crimson font-mono" style={{ marginRight: 5 }}>
                            {ex}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Custom Puzzle Override Modal */}
      {editTarget && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 200,
            background: 'rgba(22, 29, 43, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
          }}
        >
          <div className="paper-card anim-pop" style={{ maxWidth: 480, width: '100%', padding: 24 }}>
            <h3 className="font-serif" style={{ margin: '0 0 14px', fontSize: 22 }}>
              Custom {data.puzzleMeta[editTarget.puzzleType].title} — Year {editTarget.year} ({selectedDate})
            </h3>
            <form onSubmit={saveCustomOverride}>
              {editTarget.puzzleType === 'equationle' && (
                <>
                  <div style={{ marginBottom: 12 }}>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>
                      Valid Math Equation (e.g. 12*5-8=52)
                    </label>
                    <input className="input font-mono" required value={customEq} onChange={(e) => setCustomEq(e.target.value)} />
                  </div>
                  <div style={{ marginBottom: 16 }}>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>Optional Hint</label>
                    <input className="input" value={customEqHint} onChange={(e) => setCustomEqHint(e.target.value)} />
                  </div>
                </>
              )}

              {editTarget.puzzleType === 'target24' && (
                <>
                  <div style={{ marginBottom: 12 }}>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>
                      Round 1 Cards (4 comma-separated integers)
                    </label>
                    <input className="input font-mono" required value={customT24Cards} onChange={(e) => setCustomT24Cards(e.target.value)} />
                  </div>
                  <div style={{ marginBottom: 16 }}>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>Target Number</label>
                    <input className="input font-mono" required value={customT24Target} onChange={(e) => setCustomT24Target(e.target.value)} />
                  </div>
                </>
              )}

              {editTarget.puzzleType === 'murdoku' && (
                <>
                  <div style={{ marginBottom: 12 }}>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>Case Title</label>
                    <input className="input" required value={customCaseTitle} onChange={(e) => setCustomCaseTitle(e.target.value)} />
                  </div>
                  <div style={{ marginBottom: 16 }}>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>Cozy Story Blurb</label>
                    <textarea className="textarea" rows={3} required value={customCaseStory} onChange={(e) => setCustomCaseStory(e.target.value)} />
                  </div>
                </>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn-outline" onClick={() => setEditTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-ink">
                  <Save size={15} /> Save Custom Puzzle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
