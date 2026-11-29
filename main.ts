// rubiks-cube-solver-01 v2 — 6-orientation rotation search over the two-phase solver.
//
// Why: the kit solver is NOT rotation-invariant — which faces play U/D in its
// phase-1 subgroup changes the solutions it finds. Solving each cube in 6
// orientations (one per face on U) and keeping the shortest verified solution
// beats spending more nodes on a single orientation.
//
// Rotation math: a facelet is (face, row, col) with faces in FACES order.
// Its 3D position (x right, y up, z out of F) and outward normal are fixed
// tables; the 24 rotations are the signed-permutation 3x3 matrices with
// determinant +1, enumerated in a fixed order (axis perms, then signs) whose
// first rotation is the identity. A rotated facelet string is RELABELLED by
// facePerm (Cube.fromFacelets rejects non-URFDLB centers), and a solution
// move on face g in the relabelled frame maps back to facePermInv[g] in the
// original frame, same power. Every candidate is VERIFIED by replay before
// it is kept.
//
// Deterministic by construction: budgets are node counts, never the clock.
// No Date.now(), no Math.random(), no env reads for variation — the two
// MAKEFUN_* env reads are the harness's own input/output overrides.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, FACES, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const MAX_LENGTH = 22;
const NODES_PER_ORIENTATION = 2000000;

// ---- 3D geometry of a facelet ---------------------------------------------

const NORMAL = {
  U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1],
  D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1],
};

// posOf(face, r, c): 3D position of a facelet. U row 0 is the B side,
// D row 0 is the F side, B col 0 is the R side, R col 0 is the F side,
// L col 0 is the B side.
function posOf(face, r, c) {
  if (face === 'U') return [c - 1, 1, r - 1];
  if (face === 'D') return [c - 1, -1, 1 - r];
  if (face === 'F') return [c - 1, 1 - r, 1];
  if (face === 'B') return [1 - c, 1 - r, -1];
  if (face === 'R') return [1, 1 - r, 1 - c];
  return [-1, 1 - r, c - 1]; // L
}

const keyOf = (pos, normal) => pos.join(',') + '|' + normal.join(',');

// (position, normal) -> facelet index, for looking up where a rotated
// facelet came from.
const FACELET_BY_POS_NORMAL = new Map();
for (let f = 0; f < 6; f++) {
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      FACELET_BY_POS_NORMAL.set(keyOf(posOf(FACES[f], r, c), NORMAL[FACES[f]]), 9 * f + 3 * r + c);
    }
  }
}

const matVec = (M, v) => [0, 1, 2].map((i) => M[i][0] * v[0] + M[i][1] * v[1] + M[i][2] * v[2]);
const transpose = (M) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => M[j][i]));

// The 24 rotations: axis perms in fixed order, signs in [1,-1]^3 order,
// M[row][perm[row]] = s_row, determinant +1 only. First is the identity.
const AXIS_PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
const SIGNS = [1, -1];

function buildRotations() {
  const rots = [];
  for (const perm of AXIS_PERMS) {
    for (const s0 of SIGNS) {
      for (const s1 of SIGNS) {
        for (const s2 of SIGNS) {
          const s = [s0, s1, s2];
          const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
          for (let row = 0; row < 3; row++) M[row][perm[row]] = s[row];
          // det of a signed permutation matrix = sign(perm) * s0*s1*s2.
          let inv = 0;
          for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) if (perm[a] > perm[b]) inv++;
          const det = (inv % 2 === 0 ? 1 : -1) * s0 * s1 * s2;
          if (det !== 1) continue;
          // facePerm[f] = face f rotates to; upFace = original face ending on U.
          const facePerm = [0, 1, 2, 3, 4, 5].map((f) => {
            const n = matVec(M, NORMAL[FACES[f]]);
            return FACES.split('').findIndex((g) => NORMAL[g].join(',') === n.join(','));
          });
          const facePermInv = [0, 1, 2, 3, 4, 5];
          for (let f = 0; f < 6; f++) facePermInv[facePerm[f]] = f;
          // perm[newIdx] = oldIdx, via the inverse (transpose) rotation.
          const Minv = transpose(M);
          const permIdx = new Array(54);
          for (let f = 0; f < 6; f++) {
            for (let r = 0; r < 3; r++) {
              for (let c = 0; c < 3; c++) {
                const newIdx = 9 * f + 3 * r + c;
                const oldPos = matVec(Minv, posOf(FACES[f], r, c));
                const oldNormal = matVec(Minv, NORMAL[FACES[f]]);
                permIdx[newIdx] = FACELET_BY_POS_NORMAL.get(keyOf(oldPos, oldNormal));
              }
            }
          }
          rots.push({ M, facePerm, facePermInv, perm: permIdx, upFace: facePerm.indexOf(0) });
        }
      }
    }
  }
  return rots;
}

const ROTATIONS = buildRotations();

// The 6 orientations: the FIRST rotation in the enumeration for each
// distinct upFace (the first is the identity, U on U).
const ORIENTATIONS = [];
{
  const seen = new Set();
  for (const rot of ROTATIONS) {
    if (!seen.has(rot.upFace)) {
      seen.add(rot.upFace);
      ORIENTATIONS.push(rot);
    }
  }
}

// Rotate + relabel a facelet string into an orientation's frame.
function relabelled(facelets, rot) {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) {
    const ch = facelets[rot.perm[i]];
    out[i] = FACES[rot.facePerm[FACES.indexOf(ch)]];
  }
  return out.join('');
}

// Map a move from the relabelled frame back to the original frame (same power).
function mapBack(moves, rot) {
  return moves.map((m) => rot.facePermInv[(m / 3) | 0] * 3 + (m % 3));
}

// ---- driver ---------------------------------------------------------------

function solveCube(facelets) {
  const original = Cube.fromFacelets(facelets);
  let best = null;
  for (const rot of ORIENTATIONS) {
    const relabelledCube = Cube.fromFacelets(relabelled(facelets, rot));
    if (relabelledCube === null) continue;
    let res = solve(relabelledCube, { maxLength: MAX_LENGTH, nodes: NODES_PER_ORIENTATION });
    if (res.moves === null) res = solve(relabelledCube, { maxLength: MAX_LENGTH, nodes: 10000000 });
    if (res.moves === null) res = solve(relabelledCube, { maxLength: MAX_LENGTH, first: true });
    if (res.moves === null) continue;
    const back = mapBack(res.moves, rot);
    // Verify by replay in the original frame; discard if it does not solve.
    if (!Cube.fromFacelets(facelets).apply(back).isSolved()) continue;
    if (best === null || back.length < best.length) best = back;
  }
  if (best !== null) return best;
  // Final rescue (never observed): a guaranteed solution on the original cube.
  // Never throw: a single unsolved cube must cost at most that cube, never the run.
  let rescue = solve(original, { maxLength: MAX_LENGTH, first: true });
  if (rescue.moves === null) rescue = solve(original, { maxLength: MAX_LENGTH, nodes: 20000000 });
  if (rescue.moves === null) return [];
  return rescue.moves;
}

initTables();
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const moves = solveCube(facelets);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
