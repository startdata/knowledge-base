// BE-865 메모리 시험. 모든 실행은 --max-old-space-size=476 (heap_size_limit 524MB, 운영과 동일) 로 돌린다.
// 사용: node mem-exp.js <mode> <arg...>
//   db-csv-now <센서수> <일수>        : 개발 DB에서 청크 1개를 getRawMany 처럼 통째로 받고, 지금 CsvStreamWriter 처럼 backpressure 없이 기록
//   db-csv-window <센서수> <일수> <창일수> : 같은 범위를 창 일수 단위로 나눠 받고, 창마다 backpressure 를 지키며 기록
//   db-csv-stream <센서수> <일수>     : mysql2 행 스트리밍 + backpressure 기록
//   syn-csv-window <총행수> <창행수>  : 합성 데이터로 창 행수 단위 생성 + backpressure 기록 (데이터 크기 키우기용)
//   sink-a|sink-b db <센서수> <일수>  : 계획 Phase 1. 개발 DB 행 스트림을 A(동시 기록)/B(10만 행까지 모았다가 정하기) 싱크에 넣는다
//   sink-a|sink-b syn <행수>          : 같은 비교를 합성 행으로 (100만 행 등)
//     환경변수: FORMAT=xlsx|csv(기본 xlsx), YIELD_MODE=none|immediate|sleep(기본 sleep), YIELD_EVERY(2000), YIELD_MS(5), KEEP=1(파일 남김)
//   upload-sim <파일경로>             : Slack files.uploadV2 처럼 파일을 Readable 로 읽어 Buffer.concat (B2 측정)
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
  if (mode === 'sink-a' || mode === 'sink-b') {
    const source = a1 === 'db' ? dbRows(Number(a2), Number(a3)) : synRows(Number(a2));
    const sink = mode === 'sink-a' ? new SinkA(FORMAT) : new SinkB(FORMAT);
    let n = 0;
    for await (const row of source) {
      await sink.write(row);
      if (++n % 1000 === 0) sample();
    }
    const r = await sink.finish();
    sample();
    clearInterval(sampler);
    const maxRss = Math.round(process.resourceUsage().maxRSS / 1024);
    const size = mb(fs.statSync(r.filePath).size);
    const check = r.format === 'csv' ? await verifyCsv(r.filePath, a1 === 'syn') : null;
    const leftovers = fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith(`be865-${mode === 'sink-a' ? 'a' : 'b'}-`) && f.includes(`-${process.pid}.`));
    console.log(
      `${mode}(${a1} ${[a2, a3].filter(Boolean).join(' ')})\t양보=${YIELD_MODE}/${YIELD_EVERY}/${YIELD_MS}ms\t행=${n}\t형식=${r.format}\t전환=${sink.switched}` +
        `\t힙최고=${mb(peakHeap)}MB(${Math.round((peakHeap / (524 * 1048576)) * 100)}%)\tRSS최고=${mb(peakRss)}MB\tmaxRSS=${maxRss}MB\t파일=${size}MB\t시간=${Math.round((Date.now() - t0) / 1000)}s` +
        (check ? `\tCSV행=${check.rows}(${check.rows === n ? '일치' : '불일치'})${check.ordered === null ? '' : `\t순서=${check.ordered ? '유지' : '깨짐'}`}` : '') +
        `\t남은파일=${leftovers.length - 1}`,
    );
    if (process.env.KEEP) console.log(`파일\t${r.filePath}`);
    else fs.unlinkSync(r.filePath);
    return;
  }

  if (mode === 'upload-sim') {
    // @slack/web-api 7.14.1 dist/file-upload.js 와 같은 방식: readable 이벤트로 모두 읽어 Buffer.concat
    const buf = await new Promise((resolve, reject) => {
      const chunks = [];
      const readable = fs.createReadStream(a1);
      readable.on('readable', () => {
        let chunk = readable.read();
        while (chunk !== null) {
          chunks.push(chunk);
          chunk = readable.read();
        }
        sample();
      });
      readable.on('end', () => resolve(Buffer.concat(chunks)));
      readable.on('error', reject);
    });
    sample();
    clearInterval(sampler);
    const maxRss = Math.round(process.resourceUsage().maxRSS / 1024);
    console.log(`upload-sim\t파일=${mb(buf.length)}MB\t힙최고=${mb(peakHeap)}MB\tRSS최고=${mb(peakRss)}MB\tmaxRSS=${maxRss}MB\texternal=${mb(process.memoryUsage().external)}MB`);
    return;
  }
  throw new Error('알 수 없는 mode');
}

// ---- Phase 1: A/B 싱크 (계획 1-2 CSV 작성기, 1-3 엑셀 작성기, 1-5 B, 고려사항 A 를 그대로 옮김) ----
const { setTimeout: sleep } = require('timers/promises');
const XLSX_MAX_ROWS = 100000;
const FORMAT = process.env.FORMAT || 'xlsx';
const YIELD_MODE = process.env.YIELD_MODE || 'sleep';
const YIELD_EVERY = Number(process.env.YIELD_EVERY || 2000);
const YIELD_MS = Number(process.env.YIELD_MS || 5);

// 동기 루프 중에는 setInterval 표본이 돌지 않으므로 루프 안에서도 잰다
function sample() {
  const m = process.memoryUsage();
  if (m.heapUsed > peakHeap) peakHeap = m.heapUsed;
  if (m.rss > peakRss) peakRss = m.rss;
}

async function excelYield(i) {
  if (i % YIELD_EVERY !== 0) return;
  sample();
  if (YIELD_MODE === 'sleep') await sleep(YIELD_MS);
  else if (YIELD_MODE === 'immediate') await new Promise((r) => setImmediate(r));
}

async function* dbRows(nSensors, days) {
  const ids = sensors.slice(0, nSensors).map((x) => x.id);
  const [s, e] = rangeOf(days);
  const c = mysqlCb.createConnection(conf);
  try {
    // TypeORM queryRunner.stream 과 같은 mysql2 query().stream() (objectMode, push 가 false 면 pause)
    for await (const row of c.query(SQL, [ids, fmt(s), fmt(e)]).stream()) yield row;
  } finally {
    c.end();
  }
}

async function* synRows(total) {
  const base = Date.now();
  for (let i = 0; i < total; i++) {
    if (i % 1000 === 0) await new Promise((r) => setImmediate(r)); // DB 수신 대기 자리
    yield {
      storeId: 1139, storeName: '신도림생활체육관', spaceName: '공간' + (i % 20), slaveName: '온습도센서' + (i % 50),
      slaveId: 54960 + (i % 50), masterId: 1000 + (i % 7), slaveMacAddress: 'AA:BB:CC:DD:' + String(i % 100).padStart(2, '0') + ':EE',
      spaceId: 3000 + (i % 20), it: '23.' + (i % 10), ih: '45.' + (i % 10), batt: 87, createdAt: new Date(base + i * 2500),
    };
  }
}

class CsvW {
  constructor(tag) {
    this.filePath = path.join(os.tmpdir(), `be865-${tag}-${Date.now()}-${process.pid}.csv`);
    this.stream = fs.createWriteStream(this.filePath, { encoding: 'utf-8' });
    this.err = null;
    this.stream.on('error', (e) => { this.err = e; });
    this.stream.write('﻿');
  }
  write(text) {
    if (this.err) return Promise.reject(this.err);
    if (this.stream.write(text)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const onDrain = () => { this.stream.off('error', onError); resolve(); };
      const onError = (e) => { this.stream.off('drain', onDrain); reject(e); };
      this.stream.once('drain', onDrain);
      this.stream.once('error', onError);
    });
  }
  writeHeader(h) { return this.write(h.map((x) => escapeCell(x)).join(',') + '\n'); }
  writeRow(r, h) { return this.write(line(r, h)); }
  finalize() {
    if (this.err) return Promise.reject(this.err);
    return new Promise((res, rej) => this.stream.end((e) => (e ? rej(e) : res(this.filePath))));
  }
  async cleanup() {
    this.stream.destroy();
    await fs.promises.unlink(this.filePath).catch(() => undefined);
  }
}

class ExcelW {
  constructor(tag, sheetName) {
    const ExcelJS = require('exceljs');
    this.filePath = path.join(os.tmpdir(), `be865-${tag}-${Date.now()}-${process.pid}.xlsx`);
    this.fileStream = fs.createWriteStream(this.filePath);
    this.err = null;
    this.finalized = false;
    this.fileStream.on('error', (e) => { this.err = e; });
    this.wb = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: this.fileStream, useStyles: false, useSharedStrings: false });
    this.ws = this.wb.addWorksheet(sheetName);
  }
  writeHeader(h) { this.ws.addRow([...h]).commit(); }
  writeRow(r, h) { this.ws.addRow(h.map((k) => (r[k] === undefined ? null : r[k]))).commit(); }
  async finalize() {
    if (this.err) throw this.err;
    this.ws.commit();
    await this.wb.commit();
    this.finalized = true;
    if (this.err) throw this.err;
    return this.filePath;
  }
  async cleanup() {
    if (!this.finalized && !this.err) {
      await this.wb.commit().catch(() => undefined);
      this.finalized = true;
    }
    this.fileStream.destroy();
    await fs.promises.unlink(this.filePath).catch(() => undefined);
  }
}

// B: 10만 행까지 모았다가 정하기 (계획 1-5)
class SinkB {
  constructor(format) {
    this.format = format; this.headers = null; this.pending = []; this.csv = null; this.rowCount = 0; this.switched = false;
  }
  async write(row) {
    if (!this.headers) this.headers = Object.keys(row);
    this.rowCount += 1;
    if (this.csv) return this.csv.writeRow(row, this.headers);
    if (this.format === 'csv') {
      await this.openCsv();
      return this.csv.writeRow(row, this.headers);
    }
    this.pending.push(row);
    if (this.pending.length > XLSX_MAX_ROWS) {
      this.switched = true;
      await this.openCsv();
      for (const held of this.pending) await this.csv.writeRow(held, this.headers);
      this.pending = [];
    }
  }
  async openCsv() {
    this.csv = new CsvW('b');
    if (this.headers) await this.csv.writeHeader(this.headers);
  }
  async finish() {
    if (this.csv || this.format === 'csv') {
      if (!this.csv) await this.openCsv();
      return { filePath: await this.csv.finalize(), format: 'csv' };
    }
    const x = new ExcelW('b', 'raw');
    x.writeHeader(this.headers);
    for (let i = 0; i < this.pending.length; i++) {
      x.writeRow(this.pending[i], this.headers);
      await excelYield(i + 1);
    }
    this.pending = [];
    return { filePath: await x.finalize(), format: 'xlsx' };
  }
}

// A: 엑셀과 CSV 에 같이 쓰고 10만 1번째 행에서 엑셀을 버린다 (계획 고려사항 A)
class SinkA {
  constructor(format) {
    this.format = format; this.headers = null; this.csv = null; this.excel = null; this.rowCount = 0; this.switched = false;
  }
  async write(row) {
    if (!this.headers) this.headers = Object.keys(row);
    this.rowCount += 1;
    if (!this.csv) {
      this.csv = new CsvW('a');
      await this.csv.writeHeader(this.headers);
    }
    if (this.format === 'xlsx' && !this.switched) {
      if (this.rowCount > XLSX_MAX_ROWS) {
        this.switched = true;
        await this.excel.cleanup();
        this.excel = null;
      } else {
        if (!this.excel) {
          this.excel = new ExcelW('a', 'raw');
          this.excel.writeHeader(this.headers);
        }
        this.excel.writeRow(row, this.headers);
        await excelYield(this.rowCount);
      }
    }
    await this.csv.writeRow(row, this.headers);
  }
  async finish() {
    if (this.excel) {
      const filePath = await this.excel.finalize();
      await this.csv.cleanup();
      return { filePath, format: 'xlsx' };
    }
    return { filePath: await this.csv.finalize(), format: 'csv' };
  }
}

// 행 수(헤더 제외)와, 합성 행이면 createdAt 이 끝까지 늘어나는지(누락·중복·순서 확인)
async function verifyCsv(filePath, checkOrder) {
  const readline = require('readline');
  const rl = readline.createInterface({ input: fs.createReadStream(filePath, { encoding: 'utf-8' }) });
  let rows = -1;
  let idx = -1;
  let prev = null;
  let ordered = checkOrder ? true : null;
  for await (const l of rl) {
    if (rows === -1) {
      idx = l.replace(/^﻿/, '').split(',').indexOf('createdAt');
    } else if (checkOrder) {
      const t = Date.parse(l.split(',')[idx]);
      if (prev !== null && t - prev !== 2500) ordered = false;
      prev = t;
    }
    rows++;
  }
  return { rows, ordered };
}
main().catch((e) => { clearInterval(sampler); console.error('에러:', e.message); process.exit(1); });
