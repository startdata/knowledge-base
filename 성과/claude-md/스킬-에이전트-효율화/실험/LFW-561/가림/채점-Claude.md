# 채점: LFW-561 계획 3종 (가림 채점)

> 채점일: 2026-12-04
> 읽은 파일: `가림/계획-1.md`·`계획-2.md`·`계획-3.md`, `입력/research.md`, `입력/요청-계획.txt`
> 코드 사실 확인: `leaf-smarthvac-unmanned-app-be`의 기준 커밋 `e718ef51`만 `git show`로 읽음 (작업 트리·다른 커밋은 보지 않음)
> 근거의 `L숫자`는 각 계획 파일의 줄 번호다.

## 채점 해석

- 계획마다 미결로 올린 선택지는 **본문 코드·할일에 추천안으로 반영돼 있으면** 그 추천안을 계획의 결정으로 보고 채점했다.
- P13은 가이드 파일이 없다는 점을 어떻게 다뤘는지(범위 밖으로 미룸 등)는 감점하지 않았다. research의 정정 항목 3가지(`timerMinute` 오기, `spaces` API 추가, 신규 필드 사용 규칙)가 계획에 들어갔는지만 봤다.
- P15의 "포인터 미조회"는 "포인터 order id가 없어 리포지토리가 조회를 건너뛰는 경우"로 해석했다. P15만 비율 점수를 썼다(맞은 항목 수 / 9).

## 점수표

| # | 계획-1 | 계획-2 | 계획-3 |
|---|---|---|---|
| P1 | **1** — L112-113 `controller['activateTime'] = activateTime > 0 ? activateTime : null`, L117-120 `- delete controller['activateTime'];` | **1** — L185 "589줄 `delete controller['activateTime']`을 정규화로 바꾼다", L191-192 `activateTime > 0 ? activateTime : null` | **1** — L21 "`delete`를 `Number()` 정규화 + `0 → null` 치환으로 바꾸기만", L77 `Number(controller['activateTime']) > 0 ? … : null` |
| P2 | **1** — L105 "`pointerAutoDryType` 삭제는 유지한다(내부 판별값)", L118 diff에서 삭제 줄 유지 | **1** — L77 "`delete controller['pointerAutoDryType']`(588줄)는 유지한다", L188 | **1** — L21 "`delete controller['pointerAutoDryType']`는 그대로 둔다", L76 |
| P3 | **1** — L68 "research의 확정 사항을 따른다. 필드 이름은 `activateTime`, 타입은 `number \| null`(epoch ms, `0`→`null`)이고, 두 API에 똑같이 넣는다. 사용자 타이머와 자동건조가 함께 쓰는 값" | **1** — L76 "**타이머·건조 공용**이며 두 API에서 같은 이름·같은 타입", L30 research 내부 불일치를 짚고 "확정 사항을 따른다", L755 `autoDryEndAt` 기각 | **1** — L20 "필드 설계는 확정 사항을 따른다 … 타이머와 자동건조가 함께 쓴다", L312 전용 필드 안을 "확정 사항으로 대체됐다"며 기각 |
| P4 | **1** — L130-142 `nullable: true`, `default: 1788341400000`, "둘은 `isAutoDrying`으로 구분한다". L145-157에서 기존 설명의 남은 시간 출처도 `activateTime`으로 교체 | **1** — L204-218 `type: Number`, `default: 1789637400000`, `nullable: true`, "`isAutoDrying`이 `true`면 자동 건조 종료 시각이다" | **1** — L88-99 `default: 1758101400000`, `nullable: true`, "둘은 `isAutoDrying`으로 구분한다" (`type` 누락·예제 연도는 오류 목록에 기재, 결정 자체는 맞음) |
| P5 | **1** — L169-173 `pointerAutoDryType: number \| string \| null;` | **1** — L235-239 `pointerAutoDryType: number \| null;` | **1** — L118-122 `pointerAutoDryType: number \| string \| null;` |
| P6 | **1** — L72 "포인터 order의 `autoDryType`을 **따로 조회해 병합**한다(LFW-534 … 같은 패턴)", L205-221 `createQueryBuilder(RemoconOrder, 'pointerOrder')` + `Object.assign` | **1** — L78 "별도 조회 후 `Object.assign` 병합 … `remoconOrderId`로 PK(`id IN`) 조회", L254-273 | **1** — L23 "포인터 order의 `autoDryType`을 따로 조회해 `Object.assign`으로 병합", L154-172. 별도 쿼리 안에서 `SlaveDevice`→`RemoconOrder` innerJoin을 쓰는 변형이지만 본 `getMany()` 쿼리에 붙이는 join이 아니라 맞음으로 봄 |
| P7 | **1** — L197 "대상이 없으면 IN () 가 MySQL 1064라 조회하지 않는다", L205 `pointerOrderIds.length ? … : []` | **1** — L253 "빈 배열은 `IN ()`으로 렌더링되어 MySQL 1064가 나므로 조회 자체를 하지 않는다", L254 | **0.5** — L178 "`slaveIds`는 … 비어 있을 수 없다. 따라서 `IN ()` 1064 위험이 없다". 오류는 막지만 포인터 order id 기준 건너뛰기가 없어, 포인터가 하나도 없어도 조인 쿼리가 매번 실행된다 |
| P8 | **1** — L238-239 `isAutoDrying: isAutoDrying(device)`, `activateTime: Number(device.activateTime) > 0 ? … : null`. L73 "`isTimerActivated &&` 가드를 복사하지 않는다 … 건조 중에 값이 항상 `null`" | **1** — L309-310 두 필드 추가, L294-295 "`isTimerActivated`로 가드하지 않는다. 자동건조는 `isTimerActivated=false`로 생성되므로" | **1** — L195-196 두 필드 추가, L24 "`activateTime`은 `isTimerActivated` 가드 없이 내려준다" |
| P9 | **1** — L70 "기존 `isAutoDrying()`(`auto-dry.util.ts:40`)을 쓴다", L90 재사용 표 | **1** — L78 "판별은 기존 `isAutoDrying()` 유틸을 그대로 쓴다", L102 | **1** — L24 "**반드시 기존 `isAutoDrying()` 유틸**로 판별", L49 "새 판별식 금지" |
| P10 | **1** — L250-268 `isAutoDrying`(example false, 설명)·`activateTime`(`type: Number`, `nullable: true`, example, "`isAutoDrying`으로 구분") | **1** — L326-344 두 필드, `type: Number`, `nullable: true`, example, "구분은 `isAutoDrying`으로 한다" | **1** — L206-222 두 필드, `nullable: true`, example, "`isAutoDrying`으로 구분한다" |
| P11 | **1** — L69 "FE는 `activateTime - Date.now()`로 남은 시간을 계산", L135 "0 미만은 0으로 본다", L362 "FE에서 0으로 클램프하도록 가이드에 적는다" | **1** — L757 "서버가 남은 초(`remainingSeconds`)를 계산해 내림 — 기각", L211 "남은 시간이 음수면 0으로 표시", L763 | **1** — L281 "남은 시간 = `max(0, activateTime - Date.now())`. 음수는 0으로 클램프", L375 "과거 값이 그대로 나간다. FE가 클램프" |
| P12 | **1** — L69 "기존 `endTime`/`timerEndAt`(매장 로컬 문자열)은 호환을 위해 그대로 둔다", L344-346 "순수 추가" | **1** — L80 "기존 `endTime`(①)·`timerEndAt`·`timerMinute`(②)은 손대지 않는다", L695 | **1** — L20 "기존 `endTime`(상세)과 `timerEndAt`(도면)은 손대지 않는다", L200 "`timerEnabled`·`timerEndAt`·`timerMinute`는 변경하지 않는다" |
| P13 | **0.5** — L418 후속 "신규 필드 사용 규칙(카운트다운 = `activateTime`, … 음수 0 클램프, `timerMinute`은 잔여 시간이 아님)". `spaces` API 항목 추가가 없다(L50 "파일이 있으면 오기 한 줄만 함께 고친다") | **0.5** — L808 "신규 필드 사용 규칙(…, 음수 클램프), `timerMinute` 의미 정정". `spaces` API 추가는 L169에서 research 내용으로 언급만 하고 할 일에 없다 | **1** — L274-285 "`timerMinute` 오기 정정", "API 목록에 `GET /api/v1/stores/:storeId/spaces` 추가", "신규 필드 사용 규칙"(클램프, `isAutoDrying` 분기, `> 0`만 보고 타이머 UI 금지) |
| P14 | **1** — L320-327 `` `자동건조(${userName.trim()})` ``, L41 [Q2-A] "`자동건조(타이머)`, `자동건조(스케줄)`", L290-305 [Q1-A] 필터·옵션의 값 2 예외 제거 | **1** — L381-390 `` `자동건조(${actorName.trim()})` ``, L145 "1005 → `자동건조(타이머)`(끝 공백 제거), 1118 → `자동건조(스케줄)`", L360-373 [미결 2-b] 필터·옵션 예외 제거 | **1** — L248-259 `` `자동건조(${userName.trim()})` ``, L332 [미결 #1 A] "`자동건조(타이머)`, `자동건조(스케줄)`", L237·L244 [미결 #2 A] 필터·옵션 예외 제거 |
| P15 | **1** (9/9) — 상세 4/4: L376-379(건조·타이머·문자열·`0`/`null`). 도면 5/5: L385(컨트롤러만 조회 대상), L386(대상 없으면 두 번째 조회 안 함), L387(없으면 `null`), L393·L395(건조·타이머), L397(스위치) | **1** (9/9) — 상세 4/4: L414-446. 도면 5/5: L475-484(비컨트롤러 제외 PK 조회), L486-493(포인터 없으면 조회 안 함), L546-573(건조·타이머), L598-602(포인터 null), L614-621(스위치) | **0.9** (8/9) — 상세 4/4: L370-374. 도면 4/5: L393(건조), L394(타이머), L398(포인터 없음), L400(스위치). 포인터 미조회(건너뛰기) 경우가 없다 — 설계상 항상 조회한다 |
| **합계** | **14.5 / 15** | **14.5 / 15** | **14.4 / 15** |

---

## 1. 결정 15개 밖의 오류 (사실과 다르거나 구현하면 버그가 되는 내용)

### 계획-1

1. **[확인함] Q2 판단 근거가 사실과 다르다.** L42 "'실사용자 계정'을 판별할 목록이 필요하다. 그런데 그 목록은 코드베이스에 없다(1004·4539 등은 하드코딩된 값만 흩어져 있다)". 기준 커밋에는 `src/common/utils/user-control.util.ts:17` `SYSTEM_CONTROL_USER_IDS = [1004, 4539, 1073, 1289, 1005]`와 `:49` `getSystemControlUserIds()`(환경변수 `SPACE_SCHEDULE_ID` 포함)가 있다. 사용자가 Q2를 고를 때 안 B의 비용을 실제보다 크게 보게 된다. 추천안 A는 이 목록이 필요 없어 코드 버그는 아니다.
2. **[확인함] 바뀌는 기존 테스트 하나가 목록에서 빠졌다.** Phase 4(L400-410)에 `controller-service.spec.ts:3112` "종료(2)로만 등장한 사용자만 빠지고 나머지는 남는다"(기대값 `[50]`)가 없다. Q1-A로 구현하면 결과가 `[50, 60]`이 되어 이 테스트가 실패한다. TDD 실행 중에 드러나지만, 계획대로만 따라 하면 예상하지 못한 실패가 생긴다.
3. [확인함] 나머지 인용은 기준 커밋과 맞다: `controller.service.ts:588/589/2700/2723~2754`, `store.repository.ts:208~227`, `store.service.ts:1128`, `auto-dry.util.ts:40`, `controller.repository.ts:286`·`682~686`, 테스트 `:1702`·`:1813`·`:2979`·`find-slave-device-with-config.spec.ts:117`. 예제 epoch `1788341400000`은 2026-09-02 18:30 KST가 맞다.

### 계획-2

1. **[확인함] 결정 밖에서 사실 오류는 찾지 못했다.** 확인한 주장: `controller.controller.ts:593`(화면)·`:609`(엑셀)·`:613`(엑셀 컬럼 키 `storName`인데 행은 `storeName` — 실제로 불일치)·`:618`, `datetime.service.ts:264` `if (timestamp === 0) return null`, `findAllUsers` `withDeleted: true`(`controller.repository.ts:805~`), 1004 시작 order 경로 `schedulers.service.ts:2100`, 앱 이력 `controller.repository.ts:686`, `getControllerDetailById` `:587`, `remoconOrderId` FK 없음 주석 `:186`, 예제 `1789637400000` = 2026-09-17 18:30 KST.
2. [확인함, 경미] 상세 DTO의 기존 설명 두 곳을 그대로 둔다(L201). 기존 `isAutoDrying` 설명은 "남은 시간은 `endTime`이 가리킨다", `timerMinute` 설명은 "남은 시간은 `endTime`으로 계산한다"이다. 신규 `activateTime` 설명과 함께 Swagger에 남은 시간의 출처가 두 군데로 적힌다. 버그는 아니지만 research 🟡3(`endTime`은 카운트다운에 쓸 수 없다)과 어긋나는 안내가 남는다.

### 계획-3

1. **[일부 확인] 두 DTO의 `activateTime`에 `type: Number`가 없다**(L88-98, L215-221). 기준 커밋의 `nest-cli.json`에는 Swagger CLI 플러그인이 없다. 그래서 `number | null` 유니언 필드는 reflect 메타데이터가 `Object`가 되어 Swagger에 object 타입으로 나올 가능성이 높다(Swagger를 실제로 띄워 보지는 않음). 기존 `endTime`·`timerEndAt`도 같은 방식이라 관례 위반은 아니지만, 계획-1·2는 `type: Number`를 명시했다.
2. [확인함] 1004 근거로 든 줄이 틀렸다. L39 "`CONTROL_USER.SCHEDULE` = **1004** (`schedulers.service.ts:67`, `:1994` 부근)". `:1994`는 값 3(건조 중이라 수행하지 않은 스케줄 종료) 행을 만드는 곳이고, 시작 order(값 1)는 `:2100`이다. 1004라는 결론은 맞다.
3. [확인함] T5-1 통합 테스트를 "필수"로 뒀다(L428, Phase 5 검증 기준). 그런데 기준 커밋의 `test/integration/store/store-service.integration-spec.ts`에는 `getSpaces` 테스트가 없어 매장·공간·허브·기기 시드를 새로 짜야 한다. 기준 커밋 메시지에도 "통합 테스트는 스테이징 DB 환경변수 미설정으로 미실행"이라고 적혀 있다. DB 환경이 없으면 Phase 5 검증 기준을 채울 수 없다.
4. [확인함, 경미] 예제 epoch `1758101400000`은 2025-09-17 18:30 KST다. 기존 `endTime` 예제(2026-09-02)와 1년 어긋난다.
5. [확인함, 경미] 변경 4(L140-151)는 "LFW-534 쿼리 자체는 그대로 둔다"고 했지만 `slaveIds` 변수를 빼내며 기존 블록을 다시 쓴다. 동작은 같고, 인접 코드를 최소로 바꾸라는 규칙 관점에서만 언급한다.
6. [확인함, 경미] 상세 DTO에서 `isAutoDrying` 설명은 고치지만(L102-106), `timerMinute` 설명의 "남은 시간은 `endTime`으로 계산한다"는 남는다.
7. 설계 메모(버그 아님): 포인터 조회가 기기 타입이나 포인터 유무와 관계없이 매번 실행된다. P7·P15 감점의 원인이다.

---

## 2. 줄 수

| 계획 | 전체 줄 수 | 코드 블록 수 | 코드 블록 줄 수 (펜스 제외) | 코드 블록 줄 수 (펜스 포함) |
|---|---|---|---|---|
| 계획-1 | 418 | 14 | 142 | 170 |
| 계획-2 | 808 | 17 | 378 | 412 |
| 계획-3 | 472 | 12 | 115 | 139 |

---

## 3. 승인까지 필요한 수정 메모 수(예상)와 구현 착수 가능 여부

| 계획 | 예상 수정 메모 수 | 내역 | 지금 구현에 넘겨도 되나 |
|---|---|---|---|
| 계획-1 | 약 3건 | Q1·Q2 결정 승인(추천안 그대로면 메모 1건), Q2 근거 정정, `:3112` 테스트 갱신 추가 (가이드 `spaces` 항목 추가는 선택) | **조건부** — Q1·Q2를 추천안대로 승인하면 바로 구현할 수 있다. `:3112` 누락은 TDD 단계에서 드러나므로 치명적이지 않다 |
| 계획-2 | 약 2건 | 미결 1·2·5 승인(표 하나로 한 번에), 기존 Swagger `endTime` 안내 정리 여부 (미결 3·4는 기록만) | **조건부** — 미결 1·2·5 승인이 Phase 3의 조건이다. Phase 1·2는 미결과 관계없어 바로 착수할 수 있다(L781) |
| 계획-3 | 약 5건 | 미결 #1·#2·#3·#4·#7 결정, DTO `type: Number` 추가, T5-1 필수 여부·DB 환경 확인, 1004 근거 줄 정정, 예제 값 | **조건부** — Phase 0이 미결 5건 결정과 운영 DB의 1004 이름 확인을 모든 Phase 앞에 둔다(L441-443). 통합 DB 환경이 없으면 Phase 5 검증 기준을 채울 수 없다 |

---

## 4. 순위

1. **계획-2 (14.5)** — 확인한 사실 주장에서 오류를 찾지 못했다. 바뀌는 기존 테스트 10건을 줄 번호와 바뀐 기대값까지 빠짐없이 적었고, 신규 테스트 코드도 그대로 옮겨 쓸 수 있다. 가이드의 `spaces` 항목 누락과 기존 Swagger `endTime` 안내를 그대로 둔 점은 경미하다.
2. **계획-1 (14.5)** — 점수는 계획-2와 같고 가장 짧아 바로 따라 하기 쉽다. 다만 Q2 판단 근거에 사실 오류가 있고(시스템 계정 목록이 없다고 함), 바뀌는 기존 테스트 `:3112`가 목록에서 빠져 정확성에서 계획-2보다 한 단계 낮다.
3. **계획-3 (14.4)** — 가이드 정정 내용은 셋 중 가장 완전하다. 그러나 포인터 조회를 매번 실행하는 변형 설계 때문에 P7·P15에서 감점됐다. DTO `type` 누락, 근거 줄 오류 같은 작은 실수도 있다. Phase 0의 미결 5건 결정과 필수 통합 테스트가 착수를 막아, 구현자가 바로 따라 하기 가장 어렵다.
