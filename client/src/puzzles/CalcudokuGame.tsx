import React, { useEffect, useState } from 'react';
import { ArrowLeft, Clock, Pencil, CheckCircle2, RotateCcw, Eraser } from 'lucide-react';
import { api, formatTime } from '../api';
import type { CalcudokuPuzzle, Student, SubmitResponse } from '../types';
import { CompletionModal } from '../components/CompletionModal';

interface Props {
  student: Student;
  date: string;
  onBack: () => void;
  onCompleted: (student: Student) => void;
  onOpenLeaderboard: () => void;
}

export const CalcudokuGame: React.FC<Props> = ({
  student,
  date,
  onBack,
  onCompleted,
  onOpenLeaderboard,
}) => {
  const [puzzle, setPuzzle] = useState<CalcudokuPuzzle | null>(null);
  const [board, setBoard] = useState<number[][]>([]);
  const [notes, setNotes] = useState<Record<string, number[]>>({});
  const [selected, setSelected] = useState<[number, number] | null>([0, 0]);
  const [pencilMode, setPencilMode] = useState(false);
  const [wrongSet, setWrongSet] = useState<Set<string>>(new Set());
  const [feedback, setFeedback] = useState('');
  const [checksUsed, setChecksUsed] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [finished, setFinished] = useState<{ score: number } | null>(null);
  const [submitRes, setSubmitRes] = useState<SubmitResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.getPuzzle<CalcudokuPuzzle>('calcudoku', date, student.yearLevel).then((res) => {
      const p = res.puzzle;
      setPuzzle(p);
      const init = Array.from({ length: p.size }, () => new Array(p.size).fill(0));
      // Pre-fill single-cell given cages cleanly for instant momentum!
      p.cages.forEach((cg) => {
        if (cg.cells.length === 1 && cg.op === '') {
          const [r, c] = cg.cells[0];
          init[r][c] = cg.target;
        }
      });
      setBoard(init);
    });
  }, [date, student.yearLevel]);

  useEffect(() => {
    if (!puzzle || finished) return;
    const t = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [puzzle, finished]);

  const setCellValue = (val: number) => {
    if (!puzzle || !selected || finished) return;
    const [r, c] = selected;
    // Don't overwrite single-cell givens
    const singleGiven = puzzle.cages.find(
      (cg) => cg.cells.length === 1 && cg.op === '' && cg.cells[0][0] === r && cg.cells[0][1] === c
    );
    if (singleGiven) return;

    setFeedback('');
    setWrongSet((prev) => {
      const next = new Set(prev);
      next.delete(`${r},${c}`);
      return next;
    });

    if (pencilMode && val > 0) {
      const key = `${r},${c}`;
      setNotes((prev) => {
        const cur = prev[key] || [];
        const next = cur.includes(val) ? cur.filter((x) => x !== val) : [...cur, val].sort();
        return { ...prev, [key]: next };
      });
      return;
    }

    setBoard((prev) => prev.map((row, ri) => (ri === r ? row.map((v, ci) => (ci === c ? val : v)) : row)));
    if (val > 0) {
      setNotes((prev) => ({ ...prev, [`${r},${c}`]: [] }));
    }
  };

  useEffect(() => {
    if (!puzzle || finished) return;
    const onKey = (e: KeyboardEvent) => {
      if (!selected) return;
      const [r, c] = selected;
      if (e.key === 'ArrowUp') setSelected([Math.max(0, r - 1), c]);
      else if (e.key === 'ArrowDown') setSelected([Math.min(puzzle.size - 1, r + 1), c]);
      else if (e.key === 'ArrowLeft') setSelected([r, Math.max(0, c - 1)]);
      else if (e.key === 'ArrowRight') setSelected([r, Math.min(puzzle.size - 1, c + 1)]);
      else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') setCellValue(0);
      else if (/^[1-9]$/.test(e.key) && Number(e.key) <= puzzle.size) setCellValue(Number(e.key));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!puzzle || board.length === 0) {
    return <div className="container" style={{ textAlign: 'center', padding: 60 }}>Loading Calcudoku Grid...</div>;
  }

  const n = puzzle.size;
  const cellToCage: number[][] = Array.from({ length: n }, () => new Array(n).fill(-1));
  const labelCell: Record<string, string> = {};
  const singleGivens = new Set<string>();

  puzzle.cages.forEach((cg) => {
    // Top-leftmost cell in cage gets the label (e.g. "12×")
    const sorted = [...cg.cells].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    labelCell[`${sorted[0][0]},${sorted[0][1]}`] = cg.label;
    if (cg.cells.length === 1 && cg.op === '') {
      singleGivens.add(`${cg.cells[0][0]},${cg.cells[0][1]}`);
    }
    cg.cells.forEach(([r, c]) => {
      cellToCage[r][c] = cg.id;
    });
  });

  // Live row/col duplicate detection
  const dupSet = new Set<string>();
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const v = board[r][c];
      if (!v) continue;
      for (let k = 0; k < n; k++) {
        if (k !== c && board[r][k] === v) dupSet.add(`${r},${c}`);
        if (k !== r && board[k][c] === v) dupSet.add(`${r},${c}`);
      }
    }
  }

  const handleCheckBoard = async () => {
    setChecksUsed((x) => x + 1);
    const res = await api.checkCalcudoku({ date, yearLevel: student.yearLevel, board });
    if (res.solved) {
      const sizeBase = n === 4 ? 850 : n === 5 ? 1100 : 1350;
      const speedBonus = Math.max(0, 300 - Math.floor(elapsedSec * 0.7));
      const finalScore = Math.max(400, sizeBase + speedBonus - checksUsed * 40);
      setFinished({ score: finalScore });

      setSubmitting(true);
      try {
        const sub = await api.submitCompletion({
          studentId: student.id,
          date,
          puzzleType: 'calcudoku',
          score: finalScore,
          timeSec: Math.max(1, elapsedSec),
          attempts: checksUsed + 1,
          won: true,
          details: { size: `${n}x${n}` },
        });
        setSubmitRes(sub);
        onCompleted(sub.student);
      } finally {
        setSubmitting(false);
      }
    } else {
      const s = new Set(res.wrongCells.map(([r, c]) => `${r},${c}`));
      setWrongSet(s);
      setFeedback(
        res.wrongCells.length > 0
          ? `${res.wrongCells.length} filled cell${res.wrongCells.length === 1 ? '' : 's'} don't match yet (highlighted in crimson).`
          : 'Looking solid so far! Keep filling the remaining empty cells.'
      );
    }
  };

  const shareText = `THE DAILY AXIOM • Calcudoku ${n}×${n} (${date})\nYear ${student.yearLevel} • Solved in ⏱ ${formatTime(elapsedSec)} • Score: ${finished?.score ?? 0}\n🟪🟪🟪🟪`;

  const cellPx = n === 4 ? 82 : n === 5 ? 70 : 62;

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
          borderTop: '4px solid #6D4C9E',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={onBack}>
            <ArrowLeft size={15} /> Daily Hub
          </button>
          <div>
            <div className="font-serif" style={{ fontSize: 20, fontWeight: 800 }}>
              Calcudoku {n}×{n} <span className="tag">Year {student.yearLevel}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>
              Place 1–{n} once per row & column so every bold cage matches its math target.
            </div>
          </div>
        </div>
        <span className="tag font-mono" style={{ fontSize: 13 }}>
          <Clock size={13} /> {formatTime(elapsedSec)}
        </span>
      </div>

      {/* Grid Board */}
      <div className="paper-card" style={{ padding: '24px 18px', textAlign: 'center', marginBottom: 16 }}>
        <div
          style={{
            display: 'inline-grid',
            gridTemplateColumns: `repeat(${n}, ${cellPx}px)`,
            border: '3px solid var(--ink)',
            borderRadius: 6,
            overflow: 'hidden',
            background: '#ffffff',
          }}
        >
          {board.map((row, r) =>
            row.map((val, c) => {
              const cid = cellToCage[r][c];
              const topWall = r === 0 || cellToCage[r - 1][c] !== cid;
              const leftWall = c === 0 || cellToCage[r][c - 1] !== cid;
              const rightWall = c === n - 1 || cellToCage[r][c + 1] !== cid;
              const bottomWall = r === n - 1 || cellToCage[r + 1][c] !== cid;

              const isSel = selected?.[0] === r && selected?.[1] === c;
              const isGiven = singleGivens.has(`${r},${c}`);
              const isWrong = wrongSet.has(`${r},${c}`) || dupSet.has(`${r},${c}`);
              const cellNotes = notes[`${r},${c}`] || [];

              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => setSelected([r, c])}
                  style={{
                    width: cellPx,
                    height: cellPx,
                    position: 'relative',
                    padding: 0,
                    cursor: 'pointer',
                    background: isSel
                      ? '#efe8fa'
                      : isWrong
                        ? '#fae9eb'
                        : isGiven
                          ? '#f5f2eb'
                          : '#ffffff',
                    borderTop: topWall ? '2.5px solid var(--ink)' : '1px dashed #d6cfc2',
                    borderLeft: leftWall ? '2.5px solid var(--ink)' : '1px dashed #d6cfc2',
                    borderRight: rightWall ? '2.5px solid var(--ink)' : '1px dashed #d6cfc2',
                    borderBottom: bottomWall ? '2.5px solid var(--ink)' : '1px dashed #d6cfc2',
                    color: isWrong ? '#b8323b' : isGiven ? '#4c566a' : 'var(--ink)',
                  }}
                >
                  {labelCell[`${r},${c}`] && (
                    <span
                      className="font-mono"
                      style={{
                        position: 'absolute',
                        top: 3,
                        left: 5,
                        fontSize: 11,
                        fontWeight: 800,
                        color: '#6D4C9E',
                      }}
                    >
                      {labelCell[`${r},${c}`]}
                    </span>
                  )}

                  {val > 0 ? (
                    <span className="font-serif" style={{ fontSize: cellPx * 0.42, fontWeight: 800 }}>
                      {val}
                    </span>
                  ) : cellNotes.length > 0 ? (
                    <div
                      className="font-mono"
                      style={{
                        fontSize: 10,
                        color: 'var(--ink-muted)',
                        paddingTop: 14,
                        lineHeight: 1.2,
                      }}
                    >
                      {cellNotes.join(' ')}
                    </div>
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        {feedback && (
          <div style={{ marginTop: 14, fontSize: 13, fontWeight: 700, color: '#6D4C9E' }}>
            {feedback}
          </div>
        )}

        {/* Controls & Number Pad */}
        <div style={{ marginTop: 20, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
          {Array.from({ length: n }, (_, i) => i + 1).map((num) => (
            <button
              key={num}
              type="button"
              className="btn btn-outline font-serif"
              style={{ width: 48, height: 48, fontSize: 20, padding: 0 }}
              onClick={() => setCellValue(num)}
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-outline"
            style={{ height: 48 }}
            onClick={() => setCellValue(0)}
          >
            <Eraser size={16} /> Clear
          </button>
          <button
            type="button"
            className={`btn ${pencilMode ? 'btn-plum' : 'btn-outline'}`}
            style={{ height: 48 }}
            onClick={() => setPencilMode((p) => !p)}
          >
            <Pencil size={15} /> Notes {pencilMode ? 'ON' : 'OFF'}
          </button>
        </div>

        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'center', gap: 10 }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              setBoard((prev) =>
                prev.map((row, r) => row.map((v, c) => (singleGivens.has(`${r},${c}`) ? v : 0)))
              );
              setNotes({});
              setWrongSet(new Set());
              setFeedback('');
            }}
          >
            <RotateCcw size={14} /> Reset Grid
          </button>
          <button type="button" className="btn btn-plum" onClick={handleCheckBoard}>
            <CheckCircle2 size={16} /> Check Solution
          </button>
        </div>
      </div>

      {finished && (
        <CompletionModal
          title="Grid Solved!"
          subtitle={`Masterful logic! You completed today's ${n}×${n} Year ${student.yearLevel} Calcudoku!`}
          accentColor="#6D4C9E"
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
