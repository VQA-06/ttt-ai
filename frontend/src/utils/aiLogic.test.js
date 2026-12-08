import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ADAPTIVE_STEP,
  MAX_INTELLIGENCE,
  MIN_INTELLIGENCE,
  calculateNextDifficulty,
  checkWinner,
  emptyBoard,
  getAIMove,
  getLegalMoves,
  toStateKey,
} from './aiLogic.js';

describe('emptyBoard', () => {
  it('creates a fresh 9-cell board filled with null', () => {
    const first = emptyBoard();
    const second = emptyBoard();
    assert.equal(first.length, 9);
    assert.deepEqual(first, [null, null, null, null, null, null, null, null, null]);
    assert.notEqual(first, second);
  });
});

describe('toStateKey', () => {
  it('serializes board cells to a 9-character key', () => {
    assert.equal(toStateKey(emptyBoard()), '_________');
    assert.equal(
      toStateKey(['X', null, null, null, 'O', null, null, null, 'X']),
      'X___O___X',
    );
  });
});

describe('checkWinner', () => {
  it('returns null for open and drawn boards', () => {
    assert.equal(checkWinner(emptyBoard()), null);
    assert.equal(checkWinner(['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X']), null);
  });

  it('detects row, column, and diagonal winners', () => {
    assert.deepEqual(checkWinner(['X', 'X', 'X', null, 'O', null, 'O', null, null]), {
      winner: 'X',
      line: [0, 1, 2],
    });
    assert.deepEqual(checkWinner(['O', 'X', null, 'O', 'X', null, 'O', null, 'X']), {
      winner: 'O',
      line: [0, 3, 6],
    });
    assert.deepEqual(checkWinner(['X', 'O', null, null, 'X', 'O', null, null, 'X']), {
      winner: 'X',
      line: [0, 4, 8],
    });
  });

  it('merges all unique cells on a simultaneous double-win', () => {
    // X completes top row [0,1,2] and left column [0,3,6] at once.
    const result = checkWinner(['X', 'X', 'X', 'X', 'O', 'O', 'X', 'O', null]);
    assert.equal(result.winner, 'X');
    assert.deepEqual(result.line, [0, 1, 2, 3, 6]);
  });
});

describe('getLegalMoves', () => {
  it('returns indices of all null cells', () => {
    assert.deepEqual(getLegalMoves(emptyBoard()), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
    assert.deepEqual(getLegalMoves(['X', null, 'O', null, 'X', 'O', 'X', 'O', null]), [1, 3, 8]);
    assert.deepEqual(getLegalMoves(['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X']), []);
  });
});

describe('getAIMove', () => {
  it('returns -1 when no legal moves exist', () => {
    const full = ['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X'];
    assert.equal(getAIMove(full, {}, 1), -1);
  });

  it('chooses the highest-Q legal move greedily when smartChance is 1', () => {
    const board = ['X', null, null, null, null, null, null, null, null];
    const qTable = {
      X________: [0, 0.1, 0.2, 0.05, 0.9, 0.1, 0.15, 0.05, 0.25],
    };
    assert.equal(getAIMove(board, qTable, 1), 4);
  });

  it('breaks ties only among equal highest-Q legal moves', () => {
    const board = ['X', null, null, null, 'O', null, null, null, null];
    const qTable = {
      X___O____: [0, 0.1, 0.8, 0.1, 0, 0.1, 0.8, 0.1, 0.2],
    };
    const seen = new Set();
    for (let i = 0; i < 40; i += 1) {
      const move = getAIMove(board, qTable, 1);
      assert.ok(move === 2 || move === 6, `Unexpected move ${move}`);
      seen.add(move);
    }
    assert.ok(seen.size >= 1);
  });

  it('ignores 0.0 sentinels on occupied cells even when all legal Q values are negative', () => {
    const board = ['X', 'O', 'X', 'O', 'X', null, 'O', null, null];
    const qTable = {
      XOXOX_O__: [0, 0, 0, 0, 0, -0.4, 0, -0.1, -0.8],
    };
    assert.equal(getAIMove(board, qTable, 1), 7);
  });

  it('falls back to a legal move when qTable is null, missing key, or non-array', () => {
    const board = ['X', 'O', null, 'X', null, 'O', null, null, null];
    const legal = new Set([2, 4, 6, 7, 8]);
    assert.ok(legal.has(getAIMove(board, null, 1)));
    assert.ok(legal.has(getAIMove(board, {}, 1)));
    assert.ok(legal.has(getAIMove(board, { [toStateKey(board)]: 'corrupted' }, 1)));
  });

  it('ignores NaN, Infinity, and non-numeric Q values and falls back safely', () => {
    const board = ['X', null, null, 'O', 'X', 'O', 'X', 'O', null];
    const key = toStateKey(board);

    // Mixed valid and invalid values -> picks the valid finite move (index 2).
    const mixedTable = {
      [key]: [0, Number.NaN, -0.25, 0, 0, 0, 0, 0, Number.POSITIVE_INFINITY],
    };
    assert.equal(getAIMove(board, mixedTable, 1), 2);

    // All legal moves have invalid Q values -> falls back to a legal move.
    const allInvalidTable = {
      [key]: [0, Number.NaN, null, 0, 0, 0, 0, 0, 'bad'],
    };
    const legal = new Set([1, 2, 8]);
    assert.ok(legal.has(getAIMove(board, allInvalidTable, 1)));
  });
});

describe('calculateNextDifficulty', () => {
  it('adjusts difficulty on player win, ai win, and draw', () => {
    assert.equal(calculateNextDifficulty(0.5, 'player'), 0.5 + ADAPTIVE_STEP);
    assert.equal(calculateNextDifficulty(0.5, 'ai'), 0.5 - ADAPTIVE_STEP);
    assert.equal(calculateNextDifficulty(0.5, 'draw'), 0.5);
  });

  it('clamps difficulty within [MIN_INTELLIGENCE, MAX_INTELLIGENCE]', () => {
    assert.equal(calculateNextDifficulty(0.95, 'player'), MAX_INTELLIGENCE);
    assert.equal(calculateNextDifficulty(1, 'player'), MAX_INTELLIGENCE);
    assert.equal(calculateNextDifficulty(0.15, 'ai'), MIN_INTELLIGENCE);
    assert.equal(calculateNextDifficulty(0.1, 'ai'), MIN_INTELLIGENCE);
  });
});
