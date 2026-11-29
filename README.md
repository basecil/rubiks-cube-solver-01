# rubiks-cube-solver-01

A deterministic Rubik's Cube solver for [make.fun's rubiks-cube-solver-01-run-20261129 bounty](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129) — 6-orientation rotation search over Kociemba's two-phase algorithm.

[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/basecil/rubiks-cube-solver-01/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/basecil/rubiks-cube-solver-01/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)

## Design

- **v1 — two-stage solver:** per cube, `solve({maxLength: 22, first: true})` for a
  guaranteed solution, then `solve({maxLength: 22, nodes: 5,000,000})` and keep
  the shorter (stage-1 fallback on null). Practice score 637,656.
- **v2 — 6-orientation rotation search:** the kit solver is not rotation-invariant,
  so each cube is solved in 6 orientations (one per face on U, from the 24
  signed-permutation rotations, first per distinct up-face), 2,000,000 nodes per
  orientation, relabelling facelets so `Cube.fromFacelets` accepts the rotated
  cube, mapping moves back to the original frame, and keeping the shortest
  candidate **verified by replay** (`apply(back).isSolved()`). A `first: true`
  rescue covers the never-observed no-solution case. Practice score 679,977;
  fresh held-out score 668,798 — beats v1 (619,205) and the house baseline
  (575,851) on the held-out set too.
- **Deterministic:** budgets are node counts only — no clock, no randomness, no
  env reads for variation. Two runs on the practice set produce byte-identical
  `solution.txt` files. Local runtime ~10 s user time for 10 cubes; server
  estimate ~30 s at ×3, inside the 60 s wall.
- **Vendored:** `cube.mjs` + `twophase.mjs` byte-identical from the kit
  (Kociemba two-phase, cubejs lineage), with `LICENSE` + `NOTICE` preserved.
