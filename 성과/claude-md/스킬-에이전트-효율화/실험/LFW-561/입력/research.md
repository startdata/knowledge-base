# 리서치: LFW-561 자동건조 제어상태·이력

> 작성일: 2026-09-17
> 티켓: [LFW-561](https://seednteam.atlassian.net/browse/LFW-561) — [QA] 자동건조 이력 / 제어 상태 (버그 / 진행 중 / 담당 우기)
> 브랜치: `LFW-561` (base: `c6d13977`, develop 최신)

## 개요

QA 요구사항 2건에 대한 코드베이스 분석.

| # | 요구 | ASIS | TOBE |
|---|---|---|---|
| 1 | 제어 상태 | 건조 중인데 화면에 "송풍"으로만 보임 | **자동건조 + 남은시간** 출력 |
| 2 | 이력 | 제어자가 실사용자 이름이라 자동건조 송풍/종료인지 구분 불가 | 자동건조 행 식별 가능하게 |

지라 코멘트 흐름:
- 이진 → 우기: "`/api/v1/stores/{storeId}/spaces` 부분에 자동 건조 관련 값들이 필요할 것 같다"
- 우기 → 이진 (9/16): "필요 값들이랑 **타임존 무관하게 남은 시간** 받도록 수정 요청드렸다"

조사 결론: **자동건조 여부(`isAutoDrying`) 판별 로직은 이미 완성돼 있고**, 빠진 것은 (a) 타임존 무관한 종료시각, (b) 도면 목록 API에 판별값 자체가 없는 것 두 가지다.

---

## 핵심 컴포넌트

### `remoconOrder.autoDryType` — 자동건조 명령 종류

`src/entities/remoconOrder.entity.ts:85` · 상수 `src/common/constant/auto-dry.constant.ts`

숫자 코드값이다. `isDryAutoMode` 같은 boolean 컬럼은 존재하지 않는다.

| 값 | 상수 | 의미 | 장비 전달 |
|---|---|---|---|
| 0 | `NONE` | 일반 제어 | O |
| 1 | `START` | 건조 시작 — 송풍 전환 + 15분 타이머 | O |
| 2 | `END` | 건조 종료 — 타이머 만료 OFF | O |
| 3 | `SCHEDULE_END_PASS` | 건조 중이라 수행하지 않은 스케줄 종료 이력 | **X (표시 전용)** |
| 4 | `USER_OFF_INTENT` | 건조 시작 시점의 사용자 OFF 의도 | **X (표시 전용)** |

- 컬럼 신설: `392a60f8` (LEAF-818)
- 제어이력 조회 select 추가: `2bfb29c7` (LEAF-832) — 이게 없으면 값이 `undefined`가 되어 통계·배지가 **예외 없이 조용히 무동작**한다
- 표시 전용 행(3·4)은 생성 시 `isActivated=1`이므로, 실행 여부 표시에서 따로 걸러야 한다

### `isAutoDrying()` — 자동건조 진행 중 판별

`src/common/utils/auto-dry.util.ts`

자동건조는 **상태 컬럼을 따로 두지 않는다.** `slaveDevice.remoconOrderId`가 가리키는 order(포인터 order)의 `autoDryType`에서 유도한다.

```
isAutoDrying = deviceType === 2
             && power ON
             && pointerAutoDryType === 1 (START)
             && activateTime > now
```

직접 구현하면 놓치는 함정 3가지가 이미 반영돼 있다:

1. **최신 order가 아니라 포인터 order를 봐야 한다.** 건조 중 스케줄 종료 시각이 지나면 표시 전용 행(값 3)이 최신 order가 되는데, 최신 기준으로 판별하면 그 순간 건조 중 표시가 사라진다
2. **`power` 선행 체크.** 폐점 OFF·휴일 OFF·AI 종료는 `power=false`만 쓰고 `activateTime`을 리셋하지 않아, 꺼진 기기가 건조 중으로 잡힌다
3. **`activateTime > 0`이 아니라 `> now`.** 만료 배치를 한 번 놓쳐도 고착되지 않고 자동 해소된다

만료 배치 전용으로 시간 조건을 뺀 `isAutoDryingIgnoringExpiry()`가 따로 있다 (배치 컷오프가 `HH:mm:59`라 초 성분에 따라 참/거짓이 흔들리기 때문).

### `activateTime` vs `isTimerActivated` — 역할 분담

`slaveDevice.activateTime`은 **자동건조와 사용자 타이머가 공유하는 종료시각 컬럼**이다 (`Unix epoch ms`, `0`=타이머 없음). 구분은 `isTimerActivated`가 담당한다.

| | `isTimerActivated` | `activateTime` | 포인터 `autoDryType` |
|---|---|---|---|
| 사용자 타이머 | `true` | 종료 시각 | 0 |
| **자동건조 진행 중** | **`false`** | 종료 시각(15분 뒤) | 1 |

근거 3곳:
- `auto-dry.service.ts:152` — `// 사용자가 건 타이머가 아니다. 웹·x의 유령 타이머 표시를 막는다.`
- `schedulers.service.ts:4066` (LEAF-864) — `이 값 하나로 '사용자가 건 타이머'와 '자동건조 진행분'이 정확히 갈린다`
- LEAF-827 — 예전엔 만료 후에도 `isTimerActivated=1`로 남겨 "타이머 켜짐, 종료시각 없음" 유령 타이머가 표시됐다. 자동건조가 모든 냉방 종료에 타이머를 걸기 때문에 그 표시가 전 컨트롤러로 번졌다

**두 상태는 양립하지 않는다.** 자동건조 전환 시 `activateTime`·`timerMinute`을 덮어쓰고 `isTimerActivated: false`, `timerHour: 0`, `timerMinute: 15`로 세팅한다 (`auto-dry.service.ts:145~156`).

### 만료 배치 — `activateTime` 리셋

`schedulers.service.ts` `timerEndScheduler` → `processTimerExpiry`

- 대상: `deviceType=2` + `activateTime != 0`, 그중 `activateTime <= 현재`
- 처리: OFF order 생성 + `slaveDevice`를 `activateTime: 0`, `isTimerActivated: false`, `timerHour/Minute: 0`으로 리셋
- 자동건조 완료분은 order에 `autoDryType=2` + 시작 order의 `userId` 승계
- 실행 주기: 분 단위 (NestJS `@Cron`이 아니라 운영 크론 `helm-sdn-batch`가 엔드포인트 호출). 기준 시각 `dayjs().second(0)`
- 주석: `만료는 activateTime <= 컷오프 누적 조건이라 늦어도 자가치유된다`

→ **과거 `activateTime`이 노출되는 창은 최대 1분 안팎**이다.

---

## 대상 API 현황

### ① `GET /api/v1/controller/normal/:slaveId` — 일반 모드 상세 조회

서비스 `controller.service.ts:478` `getNormalDetailController` · 쿼리 `controller.repository.ts` `getControllerDetailById` · DTO `dto/controllerDetail.response.dto.ts`

| 필드 | 값 | 남은시간 용도 |
|---|---|---|
| `isAutoDrying` | 자동건조 진행 중 여부 | **이미 있음** |
| `autoDryEnabled` | 설정 ON/OFF | - |
| `endTime` | 종료 예정 시각, **매장 로컬 타임존 `YYYY-MM-DD HH:mm:ss` 문자열**. 없으면 `null` | ❌ 오프셋 표기가 없어 FE가 카운트다운 불가 |
| `timerMinute` | 설정된 **총 분** (`timerHour*60 + timerMinute`) | ❌ 잔여 아님 |

- 쿼리는 `activateTime`을 **이미 select 하고 있다** (LEAF-818 판정용, `endTime`과 별도 원시값)
- 그런데 `controller.service.ts:588`에서 `delete controller['activateTime']`로 응답 직전에 버린다
- 응답에 `isTimerActivated`가 **없다** (select 자체에 없음)
- `getRawOne()` 기반이라 드라이버가 문자열로 줄 수 있다 — 코드베이스 다른 곳은 전부 `Number(device.activateTime)`으로 감싼다

### ② `GET /api/v1/stores/:storeId/spaces` — 리프웹 공간·도면 데이터

컨트롤러 `store.controller.ts:497` · 서비스 `store.service.ts:1085` `getSpaces` / `:1372` `buildSpaceItem` · 쿼리 `store.repository.ts` `findSlaveDeviceBySpaceIds` · DTO `dto/response/get-spaces.response.dto.ts:33` `GetSpacesHvacItemDto`

hvac 항목 현재 필드: `power`, `mode`, `setTemp`, `windLevel`, `isAutoMode`, `timerEnabled`, `timerEndAt`, `timerMinute`, `timerPolicy`, `autoDryEnabled`, `relatedSensorIds`, `malfunc`

- **`isAutoDrying`이 없다.** 판별에 필요한 `pointerAutoDryType`도 조회하지 않는다
- `activateTime`·`power`·`deviceType`은 엔티티 컬럼이라 이미 객체에 실려 있다 → **부족한 건 포인터 order 조회 하나**
- `findSlaveDeviceBySpaceIds`는 `getMany()`(엔티티 컬럼만 매핑) 구조라 `LEFT JOIN + addSelect`로는 값이 오지 않는다. LFW-534에서 `controllerConfig`를 붙일 때도 **별도 조회 후 병합** 패턴을 썼다 — 포인터 order도 같은 패턴이어야 한다

### ③ `GET /api/v2/controller/normal?storeId=` — 앱 목록

`controller.service.ts:427`에서 `isAutoDrying` 세팅. 상세와 동일 판정식. 이번 범위 밖.

### ④ `GET /api/v1/controller/x/controlLog` — 제어이력 조회 (+ 엑셀)

`controller.service.ts:2578` `getXControlLog`. 화면과 엑셀이 같은 함수 결과를 쓴다.

- `findRemoconOrders` select에 `autoDryType` 포함 (LEAF-832) → **응답에 그대로 내려간다.** 서비스가 지우는 건 `isAutoMode`뿐이다
- LFW-553 (`8ee02626`, **develop·main 배포 완료**)에서:
  - `autoDryType=2` 행의 제어자를 `'자동건조'`로 치환 (userId 1005/1118 분기보다 앞에 둠 — 종료 order가 시작 order의 userId를 승계하므로)
  - 작업자 필터에서 값 2 제외 (필터가 표시명 치환보다 먼저 돌아 DB의 숫자 userId를 보기 때문)
  - 작업자 필터 옵션(`userList`)에서도 값 2 제외 ('옵션은 있는데 고르면 0건' 방지)
  - 값 1·4는 사용자 행동의 결과이므로 **실사용자 이름 유지**
- 앱 이력(`getControlHistoryList`)은 반대다 — `autoDryType <> 1`로 건조 시작 행을 숨기고, select에 `autoDryType`이 없어 응답에도 내려가지 않는다

---

## 패턴 및 컨벤션

- 자동건조 판별은 **반드시 `isAutoDrying()` 유틸을 쓴다.** 새 판별식을 만들지 않는다
- `activateTime`은 **절대 epoch ms**다. LEAF-867에서 "UTC로 저장된다"는 잘못된 전제로 +9h를 가산하던 버그가 있었다 — 타임존 변환을 임의로 붙이지 않는다
- `findSlaveDeviceBySpaceIds`처럼 `getMany()`로 엔티티를 가져오는 쿼리에 부가 컬럼을 붙일 때는 **별도 조회 후 `Object.assign` 병합** (LFW-534 패턴)
- raw 쿼리 결과의 숫자 컬럼은 `Number()`로 정규화한 뒤 사용한다
- Swagger는 `@ApiProperty`/`@ApiPropertyOptional`에 설명·예제·nullable을 명시한다 (기존 DTO들이 모두 상세 설명을 달고 있다)

---

## 발견된 문제 / 버그

### 🔴 1. 도면 목록의 `timerEndAt`은 자동건조 중 항상 `null`이다

`buildSpaceItem`의 가드:

```
timerEndAt: device.isTimerActivated && device.activateTime ? ... : null
timerMinute: device.isTimerActivated && ... ? ... : null
```

자동건조는 `isTimerActivated: false`로 생성되므로 **건조 중에는 두 필드가 모두 `null`**이다. 신규 필드에 이 가드를 그대로 복사하면 남은시간이 영원히 내려가지 않는다 — "반영했는데 화면에 안 나온다"가 되는 지점.

### 🔴 2. 기존 연동 가이드에 잘못된 설명이 있다

`docs/controller/auto-dry-web-integration.md` (2026-09-02, LEAF-818):

```jsonc
"timerMinute": 15,           // 남은 시간(분)   ← 틀렸다
```

`timerMinute`은 **설정된 총 분**이지 잔여가 아니다. DTO 주석에도 `잔여 시간이 아니다 — 1시간 타이머를 걸고 55분 뒤에 조회해도 60을 반환한다`고 명시돼 있다. 자동건조는 15분 고정이라 값이 우연히 15로 일치해 오해를 유발했고, **QA가 "남은시간이 안 나온다"고 제기한 배경일 가능성이 높다.** 이번 작업에서 함께 정정해야 한다.

또한 이 가이드의 API 목록에 `stores/:storeId/spaces`(리프웹 도면)가 **빠져 있다.** FE가 그 API에 값이 없다고 한 것과 일치한다.

### 🟡 3. `endTime`은 오프셋 없는 로컬 문자열이라 카운트다운에 쓸 수 없다

`"2026-09-17 18:30:00"`은 매장 로컬 시각인데 오프셋 표기가 없다. FE가 `new Date(...)`로 파싱하면 **브라우저 로컬 타임존**으로 해석되어, 베트남 매장을 한국에서 보면 2시간 어긋난다. 원본 `activateTime`은 절대 epoch라 문제가 없는데, 서버가 포맷하면서 그 정보를 잃는 구조다.

### 🟡 4. 상세조회에 `isTimerActivated`가 없어 유령 타이머 재발 여지가 있다

`activateTime`만 노출하고 FE가 `> 0`으로 타이머 UI를 그리면, 자동건조 중(`isTimerActivated=false`)인데 타이머로 오인한다. LEAF-827이 없앤 문제가 되살아난다. 기존 가이드에는 `isAutoDrying=true`면 타이머 UI를 숨기라는 규칙이 이미 적혀 있으나, 신규 필드에 대해 다시 명시해야 한다.

### 🟢 5. 과거 `activateTime` 노출 (영향 작음)

만료 배치 주기 사이(최대 1분 안팎)에는 지난 `activateTime`이 남을 수 있어 FE 카운트다운이 음수가 된다. 배치가 누적 조건으로 자가치유하므로 별도 방어보다 **FE에서 0으로 클램프**하는 편이 적절하다.

---

## 구현 시 고려사항

### 제어 상태 (요구 1)

1. **상세조회** — `controller.service.ts:588`의 `delete controller['activateTime']` 제거, DTO에 필드 추가
   - 타입 `number | null`, `0`은 `null`로 정규화 (`endTime`이 이미 `null`이라 표현을 맞춘다)
   - `Number()` 정규화 필수 (raw 쿼리)
   - `delete controller['pointerAutoDryType']`는 **유지**한다 (내부 판별값)
2. **도면 목록** — `pointerAutoDryType` 별도 조회 후 병합(LFW-534 패턴) → `isAutoDrying` + 종료시각 필드 추가
   - `isTimerActivated` 가드를 복사하지 말 것 (문제 1)
3. **필드 설계** — 자동건조 전용 필드로 분리한다. 코드베이스가 자동건조와 사용자 타이머를 일부러 갈라놓았으므로(`isTimerActivated`), 기존 `endTime`/`timerEndAt`에 섞으면 LEAF-827이 없앤 혼용이 되살아난다
   - 두 API에 **같은 이름·같은 타입**으로 추가 (형식 일치 요구사항)
   - 기존 `endTime`·`timerEndAt`은 그대로 둔다 (호환)
4. **연동 가이드 정정** — `timerMinute` 설명 오기 수정 + `stores/:storeId/spaces` 항목 추가 + 신규 필드 사용 규칙(카운트다운은 신규 필드, 타이머 UI는 `isAutoDrying`으로 분기, 음수 클램프)

### 이력 (요구 2) — 범위 확정 필요

QA TOBE를 "제어자에 실사용자 이름이 남아야 한다"로 해석하면, **LFW-553(`8ee02626`, develop·main 배포 완료)을 되돌리는 작업**이 된다.

- `autoDryType`은 이미 이력 응답에 내려가므로, 제어자를 실사용자로 되돌리고 **FE가 `autoDryType`으로 배지 표시**하는 방식이면 BE 변경은 LFW-553 치환·필터 예외 제거뿐이다
- 부수 효과(긍정): 작업자 필터에서 값 2를 예외 처리하던 로직이 사라져 필터가 단순해진다
- ⚠️ **배포 순서 리스크**: BE만 먼저 나가면 FE 배지 구현 전까지 QA가 지적한 원래 증상으로 회귀한다
- ⚠️ 9/9에 내린 결정을 6일 뒤 QA로 뒤집는 형태이므로, 보고자(류인하)·담당자(우기)와 합의가 필요하다

### 미결 사항

| # | 내용 | 결정권 |
|---|---|---|
| 1 | 신규 필드명 (`autoDryEndAt` 등) | 개발 + FE 합의 |
| 2 | 이력 변경을 이번 범위에 포함할지 / LFW-553을 되돌릴지 | QA·기획 합의 |

### 확정된 사항 (2026-09-17)

- **리프웹 상세 팝업은 ①(`normal/:slaveId`)과 ②(`spaces`)를 모두 사용한다.** 두 API 전부 이번 범위에 포함된다
- 신규 필드는 **자동건조 전용이 아니라 타이머·건조 공용**으로 둔다
  - 코드베이스가 갈라놓은 것은 플래그(`isTimerActivated`)이지 타임스탬프가 아니다 — `activateTime`은 두 상태가 의도적으로 공유하는 컬럼이다
  - 두 상태는 양립할 수 없으므로 `isAutoDrying` 하나로 완전히 갈린다 (상세조회에 `isTimerActivated`가 없어도 분기 가능)
  - 이름 `activateTime` · 타입 `number | null` (`0` → `null`) · **두 API 동일**
  - 기존 `endTime`(상세)·`timerEndAt`(도면)은 그대로 둔다
