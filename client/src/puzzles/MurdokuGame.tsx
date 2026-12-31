import {useProgress} from '../utils/useProgress';
import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Search,
  X,
  CheckCircle2,
  Sparkles,
  RotateCcw,
  KeyRound,
  Calculator,
  Compass,
} from 'lucide-react';
import { api, formatTime } from '../api';
import type { MurdokuPuzzle, Student, SubmitResponse } from '../types';
import { CompletionModal } from '../components/CompletionModal';
import { SuspectPortrait, ManorObjectArt, getRoomFloorStyle } from '../components/MurdokuArt';

interface Props {
  student: Student;
  date: string;
  onBack: () => void;
  onCompleted: (student: Student) => void;
  onOpenLeaderboard: () => void;
}

export const MurdokuGame: React.FC<Props> = ({
  student,
  date,
  onBack,
  onCompleted,
  onOpenLeaderboard,
}) => {
  const [puzzle, setPuzzle] = useState<MurdokuPuzzle | null>(null);
  const [selectedTool, setSelectedTool] = useState<string>('X'); // 'X' or suspectId
  const [placements, setPlacements] = useState<Record<string, { row: number; col: number }>>({});
  const [eliminated, setEliminated] = useState<Set<string>>(new Set());
  const [focusClue,setFocusClue]=useState('');
  const [checkedClues, setCheckedClues] = useState<Set<number>>(new Set());
  const [accusedCulpritId, setAccusedCulpritId] = useState('');
  const [vaultCode, setVaultCode] = useState('');
  const [wrongSuspectIds, setWrongSuspectIds] = useState<Set<string>>(new Set());
  const [feedback, setFeedback] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [finished, setFinished] = useState<{ score: number; culpritName: string } | null>(null);
  const [submitRes, setSubmitRes] = useState<SubmitResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.getPuzzle<MurdokuPuzzle>('murdoku', date, student.yearLevel).then((res) => {
      setPuzzle(res.puzzle);
      if (res.puzzle.suspects[0]) {
        setSelectedTool(res.puzzle.suspects[0].id);
      }
    });
  }, [date, student.yearLevel]);

  useProgress([student.id,student.yearLevel,date,'Murdoku'].join(':'),puzzle,Boolean(finished),{placements, eliminated:Array.from(eliminated), checkedClues:Array.from(checkedClues), accusedCulpritId, vaultCode, attempts, selectedTool},saved=>{
    setPlacements(saved.placements);
    setEliminated(new Set(saved.eliminated));
    setCheckedClues(new Set(saved.checkedClues));
    setAccusedCulpritId(saved.accusedCulpritId);
    setVaultCode(saved.vaultCode);
    setAttempts(saved.attempts);
    setSelectedTool(saved.selectedTool);
  },setElapsedSec);

  if (!puzzle) {
    return (
      <div className="container" style={{ textAlign: 'center', padding: 60 }}>
        Opening Cozy Mystery Case File...
      </div>
    );
  }

  const n = puzzle.size;
  const colLetters = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
  const objects = puzzle.objects || [];
  const clueItems =
    puzzle.clueItems || puzzle.clues.map((text, idx) => ({ tag: (idx < 2 ? 'RULE' : 'SPATIAL') as 'RULE' | 'SPATIAL', text }));

  const objectAt = (r: number, c: number) => objects.find((o) => o.row === r && o.col === c) || null;

  const suspectAt = (r: number, c: number) => {
    const entry = Object.entries(placements).find(([, pos]) => pos.row === r && pos.col === c);
    if (!entry) return null;
    return puzzle.suspects.find((s) => s.id === entry[0]) || null;
  };

  const handleCellClick = (r: number, c: number) => {
    if (finished) return;
    const obj = objectAt(r, c);
    if (obj?.blocking) {
      setFeedback(`${obj.name} occupies ${colLetters[c]}${r + 1} — guests cannot stand here (only Chairs & Sofas can be sat on!).`);
      return;
    }

    setFeedback('');
    setWrongSuspectIds(new Set());
    const key = `${r},${c}`;

    if (selectedTool === 'X') {
      const existing = suspectAt(r, c);
      if (existing) {
        setPlacements((prev) => {
          const copy = { ...prev };
          delete copy[existing.id];
          return copy;
        });
      }
      setEliminated((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
      return;
    }

    const currentOnCell = suspectAt(r, c);
    if (currentOnCell && currentOnCell.id === selectedTool) {
      setPlacements((prev) => {
        const copy = { ...prev };
        delete copy[selectedTool];
        return copy;
      });
      return;
    }

    const updatedPlacements = { ...placements };
    if (currentOnCell) delete updatedPlacements[currentOnCell.id];
    updatedPlacements[selectedTool] = { row: r, col: c };
    setPlacements(updatedPlacements);

    setEliminated((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });

    // Auto-select next unplaced guest
    const nextUnplaced = puzzle.suspects.find((s) => !updatedPlacements[s.id]);
    if (nextUnplaced) setSelectedTool(nextUnplaced.id);
  };

  const handleRightClick = (e: React.MouseEvent, r: number, c: number) => {
    e.preventDefault();
    if (finished) return;
    if (objectAt(r, c)?.blocking) return;
    const key = `${r},${c}`;
    setEliminated((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // Detect live row/col conflicts among placed guests
  const conflictSuspectIds = new Set<string>();
  const placedEntries = Object.entries(placements);
  for (let i = 0; i < placedEntries.length; i++) {
    for (let j = i + 1; j < placedEntries.length; j++) {
      const [idA, posA] = placedEntries[i];
      const [idB, posB] = placedEntries[j];
      if (posA.row === posB.row || posA.col === posB.col) {
        conflictSuspectIds.add(idA);
        conflictSuspectIds.add(idB);
      }
    }
  }

  // Auto-hint accused suspect's placed coordinates so students can plug (c, r) into the Vault Formula easily!
  const accusedPos = accusedCulpritId ? placements[accusedCulpritId] : null;

  const handleVerifyCase = async () => {
    const placedList = Object.entries(placements).map(([suspectId, pos]) => ({
      suspectId,
      row: pos.row,
      col: pos.col,
    }));

    if (placedList.length < n) {
      setFeedback(`Place all ${n} guests on the floor plan first (${placedList.length}/${n} placed).`);
      return;
    }
    if (conflictSuspectIds.size > 0) {
      setFeedback('Two guests share the same row or column — remember, 1 guest per row & 1 per column!');
      return;
    }
    if (!accusedCulpritId) {
      setFeedback(`Select who was alone in the ${puzzle.artifactRoomName}!`);
      return;
    }
    if (!vaultCode.trim()) {
      setFeedback(`Calculate the Evidence Lock Code using ${puzzle.vaultFormula} to seal the case!`);
      return;
    }

    setAttempts((a) => a + 1);
    const res = await api.verifyMurdoku({
      date,
      yearLevel: student.yearLevel,
      placements: placedList,
      accusedCulpritId,
      vaultCode,
    });

    if (res.solved) {
      const base = n === 4 ? 1000 : n === 5 ? 1200 : 1450;
      const speedBonus = Math.max(0, 320 - Math.floor(elapsedSec * 0.6));
      const finalScore = Math.max(550, base + speedBonus - attempts * 60);
      setFinished({ score: finalScore, culpritName: res.culpritName || '' });

      setSubmitting(true);
      try {
        const sub = await api.submitCompletion({
          studentId: student.id,
          date,
          puzzleType: 'murdoku',
          score: finalScore,
          timeSec: Math.max(1, elapsedSec),
          attempts: attempts + 1,
          won: true,
          details: { caseTitle: puzzle.caseTitle, culprit: res.culpritName, vaultFormula: puzzle.vaultFormula },
        });
        setSubmitRes(sub);
        onCompleted(sub.student);
      } finally {
        setSubmitting(false);
      }
    } else {
      setWrongSuspectIds(new Set(res.wrongSuspectIds));
      const parts: string[] = [`${res.correctPlacements}/${res.totalSuspects} guest spots exact`];
      if (!res.culpritRight) parts.push(`double-check who is alone in the ${puzzle.artifactRoomName}`);
      if (!res.vaultRight) parts.push(`re-check the algebraic lock code (${puzzle.vaultFormula})`);
      setFeedback(parts.join(' • ') + '!');
    }
  };

  const shareText = `Maths Daily • Murdoku Mystery (${date})\nCase: "${puzzle.caseTitle}" (Year ${student.yearLevel})\nSolved in ⏱ ${formatTime(elapsedSec)} • Score: ${finished?.score ?? 0} 🔍🗝️`;

  const cellPx = n === 4 ? 104 : n === 5 ? 90 : 80;

  const shortTileLabel = (obj: { name: string; icon: string; isArtifact: boolean }) => {
    if (obj.isArtifact) {
      const words = obj.name.trim().split(/\s+/);
      return words[words.length - 1] || 'Artifact';
    }
    return obj.name;
  };

  const tagStyle = (tag: string): React.CSSProperties => {
    if (tag === 'MATH') return { background: 'var(--tint-plum-bg)', color: 'var(--tint-plum-fg)', borderColor: 'var(--tint-plum-border)' };
    if (tag === 'SEAT') return { background: 'var(--tint-emerald-bg)', color: 'var(--tint-emerald-fg)', borderColor: 'var(--tint-emerald-border)' };
    if (tag === 'ROOM') return { background: 'var(--tint-amber-bg)', color: 'var(--tint-amber-fg)', borderColor: 'var(--tint-amber-border)' };
    if (tag === 'SPATIAL') return { background: 'var(--tint-teal-bg)', color: 'var(--tint-teal-fg)', borderColor: 'var(--tint-teal-border)' };
    return { background: 'var(--tint-neutral-bg)', color: 'var(--tint-neutral-fg)', borderColor: 'var(--tint-neutral-border)' };
  };

  // Compute live furniture legend summary (Sittable vs Blocking) for today's floor plan!
  const furnitureSummary = (() => {
    const map = new Map<string, { icon: string; name: string; count: number; blocking: boolean; sittable: boolean }>();
    for (const o of objects) {
      if (o.isArtifact) continue;
      const existing = map.get(o.icon);
      if (existing) existing.count++;
      else map.set(o.icon, { icon: o.icon, name: o.name, count: 1, blocking: o.blocking, sittable: Boolean(o.sittable) });
    }
    const list = Array.from(map.values());
    return {
      seats: list.filter((x) => x.sittable || !x.blocking),
      blockers: list.filter((x) => x.blocking),
    };
  })();

  const isObjectSpotlighted = (obj: { name: string; icon: string; sittable?: boolean; blocking: boolean } | null, roomName: string, coords: string) => {
    if (!obj || !focusClue) return false;
    const lower = focusClue.toLowerCase();
    // Match multi-instance category clues (Chair/Chairs, Sofa/Sofas, Bookcase/Bookcases, Vase/Vases, Table/Tables, seated)
    const nameLower = obj.name.toLowerCase();
    if (
      (obj.sittable || obj.icon === 'chair' || obj.icon === 'sofa') &&
      (/\bseated\b/.test(lower) || /\bchair(s)?\b/.test(lower) && obj.icon === 'chair' || /\bsofa(s)?\b/.test(lower) && obj.icon === 'sofa')
    ) {
      if (/\bchair(s)?\b/.test(lower) && !/\bsofa(s)?\b/.test(lower) && !/\bseated\b/.test(lower)) {
        return obj.icon === 'chair';
      }
      if (/\bsofa(s)?\b/.test(lower) && !/\bchair(s)?\b/.test(lower) && !/\bseated\b/.test(lower)) {
        return obj.icon === 'sofa';
      }
      if (/\bseated\b/.test(lower) && /\bchair(s)?\b/.test(lower) && !/\bsofa(s)?\b/.test(lower)) {
        return obj.icon === 'chair';
      }
      if (/\bseated\b/.test(lower) && /\bsofa(s)?\b/.test(lower) && !/\bchair(s)?\b/.test(lower)) {
        return obj.icon === 'sofa';
      }
      return Boolean(obj.sittable || obj.icon === 'chair' || obj.icon === 'sofa');
    }
    if (['bookcase', 'vase', 'table'].includes(nameLower)) {
      const re = new RegExp(`\\b${nameLower}s?\\b`, 'i');
      if (re.test(focusClue)) return true;
    }
    // Legacy single-object fallback for archived puzzles
    return (
      focusClue.includes('the ' + obj.name) &&
      (!focusClue.includes(obj.name + ' in the ') || focusClue.includes(obj.name + ' in the ' + roomName)) &&
      (!/\([A-F]\d\)/.test(focusClue) || focusClue.includes('(' + coords + ')'))
    );
  };

  return (
    <div style={{ background: 'var(--murdoku-stage-bg)', minHeight: 'calc(100vh - 66px)' }}>
      <div className="container" style={{ maxWidth: 1120 }}>
        {/* Case Dossier Masthead */}
        <div
          className="paper-card"
          style={{
            padding: '16px 22px',
            marginBottom: 18,
            borderTop: '5px solid #C47A1C',
            background: 'var(--murdoku-card-bg)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={onBack}>
              <ArrowLeft size={15} /> Daily Hub
            </button>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="font-serif" style={{ fontSize: 23, fontWeight: 800 }}>
                  Case File: {puzzle.caseTitle}
                </span>
                <span className="tag tag-amber">Year {student.yearLevel} • {n}×{n} Manor</span>
                <span className="tag" style={{ background: 'var(--tint-plum-bg)', color: 'var(--tint-plum-fg)', borderColor: 'var(--tint-plum-border)' }}>
                  <Calculator size={11} /> Maths Logic
                </span>
              </div>
              <div style={{ fontSize: 13.5, color: 'var(--ink-soft)', marginTop: 3 }}>{puzzle.caseStory}</div>
            </div>
          </div>
          <span className="tag font-mono" style={{ fontSize: 14, padding: '6px 12px' }}>
            <Clock size={14} /> {formatTime(elapsedSec)}
          </span>
        </div>

        {/* Main Detective Desk: Left Manor Blueprint + Right Clues & Vault Lock */}
        <div className="case-layout" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(320px, 1fr)', gap: 18, alignItems: 'start' }}>
          {/* LEFT: Suspect Portrait Cards + Rich Victorian Floor Plan */}
          <div className="paper-card" style={{ padding: 20, background: 'var(--murdoku-board-card-bg)' }}>
            {/* Suspect Portrait Dossier Strip */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink-muted)', letterSpacing: '0.06em' }}>
                  1. PICK A GUEST PORTRAIT TO PLACE (OR × TO CROSS OUT)
                </span>
                <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  Right-click any open tile to mark ×
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(136px, 1fr))', gap: 8 }}>
                {puzzle.suspects.map((s) => {
                  const pos = placements[s.id];
                  const active = selectedTool === s.id;
                  const hasConflict = conflictSuspectIds.has(s.id) || wrongSuspectIds.has(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedTool(s.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '6px 9px',
                        borderRadius: 12,
                        cursor: 'pointer',
                        textAlign: 'left',
                        background: active ? `${s.color}24` : pos ? 'var(--murdoku-guest-placed-bg)' : 'var(--card)',
                        border: `2px solid ${
                          hasConflict ? 'var(--crimson)' : active ? s.color : pos ? 'var(--emerald)' : 'var(--border)'
                        }`,
                        boxShadow: active ? `0 3px 10px ${s.color}28` : 'none',
                        transition: 'all 0.14s ease',
                      }}
                    >
                      <SuspectPortrait suspectId={s.id} size={38} />
                      <div style={{ minWidth: 0, lineHeight: 1.2 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {s.name}
                        </div>
                        <div style={{ fontSize: 10.5, color: pos ? 'var(--emerald)' : 'var(--ink-muted)', fontWeight: 700 }}>
                          {pos ? `At ${colLetters[pos.col]}${pos.row + 1} ✓` : s.role}
                        </div>
                      </div>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setSelectedTool('X')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    padding: '8px 10px',
                    borderRadius: 12,
                    cursor: 'pointer',
                    fontWeight: 800,
                    fontSize: 13,
                    background: selectedTool === 'X' ? 'var(--btn-ink-bg)' : 'var(--paper-alt)',
                    color: selectedTool === 'X' ? 'var(--btn-ink-fg)' : 'var(--ink)',
                    border: `2px solid ${selectedTool === 'X' ? 'var(--btn-ink-bg)' : 'var(--border)'}`,
                  }}
                >
                  <X size={16} /> Mark ×
                </button>
              </div>
            </div>

            {/* Coordinate Key & Compass Strip */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '7px 12px',
                borderRadius: 9,
                background: 'var(--murdoku-strip-bg)',
                border: '1px solid var(--murdoku-strip-border)',
                marginBottom: 8,
                fontSize: 11.5,
                fontWeight: 700,
                color: 'var(--murdoku-strip-fg)',
                flexWrap: 'wrap',
                gap: 6,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Compass size={14} color="#C47A1C" /> N ↑ • S ↓ • W ← • E →
              </span>
              <span className="font-mono">
                Columns: {colLetters.map((L, i) => `${L}=${i + 1}`).join(', ')}
              </span>
            </div>

            {/* Clean Furniture Legend: Sittable Seats vs Blocking Decor */}
            {(furnitureSummary.seats.length > 0 || furnitureSummary.blockers.length > 0) && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '6px 10px',
                  borderRadius: 9,
                  background: 'var(--paper-alt)',
                  border: '1px solid var(--border)',
                  marginBottom: 12,
                  fontSize: 11,
                }}
              >
                {furnitureSummary.seats.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontWeight: 800,
                        color: 'var(--tint-emerald-fg)',
                        background: 'var(--tint-emerald-bg)',
                        border: '1px solid var(--tint-emerald-border)',
                        padding: '1px 7px',
                        borderRadius: 99,
                        fontSize: 10,
                      }}
                    >
                      CAN SIT
                    </span>
                    {furnitureSummary.seats.map((it) => (
                      <span key={it.icon} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontWeight: 700, color: 'var(--ink-soft)' }}>
                        <ManorObjectArt icon={it.icon} size={18} /> {it.name} ×{it.count}
                      </span>
                    ))}
                  </div>
                )}
                {furnitureSummary.blockers.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontWeight: 800,
                        color: 'var(--tint-neutral-fg)',
                        background: 'var(--tint-neutral-bg)',
                        border: '1px solid var(--tint-neutral-border)',
                        padding: '1px 7px',
                        borderRadius: 99,
                        fontSize: 10,
                      }}
                    >
                      BLOCKED
                    </span>
                    {furnitureSummary.blockers.map((it) => (
                      <span key={it.icon} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontWeight: 700, color: 'var(--ink-soft)' }}>
                        <ManorObjectArt icon={it.icon} size={18} /> {it.name} ×{it.count}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* RICH ILLUSTRATED VICTORIAN FLOOR PLAN */}
            <div style={{ overflowX: 'auto', textAlign: 'center', padding: '4px 0' }}>
              <div style={{ display: 'inline-block' }}>
                {/* Column Headers */}
                <div style={{ display: 'grid', gridTemplateColumns: `30px repeat(${n}, ${cellPx}px)`, marginBottom: 5 }}>
                  <div />
                  {colLetters.map((L, idx) => (
                    <div key={L} className="font-mono" style={{ fontSize: 12, fontWeight: 800, color: 'var(--murdoku-strip-fg)' }}>
                      {L} <span style={{ opacity: 0.65 }}>({idx + 1})</span>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex' }}>
                  {/* Row Headers */}
                  <div style={{ display: 'grid', gridTemplateRows: `repeat(${n}, ${cellPx}px)`, width: 30 }}>
                    {Array.from({ length: n }, (_, i) => (
                      <div
                        key={i}
                        className="font-mono"
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, color: 'var(--murdoku-strip-fg)' }}
                      >
                        {i + 1}
                      </div>
                    ))}
                  </div>

                  {/* Manor Floor Blueprint Grid */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: `repeat(${n}, ${cellPx}px)`,
                      border: '4px solid #2b231d',
                      borderRadius: 8,
                      overflow: 'hidden',
                      boxShadow: '0 8px 24px rgba(43, 35, 29, 0.16)',
                    }}
                  >
                    {Array.from({ length: n }).map((_, r) =>
                      Array.from({ length: n }).map((__, c) => {
                        const rid = puzzle.roomGrid[r][c];
                        const room = puzzle.rooms[rid];
                        const topWall = r === 0 || puzzle.roomGrid[r - 1][c] !== rid;
                        const leftWall = c === 0 || puzzle.roomGrid[r][c - 1] !== rid;
                        const rightWall = c === n - 1 || puzzle.roomGrid[r][c + 1] !== rid;
                        const bottomWall = r === n - 1 || puzzle.roomGrid[r + 1][c] !== rid;

                        const guest = suspectAt(r, c);
                        const obj = objectAt(r, c);
                        const coords = colLetters[c] + (r + 1);
                        const spotlight = isObjectSpotlighted(obj, room.name, coords);
                        const isElim = eliminated.has(`${r},${c}`);
                        const isWrongOrConflict =
                          guest && (wrongSuspectIds.has(guest.id) || conflictSuspectIds.has(guest.id));

                        // Top-left cell of each room displays the room nameplate
                        let isRoomTitleCell = true;
                        for (let rr = 0; rr <= r; rr++) {
                          for (let cc = 0; cc < n; cc++) {
                            if (rr === r && cc >= c) break;
                            if (puzzle.roomGrid[rr][cc] === rid) isRoomTitleCell = false;
                          }
                        }

                        const floorStyle = getRoomFloorStyle(room.floor, room.bg);

                        return (
                          <button
                            key={`${r}-${c}`}
                            type="button"
                            onClick={() => handleCellClick(r, c)}
                            onContextMenu={(e) => handleRightClick(e, r, c)}
                            title={
                              obj
                                ? obj.blocking
                                  ? `${obj.name} (${coords}) — blocked, cannot stand here`
                                  : obj.sittable || obj.icon === 'chair' || obj.icon === 'sofa'
                                    ? `${obj.name} (${coords}) — guests can sit here`
                                    : `${obj.name} (${coords}) — guests may stand here`
                                : `${room.name} (${coords})`
                            }
                            style={{
                              width: cellPx,
                              height: cellPx,
                              position: 'relative',
                              padding: 2,
                              cursor: obj?.blocking ? 'not-allowed' : 'pointer',
                              ...floorStyle,
                              outline: spotlight ? '4px solid #b85511' : undefined,
                              outlineOffset: -5,
                              backgroundColor: isWrongOrConflict ? '#fae2e4' : floorStyle.backgroundColor,
                              borderTop: topWall ? '3px solid #2b231d' : '1px dashed rgba(43,35,29,0.18)',
                              borderLeft: leftWall ? '3px solid #2b231d' : '1px dashed rgba(43,35,29,0.18)',
                              borderRight: rightWall ? '3px solid #2b231d' : '1px dashed rgba(43,35,29,0.18)',
                              borderBottom: bottomWall ? '3px solid #2b231d' : '1px dashed rgba(43,35,29,0.18)',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            {/* Room Nameplate */}
                            {isRoomTitleCell && (
                              <span
                                style={{
                                  position: 'absolute',
                                  top: 2,
                                  left: 3,
                                  padding: '1px 4px',
                                  borderRadius: 4,
                                  background: rid === 0 ? 'rgba(184, 50, 59, 0.14)' : 'rgba(255,255,255,0.72)',
                                  fontSize: n === 6 ? 7.5 : 8.5,
                                  fontWeight: 800,
                                  textTransform: 'uppercase',
                                  color: rid === 0 ? '#9e262e' : '#3e352c',
                                  letterSpacing: '0.02em',
                                  pointerEvents: 'none',
                                  zIndex: 2,
                                }}
                              >
                                {room.name}
                              </span>
                            )}

                            {/* Sittable Seating (Chairs & Sofas) or Walkable Rug renders beneath seated guests */}
                            {obj && !obj.blocking && (
                              <div
                                style={{
                                  position: 'absolute',
                                  inset: 0,
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  marginTop: isRoomTitleCell && !guest ? 10 : guest ? 6 : 0,
                                  pointerEvents: 'none',
                                  opacity: guest ? 0.86 : isElim ? 0.36 : 0.98,
                                  zIndex: 1,
                                }}
                              >
                                <ManorObjectArt
                                  icon={obj.icon}
                                  size={guest ? cellPx * 0.78 : cellPx * 0.54}
                                />
                                {!guest && (obj.sittable || obj.icon === 'chair' || obj.icon === 'sofa') && (
                                  <span
                                    style={{
                                      fontSize: 8.5,
                                      fontWeight: 800,
                                      color: '#136145',
                                      background: 'rgba(229, 245, 238, 0.94)',
                                      border: '1px solid rgba(30, 127, 92, 0.35)',
                                      padding: '0px 5px',
                                      borderRadius: 4,
                                      marginTop: -2,
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {shortTileLabel(obj)}
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Blocking Illustrated Manor Furniture */}
                            {obj && obj.blocking && (
                              <div
                                style={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  marginTop: isRoomTitleCell ? 10 : 0,
                                  pointerEvents: 'none',
                                }}
                              >
                                <ManorObjectArt icon={obj.icon} size={cellPx * 0.52} />
                                <span
                                  style={{
                                    fontSize: 9,
                                    fontWeight: 800,
                                    color: obj.isArtifact ? '#9e262e' : '#4a3f35',
                                    background: 'rgba(255,255,255,0.85)',
                                    padding: '0px 5px',
                                    borderRadius: 4,
                                    marginTop: -2,
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {shortTileLabel(obj)}
                                </span>
                              </div>
                            )}

                            {/* Placed Guest Illustrated Portrait! */}
                            {guest && (
                              <div
                                className="anim-pop"
                                style={{
                                  position: 'relative',
                                  zIndex: 3,
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  marginTop: isRoomTitleCell ? 8 : obj && !obj.blocking ? -4 : 0,
                                }}
                              >
                                <div
                                  style={{
                                    borderRadius: '50%',
                                    boxShadow: isWrongOrConflict
                                      ? '0 0 0 3px #b8323b'
                                      : '0 3px 8px rgba(0,0,0,0.22)',
                                    lineHeight: 0,
                                  }}
                                >
                                  <SuspectPortrait
                                    suspectId={guest.id}
                                    size={obj && !obj.blocking ? cellPx * 0.54 : cellPx * 0.62}
                                  />
                                </div>
                                <span
                                  style={{
                                    fontSize: 8.5,
                                    fontWeight: 800,
                                    background: guest.color,
                                    color: '#fff',
                                    padding: '0 5px',
                                    borderRadius: 99,
                                    marginTop: -4,
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {guest.name.split(' ').slice(-1)[0]}
                                </span>
                              </div>
                            )}

                            {/* Cross-Out Pencil Mark */}
                            {!guest && !obj?.blocking && isElim && (
                              <X size={24} color="rgba(43, 35, 29, 0.34)" strokeWidth={2.6} style={{ zIndex: 2 }} />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Controls: Clear Board */}
            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: 'var(--ink-muted)' }}>
              <span>
                Artifact Room: <strong style={{ color: 'var(--tint-crimson-fg)' }}>{puzzle.artifactRoomName}</strong> ({puzzle.artifactName})
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setPlacements({});
                  setEliminated(new Set());
                  setWrongSuspectIds(new Set());
                  setFeedback('');
                }}
              >
                <RotateCcw size={13} /> Clear Floor Plan
              </button>
            </div>
          </div>

          {/* RIGHT: Detective Math Clues Notebook + Algebraic Case Lock Finale */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Clues Notebook */}
            <div className="paper-card" style={{ padding: 20, background: 'var(--murdoku-card-bg)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h3 className="font-serif" style={{ margin: 0, fontSize: 21, fontWeight: 800 }}>
                  Case Clues
                </h3>
                <span className="tag tag-amber">Tap to check off</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {clueItems.map((clue, idx) => {
                  const checked = checkedClues.has(idx);
                  return (
                    <button
                      key={idx} onFocus={()=>setFocusClue(clue.text)} onMouseEnter={()=>setFocusClue(clue.text)} onMouseLeave={()=>setFocusClue('')} onBlur={()=>setFocusClue('')} aria-pressed={checked}
                      type="button"
                      onClick={() => {
                        setFocusClue(clue.text);
                        setCheckedClues((prev) => {
                          const next = new Set(prev);
                          if (next.has(idx)) next.delete(idx);
                          else next.add(idx);
                          return next;
                        });
                      }}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                        background: checked ? 'var(--paper-alt)' : 'var(--murdoku-clue-bg)',
                        color: checked ? 'var(--ink-muted)' : 'var(--ink)',
                        textDecoration: checked ? 'line-through' : 'none',
                        fontSize: 13.5,
                        lineHeight: 1.45,
                        cursor: 'pointer',
                        display: 'flex',
                        gap: 8,
                        alignItems: 'flex-start',
                      }}
                    >
                      <span
                        className="tag"
                        style={{
                          ...tagStyle(clue.tag),
                          fontSize: 9.5,
                          padding: '2px 7px',
                          flexShrink: 0,
                          marginTop: 2,
                        }}
                      >
                        {clue.tag}
                      </span>
                      <span>{clue.text}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Final Accusation + Algebraic Evidence Vault Lock! */}
            <div
              className="paper-card"
              style={{
                padding: 20,
                background: 'var(--murdoku-vault-bg)',
                borderColor: 'var(--murdoku-vault-border)',
                borderTop: '4px solid #C47A1C',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <KeyRound size={18} color="#C47A1C" />
                <h3 className="font-serif" style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>
                  Seal the Case File
                </h3>
              </div>

              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-soft)', marginBottom: 5 }}>
                  1. Who was alone in the {puzzle.artifactRoomName}?
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {accusedCulpritId ? (
                    <SuspectPortrait suspectId={accusedCulpritId} size={36} />
                  ) : (
                    <Search size={18} color="#C47A1C" />
                  )}
                  <select
                    className="select"
                    value={accusedCulpritId}
                    onChange={(e) => setAccusedCulpritId(e.target.value)}
                  >
                    <option value="">Select the Culprit...</option>
                    {puzzle.suspects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {puzzle.vaultFormula && (
                <div
                  style={{
                    marginBottom: 14,
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: 'var(--murdoku-vault-box-bg)',
                    border: '1px solid var(--murdoku-vault-box-border)',
                  }}
                >
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 800, color: 'var(--murdoku-formula-fg)', marginBottom: 4 }}>
                    2. Algebraic Evidence Lock Code
                  </label>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginBottom: 8 }}>
                    Substitute the Culprit's coordinates{' '}
                    <strong className="font-mono">
                      (Col c, Row r)
                      {accusedPos ? ` → currently c=${accusedPos.col + 1}, r=${accusedPos.row + 1}` : ''}
                    </strong>{' '}
                    into:
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span
                      className="font-mono"
                      style={{
                        padding: '8px 12px',
                        borderRadius: 8,
                        background: 'var(--murdoku-formula-bg)',
                        border: '1.5px solid var(--murdoku-formula-border)',
                        fontWeight: 800,
                        fontSize: 15,
                        color: 'var(--murdoku-formula-fg)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {puzzle.vaultFormula} =
                    </span>
                    <input
                      type="text"
                      className="input font-mono"
                      style={{ fontSize: 17, fontWeight: 700 }}
                      placeholder="Code..."
                      value={vaultCode}
                      onChange={(e) => {
                        setFeedback('');
                        setVaultCode(e.target.value);
                      }}
                    />
                  </div>
                </div>
              )}

              {feedback && (
                <div
                  className="anim-shake"
                  style={{
                    marginBottom: 12,
                    padding: '9px 12px',
                    borderRadius: 9,
                    background: 'var(--tint-crimson-bg)',
                    color: 'var(--tint-crimson-fg)',
                    fontSize: 12.5,
                    fontWeight: 700,
                  }}
                >
                  {feedback}
                </div>
              )}

              <button
                type="button"
                className="btn btn-ochre"
                style={{ width: '100%', padding: '12px 16px', fontSize: 15 }}
                onClick={handleVerifyCase}
              >
                <Sparkles size={16} /> Submit Case & Unlock Evidence
              </button>
            </div>
          </div>
        </div>

        {finished && (
          <CompletionModal
            title="Case Closed!"
            subtitle={`Brilliant mathematical deduction! ${finished.culpritName} was alone with the ${puzzle.artifactName} in the ${puzzle.artifactRoomName}, and you cracked the evidence lock (${puzzle.vaultFormula})!`}
            accentColor="#C47A1C"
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
    </div>
  );
};
