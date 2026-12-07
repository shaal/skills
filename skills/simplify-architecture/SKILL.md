---
name: simplify-architecture
description: >-
  Audit a codebase's big-picture abstractions, ruthlessly cut branches and LOC
  without degrading UX, introduce strictly typed discriminated unions, and
  install deterministic AI-agent linting guardrails. Use when the user asks to
  question abstractions, radically simplify a codebase, reduce branches/LOC,
  replace loose boolean result bags with discriminated unions, or add AI linting
  rules.
---

# Simplify Architecture

> **Core mandate:** Question every single big picture abstraction, and ruthlessly cut the number of branches and LOC by 2-4x. Have extreme simplicity, strictly typed code, discriminated unions, and look up AI linting rules.

Paths in this skill are relative to the skill's own folder. Run the bundled audit script by path: `node <skill_dir>/scripts/audit-metrics.mjs`.

## Guiding principles

1. **Question big abstractions first, not formatting.** Deleting retired services, unused packages, duplicate SDK wrappers, dead files, and redundant layers yields 10x more simplification than micro-tweaking syntax.
2. **Never degrade UX or production performance.** Before cutting a complex subsystem (edge fast paths, caching layers, calibrated renderers, idempotency/reconciliation loops), explicitly weigh whether it protects latency, UX, or money/data safety. Present keep-vs-cut trade-offs to the user before removing user-facing optimizations.
3. **Replace soft prose with hard guardrails.** AI coding agents ignore markdown instructions over long loops; enforce complexity ceilings, file/function size caps, discriminated unions, and banned casts via ESLint, strict TypeScript, and a fast architecture check script.
4. **Ship in verified waves.** Refactor one bounded domain at a time, ratchet every touched file into the strict lint tier, and run typecheck, lint, and targeted tests after every wave.
5. **Respect repo authorization boundaries.** Do not commit, push, or merge unless the user's request or active workflow authorizes it.

## Phase 0 — Baseline & abstraction audit

Before editing code:

1. **Capture baseline metrics** with the bundled script:
   ```sh
   node <skill_dir>/scripts/audit-metrics.mjs
   ```
   Record: non-test file count, non-test LOC, branch tokens, loose `{ success: boolean }` bags, `as unknown as` casts, `: any` count, and the top 25 largest non-test files.
2. **Check current AI linting practices** if the ecosystem or stack has newer tools (e.g., Oxlint, Biome, Knip, strict `typescript-eslint`, custom AST rules) and review [`references/ai-lint-guardrails.md`](references/ai-lint-guardrails.md).
3. **Audit big-picture abstractions**:
   - Retired/dead packages, services, dependencies, CI jobs, and zero-import files.
   - Duplicated infrastructure (multiple SDK client constructors, duplicated session/cookie codecs, repeated auth/rate-limit boilerplate).
   - Monolithic files (>500 LOC or >80 branch tokens) mixing validation, DB persistence, external API calls, and error formatting.
   - Loose return/state bags (`{ success: boolean; data?: T; error?: string }`, boolean flag explosions permitting impossible states).
   - Chained type laundering (`as unknown as T`) and `any` escape hatches.
   - AST/security/contract tests in the repo that constrain where guards or SDK calls must live (read these before decomposing files so you preserve every security invariant).
4. **Present a concise wave plan** listing:
   - What to cut immediately (dead code, duplicate abstractions).
   - What to keep intact (UX/performance-critical systems) and why.
   - The ordered waves to execute.
   Wait for user alignment only when a cut involves a real product or UX trade-off; otherwise execute in verified waves.

## Wave 1 — Dead code, guardrails & discriminated unions

1. **Delete confirmed dead code first**: retired packages/services, unused dependencies, dead CI jobs, and zero-import orphan files (always grep repo-wide including tests, scripts, and CI configs before deleting).
2. **Install AI-agent guardrails** (see [`references/ai-lint-guardrails.md`](references/ai-lint-guardrails.md)):
   - Add a `STRICT_AI_FILES` ESLint tier (`complexity <= 10`, `max-depth <= 3`, `max-nested-callbacks <= 3`, `max-params <= 4`, `max-lines-per-function <= 60`, `max-lines <= 250`, `no-nested-ternary`, no `any`, no `as unknown as`, no `{ success: boolean }`).
   - Enable `noImplicitReturns` and `noFallthroughCasesInSwitch` in `tsconfig.json`, and create a `tsconfig.strict.json` leaf ratchet (`noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters`, `exactOptionalPropertyTypes`).
   - Add a fast `check:arch` script enforcing banned patterns and printing live metrics.
3. **Introduce `Result<T, E>` / `ActionResult` primitives** (`ok`, `err`, `assertNever`) and convert internal `{ success: boolean }` bags to discriminated unions. Once internal occurrences hit zero, enforce the ban repo-wide in ESLint and `check:arch`.
4. **Consolidate duplicated SDK/client factories and shared codecs** (e.g., single Stripe/API client factory, shared session/cookie codec across Worker/middleware/server). Lock single-factory invariants in ESLint.
5. **Verify**: run `check:arch`, `typecheck`, `lint`, and tests for touched domains.

## Waves 2–3 — Decompose top monoliths under strict guardrails

Target the highest-LOC / highest-branch files from the Phase 0 audit (typically webhooks, payment/checkout flows, admin facades, external provider submission loops, and fulfillment pipelines):

1. **Read tests and security contracts first.** Note positional DB mocks, module mocks, and AST security tests (for example, rules requiring auth guards or money-moving calls to stay directly inside top-level exported handlers).
2. **Replace branch ladders with discriminated unions & dispatch tables.** Turn nested `if/else` chains and sentinel nulls into explicit tagged outcomes (`{ kind: 'skip' } | { kind: 'retry'; ... } | { kind: 'settled'; ... }`) handled with exhaustive `assertNever`.
3. **Deduplicate parallel paths.** Unify copy-pasted flows (e.g., $0 vs paid order persistence, reconcile vs fresh-create confirmation, sequential `COUNT(*)` queries collapsed into conditional `SUM(CASE WHEN ...)` aggregations).
4. **Preserve error & lease semantics.** When extracting helpers out of a `try/catch` that tracks a lease or claim token, pass a callback or split the claim step so the `catch` handler still sees the token if a subsequent step throws.
5. **Ratchet every new and refactored file into `STRICT_AI_FILES`** and confirm 0 ESLint errors before moving on.
6. **Verify after each wave**: run `typecheck`, `lint`, and both unit and integration tests for the refactored domain.

## Wave 4 — State cleanup, cast burn-down & full verification

1. **Separate static data from runtime state** (e.g., move large static catalogs/presets out of Zustand/Redux store files, re-exporting for compatibility where needed, and delete dead stores/exports). Ratchet the slimmed store into `STRICT_AI_FILES`.
2. **Burn down `as unknown as` casts**:
   - Widen overly narrow parameter types instead of casting at call sites.
   - Replace blind casts with `'prop' in obj` type guards, `Reflect.get`/`Reflect.set`, or Zod parsing.
   - Type non-empty batch tuples (`[first, ...rest]`) properly instead of casting arrays to driver tuple types.
   - Leave low-level boundary casts (ORM driver adapters, Web Worker `self`, external wire types) alone if removing them would add fake boilerplate.
3. **Run the full verification gate**:
   - `check:arch` (0 violations)
   - Full `typecheck` (standard + `tsconfig.strict.json`)
   - Full `lint` (0 errors across the repo and all `STRICT_AI_FILES`)
   - Production build (`next build` / workspace build)
   - **Full** unit test suite AND **full** integration test suite (not just targeted subsets — unified factories often surface partial mocks in unrelated integration tests).

## Final report

Deliver a concise before/after table comparing:
- Non-test files and LOC (plus net tracked diff)
- Branch tokens
- Loose `{ success: boolean }` bags
- Duplicated SDK/client factories
- `as unknown as` casts
- Modules locked under `STRICT_AI_FILES`

Include every verification command and pass count, any abstractions intentionally preserved for UX/performance, and (if uncommitted) suggested git commands.
