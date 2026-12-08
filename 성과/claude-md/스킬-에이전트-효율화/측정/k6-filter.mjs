// 커밋이 더한 줄에 걸린 발견만 남긴다
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { getPattern } from '/Users/seednpc31/.claude/skills/slop-scorecard/scripts/catalog.mjs';

const S = '/private/tmp/claude-501/s/672612761309/scratchpad/k6';
const targets = [
  { name: 'outbox', scopes: ['src', 'test'] },
  { name: 'sg2691', scopes: ['src', 'tests'] },
];

function addedLines(diffText) {
  const map = new Map();
  let file = null;
  for (const line of diffText.split('\n')) {
    if (line.startsWith('+++ ')) {
      file = line.slice(4).replace(/^b\//, '');
      if (!map.has(file)) map.set(file, new Set());
    } else if (line.startsWith('@@') && file) {
      const m = line.match(/\+(\d+)(?:,(\d+))?/);
      const start = Number(m[1]);
      const count = m[2] === undefined ? 1 : Number(m[2]);
      for (let i = 0; i < count; i++) map.get(file).add(start + i);
    }
  }
  return map;
}

const summary = {};
for (const t of targets) {
  const added = addedLines(readFileSync(join(S, `${t.name}.diff`), 'utf8'));
  let lines = 0;
  const mech = [];
  const cand = [];
  const files = [];
  for (const scope of t.scopes) {
    const dir = join(S, t.name, 'docs/slop-report', `2026-12-07_${scope}`);
    const f = JSON.parse(readFileSync(join(dir, 'findings.json'), 'utf8'));
    for (const file of f.files) {
      const set = added.get(file.path) ?? new Set();
      const src = readFileSync(join(S, t.name, file.path), 'utf8').split('\n');
      const nonBlank = [...set].filter((n) => (src[n - 1] ?? '').trim() !== '').length;
      lines += nonBlank;
      files.push({ path: file.path, test: file.test, addedNonBlank: nonBlank, ranges: [...set].sort((a, b) => a - b) });
    }
    const inAdded = (x) => (added.get(x.file) ?? new Set()).has(x.line);
    mech.push(...f.mechanical.filter(inAdded));
    cand.push(...f.candidates.filter(inAdded));
  }
  const weight = mech.reduce((s, x) => s + (getPattern(x.id)?.weight ?? 0), 0);
  const byId = {};
  for (const x of mech) {
    const p = getPattern(x.id);
    byId[x.id] ??= { name: p.name, weight: p.weight, count: 0, total: 0 };
    byId[x.id].count++;
    byId[x.id].total += p.weight;
  }
  summary[t.name] = {
    addedNonBlankLines: lines,
    mechanicalCount: mech.length,
    mechanicalWeight: weight,
    mechanicalPer1k: Math.round((weight / (lines / 1000)) * 10) / 10,
    explosive: mech.filter((x) => getPattern(x.id).weight === 5),
    byId,
    candidates: cand,
  };
  writeFileSync(join(S, `${t.name}-added.json`), JSON.stringify({ files, mechanical: mech, candidates: cand }, null, 2));
}
console.log(JSON.stringify(summary, null, 1));
