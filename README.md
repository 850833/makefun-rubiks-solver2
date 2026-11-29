# makefun-rubiks-solver

Entry for make.fun bounty `rubiks-cube-solver-01-run-20261129`: a Node 22 program
(`main.ts`) that reads `/input/<id>/cube.txt` and writes `/output/<id>/solution.txt`.

Kociemba two-phase search (twist/flip/slice coordinates, BFS pruning tables) run from
25 views of each cube — the cube, its inverse, and its whole-cube rotations — under a
fixed budget of 45M search nodes per cube (no wall clock, deterministic output). The
shortest solution found wins. Cubie model and two-phase tables derive from cubejs
1.3.2 (MIT; see NOTICE). Licensed MIT (see LICENSE).
