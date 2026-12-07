# AI-Agent Linting & Strict TypeScript Guardrails

Markdown instructions (`AGENTS.md`, `CLAUDE.md`) are soft guidance that coding agents drift from in long loops. Deterministic compiler, linter, and architecture checks enforce simplicity and type safety on every edit.

Use a **ratchet strategy**: turn strict rules on immediately for newly created and refactored modules (`STRICT_AI_FILES` and `tsconfig.strict.json`) and add repo-wide bans once the baseline hits zero, rather than breaking hundreds of untouched legacy files at once.

## 1. ESLint `STRICT_AI_FILES` Tier (Flat Config)

Add a strict tier to `eslint.config.mjs` and expand `STRICT_AI_FILES` in every refactoring wave:

```js
export const STRICT_AI_FILES = [
  "lib/result.ts",
  // Ratchet refactored modules in wave by wave:
  // "lib/auth/session-codec.ts",
  // "lib/payments/**/*.ts",
];

// Inside the exported flat config array:
{
  files: STRICT_AI_FILES,
  rules: {
    "complexity": ["error", { max: 10 }],
    "max-depth": ["error", { max: 3 }],
    "max-nested-callbacks": ["error", 3],
    "max-params": ["error", 4],
    "max-lines-per-function": [
      "error",
      { max: 60, skipBlankLines: true, skipComments: true },
    ],
    "max-lines": [
      "error",
      { max: 250, skipBlankLines: true, skipComments: true },
    ],
    "no-nested-ternary": "error",
    "@typescript-eslint/no-explicit-any": "error",
    "@typescript-eslint/no-unused-vars": [
      "error",
      {
        argsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
        caughtErrorsIgnorePattern: "^_",
      },
    ],
    "@typescript-eslint/consistent-type-assertions": [
      "error",
      { assertionStyle: "as", objectLiteralTypeAssertions: "never" },
    ],
    "no-restricted-syntax": [
      "error",
      {
        selector:
          'TSAsExpression > TSAsExpression[typeAnnotation.type="TSUnknownKeyword"]',
        message:
          "Do not chain `as unknown as T`. Narrow with a type guard or parse with Zod.",
      },
      {
        selector:
          'TSPropertySignature[key.name="success"][typeAnnotation.typeAnnotation.type="TSBooleanKeyword"]',
        message:
          "Use a discriminated union (`Result<T, E>` or `{ success: true; ... } | { success: false; error: string }`) instead of `{ success: boolean }`.",
      },
    ],
  },
}
```

### Repo-Wide Invariant Bans

Once a pattern reaches zero across the codebase (for example, internal `{ success: boolean }` bags or duplicated SDK client constructors like `new Stripe(...)`), lock it in repo-wide with a narrow `ignores` list only for external wire contracts or the single factory file:

```js
{
  files: ["app/**/*.{ts,tsx}", "lib/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
  ignores: ["lib/stripe/server-client.ts"],
  rules: {
    "no-restricted-syntax": [
      "error",
      {
        selector: 'NewExpression[callee.name="Stripe"]',
        message: "Use getStripeServerClient() instead of instantiating Stripe directly.",
      },
      {
        selector:
          'TSPropertySignature[key.name="success"][typeAnnotation.typeAnnotation.type="TSBooleanKeyword"]',
        message: "Use a discriminated union instead of `{ success: boolean }`.",
      },
    ],
  },
}
```

## 2. Strict TypeScript Ratchet

1. Enable repo-wide low-noise flags in `tsconfig.json`:
   - `"noImplicitReturns": true`
   - `"noFallthroughCasesInSwitch": true`
2. Add a sibling `tsconfig.strict.json` for strict leaf modules (avoid pulling in transitive legacy files until they are refactored):

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "noUncheckedIndexedAccess": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "exactOptionalPropertyTypes": true
  },
  "include": [
    "lib/result.ts"
  ]
}
```

Wire `typecheck` in `package.json` to run both:

```json
"typecheck": "tsc --noEmit && tsc -p tsconfig.strict.json --noEmit"
```

Note: omit `noPropertyAccessFromIndexSignature` if code accesses `process.env.FOO` with dot notation.

## 3. Discriminated Union Primitives (`lib/result.ts`)

Provide tiny, zero-dependency primitives so internal boundaries never return loose `{ success: boolean; data?: T; error?: string }` bags:

```ts
export type Result<T, E = string> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export type ActionResult<Data extends Record<string, unknown> = Record<string, never>, E = string> =
  | ({ readonly success: true } & Data)
  | { readonly success: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

export function assertNever(value: never, context = 'Unexpected value'): never {
  throw new Error(`${context}: ${JSON.stringify(value)}`);
}
```

Use `assertNever` in exhaustive `switch` / branch chains on discriminated unions so adding a new variant fails compilation at every unhandled call site.

## 4. Automated Architecture Check (`scripts/check-architecture.mjs`)

Add a fast (`<1s`) script invoked by `pnpm check:arch` (and CI) that:
- Asserts deleted/retired packages stay deleted.
- Asserts banned patterns (duplicate SDK factories, loose `{ success: boolean }`) stay at zero.
- Prints current non-test LOC, branch tokens, and `as unknown as` counts so regressions are visible in PRs.

## 5. Additional Tooling Worth Checking

When starting on a fresh repository, also consider (if they fit the stack):
- **Knip** (`npx knip`) — finds unused files, dependencies, and exports across workspaces.
- **Oxlint / Biome** — fast Rust-based linters when ESLint latency slows down agent loops.
- **Dependency Cruiser** — enforces layered module boundaries (e.g., `ui` cannot import `db` directly).
