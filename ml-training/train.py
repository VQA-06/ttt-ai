#!/usr/bin/env python3
"""Train a tabular Q-learning agent for 3x3 Tic-Tac-Toe through self-play.

No minimax and no hand-written move rules: the only game knowledge encoded here
is what counts as a legal move and as a win, which the agent then evaluates by
playing against itself.

State  : board string of 9 chars, each 'X', 'O' or '_'. X always moves first,
         so the board alone identifies whose turn it is (equal counts -> X).
Action : index 0-8 of the cell played.
Q(s,a) : discounted return for the player to move after playing a at s: 1.0 for
         an immediate win, 0.0 for a draw, and a loss discounted by GAMMA for
         every extra ply it takes. Learned by bootstrapping the negated best
         reply of the opponent (one shared table serves both players), then
         refined by a consolidation pass that replays every reachable position
         until no value moves.

Output : frontend/public/ai_core.json -> {"_________": [9 floats], ...}
         Every reachable position, 0.0 in occupied cells. The written file is
         re-read and checked against exact negamax play; the process exits
         non-zero if the greedy policy is suboptimal anywhere. Pass --verify to
         re-check an existing export without retraining.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import random
import sys
import time
from functools import lru_cache

import numpy as np

EPISODES = 50_000
GAMMA = 0.95
ALPHA_START = 0.6
ALPHA_END = 0.12
EPSILON_START = 1.0
EPSILON_END = 0.06
CONSOLIDATION_ALPHA = 0.8
CONSOLIDATION_MAX_SWEEPS = 40
CONSOLIDATION_TOLERANCE = 1e-6
SEED = 20240517

EMPTY = "_"
X = "X"
O = "O"
WIN_LINES = (
    (0, 1, 2), (3, 4, 5), (6, 7, 8),
    (0, 3, 6), (1, 4, 7), (2, 5, 8),
    (0, 4, 8), (2, 4, 6),
)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_PATH = os.path.normpath(os.path.join(HERE, "..", "frontend", "public", "ai_core.json"))


def find_winner(state: str) -> str | None:
    for a, b, c in WIN_LINES:
        if state[a] != EMPTY and state[a] == state[b] == state[c]:
            return state[a]
    return None


def legal_moves(state: str) -> list[int]:
    return [i for i, cell in enumerate(state) if cell == EMPTY]


def reachable_states() -> list[str]:
    """Every position reachable by legal play, deepest (most filled) first."""
    found: list[str] = []
    seen: set[str] = set()
    stack = [EMPTY * 9]
    while stack:
        state = stack.pop()
        if state in seen:
            continue
        seen.add(state)
        found.append(state)
        if find_winner(state) is not None:
            continue
        for move in legal_moves(state):
            stack.append(state[:move] + turn_of(state) + state[move + 1 :])
    found.sort(key=lambda s: (s.count(X) + s.count(O)), reverse=True)
    return found


def turn_of(state: str) -> str:
    return X if state.count(X) == state.count(O) else O


def best_value(state: str, legal: list[int], table: dict[str, np.ndarray]) -> float:
    values = table.get(state)
    if values is None:
        return 0.0
    return float(max(values[i] for i in legal))


def update(values: np.ndarray, move: int, target: float, alpha: float) -> None:
    values[move] += alpha * (target - values[move])


def bootstrap_target(state: str, table: dict[str, np.ndarray]) -> float:
    """Negated best reply of the opponent: the position is zero-sum."""
    legal = legal_moves(state)
    if not legal:
        return 0.0
    return -GAMMA * best_value(state, legal, table)


def self_play(table: dict[str, np.ndarray], rng: random.Random, alpha: float, epsilon: float) -> None:
    board = [EMPTY] * 9
    player = X
    while True:
        state = "".join(board)
        legal = legal_moves(state)
        values = table.get(state)
        if values is None:
            values = table[state] = np.zeros(9, dtype=np.float64)
        if rng.random() < epsilon:
            move = rng.choice(legal)
        else:
            top = max(values[i] for i in legal)
            move = rng.choice([i for i in legal if values[i] == top])

        board[move] = player
        after = "".join(board)
        if find_winner(after) is not None:
            update(values, move, 1.0, alpha)
            return
        if EMPTY not in after:
            update(values, move, 0.0, alpha)
            return
        update(values, move, bootstrap_target(after, table), alpha)
        player = O if player == X else X


def consolidate(
    table: dict[str, np.ndarray],
    order: list[str],
    alpha: float,
    max_sweeps: int,
    tolerance: float,
) -> tuple[int, int, float]:
    """Batched one-step Q-learning backups over every playable position.

    Sweeping deepest first means each row is backed up from rows that were
    already brought up to date in this sweep, so the error contracts by roughly
    (1 - alpha) per sweep instead of by a fixed schedule of unknown length.
    Sweeps stop once no value changes by more than `tolerance`, which is what
    removes the bias that a fixed sweep budget leaves in rarely visited lines.
    Terminal positions (win or full board) are skipped during consolidation so
    their rows remain `[0.0] * 9`; `export()` still writes all 5,478 reachable
    states (including the 958 zero-valued terminal states), and `verify()`
    validates the full set.
    """
    live = [s for s in order if find_winner(s) is None and EMPTY in s]
    delta = 0.0
    for sweep in range(1, max_sweeps + 1):
        delta = 0.0
        for state in live:
            values = table.setdefault(state, np.zeros(9, dtype=np.float64))
            for move in legal_moves(state):
                after = state[:move] + turn_of(state) + state[move + 1 :]
                if find_winner(after) is not None:
                    target = 1.0
                elif EMPTY not in after:
                    target = 0.0
                else:
                    target = bootstrap_target(after, table)
                change = alpha * (target - values[move])
                values[move] += change
                delta = max(delta, abs(change))
        if delta < tolerance:
            return len(live), sweep, delta
    return len(live), max_sweeps, delta


def play_game(table, rng, x_policy: str, o_policy: str, epsilon: float = 0.0) -> str | None:
    """Returns X, O or None for a draw. policy: 'q' = greedy from table, 'random'."""
    board = [EMPTY] * 9
    player = X
    while True:
        state = "".join(board)
        legal = legal_moves(state)
        policy = x_policy if player == X else o_policy
        if policy == "random" or (epsilon and rng.random() < epsilon):
            move = rng.choice(legal)
        else:
            values = table.get(state)
            if values is None:
                move = rng.choice(legal)
            else:
                top = max(values[i] for i in legal)
                move = rng.choice([i for i in legal if values[i] == top])
        board[move] = player
        after = "".join(board)
        winner = find_winner(after)
        if winner is not None:
            return winner
        if EMPTY not in after:
            return None
        player = O if player == X else X


def evaluate(table, rng) -> bool:
    """Stochastic sanity check of the exported table (not the proof; see verify)."""
    trials = 2000
    wins = draws = losses = 0
    for _ in range(trials):
        result = play_game(table, rng, "random", "q")
        if result == O:
            wins += 1
        elif result == X:
            losses += 1
        else:
            draws += 1
    print(f"[check] O (q-table) vs X (random), {trials} games -> O wins {wins} | draws {draws} | O losses {losses}")

    trials = 300
    draws = 0
    for _ in range(trials):
        if play_game(table, rng, "q", "q") is None:
            draws += 1
    print(f"[check] X (q-table) vs O (q-table), {trials} games -> draws {draws}")

    return losses == 0 and draws == trials


@lru_cache(maxsize=None)
def exact_class(state: str) -> int:
    """Game-theoretic outcome for the player to move: +1 win, 0 draw, -1 loss."""
    legal = legal_moves(state)
    if not legal:
        return 0
    player = turn_of(state)
    best = -1
    for move in legal:
        after = state[:move] + player + state[move + 1 :]
        if find_winner(after) is not None:
            value = 1
        elif EMPTY not in after:
            value = 0
        else:
            value = -exact_class(after)
        if value > best:
            best = value
        if best == 1:
            break
    return best


def exact_move_classes(state: str) -> dict[int, int]:
    """Exact outcome class of every legal move at `state` (plain negamax, no table)."""
    player = turn_of(state)
    classes: dict[int, int] = {}
    for move in legal_moves(state):
        after = state[:move] + player + state[move + 1 :]
        if find_winner(after) is not None:
            classes[move] = 1
        elif EMPTY not in after:
            classes[move] = 0
        else:
            classes[move] = -exact_class(after)
    return classes


def load_export(path: str = OUT_PATH) -> dict[str, list[float]]:
    with open(path, encoding="utf-8") as handle:
        return json.load(handle)


def verify(table: dict[str, list[float]]) -> int:
    """Check the exported table against exact play; returns a process exit code.

    For every reachable position the greedy Q choice is compared with the exact
    negamax class of each legal move. Ties are checked conservatively: if any
    move sharing the top Q value is suboptimal, the table fails, because the
    consumer is free to pick any of them.
    """
    order = reachable_states()
    expected = set(order)
    keys = set(table)
    schema_errors: list[str] = []
    for state in order:
        row = table.get(state)
        if row is None:
            schema_errors.append(f"missing state {state!r}")
            continue
        if len(row) != 9:
            schema_errors.append(f"{state!r} has {len(row)} values")
            continue
        is_terminal = find_winner(state) is not None or EMPTY not in state
        for i, value in enumerate(row):
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                schema_errors.append(f"{state!r}[{i}] is not a number")
            elif not math.isfinite(value):
                schema_errors.append(f"{state!r}[{i}] = {value} is not finite")
            elif not -1.0 <= float(value) <= 1.0:
                schema_errors.append(f"{state!r}[{i}] = {value} out of [-1, 1]")
            elif state[i] != EMPTY and float(value) != 0.0:
                schema_errors.append(f"{state!r}[{i}] occupied but {value}")
            elif is_terminal and float(value) != 0.0:
                schema_errors.append(f"{state!r}[{i}] terminal but {value}")
    for state in keys - expected:
        schema_errors.append(f"unreachable state {state!r} exported")

    if schema_errors:
        print(f"[verify] FAIL schema: {len(schema_errors)} problem(s)")
        for problem in schema_errors[:10]:
            print(f"         {problem}")
        return 1
    print(f"[verify] schema OK: {len(table)} states, 9 floats each, 0.0 in occupied cells and terminal states")

    checked = 0
    missed_wins: list[tuple[str, list[int], dict[int, int]]] = []
    walked_into_loss: list[tuple[str, list[int], dict[int, int]]] = []
    for state in order:
        if find_winner(state) is not None or EMPTY not in state:
            continue
        checked += 1
        legal = legal_moves(state)
        row = table[state]
        top = max(row[move] for move in legal)
        greedy = [move for move in legal if row[move] == top]
        exact = exact_move_classes(state)
        optimal = max(exact.values())
        if all(exact[move] == optimal for move in greedy):
            continue
        if optimal == 1:
            missed_wins.append((state, greedy, exact))
        elif any(exact[move] < 0 for move in greedy):
            walked_into_loss.append((state, greedy, exact))

    disagreements = len(missed_wins) + len(walked_into_loss)
    print(
        f"[verify] exact play: {checked} positions checked -> {disagreements} greedy "
        f"choice(s) disagree with negamax ({len(missed_wins)} missed win, "
        f"{len(walked_into_loss)} move into a lost position)"
    )
    for state, greedy, exact in (missed_wins + walked_into_loss)[:5]:
        print(f"         {state}: greedy {greedy} Q={[table[state][m] for m in greedy]} exact={exact}")
    return 0 if disagreements == 0 else 1


def export(table: dict[str, np.ndarray], order: list[str]) -> int:
    payload = {}
    for state in sorted(order):
        row = table.get(state)
        values = np.zeros(9, dtype=np.float64) if row is None else row
        payload[state] = [
            0.0 if state[i] != EMPTY else round(float(values[i]), 4) for i in range(9)
        ]
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, separators=(",", ":"), sort_keys=True)
        handle.write("\n")
    return os.path.getsize(OUT_PATH)


def train() -> int:
    started = time.perf_counter()
    rng = random.Random(SEED)
    table: dict[str, np.ndarray] = {}

    for episode in range(EPISODES):
        progress = episode / EPISODES
        alpha = ALPHA_START + (ALPHA_END - ALPHA_START) * progress
        epsilon = EPSILON_START + (EPSILON_END - EPSILON_START) * progress
        self_play(table, rng, alpha, epsilon)
    trained = time.perf_counter()
    print(f"[train] {EPISODES:,} self-play episodes in {trained - started:.2f}s -> {len(table)} states seen")

    order = reachable_states()
    playable, sweeps, delta = consolidate(
        table, order, CONSOLIDATION_ALPHA, CONSOLIDATION_MAX_SWEEPS, CONSOLIDATION_TOLERANCE
    )
    consolidated = time.perf_counter()
    print(
        f"[train] consolidation converged after {sweeps} sweeps over {playable} playable "
        f"positions in {consolidated - trained:.2f}s (last max update {delta:.1e})"
    )

    size = export(table, order)
    print(f"[write] {OUT_PATH} ({size / 1024:.1f} KiB, {len(order)} states)")

    exported = load_export(OUT_PATH)
    verified = verify(exported)
    sane = evaluate(exported, rng)
    print(f"[done] total {time.perf_counter() - started:.2f}s")
    return 0 if verified == 0 and sane else 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Train and verify a Tic-Tac-Toe Q-table.")
    parser.add_argument(
        "--verify",
        action="store_true",
        help="skip training; re-check the exported ai_core.json against exact play",
    )
    args = parser.parse_args(argv)
    if args.verify:
        return verify(load_export(OUT_PATH))
    return train()


if __name__ == "__main__":
    sys.exit(main())
