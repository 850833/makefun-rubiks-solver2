// Rubik's Cube solver for rubiks-cube-solver-01-run-20261129 (Node 22, main.ts at the
// repository root). Reads /input/<id>/cube.txt (54-letter Kociemba facelet string) and
// writes /output/<id>/solution.txt (space-separated half-turn-metric moves).
//
// Method: Kociemba's two-phase algorithm (twophase.mjs: twist/flip/slice coordinates
// into the subgroup <U,D,R2,F2,L2,B2>, then corner/edge/slice permutations with BFS
// pruning tables) searched from 48 views of each cube: the 24 whole-cube rotations
// of the cube and of its inverse (views.mjs). The fixed node budget (50M nodes per
// cube) is spent in two rounds: a short first round over every view, then the rest
// over the 16 views that gave the shortest first-round solutions; each search keeps
// looking for shorter solutions until its slice is spent, and the shortest solution
// over all views wins. Work is budgeted by search nodes, never by the clock, so two
// runs on the same set write byte-identical outputs. The cubie model and two-phase
// tables derive from cubejs 1.3.2 (MIT, NOTICE).
import { chmodSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { ROTATIONS, conjugate, invertCube, invertMoves, simplifyMoves } from './views.mjs';

process.umask(0o022);

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const NODES_PER_CUBE = 50000000;
const ROUND1_NODES = 250000;
const ROUND2_VIEWS = 16;

function buildViews(cube) {
  const views = [];
  const inv = invertCube(cube);
  for (const m of ROTATIONS) {
    const { cube: conj, mapBack } = conjugate(cube, m);
    views.push({ cube: conj, map: (ms) => ms.map(mapBack) });
    const { cube: conjInv, mapBack: mapBackInv } = conjugate(inv, m);
    views.push({ cube: conjInv, map: (ms) => invertMoves(ms.map(mapBackInv)) });
  }
  return views;
}

function solveCube(cube) {
  const views = buildViews(cube);
  let best = null;
  const results = [];
  for (const v of views) {
    const maxLength = best ? best.length - 1 : 22;
    if (maxLength < 0) break;
    const r = solve(v.cube, { maxLength, nodes: ROUND1_NODES, first: false });
    let len = Infinity;
    if (r.moves) {
      const mapped = simplifyMoves(v.map(r.moves));
      len = mapped.length;
      if (!best || len < best.length) best = mapped;
    }
    results.push({ v, len });
    if (best && best.length === 0) break;
  }
  results.sort((a, b) => a.len - b.len);
  const slice2 = Math.floor((NODES_PER_CUBE - ROUND1_NODES * views.length) / ROUND2_VIEWS);
  for (let i = 0; i < Math.min(ROUND2_VIEWS, results.length); i++) {
    const v = results[i].v;
    const maxLength = best ? best.length - 1 : 22;
    if (maxLength < 0) break;
    const r = solve(v.cube, { maxLength, nodes: slice2, first: false });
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
