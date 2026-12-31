import {useProgress} from '../utils/useProgress';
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

  useProgress([student.id,student.yearLevel,date,'Calcudoku'].join(':'),puzzle,Boolean(finished),{board, notes, checksUsed, pencilMode, selected},saved=>{
    setBoard(saved.board);
    setNotes(saved.notes);
    setChecksUsed(saved.checksUsed);
    setPencilMode(saved.pencilMode);
    setSelected(saved.selected);
  },setElapsedSec);

  type GridState = {board:number[][];notes:Record<string,number[]>};
  const [past,setPast]=useState<GridState[]>([]);
  const [future,setFuture]=useState<GridState[]>([]);
  const remember=()=>{setPast(p=>[...p.slice(-59),{board,notes}]);setFuture([])};
  const travel=(undo:boolean)=>{
    const stack=undo?past:future; const item=stack[stack.length-1];
    if(!item||finished)return;
    (undo?setPast:setFuture)(stack.slice(0,-1));
    (undo?setFuture:setPast)(p=>[...p,{board,notes}]);
    setBoard(item.board);setNotes(item.notes);setWrongSet(new Set());setFeedback('');
  };
  const setCellValue = (val: number) => {
    if (!puzzle || !selected || finished) return;
    const [r, c] = selected;
    // Don't overwrite single-cell givens
    const singleGiven = puzzle.cages.find(
      (cg) => cg.cells.length === 1 && cg.op === '' && cg.cells[0][0] === r && cg.cells[0][1] === c
    );
    if (singleGiven) return;
    remember();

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
    {
      setNotes(prev => Object.fromEntries(Object.entries(prev).map(([key,numbers])=>{
        const [row,col]=key.split(',').map(Number);
        return [key,row===r && col===c ? [] : row===r || col===c ? numbers.filter(x=>x!==val) : numbers];
      })));
    }
  };

  useEffect(() => {
    if (!puzzle || finished) return;
    const onKey = (e: KeyboardEvent) => {
      if (!selected||e.ctrlKey||e.metaKey)return;
      if(e.key.startsWith('Arrow'))e.preventDefault();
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
  const cellWidth='min('+cellPx+'px, calc((100cqw - 8px) / '+n+'))';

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
              Place 1–{n} once per row & column so every bold cage matches its target.
            </div>
          </div>
        </div>
        <span className="tag font-mono" style={{ fontSize: 13 }}>
          <Clock size={13} /> {formatTime(elapsedSec)}
        </span>
      </div>

      {/* Grid Board */}
      <div className="paper-card calc-pad" style={{containerType:'inline-size',padding: '24px 18px', textAlign: 'center', marginBottom: 16 }}>
        <div
          style={{
            display: 'inline-grid',
            gridTemplateColumns: `repeat(${n}, ${cellWidth})`,
            border: '3px solid var(--border-strong)',
            borderRadius: 6,
            overflow: 'hidden',
            background: 'var(--calc-board-bg)',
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
                  aria-label={'Row '+(r+1)+', column '+(c+1)+(val?', '+val:'')+(isGiven?', given':'')+(isWrong?', check value':'')}
                  aria-pressed={isSel}
                  onClick={() => setSelected([r, c])}
                  style={{
                    width: cellWidth, height: cellWidth,

                    position: 'relative',
                    padding: 0,
                    cursor: 'pointer',
                    background: isSel
                      ? 'var(--calc-sel-bg)'
                      : isWrong
                        ? 'var(--calc-wrong-bg)'
                        : isGiven
                          ? 'var(--calc-given-bg)'
                          : selected && cellToCage[selected[0]][selected[1]]===cid ? 'var(--calc-cage-bg)' : selected && (selected[0]===r||selected[1]===c)?'var(--calc-line-bg)':'var(--calc-cell-bg)',
                    borderTop: topWall ? '2.5px solid var(--border-strong)' : '1px dashed var(--calc-inner-border)',
                    borderLeft: leftWall ? '2.5px solid var(--border-strong)' : '1px dashed var(--calc-inner-border)',
                    borderRight: rightWall ? '2.5px solid var(--border-strong)' : '1px dashed var(--calc-inner-border)',
                    borderBottom: bottomWall ? '2.5px solid var(--border-strong)' : '1px dashed var(--calc-inner-border)',
                    color: isWrong ? 'var(--crimson)' : isGiven ? 'var(--calc-given-fg)' : 'var(--calc-val-fg)',
                  }}
                >
                  {labelCell[`${r},${c}`] && (
                    <span
                      className="font-mono"
                      style={{
                        position: 'absolute',
                        top: 3,
                        left: 5,
                        fontSize: 'clamp(10px,3.6cqw,13px)',
                        fontWeight: 800,
                        color: 'var(--calc-label-fg)',
                      }}
                    >
                      {labelCell[`${r},${c}`]}
                    </span>
                  )}

                  {val > 0 ? (
                    <span className="font-serif" style={{ fontSize: 'min('+cellPx*0.42+'px, 6.5cqw)',display:'inline-block',paddingTop:7, fontWeight: 800 }}>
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
          <div style={{ marginTop: 14, fontSize: 13, fontWeight: 700, color: 'var(--plum)' }}>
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

        <div style={{ marginTop: 16, display: 'flex', flexWrap:'wrap', justifyContent: 'center', gap: 10 }}>
          <button className="btn btn-outline btn-sm" disabled={!past.length||!!finished} onClick={()=>travel(true)}>Undo</button>
          <button className="btn btn-outline btn-sm" disabled={!future.length||!!finished} onClick={()=>travel(false)}>Redo</button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              remember();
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
