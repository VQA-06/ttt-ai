import { useCallback, useEffect, useState } from 'react';
import { Progress } from '@ark-ui/react/progress';
import { SegmentGroup } from '@ark-ui/react/segment-group';
import {
  ArrowCounterClockwise,
  Brain,
  Circle,
  GameController,
  Moon,
  Skull,
  Smiley,
  Sun,
  X,
} from '@phosphor-icons/react';
import { calculateNextDifficulty, checkWinner, emptyBoard, getAIMove } from './utils/aiLogic.js';

const MODES = [
  {
    value: 'easy',
    label: 'Santai',
    Icon: Smiley,
    smartChance: 0.25,
    note: '25% langkah optimal, sisanya acak.',
  },
  {
    value: 'normal',
    label: 'Normal',
    Icon: GameController,
    smartChance: 0.6,
    note: '60% langkah optimal, sisanya acak.',
  },
  {
    value: 'hard',
    label: 'Mustahil',
    Icon: Skull,
    smartChance: 1,
    note: '100% langkah optimal dari Q-Table.',
  },
  {
    value: 'adaptive',
    label: 'Adaptif',
    Icon: Brain,
    smartChance: null,
    note: 'Naik 15% saat kamu menang, turun 15% saat kamu kalah.',
  },
];

const AI_DELAY_MS = 300;
const ADAPTIVE_START = 0.5;
const DRAW_OUTCOME = { winner: null, line: null };

const SCORE_COLUMNS = [
  { key: 'player', label: 'Kamu', mark: 'X', tone: 'text-(--player-ink)' },
  { key: 'draw', label: 'Seri', mark: null, tone: 'text-(--text-muted)' },
  { key: 'ai', label: 'AI', mark: 'O', tone: 'text-(--ai-ink-text)' },
];

const getInitialTheme = () =>
  typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark'
    ? 'dark'
    : 'light';

export default function App() {
  const [theme, setTheme] = useState(getInitialTheme);
  const [qTable, setQTable] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [mode, setMode] = useState('normal');
  const [adaptiveLevel, setAdaptiveLevel] = useState(ADAPTIVE_START);
  const [board, setBoard] = useState(emptyBoard);
  const [turn, setTurn] = useState('X');
  const [lastMove, setLastMove] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const [score, setScore] = useState({ player: 0, draw: 0, ai: 0 });

  const activeMode = MODES.find((item) => item.value === mode) ?? MODES[1];
  const smartChance = mode === 'adaptive' ? adaptiveLevel : activeMode.smartChance;
  const effectiveSmartChance = loadFailed ? 0 : smartChance;
  const intelligencePercent = Math.round(effectiveSmartChance * 100);
  const roundOver = outcome !== null;
  const aiThinking = !isLoading && !roundOver && turn === 'O';
  const moveCount = board.filter((cell) => cell !== null).length;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event) => {
      try {
        if (localStorage.getItem('ttt-theme')) return;
      } catch {
        // Ignore storage errors in restricted contexts.
      }
      setTheme(event.matches ? 'dark' : 'light');
    };

    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    try {
      localStorage.setItem('ttt-theme', nextTheme);
    } catch {
      // Ignore storage errors in restricted contexts.
    }
  };

  useEffect(() => {
    let cancelled = false;

    fetch(`${import.meta.env.BASE_URL}ai_core.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((data) => {
        if (cancelled) return;
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
          setQTable(null);
          setLoadFailed(true);
          setIsLoading(false);
          return;
        }
        setQTable(data);
        setIsLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setQTable(null);
        setLoadFailed(true);
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const resetRound = useCallback(() => {
    setBoard(emptyBoard());
    setTurn('X');
    setLastMove(null);
    setOutcome(null);
  }, []);

  const finishRound = useCallback(
    (result, win) => {
      setOutcome(win);
      setScore((previous) => ({
        player: previous.player + (result === 'player' ? 1 : 0),
        draw: previous.draw + (result === 'draw' ? 1 : 0),
        ai: previous.ai + (result === 'ai' ? 1 : 0),
      }));
      if (mode === 'adaptive' && !loadFailed) {
        setAdaptiveLevel((level) => calculateNextDifficulty(level, result));
      }
    },
    [mode, loadFailed],
  );

  const playMove = useCallback(
    (index, player) => {
      if (index < 0 || outcome || board[index] !== null) return;

      const next = board.slice();
      next[index] = player;
      setBoard(next);
      setLastMove(index);

      const win = checkWinner(next);
      if (win) {
        finishRound(win.winner === 'X' ? 'player' : 'ai', win);
        return;
      }
      if (next.every((cell) => cell !== null)) {
        finishRound('draw', DRAW_OUTCOME);
        return;
      }
      setTurn(player === 'X' ? 'O' : 'X');
    },
    [board, outcome, finishRound],
  );

  useEffect(() => {
    if (!aiThinking) return undefined;

    const timer = setTimeout(() => {
      playMove(getAIMove(board, qTable, effectiveSmartChance), 'O');
    }, AI_DELAY_MS);

    return () => clearTimeout(timer);
  }, [aiThinking, board, playMove, qTable, effectiveSmartChance]);

  const handleModeChange = ({ value }) => {
    if (!value || value === mode) return;
    setMode(value);
    resetRound();
  };

  let status = 'Giliran kamu';
  let statusDotClass = 'bg-(--player-ink)';
  if (isLoading) {
    status = 'Menyiapkan tabel Q';
    statusDotClass = 'bg-(--text-muted)';
  } else if (outcome?.winner === 'X') {
    status = 'Kamu menang';
    statusDotClass = 'bg-(--player-ink)';
  } else if (outcome?.winner === 'O') {
    status = 'AI menang';
    statusDotClass = 'bg-(--ai-ink)';
  } else if (roundOver) {
    status = 'Permainan seri';
    statusDotClass = 'bg-(--text-muted)';
  } else if (aiThinking) {
    status = 'AI memilih langkah';
    statusDotClass = 'bg-(--ai-ink)';
  }

  const canReset = !isLoading && (moveCount > 0 || roundOver);

  return (
    <main className="min-h-dvh bg-(--bg) text-(--text-primary)">
      <div className="animate-stage-in mx-auto flex min-h-dvh w-full max-w-4xl flex-col justify-center px-4 py-6 sm:px-6 sm:py-10">
        <div>
          <header className="flex h-14 items-center justify-between gap-4 border-b border-(--border) pb-4">
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className="grid size-8 shrink-0 grid-cols-3 gap-0.5 rounded-lg border border-(--border) bg-(--surface) p-1.5"
              >
                <span className="rounded-[1px] bg-(--player-ink)" />
                <span className="rounded-[1px] bg-(--border-strong)" />
                <span className="rounded-[1px] bg-(--border-strong)" />
                <span className="rounded-[1px] bg-(--border-strong)" />
                <span className="rounded-[1px] bg-(--ai-ink)" />
                <span className="rounded-[1px] bg-(--border-strong)" />
                <span className="rounded-[1px] bg-(--border-strong)" />
                <span className="rounded-[1px] bg-(--border-strong)" />
                <span className="rounded-[1px] bg-(--player-ink)" />
              </span>
              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold tracking-[-0.02em] sm:text-lg">
                  Tic-Tac-Toe AI
                </h1>
                <p className="truncate text-xs text-(--text-muted)">
                  Q-Learning, 50.000 self-play
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Ubah ke mode terang' : 'Ubah ke mode gelap'}
              className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-(--border) bg-(--surface) text-(--text-secondary) transition-[background-color,color,transform] duration-150 hover:bg-(--surface-raised) hover:text-(--text-primary) active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--player-ink)"
            >
              {theme === 'dark' ? (
                <Sun weight="regular" size={16} aria-hidden="true" />
              ) : (
                <Moon weight="regular" size={16} aria-hidden="true" />
              )}
            </button>
          </header>

          <div className="mt-6 grid grid-cols-1 items-start gap-8 md:mt-8 md:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] md:gap-12">
            <section aria-label="Papan permainan">
              <div className="mb-3 flex items-center justify-between gap-3 px-0.5">
                <p
                  aria-live="polite"
                  className="flex items-center gap-2 text-sm font-medium text-(--text-primary)"
                >
                  <span
                    className={`size-2 shrink-0 rounded-full ${statusDotClass}`}
                    aria-hidden="true"
                  />
                  <span>{status}</span>
                </p>
                <span className="font-mono text-xs tabular-nums text-(--text-muted)">
                  Langkah {moveCount}/9
                </span>
              </div>

              <div className="rounded-[20px] border border-(--border) bg-(--surface) p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                <div className="grid grid-cols-3 gap-3">
                  {board.map((cell, index) => {
                    const row = Math.floor(index / 3) + 1;
                    const col = (index % 3) + 1;
                    const winningCell = Boolean(outcome?.line?.includes(index));
                    const isDimmed = Boolean(roundOver && !winningCell);
                    const playable = !isLoading && !roundOver && turn === 'X' && cell === null;
                    const isLastMove = !roundOver && lastMove === index && cell !== null;

                    let cellSurface = 'border-(--border) bg-(--surface-tile)';
                    if (isLoading) {
                      cellSurface = 'border-transparent bg-(--surface-raised) cursor-wait';
                    } else if (winningCell && outcome?.winner === 'X') {
                      cellSurface = 'border-(--player-border) bg-(--player-tint)';
                    } else if (winningCell && outcome?.winner === 'O') {
                      cellSurface = 'border-(--ai-border) bg-(--ai-tint)';
                    } else if (isLastMove) {
                      cellSurface = 'border-(--border-strong) bg-(--surface-tile)';
                    }

                    return (
                      <button
                        key={index}
                        type="button"
                        onClick={() => playMove(index, 'X')}
                        disabled={!playable}
                        aria-label={`Baris ${row} kolom ${col}${cell ? `, ${cell}` : ', kosong'}`}
                        className={[
                          'group relative grid aspect-square place-items-center rounded-lg border transition-[background-color,border-color,opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--player-ink)',
                          cellSurface,
                          isDimmed ? (outcome?.line ? 'opacity-40' : 'opacity-75') : '',
                          playable
                            ? 'cursor-pointer hover:border-(--border-strong) hover:bg-(--surface-tile-hover) active:scale-[0.97]'
                            : 'cursor-default',
                        ].join(' ')}
                      >
                        {cell === 'X' && (
                          <X
                            weight="bold"
                            size={44}
                            className="animate-mark-in text-(--player-ink)"
                            aria-hidden="true"
                          />
                        )}
                        {cell === 'O' && (
                          <Circle
                            weight="bold"
                            size={44}
                            className="animate-mark-in text-(--ai-ink)"
                            aria-hidden="true"
                          />
                        )}
                        {playable && (
                          <X
                            weight="bold"
                            size={44}
                            className="text-(--player-ink) opacity-0 transition-opacity duration-150 motion-reduce:transition-none group-hover:opacity-20"
                            aria-hidden="true"
                          />
                        )}
                        {isLastMove && (
                          <span
                            aria-hidden="true"
                            className={`absolute right-2 top-2 size-1.5 rounded-full ${cell === 'O' ? 'bg-(--ai-ink)' : 'bg-(--player-ink)'
                              }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            <aside className="flex flex-col gap-5" aria-label="Pengaturan dan skor">
              <div>
                <SegmentGroup.Root value={mode} onValueChange={handleModeChange}>
                  <SegmentGroup.Label className="mb-2 block text-xs font-medium text-(--text-secondary)">
                    Tingkat kesulitan
                  </SegmentGroup.Label>
                  <div className="relative grid grid-cols-2 gap-1 rounded-xl border border-(--border) bg-(--surface-raised) p-1">
                    <SegmentGroup.Indicator className="segment-indicator rounded-lg border border-(--border) bg-(--surface-tile) shadow-[0_1px_2px_rgba(0,0,0,0.06)]" />
                    {MODES.map(({ value, label, Icon }) => (
                      <SegmentGroup.Item
                        key={value}
                        value={value}
                        className="relative z-10 flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-(--text-secondary) transition-colors duration-150 motion-reduce:transition-none hover:text-(--text-primary) data-[state=checked]:text-(--text-primary) data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-(--player-ink) has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--player-ink)"
                      >
                        <SegmentGroup.ItemHiddenInput />
                        <Icon weight="regular" size={16} aria-hidden="true" />
                        <SegmentGroup.ItemText>{label}</SegmentGroup.ItemText>
                      </SegmentGroup.Item>
                    ))}
                  </div>
                </SegmentGroup.Root>
                <p className="mt-2.5 text-[13px] leading-relaxed text-(--text-secondary)">
                  {activeMode.note}
                </p>
              </div>

              <div className="border-t border-(--border) pt-5">
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    id="ai-intelligence-label"
                    className="text-xs font-medium text-(--text-secondary)"
                  >
                    Kecerdasan AI
                  </span>
                  <span className="font-mono text-sm font-medium tabular-nums text-(--text-primary)">
                    {intelligencePercent}%
                  </span>
                </div>

                <Progress.Root value={intelligencePercent} min={0} max={100} className="mt-2.5">
                  <Progress.Track
                    aria-labelledby="ai-intelligence-label"
                    className="h-2 w-full overflow-hidden rounded-sm bg-(--surface-raised)"
                  >
                    <Progress.Range className="sr-only" />
                    <div
                      className="h-full w-full origin-left rounded-sm bg-(--ink-primary-bg) transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                      style={{ transform: `scaleX(${intelligencePercent / 100})` }}
                    />
                  </Progress.Track>
                </Progress.Root>

                <p className="mt-2 text-xs text-(--text-muted)">
                  {loadFailed
                    ? 'Tabel Q gagal dimuat, AI melangkah acak.'
                    : mode === 'adaptive'
                      ? 'Menyesuaikan otomatis setelah tiap hasil ronde.'
                      : 'Rasio pilihan Q-Table tetap untuk mode ini.'}
                </p>
              </div>

              <div className="border-t border-(--border) pt-5">
                <p className="mb-2.5 text-xs font-medium text-(--text-secondary)">Skor sesi</p>
                <div className="grid grid-cols-3 divide-x divide-(--border) rounded-xl border border-(--border) bg-(--surface)">
                  {SCORE_COLUMNS.map((col) => (
                    <div key={col.key} className="px-3 py-3">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs text-(--text-secondary)">{col.label}</span>
                        {col.mark && (
                          <span className={`font-mono text-[11px] font-medium ${col.tone}`}>
                            {col.mark}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 font-mono text-2xl font-medium leading-none tabular-nums text-(--text-primary)">
                        {score[col.key]}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-3 pt-1">
                <button
                  type="button"
                  onClick={resetRound}
                  disabled={!canReset}
                  className={[
                    'flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-[10px] px-4 text-sm font-medium transition-[background-color,border-color,opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--player-ink)',
                    roundOver
                      ? 'cursor-pointer bg-(--ink-primary-bg) text-(--ink-primary-fg) hover:opacity-90 active:scale-[0.98]'
                      : canReset
                        ? 'cursor-pointer border border-(--border-strong) bg-(--surface) text-(--text-primary) hover:bg-(--surface-raised) active:scale-[0.98]'
                        : 'cursor-not-allowed border border-(--border) bg-(--surface) text-(--text-muted) opacity-50',
                  ].join(' ')}
                >
                  <ArrowCounterClockwise weight="regular" size={16} aria-hidden="true" />
                  <span>Main lagi</span>
                </button>

                {loadFailed && (
                  <p
                    role="alert"
                    className="rounded-[10px] border border-(--ai-border) bg-(--ai-tint) px-3.5 py-2.5 text-[13px] leading-snug text-(--text-primary)"
                  >
                    Gagal memuat ai_core.json, AI bermain secara acak.
                  </p>
                )}
              </div>
            </aside>
          </div>
        </div>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-(--border) pt-4 text-xs text-(--text-muted) sm:mt-10">
          <span>Tanpa backend, tanpa minimax</span>
          <span>Kamu bermain sebagai X dan selalu jalan pertama</span>
        </footer>
      </div>
    </main>
  );
}
