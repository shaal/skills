#!/usr/bin/env node
/**
 * Zero-dependency codebase complexity & typing audit script.
 *
 * Usage:
 *   node audit-metrics.mjs [dir ...] [--top N] [--json]
 *
 * Scans non-test source files (.ts, .tsx, .js, .jsx, .mjs, .cjs) and reports:
 * - Total non-test files, LOC, and branch tokens
 * - Loose `{ success: boolean }` shapes, `as unknown as` casts, and `: any` / `as any`
 * - Top N largest files by LOC with branch and cast density
 */
import fs from 'node:fs';
import path from 'node:path';

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '.next',
  '.open-next',
  '.vercel',
  '.wrangler',
  'dist',
  'build',
  'out',
  'coverage',
  'playwright-report',
  'test-results',
  'tests',
  '__tests__',
  'e2e',
]);

const SOURCE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const TEST_FILE = /\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs)$/;
const BRANCH_RE = /\b(if|else if|switch|case|catch)\b|\?\?|\|\||&&|\?(?=[^:?.]+:)/g;
const LOOSE_SUCCESS_RE = /\bsuccess\s*:\s*boolean\b/g;
const UNKNOWN_AS_RE = /\bas\s+unknown\s+as\b/g;
const ANY_RE = /:\s*any\b|\bas\s+any\b/g;

function parseArgs(argv) {
  const dirs = [];
  let top = 25;
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') json = true;
    else if (arg === '--top' && argv[i + 1]) top = Number(argv[++i]) || 25;
    else if (!arg.startsWith('-')) dirs.push(arg);
  }
  return { dirs: dirs.length > 0 ? dirs : ['.'], top, json };
}

function walk(dir, files) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, files);
    } else if (SOURCE_EXT.test(entry.name) && !TEST_FILE.test(entry.name)) {
      files.push(full);
    }
  }
}

function countMatches(text, regex) {
  const matches = text.match(regex);
  return matches ? matches.length : 0;
}

function analyzeFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  return {
    file: filePath,
    loc: content.split('\n').length,
    branches: countMatches(content, BRANCH_RE),
    looseSuccess: countMatches(content, LOOSE_SUCCESS_RE),
    chainedAsUnknownAs: countMatches(content, UNKNOWN_AS_RE),
    explicitAny: countMatches(content, ANY_RE),
  };
}

const { dirs, top, json } = parseArgs(process.argv.slice(2));
const filePaths = [];
for (const dir of dirs) walk(dir, filePaths);

const records = filePaths.map(analyzeFile);
const summary = {
  nonTestFiles: records.length,
  nonTestLoc: records.reduce((s, r) => s + r.loc, 0),
  branchTokens: records.reduce((s, r) => s + r.branches, 0),
  looseSuccessBoolean: records.reduce((s, r) => s + r.looseSuccess, 0),
  chainedAsUnknownAs: records.reduce((s, r) => s + r.chainedAsUnknownAs, 0),
  explicitAny: records.reduce((s, r) => s + r.explicitAny, 0),
};

const topFiles = [...records].sort((a, b) => b.loc - a.loc).slice(0, top);

if (json) {
  console.log(JSON.stringify({ summary, topFiles }, null, 2));
  process.exit(0);
}

console.log('=== Codebase Audit Summary ===');
console.log(JSON.stringify(summary, null, 2));
console.log(`\n--- Top ${topFiles.length} Largest Non-Test Files ---`);
for (const r of topFiles) {
  console.log(
    `${String(r.loc).padStart(5)} LOC | ${String(r.branches).padStart(4)} br | ` +
      `${String(r.looseSuccess).padStart(2)} succ:bool | ` +
      `${String(r.chainedAsUnknownAs).padStart(2)} unk-as | ` +
      `${String(r.explicitAny).padStart(2)} any | ${r.file}`,
  );
}
