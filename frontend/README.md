# Tic-Tac-Toe AI

Frontend for a 3x3 Tic-Tac-Toe opponent that plays from a Q-table trained by self-play.

## Run

    npm install
    npm run dev      # dev server
    npm run build    # production build -> dist/
    npm run lint     # oxlint

## How the AI works

`public/ai_core.json` is a static Q-table: one entry per reachable board, keyed by
the 9-character board string (`_` for an empty cell), holding 9 Q values -- one per
cell -- from the perspective of the player to move.

`src/utils/aiLogic.js` holds all game and AI logic as pure functions:

- `checkWinner(board)` -- winning line, or `null` while the round is open
- `getAIMove(board, qTable, smartChance)` -- highest-Q legal move with probability
  `smartChance`, otherwise a random legal move
- `calculateNextDifficulty(level, result)` -- adaptive difficulty step

`src/App.jsx` is presentation only: board, mode selector, intelligence meter, score.

Difficulty is expressed purely as `smartChance` (Santai 0.25, Normal 0.6, Mustahil
1.0, Adaptif starts at 0.5 and moves by 0.15 per result). There is no minimax and no
backend; the table is fetched once on load, and if it fails the AI falls back to
random moves.

## Regenerating the Q-table

    cd ../ml-training
    python3 train.py            # train, consolidate, export, then verify
    python3 train.py --verify   # re-verify the exported table only

`train.py` writes `../frontend/public/ai_core.json` and exits non-zero if the
exported table disagrees with exact negamax play.
