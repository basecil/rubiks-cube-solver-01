# BUILD.md — rubiks-cube-solver-01 (make.fun, $175, top 50 paid)

## Competition (verified live 2026-11-29 ~03:05 WITA via API)
- Slug: `rubiks-cube-solver-01-run-20261129` — "Build the best Rubik's Cube solver, 29 November 2026"
- Pot $175, top 50 paid: 1st $35, 2nd $20, 3rd $14, 4th $11, 5th $7, 6–7 $5, 8–10 $4, 11–14 $3, 15–32 $2, 33–50 $1.
- **Entries open 2026-11-29 20:00 WITA, close 2026-12-02 20:00 WITA.** Final phase starts 2026-12-02 20:10 WITA; scored set drawn from drand round 34470012. Results due by 2026-12-09.
- Board at detection: **0 submissions, empty leaderboard** — no top entries to study; the winning pattern is defined by the house baseline + the named public tools (min2phase, Cube Explorer, kociemba, cube20 optimal).
- Grading: deterministic/test-graded (harness program/v1). Score = 1000 × mean checker points over 10 cubes, max 1,000,000. Tie-break: smaller entry size, then earlier receipt. **Reward needs score STRICTLY above the house baseline (two-phase 1.0.0).**
- Scoring per cube: solved = 200 + 800 × min(1, par/moves)², par = scramble_len − 2 (14–16). Unsolved = 0. At/under par = 1000; par+1 (par 15) ≈ 903; 22 moves ≈ 572.
- Runtime: `node /bot/main.ts` on Node 22, JS/TS only, nothing installed, no network, 1 CPU, 512 MB, **60 s wall for the whole set of 10**. Two executions must write identical bytes — **budget by WORK (node counts), never the clock; no Date.now(), no Math.random(), no env reads for variation.**
- IO: set holds i001–i010; each `/input/<id>/cube.txt` (54-letter facelet string, Kociemba order U,R,F,D,L,B); program writes `/output/<id>/solution.txt` (UTF-8, ≤1024 bytes, moves separated by whitespace), creating `/output/<id>/` itself. Env overrides `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` for local runs.
- Repo ≤ 1 MiB (1,048,576 bytes) total. Size counts every file's bytes + path bytes; a file byte-for-byte the kit's starter file at its path counts 0.

## Baseline measured (practice set, kit's own scorer — the number to beat)
- House baseline two-phase 1.0.0 (`first: true`, maxLength 22): solutions 21,22,22,22,22,22,22,22,22,21 → **score 564,967**, passed=1, answered=10, runtime 1.8 s local. Practice pars: 14×5, 15×3, 16×2 (mean 14.7).
- Score ladder (practice pars): 21 avg ≈ 565k (baseline) · 20 avg ≈ 633k · 19 avg ≈ 680k · 18 avg ≈ 735k · 17 avg ≈ 800k · 16 avg ≈ 882k · ≤par = 1,000k.

## Key finding (measured 2026-11-29, probes in /tmp/rubiks-exp*.mjs)
- The kit's own `twophase.mjs` `solve(cube, {maxLength, nodes, first})` ALREADY keeps searching after its first solution for shorter ones until a node budget is spent. The baseline just calls it with `{maxLength: 22, first: true}`. The improvement is the same module with a node budget instead of `first`.
- Node budget vs practice score (all 10 solved, local time): 5M/cube → **637,656** (2.4 s) · 20M/cube → **658,015** (9.2 s) · 50M/cube → **670,078** (24.3 s). Strong diminishing returns — more nodes is NOT the path to 18-average.
- first:true node costs: 14k–1.2M nodes/cube (cheap fallback). BUT a bare budgeted `solve()` can return null (budget spent before any solution: 200k → 4/10 null, 1M → 2/10 null) — **v1 MUST do two stages: stage 1 `first:true` (guaranteed solution), stage 2 budgeted search, keep the shorter, fall back to stage 1 on null.**
- Targeted `maxLength: 19` at 20M nodes is WORSE (only 3/10 found ≤19, rest null) — do not use maxLength targeting; use maxLength 22 + node budget.
- Server timing rule: local estimate ×3 for the grader (1 CPU). v1 (5M) ≈ 2.4 s local → ~7 s server: very safe. 20M ≈ 9.2 s → ~28 s: acceptable. 50M ≈ 24 s → ~73 s: EXCEEDS the 60 s wall — never ship 50M.

## Spec (what to build)
- **v1 (ship at open, 2026-11-29 20:00 WITA — simple 100/100 first):** two-stage solver per cube: stage 1 `solve(first:true, maxLength 22)`; stage 2 `solve(nodes: 5,000,000, maxLength 22)`; keep shorter, stage-1 fallback on null. Practice target ≥ 637k, passed=1, answered=10, local runtime ≤ 10 s. Vendored `cube.mjs` + `twophase.mjs` byte-identical from the kit + LICENSE + NOTICE (MIT, attribution preserved). `main.ts` authored in-session.
- **v2 (the real push, before the Dec 2 deadline):** a BETTER search, not more nodes. Candidates, in order — implement + measure each on practice AND held-out, keep only what improves both:
  1. Multi-ordering restarts: same search with deterministic permutations of the phase-1/phase-2 move order (NEXT1/NEXT2), budget split across orderings; keep best. (Needs a fork of the search internals — author it in-session.)
  2. Adaptive allocation: first pass 5M/cube for all 10, then spend a capped extra budget only on the worst-scoring cubes (deterministic order: points asc, then id).
  3. (Stretch only if 1–2 plateau and time remains) Optimal IDA* over the full cube with pattern-database heuristic — the only path to ~800k. High complexity; do not start it until v1+v2 are verified and submitted.
- **v2 target: practice ≥ 680k (19 avg) with local runtime ≤ 20 s.** If v2 cannot beat v1 on BOTH practice and held-out, ship v1's numbers as the final entry.
- Held-out validation (mandatory, dev score is an upper bound): generate a fresh 10-cube set with the kit generator (`program/generator/draw.ts` / `subject/generate.mjs` — read the kit docs; or hand-generate 16–18-move random scrambles with no cancelling neighbours via the kit's `cube.mjs` and verify with the scorer). Score our solver vs the baseline on it; ours must beat the baseline there too.
- Determinism: run the entry twice on the practice set, byte-compare all 10 solution files. Must match exactly.
- Verification: `node cli/makefun.mjs grade-local --kit <kit> --bot <repo> --driver process` (no docker on this VM). Record score, passed, answered, size bytes, runtime. Repo ≤ 1 MiB; smaller is better for the tie-break (tables computed at runtime, never shipped).
- Branding: README with the 3 live make.fun badges + link to the bounty page; GitHub About: homepage = bounty URL, topic `makefun`.
- Submit: NEVER submit without fom's explicit go in chat. Submit with `--system-prompt ~/workspace/system/system_prompt.md` and `--keypair ~/workspace/makefun/makefun-keypair.json` (escrowed entry — entry message must be signed). Max 10 submissions/entrant/day, 20 total; most recent before the deadline is final (Force_Last — never replace a stronger round with a weaker one).

## Kit / paths
- Kit: `~/workspace/makefun/rubiks-cube-solver-01-tools/rubiks-cube-solver-01-run-20261129-kit/` (tarball `kit.tar.gz` beside it). Baseline: `baselines/two-phase/` (cube.mjs, twophase.mjs, main.ts, LICENSE, NOTICE). Starter: `starter/main.ts`. Practice: `practice/input/i001..i010/cube.txt`, `practice/reference/manifest.json` (keys: L, par). Scorer: `program/scorer/score.ts` (env MAKEFUN_OUTPUT_DIR / MAKEFUN_REFERENCE_DIR / MAKEFUN_SCORES_DIR). CLI: `cli/makefun.mjs grade-local --kit . --bot <repo> --driver process`.
- Entry repo: `~/workspace/makefun/rubiks-cube-solver-01/` → GitHub `basecil/rubiks-cube-solver-01` (created 2026-11-29, public, empty). Git identity: `git -c user.name=basecil -c user.email=alfihanda2@gmail.com`.
- Tools dir: `~/workspace/makefun/rubiks-cube-solver-01-tools/` (probes /tmp/rubiks-exp*.mjs, baseline outputs /tmp/rubiks-out-baseline, scores /tmp/rubiks-scores-baseline).
- Freebuff 0.2.38 at `~/.npm-global/bin/freebuff`, login DONE as irvan A (irvana250@gmail.com). Build ONLY with Freebuff, person present in every session, recorded live. Method: `~/workspace/makefun/feature-list-method.md` (feature_list.json in this repo; sessions work it top-down, flip passes only after real verification; never delete/edit a feature).
- Method: `~/workspace/makefun/WIN-FIRST-METHOD.md` (Metode 6 langkah). Reviewers (review NEVER authors code): Gemini `~/workspace/gemini/credentials.json`, Groq `~/workspace/groq/credentials.json`, OmO `~/.local/bin/omo` via milionseek. All three MUST review before any submit recommendation.
- NEVER print the make.fun API key or any claim code. Do NOT touch make-minecraft-01 R2 (separate item).
