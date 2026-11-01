#!/usr/bin/env node
/**
 * Lists translation keys used in src/ but missing from the hi / te catalogs, and
 * t() calls whose key can't be checked (not a string literal).
 *
 *   node scripts/i18n-check.js            # all namespaces
 *   node scripts/i18n-check.js teacher    # one namespace
 *
 * A file's namespace is the one in its useT('<ns>') call ('common' if none);
 * translate('<ns>', '...') names it per call. Exit code 1 when anything is missing.
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const only = process.argv[2];
const LANGS = ['hi', 'te'];
const cat = {};
for (const l of LANGS) {
  cat[l] = {};
  for (const f of fs.readdirSync(path.join(root, 'src/i18n/locales', l))) {
    cat[l][f.replace('.json', '')] = JSON.parse(fs.readFileSync(path.join(root, 'src/i18n/locales', l, f), 'utf8'));
  }
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(e.name) && !p.includes(`${path.sep}i18n${path.sep}`)) out.push(p);
  }
  return out;
}

// '...' or "..." literal with escapes; returns the decoded text.
const STR = String.raw`'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"`;
const decode = (s) => JSON.parse('"' + s.replace(/\\'/g, "'").replace(/"/g, '\\"').replace(/\\\\"/g, '\\"') + '"');
const CTX = new RegExp(String.raw`^\s*,\s*\{[^}]*?\bctx\s*:\s*(?:${STR})`);

const missing = [];
const dynamic = [];
for (const file of walk(path.join(root, 'src'))) {
  const src = fs.readFileSync(file, 'utf8');
  const nsDecl = src.match(/useT\(\s*'(\w+)'\s*\)/);
  const fileNs = nsDecl ? nsDecl[1] : 'common';
  const rel = path.relative(root, file);
  // t( '...' ) and translate('ns', '...')
  const callRe = new RegExp(String.raw`\b(?:t\(|translate\(\s*'(\w+)'\s*,)\s*(?:${STR}|(\S))`, 'g');
  let m;
  while ((m = callRe.exec(src))) {
    const ns = m[1] || fileNs;
    if (only && ns !== only) continue;
    const raw = m[2] ?? m[3];
    const line = src.slice(0, m.index).split('\n').length;
    if (raw === undefined) {
      // Conditional keys like t(n === 1 ? 'a' : 'b') are fine; flag template literals / variables.
      if (m[4] === '`') dynamic.push(`${rel}:${line}`);
      continue;
    }
    let text;
    try { text = decode(raw); } catch { text = raw; }
    const after = src.slice(callRe.lastIndex);
    const c = after.match(CTX);
    const ctx = c ? decode(c[1] ?? c[2]) : null;
    const key = ctx ? `${text}|${ctx}` : text;
    for (const l of LANGS) {
      const has = (k) => cat[l][ns]?.[k] !== undefined || cat[l].common?.[k] !== undefined;
      if (!has(key) && !(ctx && has(text))) missing.push(`${l} ${ns} ${rel}:${line} ${JSON.stringify(key)}`);
    }
  }
}

for (const m of missing) console.log('missing', m);
for (const d of dynamic) console.log('dynamic key (template literal)', d);
console.log(`${missing.length} missing, ${dynamic.length} dynamic`);
process.exit(missing.length || dynamic.length ? 1 : 0);
