// Merges i18n/<lang>/<namespace>.json into public/assets/i18n/<lang>.json and fails if languages diverge.
// Usage: node scripts/build-i18n.mjs [--watch]
import { readdirSync, readFileSync, writeFileSync, mkdirSync, watch } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'i18n');
const out = join(root, 'public', 'assets', 'i18n');
const langs = ['bs-BA', 'en-US'];

function keys(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

function build() {
  const merged = {};
  for (const lang of langs) {
    merged[lang] = {};
    for (const file of readdirSync(join(src, lang))
      .filter((f) => f.endsWith('.json'))
      .sort()) {
      const ns = file.replace(/\.json$/, '');
      try {
        merged[lang][ns] = JSON.parse(readFileSync(join(src, lang, file), 'utf8'));
      } catch (e) {
        throw new Error(`Invalid JSON in i18n/${lang}/${file}: ${e.message}`);
      }
    }
  }
  const [a, b] = langs.map((l) => new Set(keys(merged[l])));
  const missingInB = [...a].filter((k) => !b.has(k));
  const missingInA = [...b].filter((k) => !a.has(k));
  if (missingInA.length || missingInB.length) {
    throw new Error(
      `Translation keys differ.\n  missing in ${langs[1]}: ${missingInB.join(', ') || '-'}\n  missing in ${langs[0]}: ${missingInA.join(', ') || '-'}`,
    );
  }
  mkdirSync(out, { recursive: true });
  for (const lang of langs)
    writeFileSync(join(out, `${lang}.json`), JSON.stringify(merged[lang], null, 2) + '\n');
  console.log(`i18n: ${a.size} keys x ${langs.length} languages`);
}

try {
  build();
} catch (e) {
  console.error(e.message);
  if (!process.argv.includes('--watch')) process.exit(1);
}
if (process.argv.includes('--watch')) {
  let timer;
  watch(src, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        build();
      } catch (e) {
        console.error(e.message);
      }
    }, 150);
  });
}
