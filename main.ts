// Rubik's Cube solver for rubiks-cube-solver-01-run-20261129 (Node 22, main.ts at the
// repository root). Reads /input/<id>/cube.txt (54-letter Kociemba facelet string) and
// writes /output/<id>/solution.txt (space-separated half-turn-metric moves).
//
// Method: Kociemba's two-phase algorithm (twophase.mjs: twist/flip/slice coordinates
// into the subgroup <U,D,R2,F2,L2,B2>, then corner/edge/slice permutations with BFS
// pruning tables) searched from 25 views of each cube: the cube itself, its inverse,
// and its 23 non-trivial whole-cube rotations (views.mjs). Every view gets an equal
// slice of a fixed node budget (45M nodes per cube) and keeps searching for shorter
// solutions until its slice is spent; the shortest solution over all views wins.
// Work is budgeted by search nodes, never by the clock, so two runs on the same set
// write byte-identical outputs. The cubie model and two-phase tables derive from
// cubejs 1.3.2 (MIT, NOTICE).
import { chmodSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { ROTATIONS, conjugate, invertCube, invertMoves, simplifyMoves } from './views.mjs';

process.umask(0o022);

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const NODES_PER_CUBE = 45000000;

function buildViews(cube) {
  const views = [{ cube, map: (ms) => ms }];
  views.push({ cube: invertCube(cube), map: (ms) => invertMoves(ms) });
  for (const m of ROTATIONS) {
    if (m[0][0] === 1 && m[1][1] === 1 && m[2][2] === 1 && m[0][1] === 0 && m[0][2] === 0) continue;
    const { cube: conj, mapBack } = conjugate(cube, m);
    views.push({ cube: conj, map: (ms) => ms.map(mapBack) });
  }
  return views;
}

function solveCube(cube) {
  const views = buildViews(cube);
  const slice = Math.floor(NODES_PER_CUBE / views.length);
  let best = null;
  for (const v of views) {
    const maxLength = best ? best.length - 1 : 22;
    if (maxLength < 0) break;
    const r = solve(v.cube, { maxLength, nodes: slice, first: false });
    if (r.moves) {
      const mapped = simplifyMoves(v.map(r.moves));
      if (!best || mapped.length < best.length) best = mapped;
    }
    if (best && best.length === 0) break;
  }
  if (!best) {
    // No view found a solution inside its slice (not expected for valid cubes):
    // fall back to the first solution of the cube itself, unbounded.
    const r = solve(cube, { maxLength: 22, first: true });
    best = r.moves ?? [];
  }
  return best;
}

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  mkdirSync(join(O, id), { recursive: true });
  const moves = cube === null ? [] : solveCube(cube);
  const file = join(O, id, 'solution.txt');
  writeFileSync(file, moves.map(moveName).join(' ') + '\n');
  chmodSync(join(O, id), 0o755);
  chmodSync(file, 0o644);
}
