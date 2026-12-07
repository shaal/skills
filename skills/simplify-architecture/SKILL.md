---
name: simplify-architecture
description: >-
  Question every big-picture abstraction, ruthlessly cut branches and LOC,
  enforce strictly typed code with discriminated unions, and add AI linting
  rules.
---

# Simplify Architecture

Question every single big-picture abstraction, and ruthlessly cut the number of branches and LOC by 2-4x. Aim for extreme simplicity, strictly typed code, and discriminated unions. Look up current AI linting rules for the repo's language and stack, and enforce them deterministically.

## Guardrails

- **Protect UX and performance:** Before cutting a complex subsystem (edge fast paths, caches, renderers, idempotency), flag the trade-off and keep what materially protects user experience or safety.
- **Measure before and after:** Record baseline and final non-test files, LOC, branch count, and unsafe casts/loose boolean bags.
- **Work in verified waves:** Start with dead code and lint/type guardrails, then simplify monoliths one domain at a time. Run typecheck, lint, build, and the full test suite (unit + integration).
- **Respect repo boundaries:** Follow the repository's commit, push, and PR rules.
