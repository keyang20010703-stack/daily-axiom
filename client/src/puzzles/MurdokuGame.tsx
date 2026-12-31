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
  MapPin,
} from 'lucide-react';
import { api, formatTime } from '../api';
import type { MurdokuPuzzle, Student, SubmitResponse } from '../types';
import { CompletionModal } from '../components/CompletionModal';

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
  const [checkedClues, setCheckedClues] = useState<Set<number>>(new Set());
  const [accusedCulpritId, setAccusedCulpritId] = useState('');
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

  useEffect(() => {
    if (!puzzle || finished) return;
    const t = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [puzzle, finished]);

  if (!puzzle) {
    return <div className="container" style={{ textAlign: 'center', padding: 60 }}>Opening Mystery Case File...</div>;
  }

  const n = puzzle.size;
  const colLetters = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));

  const suspectAt = (r: number, c: number) => {
    const entry = Object.entries(placements).find(([, pos]) => pos.row === r && pos.col === c);
    if (!entry) return null;
    return puzzle.suspects.find((s) => s.id === entry[0]) || null;
  };

  const handleCellClick = (r: number, c: number) => {
    if (finished) return;
    setFeedback('');
    setWrongSuspectIds(new Set());
    const key = `${r},${c}`;

    if (selectedTool === 'X') {
      // Remove any suspect on this cell or toggle X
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

    // Placing selected suspect token
    const currentOnCell = suspectAt(r, c);
    if (currentOnCell && currentOnCell.id === selectedTool) {
      // Clicking same suspect removes them
      setPlacements((prev) => {
        const copy = { ...prev };
        delete copy[selectedTool];
        return copy;
      });
      return;
    }

    setPlacements((prev) => {
      const next = { ...prev };
      // If another suspect was here, remove them from this cell
      if (currentOnCell) delete next[currentOnCell.id];
      next[selectedTool] = { row: r, col: c };
      return next;
    });
    setEliminated((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });

    // Auto-select next unplaced suspect for smooth detective flow!
    const nextUnplaced = puzzle.suspects.find((s) => s.id !== selectedTool && !placements[s.id]);
    if (nextUnplaced) setSelectedTool(nextUnplaced.id);
  };

  const handleRightClick = (e: React.MouseEvent, r: number, c: number) => {
    e.preventDefault();
    if (finished) return;
    const key = `${r},${c}`;
    setEliminated((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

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
    if (!accusedCulpritId) {
      setFeedback('Select who you believe is the Culprit below the grid!');
      return;
    }

    setAttempts((a) => a + 1);
    const res = await api.verifyMurdoku({
      date,
      yearLevel: student.yearLevel,
      placements: placedList,
      accusedCulpritId,
    });

    if (res.solved) {
      const base = n === 4 ? 950 : n === 5 ? 1150 : 1400;
      const speedBonus = Math.max(0, 320 - Math.floor(elapsedSec * 0.65));
      const finalScore = Math.max(500, base + speedBonus - attempts * 60);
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
          details: { caseTitle: puzzle.caseTitle, culprit: res.culpritName },
        });
        setSubmitRes(sub);
        onCompleted(sub.student);
      } finally {
        setSubmitting(false);
      }
    } else {
      setWrongSuspectIds(new Set(res.wrongSuspectIds));
      setFeedback(
        `${res.correctPlacements}/${res.totalSuspects} guest positions are exact${
          res.culpritRight ? ', and you named the right Culprit!' : ', and double-check who is alone in the ' + puzzle.artifactRoomName + '!'
        }`
      );
    }
  };

  const shareText = `THE DAILY AXIOM • Murdoku Mystery (${date})\nCase: "${puzzle.caseTitle}" (Year ${student.yearLevel})\nSolved in ⏱ ${formatTime(elapsedSec)} • Score: ${finished?.score ?? 0} 🔍🗝️`;

  const cellPx = n === 4 ? 86 : n === 5 ? 74 : 64;

  return (
    <div className="container" style={{ maxWidth: 1060 }}>
      {/* Header */}
      <div
        className="paper-card"
        style={{
          padding: '16px 20px',
          marginBottom: 18,
          borderTop: '4px solid #C47A1C',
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
              <span className="font-serif" style={{ fontSize: 22, fontWeight: 800 }}>
                Case File: {puzzle.caseTitle}
              </span>
              <span className="tag tag-amber">Year {student.yearLevel} • {n}×{n} Floor Plan</span>
            </div>
            <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginTop: 2 }}>{puzzle.caseStory}</div>
          </div>
        </div>
        <span className="tag font-mono" style={{ fontSize: 13 }}>
          <Clock size={13} /> {formatTime(elapsedSec)}
        </span>
      </div>

      {/* Main Two-Column Detective Desk */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.25fr) minmax(300px, 1fr)', gap: 18, alignItems: 'start' }}>
        {/* Left: Floor Plan + Suspect Palette */}
        <div className="paper-card" style={{ padding: 20 }}>
          {/* Suspect Token Palette */}
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink-muted)', marginBottom: 8, letterSpacing: '0.05em' }}>
              SELECT A GUEST TO PLACE (OR CLICK × TO ELIMINATE • RIGHT-CLICK ANY TILE FOR ×)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              {puzzle.suspects.map((s) => {
                const placed = Boolean(placements[s.id]);
                const active = selectedTool === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedTool(s.id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '7px 11px',
                      borderRadius: 10,
                      cursor: 'pointer',
                      fontSize: 13,
                      fontWeight: 700,
                      background: active ? s.color : placed ? 'var(--paper)' : '#ffffff',
                      color: active ? '#ffffff' : 'var(--ink)',
                      border: `2px solid ${active ? s.color : placed ? '#1E7F5C' : 'var(--border)'}`,
                    }}
                  >
                    <span
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: '50%',
                        background: active ? 'rgba(255,255,255,0.25)' : s.color,
                        color: '#ffffff',
                        fontSize: 10,
                        fontWeight: 800,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {s.short}
                    </span>
                    <span>{s.name}</span>
                    {placed && <CheckCircle2 size={13} color={active ? '#fff' : '#1E7F5C'} />}
                  </button>
                );
              })}

              <button
                type="button"
                className={`btn btn-sm ${selectedTool === 'X' ? 'btn-ink' : 'btn-outline'}`}
                onClick={() => setSelectedTool('X')}
              >
                <X size={15} /> Eliminate (×)
              </button>
            </div>
          </div>

          {/* Floor Plan Grid with Coordinate Headers */}
          <div style={{ overflowX: 'auto', textAlign: 'center', padding: '6px 0' }}>
            <div style={{ display: 'inline-block' }}>
              {/* Column letters A B C... */}
              <div style={{ display: 'grid', gridTemplateColumns: `28px repeat(${n}, ${cellPx}px)`, marginBottom: 4 }}>
                <div />
                {colLetters.map((L, idx) => (
                  <div key={L} className="font-mono" style={{ fontSize: 12, fontWeight: 800, color: 'var(--ink-soft)' }}>
                    {L} ({idx + 1})
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex' }}>
                {/* Row numbers 1..N */}
                <div style={{ display: 'grid', gridTemplateRows: `repeat(${n}, ${cellPx}px)`, width: 28 }}>
                  {Array.from({ length: n }, (_, i) => (
                    <div
                      key={i}
                      className="font-mono"
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, color: 'var(--ink-soft)' }}
                    >
                      {i + 1}
                    </div>
                  ))}
                </div>

                {/* Floor Plan Cells */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(${n}, ${cellPx}px)`,
                    border: '3px solid var(--ink)',
                    borderRadius: 6,
                    overflow: 'hidden',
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
                      const isElim = eliminated.has(`${r},${c}`);
                      const landmark = puzzle.landmarks.find((lm) => lm.row === r && lm.col === c);
                      const isWrongGuest = guest && wrongSuspectIds.has(guest.id);

                      // Check if this is the top-left cell of this room to show Room Name
                      let isRoomTitleCell = true;
                      for (let rr = 0; rr <= r; rr++) {
                        for (let cc = 0; cc < n; cc++) {
                          if (rr === r && cc >= c) break;
                          if (puzzle.roomGrid[rr][cc] === rid) isRoomTitleCell = false;
                        }
                      }

                      return (
                        <button
                          key={`${r}-${c}`}
                          type="button"
                          onClick={() => handleCellClick(r, c)}
                          onContextMenu={(e) => handleRightClick(e, r, c)}
                          style={{
                            width: cellPx,
                            height: cellPx,
                            position: 'relative',
                            padding: 2,
                            cursor: 'pointer',
                            background: isWrongGuest ? '#fae9eb' : room.bg,
                            borderTop: topWall ? '2.5px solid var(--ink)' : '1px dashed rgba(22,29,43,0.18)',
                            borderLeft: leftWall ? '2.5px solid var(--ink)' : '1px dashed rgba(22,29,43,0.18)',
                            borderRight: rightWall ? '2.5px solid var(--ink)' : '1px dashed rgba(22,29,43,0.18)',
                            borderBottom: bottomWall ? '2.5px solid var(--ink)' : '1px dashed rgba(22,29,43,0.18)',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {isRoomTitleCell && (
                            <span
                              style={{
                                position: 'absolute',
                                top: 2,
                                left: 4,
                                fontSize: 9,
                                fontWeight: 800,
                                textTransform: 'uppercase',
                                color: rid === 0 ? '#9e262e' : 'rgba(22,29,43,0.62)',
                                letterSpacing: '0.03em',
                                pointerEvents: 'none',
                              }}
                            >
                              {room.name}
                            </span>
                          )}

                          {landmark && !guest && (
                            <span
                              style={{
                                position: 'absolute',
                                bottom: 2,
                                right: 3,
                                fontSize: 9,
                                fontWeight: 700,
                                color: landmark.isArtifact ? '#b8323b' : 'var(--ink-muted)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 2,
                                pointerEvents: 'none',
                              }}
                            >
                              {landmark.isArtifact ? <KeyRound size={10} /> : <MapPin size={9} />}
                              {landmark.name.split(' ').slice(-1)[0]}
                            </span>
                          )}

                          {guest ? (
                            <div
                              className="anim-pop"
                              style={{
                                width: cellPx * 0.56,
                                height: cellPx * 0.56,
                                borderRadius: '50%',
                                background: guest.color,
                                color: '#fff',
                                fontWeight: 800,
                                fontSize: 13,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
                                border: isWrongGuest ? '2.5px solid #ff2e5b' : '2px solid #fff',
                              }}
                              title={guest.name}
                            >
                              {guest.short}
                            </div>
                          ) : isElim ? (
                            <X size={20} color="rgba(22,29,43,0.32)" strokeWidth={2.5} />
                          ) : null}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Room Legend & Accusation Footer */}
          <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 230 }}>
                <Search size={17} color="#C47A1C" />
                <select
                  className="select"
                  value={accusedCulpritId}
                  onChange={(e) => setAccusedCulpritId(e.target.value)}
                >
                  <option value="">Who was alone in the {puzzle.artifactRoomName}?</option>
                  {puzzle.suspects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.role})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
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
                  <RotateCcw size={14} /> Clear
                </button>
                <button type="button" className="btn btn-ochre" onClick={handleVerifyCase}>
                  <Sparkles size={15} /> Submit Case File
                </button>
              </div>
            </div>

            {feedback && (
              <div style={{ marginTop: 10, fontSize: 13, fontWeight: 700, color: '#9e262e' }}>
                {feedback}
              </div>
            )}
          </div>
        </div>

        {/* Right: Detective Clues Notebook */}
        <div className="paper-card" style={{ padding: 20, background: '#fffdf8' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 className="font-serif" style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>
              Detective Clues
            </h3>
            <span className="tag tag-amber">Tap clue to check off</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {puzzle.clues.map((clue, idx) => {
              const checked = checkedClues.has(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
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
                    background: checked ? 'var(--paper-alt)' : '#ffffff',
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
                  <span className="font-mono" style={{ fontSize: 11, fontWeight: 800, color: '#C47A1C', marginTop: 2 }}>
                    {idx + 1}.
                  </span>
                  <span>{clue}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {finished && (
        <CompletionModal
          title="Case Closed!"
          subtitle={`Brilliant deduction! ${finished.culpritName} was alone with the ${puzzle.artifactName} in the ${puzzle.artifactRoomName}!`}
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
  );
};
