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
//   dist db <센서수> <일수> | dist syn <행수> : 계획 Phase 7. npm run build 뒤 dist 의 DownloadFileService·작성기를 그대로 불러 같은 행 스트림을 넣는다
//     환경변수: FORMAT=xlsx|csv(기본 xlsx). 레포 루트에서 실행한다
//   upload-sdk <파일경로>             : 2차 Phase 7. 지금 방식 — WebClient(가짜 토큰, slackApiUrl=로컬 가짜 API)의 files.uploadV2 + ReadStream
//   upload-stream <파일경로>          : 2차 Phase 7. 새 방식 — dist 의 postFileToUploadUrl 로 로컬 업로드 주소에 보낸다
//   upload-e2e <파일경로>             : 2차 Phase 7. dist SlackService.uploadFileAsReply 3단계 통합 시험(성공 1회 + 2단계 중 취소 1회)
//     세 모드 모두 실제 Slack 을 부르지 않는다. 가짜 Slack(로컬 https)은 자식 프로세스(fake-server 모드)로 띄워 측정에서 뺀다.
//     환경변수: TLS_KEY, TLS_CERT(자체 서명 인증서), NODE_TLS_REJECT_UNAUTHORIZED=0. .env.local 의 SLACK_BOT_TOKEN 은 쓰지 않는다
require('dotenv').config({ path: '.env.local', quiet: true });
const fs = require('fs');
const path = require('path');
const os = require('os');
const mysql = require('mysql2/promise');
const mysqlCb = require('mysql2');

const mb = (b) => Math.round(b / 1024 / 1024);
let peakHeap = 0;
let peakRss = 0;
let peakExternal = 0;
const sampler = setInterval(() => {
  const m = process.memoryUsage();
  if (m.heapUsed > peakHeap) peakHeap = m.heapUsed;
  if (m.rss > peakRss) peakRss = m.rss;
  if (m.external > peakExternal) peakExternal = m.external;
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

  if (mode === 'dist') {
    const load = (p) => require(path.join(process.cwd(), 'dist', p));
    const { DownloadFileService } = load('common/services/download-file.service.js');
    const { CsvStreamService } = load('common/services/csv-stream.service.js');
    const { ExcelStreamService } = load('common/services/excel-stream.service.js');
    const { MemoryGuardService } = load('common/services/memory-guard.service.js');
    const { TEMP_DOWNLOAD_PREFIX } = load('common/util/temp-file-name.util.js');
    const guard = new MemoryGuardService({ get: () => undefined });
    console.log(`메모리가드\t한계=${guard.getThresholdMb()}MB\t힙한도=${guard.getHeapLimitMb()}MB`);

    const [s, e] = rangeOf(a1 === 'db' ? Number(a3) : 30);
    const ymd = (d) => fmt(d).slice(0, 10);
    const service = new DownloadFileService(new CsvStreamService(), new ExcelStreamService());
    const sink = service.open({
      baseFileName: `be865-dist-${a1}`,
      sheetName: 'raw',
      format: FORMAT,
      log: { dataType: 'raw-temp', serviceType: 'LEAF_DEV', startDate: ymd(s), endDate: ymd(e) },
    });
    const source = a1 === 'db' ? dbRows(Number(a2), Number(a3)) : synRows(Number(a2));
    let n = 0;
    let r;
    try {
      for await (const row of source) {
        await sink.write(row);
        if (++n % 1000 === 0) sample();
      }
      r = await sink.finish();
    } catch (err) {
      await sink.abort(err);
      throw err;
    }
    sample();
    clearInterval(sampler);
    const maxRss = Math.round(process.resourceUsage().maxRSS / 1024);
    const size = mb(fs.statSync(r.filePath).size);
    const check = r.format === 'csv' ? await verifyCsv(r.filePath, a1 === 'syn') : null;
    const mine = () =>
      fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith(TEMP_DOWNLOAD_PREFIX) && f.includes(`-${process.pid}.`));
    const beforeCleanup = mine().length;
    await r.cleanup();
    console.log(
      `dist(${a1} ${[a2, a3].filter(Boolean).join(' ')})\t요청=${FORMAT}\t행=${n}\t결과행=${r.rowCount}\t형식=${r.format}\t전환=${r.switchedToCsv}` +
        `\t힙최고=${mb(peakHeap)}MB(${Math.round((peakHeap / (524 * 1048576)) * 100)}%)\tRSS최고=${mb(peakRss)}MB\tmaxRSS=${maxRss}MB\t파일=${size}MB\t시간=${Math.round((Date.now() - t0) / 1000)}s` +
        (check ? `\tCSV행=${check.rows}(${check.rows === n ? '일치' : '불일치'})${check.ordered === null ? '' : `\t순서=${check.ordered ? '유지' : '깨짐'}`}` : '') +
        `\t정리전파일=${beforeCleanup}\t정리후파일=${mine().length}`,
    );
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
  if (mode === 'fake-server') return runFakeSlackServer();

  if (mode === 'upload-sdk' || mode === 'upload-stream') {
    const size = fs.statSync(a1).size;
    const fake = await startFakeSlack();
    let send;
    if (mode === 'upload-sdk') {
      const { WebClient } = require('@slack/web-api');
      const client = new WebClient(FAKE_TOKEN, { slackApiUrl: fake.apiUrl, retryConfig: { retries: 0 } });
      send = () => client.files.uploadV2({ channel_id: 'C_FAKE', thread_ts: '1700000000.000100', file: fs.createReadStream(a1), filename: path.basename(a1) });
    } else {
      const { postFileToUploadUrl } = require(path.join(process.cwd(), 'dist/modules/slack/post-file-to-upload-url.js'));
      send = () => postFileToUploadUrl(`${fake.baseUrl}/upload/stream`, a1, size);
    }
    await new Promise((r) => setTimeout(r, 200));
    const start = process.memoryUsage();
    peakHeap = start.heapUsed; peakRss = start.rss; peakExternal = start.external;
    const tUp = Date.now();
    await send();
    sample();
    const ms = Date.now() - tUp;
    clearInterval(sampler);
    const rec = await fake.report();
    fake.stop();
    const received = rec.uploads.reduce((n, u) => n + u.bytes, 0);
    console.log(
      `${mode}\t파일=${mb(size)}MB\t시작RSS=${mb(start.rss)}MB\tRSS최고=${mb(peakRss)}MB\tRSS증가=${mb(peakRss - start.rss)}MB` +
        `\t시작external=${mb(start.external)}MB\texternal최고=${mb(peakExternal)}MB\t힙최고=${mb(peakHeap)}MB(${Math.round((peakHeap / (524 * 1048576)) * 100)}%)` +
        `\tmaxRSS=${Math.round(process.resourceUsage().maxRSS / 1024)}MB\t업로드시간=${ms}ms\t서버수신=${received}바이트`,
    );
    return;
  }

  if (mode === 'upload-e2e') {
    clearInterval(sampler);
    const size = fs.statSync(a1).size;
    const fileName = 'be865-e2e.csv';
    const { Logger } = require('@nestjs/common');
    const logs = [];
    for (const level of ['log', 'warn', 'error']) {
      Logger.prototype[level] = function (message) { logs.push(String(message)); };
    }
    const { ConfigService } = require('@nestjs/config');
    const { WebClient } = require('@slack/web-api');
    const { SlackService } = require(path.join(process.cwd(), 'dist/modules/slack/slack.service.js'));
    const fake = await startFakeSlack();
    const service = new SlackService(new ConfigService({}));
    service.client = new WebClient(FAKE_TOKEN, { slackApiUrl: fake.apiUrl, retryConfig: { retries: 0 } });
    const results = [];
    const check = (name, ok, detail = '') => results.push(`${ok ? '통과' : '실패'}\t${name}${detail ? `\t${detail}` : ''}`);

    let beforeCompleteCount = 0;
    await service.uploadFileAsReply('C_FAKE', '1700000000.000100', a1, fileName, {
      dataType: 'raw-temp',
      beforeComplete: () => { beforeCompleteCount += 1; },
    });
    let rec = await fake.report();
    const url = rec.urlCalls[0];
    const up = rec.uploads[0];
    const done = rec.completes[0];
    const files = typeof done?.files === 'string' ? JSON.parse(done.files) : done?.files;
    check('1단계 filename', url?.filename === fileName, `filename=${url?.filename}`);
    check('1단계 length', Number(url?.length) === size, `length=${url?.length} 파일=${size}`);
    check('2단계 Content-Type', up?.contentType === 'application/octet-stream', up?.contentType);
    check('2단계 Content-Length', Number(up?.contentLength) === size, `Content-Length=${up?.contentLength}`);
    check('2단계 chunked 아님', up?.transferEncoding === null, `transfer-encoding=${up?.transferEncoding}`);
    check('2단계 Authorization 없음', up?.hasAuthorization === false);
    check('2단계 본문 바이트 수', up?.bytes === size, `수신=${up?.bytes}`);
    check('3단계 files', JSON.stringify(files) === JSON.stringify([{ id: 'F_FAKE1', title: fileName }]), JSON.stringify(files));
    check('3단계 channel_id', done?.channel_id === 'C_FAKE', done?.channel_id);
    check('3단계 thread_ts', done?.thread_ts === '1700000000.000100', done?.thread_ts);
    check('beforeComplete 1회', beforeCompleteCount === 1, `횟수=${beforeCompleteCount}`);
    check('로그 [업로드 시작]', logs.some((l) => l.startsWith(`[업로드 시작] dataType=raw-temp bytes=${size} `)));
    check('로그 [업로드 완료]', logs.some((l) => l.startsWith(`[업로드 완료] dataType=raw-temp bytes=${size} durationMs=`)));
    const successLogs = logs.splice(0);

    fake.setHangUpload(true);
    const controller = new AbortController();
    fake.onFirstChunk(() => controller.abort());
    beforeCompleteCount = 0;
    const err = await service
      .uploadFileAsReply('C_FAKE', '1700000000.000100', a1, fileName, {
        dataType: 'raw-temp',
        signal: controller.signal,
        beforeComplete: () => { beforeCompleteCount += 1; },
      })
      .then(() => null, (e) => e);
    rec = await fake.report();
    check('취소: CanceledError', err?.name === 'CanceledError', `오류=${err?.name}`);
    check('취소: 로그 [업로드 취소] stage=send', logs.some((l) => l === `[업로드 취소] dataType=raw-temp stage=send bytes=${size}`));
    check('취소: 2단계 일부만 수신', rec.uploads.length === 2 && rec.uploads[1].bytes < size, `수신=${rec.uploads[1]?.bytes}/${size}`);
    check('취소: 3단계 미호출', rec.completes.length === 1, `complete 호출=${rec.completes.length}`);
    check('취소: beforeComplete 미호출', beforeCompleteCount === 0);
    fake.stop();
    console.log(`upload-e2e\t파일=${size}바이트(${mb(size)}MB)`);
    for (const l of successLogs) console.log(`로그(성공)\t${l}`);
    for (const l of logs) console.log(`로그(취소)\t${l}`);
    for (const r of results) console.log(r);
    if (results.some((r) => r.startsWith('실패'))) process.exitCode = 1;
    return;
  }
  throw new Error('알 수 없는 mode');
}

// ---- 2차 Phase 7: 가짜 Slack (로컬 https, 자식 프로세스). 실제 Slack·운영 토큰을 쓰지 않는다 ----
const FAKE_TOKEN = 'xoxb-fake-local-test';

function runFakeSlackServer() {
  clearInterval(sampler);
  const https = require('https');
  const records = { urlCalls: [], uploads: [], completes: [] };
  let hangUpload = false;
  let seq = 0;
  let port = 0;
  process.on('message', (m) => {
    if (m.cmd === 'set') hangUpload = m.hangUpload;
    if (m.cmd === 'report') process.send({ event: 'report', records });
  });
  const json = (res, body) => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  const server = https.createServer({ key: fs.readFileSync(process.env.TLS_KEY), cert: fs.readFileSync(process.env.TLS_CERT) }, (req, res) => {
    const pathname = new URL(req.url, 'https://127.0.0.1').pathname;
    req.on('error', () => undefined);
    if (pathname.startsWith('/upload/')) {
      const rec = {
        contentType: req.headers['content-type'] ?? null,
        contentLength: req.headers['content-length'] ?? null,
        transferEncoding: req.headers['transfer-encoding'] ?? null,
        hasAuthorization: 'authorization' in req.headers,
        bytes: 0,
      };
      records.uploads.push(rec);
      let first = true;
      req.on('data', (chunk) => {
        rec.bytes += chunk.length;
        if (!first) return;
        first = false;
        process.send({ event: 'upload-first-chunk' });
        if (hangUpload) req.pause();
      });
      req.on('end', () => res.writeHead(200).end(`OK - ${rec.bytes}`));
      return;
    }
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const isJson = (req.headers['content-type'] || '').includes('json');
      const params = isJson ? JSON.parse(body || '{}') : Object.fromEntries(new URLSearchParams(body));
      if (pathname === '/api/files.getUploadURLExternal') {
        seq += 1;
        records.urlCalls.push({ filename: params.filename, length: params.length });
        return json(res, { ok: true, upload_url: `https://127.0.0.1:${port}/upload/${seq}`, file_id: `F_FAKE${seq}` });
      }
      if (pathname === '/api/files.completeUploadExternal') {
        records.completes.push({ files: params.files, channel_id: params.channel_id, thread_ts: params.thread_ts });
        const files = typeof params.files === 'string' ? JSON.parse(params.files) : params.files;
        return json(res, { ok: true, files: files.map((f) => ({ id: f.id, title: f.title })) });
      }
      return json(res, { ok: false, error: 'unknown_method' });
    });
  });
  server.listen(0, '127.0.0.1', () => {
    port = server.address().port;
    process.send({ event: 'ready', port });
  });
}

async function startFakeSlack() {
  const { fork } = require('child_process');
  const child = fork(__filename, ['fake-server'], {
    env: { PATH: process.env.PATH, NODE_PATH: process.env.NODE_PATH, TLS_KEY: process.env.TLS_KEY, TLS_CERT: process.env.TLS_CERT },
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  });
  let firstChunkHandler = null;
  const waiters = [];
  child.on('message', (m) => {
    if (m.event === 'upload-first-chunk' && firstChunkHandler) firstChunkHandler();
    const i = waiters.findIndex((w) => w.event === m.event);
    if (i >= 0) waiters.splice(i, 1)[0].resolve(m);
  });
  const waitFor = (event) => new Promise((resolve) => waiters.push({ event, resolve }));
  const { port } = await waitFor('ready');
  const baseUrl = `https://127.0.0.1:${port}`;
  return {
    baseUrl,
    apiUrl: `${baseUrl}/api/`,
    setHangUpload: (v) => child.send({ cmd: 'set', hangUpload: v }),
    onFirstChunk: (fn) => { firstChunkHandler = fn; },
    report: async () => {
      const p = waitFor('report');
      child.send({ cmd: 'report' });
      return (await p).records;
    },
    stop: () => child.kill(),
  };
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
  if (m.external > peakExternal) peakExternal = m.external;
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
