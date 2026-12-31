import React, { useEffect, useState } from 'react';
import { api } from './api';
import type { BootstrapData, DailyOverview, PuzzleType, Student } from './types';
import { Navbar, type PageView } from './components/Navbar';
import { SignInView } from './components/SignInView';
import { DailyHub } from './components/DailyHub';
import { LeaderboardView } from './components/LeaderboardView';
import { TeacherStudio } from './components/TeacherStudio';
import { EquationleGame } from './puzzles/EquationleGame';
import { KrillionGame } from './puzzles/KrillionGame';
import { Target24Game } from './puzzles/Target24Game';
import { CalcudokuGame } from './puzzles/CalcudokuGame';
import { MurdokuGame } from './puzzles/MurdokuGame';

export const App: React.FC = () => {
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [student, setStudent] = useState<Student | null>(null);
  const [selectedDate, setSelectedDate] = useState('');
  const [daily, setDaily] = useState<DailyOverview | null>(null);
  const [view, setView] = useState<PageView>('daily');
  const [activePuzzle, setActivePuzzle] = useState<PuzzleType | null>(null);
  const [error, setError] = useState('');

  const loadBootstrap = async () => {
    try {
      const b = await api.bootstrap();
      setBootstrap(b);
      setSelectedDate((prev) => prev || b.todayDate);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to reach The Daily Axiom server.');
    }
  };

  useEffect(() => {
    loadBootstrap();
    const savedId = localStorage.getItem('daily_axiom_student_id');
    if (savedId) {
      api
        .getStudent(savedId)
        .then((res) => setStudent(res.student))
        .catch(() => localStorage.removeItem('daily_axiom_student_id'));
    }
  }, []);

  const loadDaily = async (dateStr: string, stu: Student) => {
    try {
      const ov = await api.getDaily(dateStr, stu.yearLevel, stu.id);
      setDaily(ov);
    } catch (e) {
      console.error('Failed to load daily hub', e);
    }
  };

  useEffect(() => {
    if (student && selectedDate) {
      loadDaily(selectedDate, student);
    }
  }, [student?.id, student?.yearLevel, selectedDate, bootstrap?.settings.enabledPuzzles.join(',')]);

  const handleSignedIn = (stu: Student) => {
    setStudent(stu);
    localStorage.setItem('daily_axiom_student_id', stu.id);
    setView('daily');
    if (selectedDate) loadDaily(selectedDate, stu);
  };

  const handleSwitchStudent = () => {
    localStorage.removeItem('daily_axiom_student_id');
    setStudent(null);
    setDaily(null);
    setActivePuzzle(null);
    setView('daily');
  };

  const handleNavigate = (next: 'daily' | 'leaderboard' | 'admin') => {
    setActivePuzzle(null);
    setView(next);
    if (next === 'daily' && student && selectedDate) {
      loadBootstrap();
      loadDaily(selectedDate, student);
    }
  };

  if (error) {
    return (
      <div className="container" style={{ textAlign: 'center', paddingTop: 90 }}>
        <div className="paper-card" style={{ maxWidth: 440, margin: '0 auto', padding: 28 }}>
          <h2 className="font-serif" style={{ marginTop: 0 }}>Connection Issue</h2>
          <p style={{ color: 'var(--ink-soft)', fontSize: 14 }}>{error}</p>
          <button type="button" className="btn btn-ink" onClick={loadBootstrap}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!bootstrap) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }} className="font-serif">
        Loading The Daily Axiom...
      </div>
    );
  }

  return (
    <div>
      <Navbar
        platformName={bootstrap.settings.platformName}
        subtitle={bootstrap.settings.schoolSubtitle}
        activeView={view}
        student={student}
        onNavigate={handleNavigate}
        onSwitchStudent={handleSwitchStudent}
      />

      {view === 'admin' && (
        <TeacherStudio
          todayDate={bootstrap.todayDate}
          onSettingsChanged={() => {
            loadBootstrap();
            if (student && selectedDate) loadDaily(selectedDate, student);
          }}
        />
      )}

      {view === 'leaderboard' && (
        <LeaderboardView
          student={student}
          todayDate={bootstrap.todayDate}
          puzzleMeta={bootstrap.puzzleMeta}
        />
      )}

      {view === 'daily' && (
        !student ? (
          <SignInView
            settings={bootstrap.settings}
            onSignedIn={handleSignedIn}
            onOpenAdmin={() => setView('admin')}
          />
        ) : daily ? (
          <DailyHub
            daily={daily}
            settings={bootstrap.settings}
            student={student}
            onChangeDate={(d) => setSelectedDate(d)}
            onOpenPuzzle={(pt) => {
              setActivePuzzle(pt);
              setView('puzzle');
            }}
            onOpenLeaderboard={() => setView('leaderboard')}
          />
        ) : (
          <div className="container" style={{ textAlign: 'center', padding: 60 }}>
            Loading Year {student.yearLevel} Edition...
          </div>
        )
      )}

      {view === 'puzzle' && student && activePuzzle && selectedDate && (
        <>
          {activePuzzle === 'equationle' && (
            <EquationleGame
              student={student}
              date={selectedDate}
              onBack={() => handleNavigate('daily')}
              onCompleted={(s) => setStudent(s)}
              onOpenLeaderboard={() => handleNavigate('leaderboard')}
            />
          )}
          {activePuzzle === 'krillion' && (
            <KrillionGame
              student={student}
              date={selectedDate}
              settings={bootstrap.settings}
              onBack={() => handleNavigate('daily')}
              onCompleted={(s) => setStudent(s)}
              onOpenLeaderboard={() => handleNavigate('leaderboard')}
            />
          )}
          {activePuzzle === 'target24' && (
            <Target24Game
              student={student}
              date={selectedDate}
              onBack={() => handleNavigate('daily')}
              onCompleted={(s) => setStudent(s)}
              onOpenLeaderboard={() => handleNavigate('leaderboard')}
            />
          )}
          {activePuzzle === 'calcudoku' && (
            <CalcudokuGame
              student={student}
              date={selectedDate}
              onBack={() => handleNavigate('daily')}
              onCompleted={(s) => setStudent(s)}
              onOpenLeaderboard={() => handleNavigate('leaderboard')}
            />
          )}
          {activePuzzle === 'murdoku' && (
            <MurdokuGame
              student={student}
              date={selectedDate}
              onBack={() => handleNavigate('daily')}
              onCompleted={(s) => setStudent(s)}
              onOpenLeaderboard={() => handleNavigate('leaderboard')}
            />
          )}
        </>
      )}
    </div>
  );
};

export default App;
