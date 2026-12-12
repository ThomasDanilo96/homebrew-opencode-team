#!/usr/bin/env node
// Deterministic documentation drift check: no model, no network, no writes.
// Lists the repository paths that AGENTS.md, CLAUDE.md and docs/**/*.md cite in
// backticks but that no longer exist. Usage: docdrift.mjs [repository-root]
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

// A folder/file path whose first folder exists in the repository; model names, fixtures
// and bare file names of the text are not checked.
const PATH = /^[\w.@-][\w.@/-]*\/[\w.@-]+\/?$/;

export function citedPaths(markdown, root) {
  const found = new Set();
  for (const [, span] of markdown.matchAll(/`([^`\n]+)`/g)) {
    for (const word of span.split(/\s+/)) {
      const token = word.replace(/[:,;.)]+$/, '').replace(/^\.\//, '').replace(/[:#]\d+.*$/, '');
      if (!PATH.test(token) || /^(?:https?|www)\b|\.\.|^\/|^~/.test(token)) continue;
      if (existsSync(join(root, token.split('/')[0]))) found.add(token);
    }
  }
  return [...found];
}

export function drift(root) {
  const files = [];
  const walk = dir => { try { for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) walk(join(dir, entry.name)); else if (entry.name.endsWith('.md')) files.push(join(dir, entry.name)); } } catch { /* absent */ } };
  for (const name of ['AGENTS.md', 'CLAUDE.md']) if (existsSync(join(root, name))) files.push(join(root, name));
  walk(join(root, 'docs'));
  const missing = [];
  for (const file of files) {
    for (const token of citedPaths(readFileSync(file, 'utf8'), root)) {
      // Resolved from the repository root, or from the page that cites it.
      if (!existsSync(join(root, token)) && !existsSync(join(dirname(file), token))) missing.push(`${relative(root, file)}: ${token}`);
    }
  }
  return missing;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const root = realpathSync(process.argv[2] ?? execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim());
  const missing = drift(root);
  console.log(missing.length ? `Percorsi citati ma non trovati:\n${missing.join('\n')}` : 'Nessuna deriva: tutti i percorsi citati esistono.');
  process.exit(missing.length ? 1 : 0);
}
