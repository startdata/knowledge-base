// 버그를 고친 상태(한 행씩 push)에서 원시온도 형태 행 N개로 엑셀을 만들 때 메모리를 잰다.
// ExcelService.downloadExcel 과 같은 순서로 호출한다.
const XLSX = require('xlsx');
const n = Number(process.argv[2]);
const mb = (b) => Math.round(b / 1024 / 1024);
const snap = (label) => {
  const m = process.memoryUsage();
  console.log(`${label}\theapUsed=${mb(m.heapUsed)}MB\texternal=${mb(m.external)}MB\trss=${mb(m.rss)}MB`);
};
global.gc && global.gc();
snap('시작');
const base = new Date('2026-11-27T00:00:00');
const allRows = [];
const chunkSize = 50000;
for (let c = 0; c < n; c += chunkSize) {
  const rows = [];
  for (let i = c; i < Math.min(n, c + chunkSize); i++) {
    rows.push({
      masterId: 1000 + (i % 7), slaveId: 54960 + (i % 50), slaveMacAddress: 'AA:BB:CC:DD:' + String(i % 100).padStart(2, '0') + ':EE',
      it: '23.' + (i % 10), ih: '45.' + (i % 10), batt: 87, createdAt: new Date(base.getTime() + i * 2500),
      storeId: 1139, storeName: '신도림생활체육관', spaceName: '공간' + (i % 20), slaveName: '온습도센서' + (i % 50), spaceId: 3000 + (i % 20),
    });
  }
  for (const r of rows) allRows.push(r);
}
snap('행 적재 후');
const headers = Object.keys(allRows[0]);
const data = allRows.map((item) => headers.map((h) => item[h]));
data.unshift(headers);
snap('2차원 배열 후');
const ws = XLSX.utils.aoa_to_sheet(data);
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'raw');
snap('시트 생성 후');
const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
snap('파일 생성 후');
console.log(`파일크기=${mb(buf.length)}MB\tmaxRSS=${Math.round(process.resourceUsage().maxRSS / 1024)}MB`);
