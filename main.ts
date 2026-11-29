// rubiks-cube-solver-01 v1 — two-stage two-phase solver.
//
// Per cube, in sorted id order:
//   stage 1: solve({ maxLength: 22, first: true }) — the guaranteed solution.
//   stage 2: solve({ maxLength: 22, nodes: 5_000_000 }) — keeps searching for
//            shorter solutions until the node budget is spent; keep the shorter
//            of the two, fall back to stage 1 when stage 2 finds nothing.
//   rescue:  if stage 1 itself finds nothing (never observed), one 20M-node
//            search; throw if that also fails.
//
// Deterministic by construction: budgets are node counts, never the clock.
// No Date.now(), no Math.random(), no env reads for variation — the two
// MAKEFUN_* env reads are the harness's own input/output overrides.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const MAX_LENGTH = 22;
const STAGE2_NODES = 5000000;
const RESCUE_NODES = 20000000;

function solveCube(cube) {
  const stage1 = solve(cube, { maxLength: MAX_LENGTH, first: true });
  if (stage1.moves === null) {
    const rescue = solve(cube, { maxLength: MAX_LENGTH, nodes: RESCUE_NODES });
    if (rescue.moves === null) throw new Error('no solution found within rescue budget');
    return rescue.moves;
  }
  const stage2 = solve(cube, { maxLength: MAX_LENGTH, nodes: STAGE2_NODES });
  if (stage2.moves === null) return stage1.moves;
  return stage2.moves.length < stage1.moves.length ? stage2.moves : stage1.moves;
}

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const moves = solveCube(cube);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
