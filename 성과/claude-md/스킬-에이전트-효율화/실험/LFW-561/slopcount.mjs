// 사용: node slopcount.mjs <findings.json>... — 지정 파일 집합의 기계 검사 발견을 가중치별로 센다
import { readFileSync } from 'node:fs';
import { CATALOG } from '/Users/seednpc31/.claude/skills/slop-scorecard/scripts/catalog.mjs';
const w = Object.fromEntries(CATALOG.map((c) => [c.id, c.weight]));
const files = new Set(readFileSync(0, 'utf8').split('\n').filter(Boolean));
for (const p of process.argv.slice(2)) {
  const f = JSON.parse(readFileSync(p, 'utf8'));
  const hits = f.mechanical.filter((m) => files.has(m.file));
  const by = { 5: 0, 3: 0, 1: 0 };
  const ids = {};
  for (const m of hits) { by[w[m.id]] = (by[w[m.id]] ?? 0) + 1; ids[m.id] = (ids[m.id] ?? 0) + 1; }
  const lines = f.files.filter((x) => files.has(x.path)).reduce((s, x) => s + x.lines, 0);
  const score = hits.reduce((s, m) => s + (w[m.id] ?? 0), 0);
  console.log(`${p.split('/').slice(-3, -2)[0]}\tlines=${lines}\t💥(5)=${by[5]}\t☣(3)=${by[3]}\t(1)=${by[1]}\tweighted=${score}\t${JSON.stringify(ids)}`);
}
