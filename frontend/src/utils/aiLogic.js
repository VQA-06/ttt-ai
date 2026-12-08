/**
 * Pure Tic-Tac-Toe helpers shared by the UI and the AI.
 *
 * Board  : array of 9 cells, each 'X', 'O' or null.
 * Q-table: object keyed by the 9-character board string produced by train.py
 *          ('_' marks an empty cell) mapping to 9 Q values, one per cell.
 */

export const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export const MIN_INTELLIGENCE = 0.1;
export const MAX_INTELLIGENCE = 1;
export const ADAPTIVE_STEP = 0.15;

export const emptyBoard = () => Array(9).fill(null);

export const toStateKey = (board) => board.map((cell) => cell ?? '_').join('');

/** Winning line(s) for the board, or null while the round is still open. */
export function checkWinner(board) {
  let winner = null;
  const winningCells = new Set();

  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] !== null && board[a] === board[b] && board[a] === board[c]) {
      if (winner === null) winner = board[a];
      if (board[a] === winner) {
        winningCells.add(a);
        winningCells.add(b);
        winningCells.add(c);
      }
    }
  }

  if (winner === null) return null;
  return { winner, line: [...winningCells] };
}

export function getLegalMoves(board) {
  const moves = [];
  for (let i = 0; i < board.length; i += 1) {
    if (board[i] === null) moves.push(i);
  }
  return moves;
}

const pickRandom = (moves) => moves[Math.floor(Math.random() * moves.length)];

/**
 * Move for the AI. Plays the highest-Q legal move with probability
 * `smartChance`, otherwise a random legal move. Positions missing from the
 * table fall back to a random move.
 */
export function getAIMove(board, qTable, smartChance) {
  const legal = getLegalMoves(board);
  if (legal.length === 0) return -1;

  const values = qTable?.[toStateKey(board)];
  if (!Array.isArray(values) || Math.random() >= smartChance) return pickRandom(legal);

  let bestValue = -Infinity;
  let bestMoves = [];
  for (const move of legal) {
    const value = values[move];
    if (!Number.isFinite(value)) continue;
    if (value > bestValue) {
      bestValue = value;
      bestMoves = [move];
    } else if (value === bestValue) {
      bestMoves.push(move);
    }
  }
  if (bestMoves.length === 0) return pickRandom(legal);
  return pickRandom(bestMoves);
}

/**
 * Next intelligence level for adaptive mode.
 * result: 'player' (player won -> AI smarter), 'ai' (player lost -> AI dumber),
 * 'draw' (unchanged).
 */
export function calculateNextDifficulty(current, result) {
  const delta = result === 'player' ? ADAPTIVE_STEP : result === 'ai' ? -ADAPTIVE_STEP : 0;
  const next = Math.min(MAX_INTELLIGENCE, Math.max(MIN_INTELLIGENCE, current + delta));
  return Math.round(next * 100) / 100;
}
