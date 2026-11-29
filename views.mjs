// Multi-view helpers for the two-phase solver: the inverse cube and the 24 whole-cube
// rotations (conjugates). Solving a view and mapping its moves back gives another
// solution of the original cube; the shortest one wins. Written for
// rubiks-cube-solver-01-run-20261129 on top of cube.mjs's cubie model (MIT, NOTICE).
import { Cube, FACES } from './cube.mjs';

const f = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [f('U', 9), f('R', 1), f('F', 3)], [f('U', 7), f('F', 1), f('L', 3)],
  [f('U', 1), f('L', 1), f('B', 3)], [f('U', 3), f('B', 1), f('R', 3)],
  [f('D', 3), f('F', 9), f('R', 7)], [f('D', 1), f('L', 9), f('F', 7)],
  [f('D', 7), f('B', 9), f('L', 7)], [f('D', 9), f('R', 9), f('B', 7)],
];
const EDGE_FACELET = [
  [f('U', 6), f('R', 2)], [f('U', 8), f('F', 2)], [f('U', 4), f('L', 2)], [f('U', 2), f('B', 2)],
  [f('D', 6), f('R', 8)], [f('D', 2), f('F', 8)], [f('D', 4), f('L', 8)], [f('D', 8), f('B', 8)],
  [f('F', 6), f('R', 4)], [f('F', 4), f('L', 6)], [f('B', 6), f('L', 4)], [f('B', 4), f('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

// Axes: +x=R, -x=L, +y=U, -y=D, +z=F, -z=B.
const FACE_NORMAL = {
  U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1],
  D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1],
};
const NORMAL_FACE = new Map(Object.entries(FACE_NORMAL).map(([k, v]) => [v.join(','), k]));
const CORNER_POS = [
  [1, 1, 1], [-1, 1, 1], [-1, 1, -1], [1, 1, -1],
  [1, -1, 1], [-1, -1, 1], [-1, -1, -1], [1, -1, -1],
];
const EDGE_POS = [
  [1, 1, 0], [0, 1, 1], [-1, 1, 0], [0, 1, -1],
  [1, -1, 0], [0, -1, 1], [-1, -1, 0], [0, -1, -1],
  [1, 0, 1], [-1, 0, 1], [-1, 0, -1], [1, 0, -1],
];

const FACELET_INFO = new Array(54);
for (let i = 0; i < 6; i++) {
  const n = FACE_NORMAL[FACES[i]];
  FACELET_INFO[9 * i + 4] = { pos: n, normal: n };
}
for (let i = 0; i < 8; i++) {
  for (let n = 0; n < 3; n++) {
    FACELET_INFO[CORNER_FACELET[i][n]] = { pos: CORNER_POS[i], normal: FACE_NORMAL[CORNER_COLOR[i][n]] };
  }
}
for (let i = 0; i < 12; i++) {
  for (let n = 0; n < 2; n++) {
    FACELET_INFO[EDGE_FACELET[i][n]] = { pos: EDGE_POS[i], normal: FACE_NORMAL[EDGE_COLOR[i][n]] };
  }
}
const INFO_INDEX = new Map(FACELET_INFO.map((info, idx) => [info.pos.join(',') + '|' + info.normal.join(','), idx]));

function applyMat(m, v) {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}
function det3(m) {
  return m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
    - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
    + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
}

/** All 24 rotation matrices (signed permutation matrices with determinant +1). */
export const ROTATIONS = (() => {
  const out = [];
  const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const p of perms) {
    for (let s = 0; s < 8; s++) {
      const signs = [(s & 1) ? -1 : 1, (s & 2) ? -1 : 1, (s & 4) ? -1 : 1];
      const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (let row = 0; row < 3; row++) m[row][p[row]] = signs[row];
      if (det3(m) === 1) out.push(m);
    }
  }
  return out;
})();

/**
 * The conjugate of `cube` by rotation matrix `m`: rotate every facelet, then rename
 * colours so the centres are standard again. Returns {cube, mapBack} where mapBack
 * turns a move number of the conjugate into the move number of the original cube.
 */
export function conjugate(cube, m) {
  const facelets = cube.toFacelets();
  const rotated = new Array(54);
  for (let idx = 0; idx < 54; idx++) {
    const info = FACELET_INFO[idx];
    const pos2 = applyMat(m, info.pos);
    const nor2 = applyMat(m, info.normal);
    rotated[INFO_INDEX.get(pos2.join(',') + '|' + nor2.join(','))] = facelets[idx];
  }
  const rename = {};
  for (let i = 0; i < 6; i++) rename[rotated[9 * i + 4]] = FACES[i];
  const renamed = rotated.map((c) => rename[c]).join('');
  const conj = Cube.fromFacelets(renamed);
  if (conj === null) throw new Error('conjugate produced no cube');
  // A move on face f' of the conjugate is the move on face R^-1(f') of the original.
  const faceBack = new Array(6);
  for (let i = 0; i < 6; i++) {
    const nor = FACE_NORMAL[FACES[i]];
    const back = [
      m[0][0] * nor[0] + m[1][0] * nor[1] + m[2][0] * nor[2],
      m[0][1] * nor[0] + m[1][1] * nor[1] + m[2][1] * nor[2],
      m[0][2] * nor[0] + m[1][2] * nor[1] + m[2][2] * nor[2],
    ];
    faceBack[i] = FACES.indexOf(NORMAL_FACE.get(back.join(',')));
  }
  const mapBack = (move) => faceBack[(move / 3) | 0] * 3 + (move % 3);
  return { cube: conj, mapBack };
}

/** The inverse cube: cubie permutations inverted, twists negated. */
export function invertCube(cube) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) {
    const j = cube.cp[i];
    inv.cp[j] = i;
    inv.co[j] = (3 - cube.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    const j = cube.ep[i];
    inv.ep[j] = i;
    inv.eo[j] = cube.eo[i];
  }
  return inv;
}

/** The inverse of a move sequence (reversed, each turn inverted). */
export function invertMoves(moves) {
  const out = [];
  for (let i = moves.length - 1; i >= 0; i--) {
    out.push(((moves[i] / 3) | 0) * 3 + (2 - (moves[i] % 3)));
  }
  return out;
}

/** Merges adjacent turns of the same face (turns add mod 4, full turns vanish). */
export function simplifyMoves(moves) {
  const stack = [];
  for (const mv of moves) {
    const face = (mv / 3) | 0;
    let turns = (mv % 3) + 1;
    if (stack.length > 0 && ((stack[stack.length - 1] / 3) | 0) === face) {
      turns = ((stack.pop() % 3) + 1 + turns) % 4;
      if (turns === 0) continue;
    }
    stack.push(face * 3 + (turns - 1));
  }
  return stack;
}
