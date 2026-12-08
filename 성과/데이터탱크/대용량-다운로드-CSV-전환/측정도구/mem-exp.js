// BE-865 메모리 시험. 모든 실행은 --max-old-space-size=476 (heap_size_limit 524MB, 운영과 동일) 로 돌린다.
// 사용: node mem-exp.js <mode> <arg...>
//   db-csv-now <센서수> <일수>        : 개발 DB에서 청크 1개를 getRawMany 처럼 통째로 받고, 지금 CsvStreamWriter 처럼 backpressure 없이 기록
//   db-csv-window <센서수> <일수> <창일수> : 같은 범위를 창 일수 단위로 나눠 받고, 창마다 backpressure 를 지키며 기록
//   db-csv-stream <센서수> <일수>     : mysql2 행 스트리밍 + backpressure 기록
//   syn-csv-window <총행수> <창행수>  : 합성 데이터로 창 행수 단위 생성 + backpressure 기록 (데이터 크기 키우기용)
require('dotenv').config({ path: '.env.local', quiet: true });
const fs = require('fs');
const path = require('path');
const os = require('os');
const mysql = require('mysql2/promise');
const mysqlCb = require('mysql2');

const mb = (b) => Math.round(b / 1024 / 1024);
let peakHeap = 0;
let peakRss = 0;
const sampler = setInterval(() => {
  const m = process.memoryUsage();
  if (m.heapUsed > peakHeap) peakHeap = m.heapUsed;
  if (m.rss > peakRss) peakRss = m.rss;
}, 5);

const sensors = JSON.parse(fs.readFileSync(path.join(__dirname, 'dev-sensors.json'), 'utf-8'));
const conf = {
  host: process.env.DB_LEAF_DEV_HOST, port: Number(process.env.DB_LEAF_DEV_PORT),
  user: process.env.DB_LEAF_DEV_USERNAME, password: process.env.DB_LEAF_DEV_PASSWORD,
  database: process.env.DB_LEAF_DEV_SCHEMA,
};
const SQL = `SELECT d.id as storeId, d.name as storeName, c.name as spaceName, b.name as slaveName,
  a.slaveId, a.masterId, a.slaveMacAddress, b.spaceId as spaceId, a.it, a.ih, a.batt, a.createdAt
  FROM slavelog a
  INNER JOIN slavedevice b ON a.slaveId = b.id AND b.deletedAt IS NULL
  INNER JOIN space c ON b.spaceId = c.id
  INNER JOIN store d ON c.storeId = d.id
  WHERE a.slaveId IN (?) AND a.createdAt >= ? AND a.createdAt <= ?
  ORDER BY d.id, c.id, a.slaveId, a.createdAt`;

const END = new Date('2026-12-03T23:59:59');
const fmt = (d) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};
const rangeOf = (days) => {
  const start = new Date(END.getTime() - days * 86400000 + 1000);
  return [start, END];
};

function escapeCell(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString();
  const s = String(v);
  return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
}
const line = (row, headers) => headers.map((h) => escapeCell(row[h])).join(',') + '\n';

function newFile(tag) {
  const p = path.join(os.tmpdir(), `be865-${tag}-${Date.now()}-${process.pid}.csv`);
  const s = fs.createWriteStream(p, { encoding: 'utf-8' });
  s.write('﻿');
  return { p, s };
}
const writeWithBackpressure = (s, text) =>
  s.write(text) ? Promise.resolve() : new Promise((r) => s.once('drain', r));
const end = (s) => new Promise((r) => s.end(r));

async function report(label, rows, filePath, t0) {
  clearInterval(sampler);
  const size = filePath ? mb(fs.statSync(filePath).size) : 0;
  if (filePath) fs.unlinkSync(filePath);
  const maxRss = Math.round(process.resourceUsage().maxRSS / 1024);
  console.log(`${label}\t행=${rows}\t힙최고=${mb(peakHeap)}MB(${Math.round((peakHeap / (524 * 1048576)) * 100)}%)\tRSS최고=${mb(peakRss)}MB\tmaxRSS=${maxRss}MB\t파일=${size}MB\t시간=${Math.round((Date.now() - t0) / 1000)}s`);
}

async function main() {
  const [mode, a1, a2, a3] = process.argv.slice(2);
  const t0 = Date.now();

  if (mode === 'db-csv-now') {
    const ids = sensors.slice(0, Number(a1)).map((x) => x.id);
    const [s, e] = rangeOf(Number(a2));
    const c = await mysql.createConnection(conf);
    const [rows] = await c.query(SQL, [ids, fmt(s), fmt(e)]);
    await c.end();
    const { p, s: ws } = newFile('now');
    const headers = Object.keys(rows[0]);
    ws.write(headers.join(',') + '\n');
    for (const r of rows) ws.write(line(r, headers)); // 지금 코드와 같이 backpressure 무시
    await end(ws);
    return report(`지금 CSV 경로(청크 통째로)`, rows.length, p, t0);
  }

  if (mode === 'db-csv-window') {
    const ids = sensors.slice(0, Number(a1)).map((x) => x.id);
    const days = Number(a2);
    const win = Number(a3);
    const c = await mysql.createConnection(conf);
    const { p, s: ws } = newFile('win');
    let headers = null;
    let total = 0;
    for (let d = days; d > 0; d -= win) {
      const s = new Date(END.getTime() - d * 86400000 + 1000);
      const e = new Date(Math.min(END.getTime(), s.getTime() + win * 86400000 - 1000));
      const [rows] = await c.query(SQL, [ids, fmt(s), fmt(e)]);
      if (!rows.length) continue;
      if (!headers) { headers = Object.keys(rows[0]); ws.write(headers.join(',') + '\n'); }
      for (const r of rows) await writeWithBackpressure(ws, line(r, headers));
      total += rows.length;
    }
    await c.end();
    await end(ws);
    return report(`창 ${win}일 + backpressure`, total, p, t0);
  }

  if (mode === 'db-csv-stream') {
    const ids = sensors.slice(0, Number(a1)).map((x) => x.id);
    const [s, e] = rangeOf(Number(a2));
    const c = mysqlCb.createConnection(conf);
    const { p, s: ws } = newFile('stream');
    let headers = null;
    let total = 0;
    await new Promise((resolve, reject) => {
      const q = c.query(SQL, [ids, fmt(s), fmt(e)]);
      q.on('error', reject);
      q.on('result', (r) => {
        if (!headers) { headers = Object.keys(r); ws.write(headers.join(',') + '\n'); }
        total++;
        if (!ws.write(line(r, headers))) { c.pause(); ws.once('drain', () => c.resume()); }
      });
      q.on('end', resolve);
    });
    c.end();
    await end(ws);
    return report(`행 스트리밍 + backpressure`, total, p, t0);
  }

  if (mode === 'syn-csv-window') {
    const total = Number(a1);
    const win = Number(a2);
    const { p, s: ws } = newFile('syn');
    const base = Date.now();
    let headers = null;
    for (let off = 0; off < total; off += win) {
      const rows = [];
      for (let i = off; i < Math.min(total, off + win); i++) {
        rows.push({ storeId: 1139, storeName: '신도림생활체육관', spaceName: '공간' + (i % 20), slaveName: '온습도센서' + (i % 50),
          slaveId: 54960 + (i % 50), masterId: 1000 + (i % 7), slaveMacAddress: 'AA:BB:CC:DD:' + String(i % 100).padStart(2, '0') + ':EE',
          spaceId: 3000 + (i % 20), it: '23.' + (i % 10), ih: '45.' + (i % 10), batt: 87, createdAt: new Date(base + i * 2500) });
      }
      await new Promise((r) => setImmediate(r)); // DB 조회 대기 자리
      if (!headers) { headers = Object.keys(rows[0]); ws.write(headers.join(',') + '\n'); }
      for (const r of rows) await writeWithBackpressure(ws, line(r, headers));
    }
    await end(ws);
    return report(`합성 창 ${win}행 + backpressure`, total, p, t0);
  }
  if (mode === 'db-xlsx-stream') {
    const ExcelJS = require('exceljs');
    const ids = sensors.slice(0, Number(a1)).map((x) => x.id);
    const [s, e] = rangeOf(Number(a2));
    const filePath = path.join(os.tmpdir(), `be865-xs-${Date.now()}-${process.pid}.xlsx`);
    const wb = new ExcelJS.stream.xlsx.WorkbookWriter({ filename: filePath, useSharedStrings: false, useStyles: false });
    const ws = wb.addWorksheet('raw');
    const c = mysqlCb.createConnection(conf);
    let headers = null;
    let total = 0;
    await new Promise((resolve, reject) => {
      const q = c.query(SQL, [ids, fmt(s), fmt(e)]);
      q.on('error', reject);
      q.on('result', (r) => {
        if (!headers) { headers = Object.keys(r); ws.addRow(headers).commit(); }
        ws.addRow(headers.map((h) => r[h])).commit();
        total++;
        if (total % Number(process.env.YIELD_EVERY || 20000) === 0) { c.pause(); setTimeout(() => c.resume(), Number(process.env.YIELD_MS || 0)); }
      });
      q.on('end', resolve);
    });
    c.end();
    ws.commit();
    await wb.commit();
    return report(`엑셀 스트리밍(exceljs) + 행 스트리밍`, total, filePath, t0);
  }
  if (mode === 'db-xlsx') {
    const XLSX = require('xlsx');
    const ids = sensors.slice(0, Number(a1)).map((x) => x.id);
    const [s, e] = rangeOf(Number(a2));
    const c = await mysql.createConnection(conf);
    const [rows] = await c.query(SQL, [ids, fmt(s), fmt(e)]);
    await c.end();
    const allRows = [];
    for (const r of rows) allRows.push(r);
    const headers = Object.keys(allRows[0]);
    const data = allRows.map((item) => headers.map((h) => item[h]));
    data.unshift(headers);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), 'raw');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    clearInterval(sampler);
    console.log(`엑셀 성공\t행=${allRows.length}\t파일=${mb(buf.length)}MB\tmaxRSS=${Math.round(process.resourceUsage().maxRSS / 1024)}MB`);
    return;
  }
  throw new Error('알 수 없는 mode');
}
main().catch((e) => { clearInterval(sampler); console.error('에러:', e.message); process.exit(1); });
