# 계획: LFW-561 자동건조 제어상태 노출 + 이력 제어자 표시

| 항목 | 값 |
|---|---|
| 티켓 | LFW-561 — [QA] 자동건조 이력 / 제어 상태 |
| 브랜치 | `LFW-561` |
| 기준 커밋 | `e718ef51` (사용자 지정, 아래 "기준 정보 확인" 참조) |
| 입력 문서 | `research.md` (작성일 2026-09-17, base `c6d13977`) |
| 작성일 | 2026-12-04 |

---

## 기준 정보 확인

### 확인된 불일치

1. **기준 커밋을 git으로 검증할 수 없다.** 로컬 `.git/HEAD`는 `ref: refs/heads/master`인데 `refs/heads/master`가 없다(커밋 0개, 전체 파일 staged). `e718ef51`이 실제로 어떤 트리인지 확인할 방법이 없으므로 **이 계획은 현재 작업 트리를 기준으로 한다.**
2. **research.md의 base(`c6d13977`)와 사용자 지정값(`e718ef51`)이 다르다.** research 이후 코드가 바뀌었을 수 있어 research의 파일:줄 참조와 주장을 모두 작업 트리에서 다시 확인했다. 결과는 아래 표와 같다.
3. **research 문제 2가 가리키는 `docs/controller/auto-dry-web-integration.md`가 작업 트리에 없다** (`docs/**/*auto-dry*` Glob 0건). 고치거나 새로 쓰는 작업을 정하지 않고 미결 4로 올렸다.

### research.md 참조 재확인 결과

| research 참조 | 작업 트리 | 판정 |
|---|---|---|
| `controller.service.ts:588` `delete controller['activateTime']` | **589줄**. 588줄은 `delete controller['pointerAutoDryType']` | 1줄 어긋남 |
| `controller.service.ts:2578` `getXControlLog` | **2700줄** | 122줄 이동. LFW-553 치환 코드는 2723~2754줄 |
| `auto-dry.service.ts:152` 유령 타이머 주석 | **153줄** | 1줄 어긋남 |
| `auto-dry.service.ts:145~156` 전환 세팅 | **143~157줄** (`buildConvertPlan`의 `slave` 블록) | 근소 차이 |
| `docs/controller/auto-dry-web-integration.md` | **없음** | 미결 4 |
| research "미결 1: 신규 필드명 (`autoDryEndAt` 등)" | 같은 문서 "확정된 사항"에서 `activateTime`으로 확정됨 | research 내부 불일치. 확정 사항을 따른다 |
| research "미결 2 / LFW-553 되돌리기 + FE 배지" | 사용자가 다른 안(`자동건조(이름)`)으로 결정 | research 안은 폐기 |
| research가 언급한 시스템 userId는 1005·1118뿐 | 스마트 스케줄 종료 경로는 **1004**(`CONTROL_USER.SCHEDULE`, `schedulers.service.ts:66-67, 2100`)로 시작 order를 만든다 | research 누락. 미결 1에 반영 |
| `controller.service.ts:478` `getNormalDetailController` | 478줄 | 일치 |
| `controller.service.ts:427` V2 목록 `isAutoDrying` | 427줄 | 일치 |
| `controller.repository.ts` `getControllerDetailById`가 `activateTime` select | 587줄 | 일치 |
| 상세 응답에 `isTimerActivated` 없음 | select에 없음(559~596줄) | 일치 |
| `store.controller.ts:497` | 497줄 `@Get(':storeId/spaces')` | 일치 |
| `store.service.ts:1085` `getSpaces` / `:1372` `buildSpaceItem` | 1085줄 / 1372줄 | 일치 |
| `get-spaces.response.dto.ts:33` `GetSpacesHvacItemDto` | 33줄 | 일치 |
| `remoconOrder.entity.ts:85` `autoDryType` | 85줄 | 일치 |
| `schedulers.service.ts:4066` LEAF-864 주석 | 4065~4066줄 | 일치 |
| `findRemoconOrders` select에 `autoDryType` | `controller.repository.ts:830` | 일치 |
| 앱 이력 `autoDryType <> 1`, select에 `autoDryType` 없음 | `controller.repository.ts:686`, select 661~670줄 | 일치 |
| controlLog에서 서비스가 지우는 필드는 `isAutoMode`뿐 | `controller.service.ts:2778` | 일치 |
| 화면과 엑셀이 같은 함수 결과를 씀 | `controller.controller.ts:593`(화면), `:609`(엑셀, `excel=1`) 모두 `getXControlLog` 호출. 엑셀 `userId` 열 = `excel.header.actor`(618줄) | 일치 |

---

## [플래그] 공개 API 변경 요약

> **아래 5건은 응답 형태 또는 동작이 바뀐다. 리뷰 시 반드시 확인한다.**

| # | API | 변경 | 호환성 | FE 배포 순서 영향 |
|---|---|---|---|---|
| F1 | `GET /api/v1/controller/normal/:slaveId` | `result.activateTime: number \| null` **추가** (지금은 응답 직전에 삭제) | 추가형 | BE 먼저 배포해도 기존 FE 영향 없음. FE가 이 필드를 쓰려면 BE가 먼저 나가야 한다 |
| F2 | `GET /api/v1/stores/:storeId/spaces` | `spaces[].hvac[].isAutoDrying: boolean`, `spaces[].hvac[].activateTime: number \| null` **추가** | 추가형 | F1과 같다 |
| F3 | `GET /api/v1/controller/x/controlLog` | `controlLog.data[].userId`(작업자 표시 문자열) **형식 변경** — `autoDryType` 1·2 행이 `자동건조(이름)` | **비호환 가능** | FE가 문자열을 그대로 출력만 하면 BE 배포 즉시 반영되고 FE 작업이 필요 없다. FE가 `userId === '자동건조'` 비교로 배지·스타일을 그린다면 BE 배포 순간 깨진다 → **배포 전 FE 코드 확인 필요** (확인하지 못함) |
| F4 | `GET /api/v1/controller/x/control/excel` | 엑셀 "작업자" 열이 F3과 같이 바뀐다 | 형식 변경 | 서버 생성 파일이라 FE 무관. 엑셀을 받아 가공하는 운영 측이 있으면 공지 필요 |
| F5 | `GET /api/v1/controller/x/controlLog` (미결 2 추천안 채택 시) | `userId` 필터 결과와 `userList`(필터 옵션)에 `autoDryType=2` 행·사용자가 **다시 포함**된다 | 동작 변경 | 서버 필터라 FE 코드 변경 없음 |

내부 인터페이스 변경(외부 공개 아님): `SlaveDeviceWithConfig` 타입에 `pointerAutoDryType` 추가, `IStoreRepository.findSlaveDeviceBySpaceIds` 반환 타입 확장(추가형). 이 메서드의 호출자는 `StoreService.getSpaces` 하나뿐이다(`src` grep 확인. `schedules.repository.ts:90`의 같은 이름 메서드는 별개).

---

## 목표

QA 요구 2건을 BE에서 해결한다.

1. **제어 상태** — 리프웹 상세 팝업이 쓰는 두 API(①·②)가 "자동건조 중 + 남은 시간"을 그릴 수 있는 값을 내린다. 지금은 ②에 판별값(`isAutoDrying`) 자체가 없고, 두 API 모두 타임존과 무관한 종료 시각이 없다(`endTime`·`timerEndAt`은 오프셋 없는 매장 로컬 문자열).
2. **이력** — 제어이력(화면·엑셀)에서 자동건조가 만든 행(`autoDryType` 1·2)을 구분할 수 있게 제어자를 `자동건조(실사용자이름)`으로 표시한다. 예: `자동건조(홍길동)`.

## 접근 방식

### 요구 1 — 제어 상태 (research "확정된 사항"을 그대로 따른다)

- 신규 필드 이름 `activateTime`, 타입 `number | null`, 값은 절대 epoch ms, `0`이면 `null`. **타이머·건조 공용**이며 두 API에서 같은 이름·같은 타입이다. 구분은 `isAutoDrying`으로 한다(두 상태는 양립하지 않는다 — `auto-dry.service.ts:143-157`).
- ① 상세: 쿼리가 이미 `activateTime`을 select한다(`controller.repository.ts:587`). 서비스의 `delete`를 `Number()` 정규화 + `0 → null`로 바꾸기만 하면 된다. `delete controller['pointerAutoDryType']`(588줄)는 유지한다.
- ② 도면: `findSlaveDeviceBySpaceIds`가 `getMany()`라 JOIN + addSelect로는 값이 오지 않는다. LFW-534 `controllerConfig`와 같이 **별도 조회 후 `Object.assign` 병합**한다(`store.repository.ts:208-227`). 포인터 order는 기기 엔티티에 이미 실린 `remoconOrderId`로 **PK(`id IN`) 조회**한다. 판별은 기존 `isAutoDrying()` 유틸을 그대로 쓴다.
- `buildSpaceItem`의 `isTimerActivated` 가드(`store.service.ts:1410-1412, 1423-1425`)는 신규 필드에 **복사하지 않는다**(research 문제 1 — 자동건조는 `isTimerActivated=false`로 생성되므로 가드를 걸면 건조 중 값이 항상 `null`).
- 기존 `endTime`(①)·`timerEndAt`·`timerMinute`(②)은 손대지 않는다.

### 요구 2 — 이력

- 대상은 `getXControlLog` 하나다. 엑셀은 같은 함수 결과를 쓰므로(`controller.controller.ts:609`) 별도 변경이 없다.
- 현재(LFW-553): 값 2 → `'자동건조'`, 값 1·4 → 실사용자 이름. 변경 후: 값 1·2 → `자동건조(이름)`.
- **값 3·4는 사용자 결정에 없으므로 현재 표시를 유지한다고 가정했다**(미결 5에서 확인).
- 괄호 안 이름 규칙(미결 1), 작업자 필터·`userList`(미결 2)는 해석이 갈린다. 아래 변경 사항·할일은 **추천안 기준**으로 적고 미결임을 표시했다.

### 트레이드오프 요약

- 두 API의 `0 → null` 정규화는 2줄짜리 동일 로직이 2곳에 생긴다. Rule of Three 미달이라 헬퍼로 빼지 않고 인라인으로 두되, 두 API 테스트가 같은 입력에 같은 출력을 검증한다.
- ②는 getSpaces 1회당 PK 조회 1번이 늘어난다(포인터가 있는 컨트롤러가 없으면 생략). 매장 단위 컨트롤러 수 규모라 비용은 작다.

---

## 재사용 검토

**우선순위:** ① 프로젝트 자체 utils → ② 언어 표준 라이브러리 → ③ 이미 의존성으로 가진 외부 라이브러리 → ④ 신규 작성

| 필요한 동작 | 어느 단계에서 해결? | 결정 |
|---|---|---|
| 자동건조 진행 중 판별 | ① `src/common/utils/auto-dry.util.ts` `isAutoDrying()` | 재사용 (①은 이미 사용 중, ②에 새로 적용) |
| `autoDryType` 코드값 | ① `src/common/constant/auto-dry.constant.ts` `AUTO_DRY_TYPE` | 재사용 |
| `getMany()` 결과에 부가 컬럼 병합 | ① `store.repository.ts:208-227` LFW-534 패턴(`Map` + `Object.assign`) | 같은 메서드 안에서 패턴 확장 |
| 포인터 order PK 조회 | ③ TypeORM `dataSource.createQueryBuilder(Entity, alias)` — 같은 메서드가 이미 쓰는 API | 재사용 |
| epoch `0 → null` 정규화 | ① `datetimeService.toFormattedLocalTime`은 문자열 포맷이라 부적합 / ② `Number()` + 비교 | 표준 API 인라인 (2회 등장, Rule of Three 미달) |
| 작업자 이름 조회 | ① `getXControlLog` 내부 기존 로직(`_.find(user, { id })`, 1005·1118 분기) | 그대로 재사용, 결과를 괄호로 감싸기만 함 |
| 자동건조 명령 행(1·2) 판별 | ① 기존 람다 `isAutoDryEndOrder`(2만)·`isAutoDryOrder`(0 이외 전부, 3·4 포함) 모두 범위가 다름 | ④ `getXControlLog` 안 로컬 람다 신규 — 기존 두 람다로는 "1·2만"을 표현할 수 없음 |
| 시스템 계정 판별 (미결 1 선택지 B 채택 시에만) | ① `src/common/utils/user-control.util.ts` `getSystemControlUserIds()` | 추천안 A에서는 불필요 |

변수명 근거(CLAUDE.md "변수명 선택 기준"): `pointerAutoDryType`(`controller.repository.ts:216, 590`, `auto-dry.util.ts:9`, `auto-dry.interface.ts:39`), 별칭 `pointerOrder`(`controller.repository.ts:187, 588`), `isAutoDrying`(`controllerDetail.response.dto.ts:230`, `controller.service.ts:427, 568`), `activateTime`(엔티티 컬럼 `slaveDevice.entity.ts:107`). 신규 명칭 도입 없음.

DB 이름 규칙: DDL·엔티티 변경 없음 → 해당 없음.

---

## 미결 사항 (결정 필요)

| # | 내용 | 선택지 | 추천안 | 결정권 |
|---|---|---|---|---|
| 1 | 괄호 안 이름 규칙 (userId 1005·1118·1004, 이름 없음) | A 기존 작업자 표시 규칙 그대로 / B 실사용자만, 그 외는 `자동건조` 단독 / C DB 이름 그대로 | **A** — `자동건조(타이머)`·`자동건조(스케줄)`·`자동건조(<1004 DB 이름>)`·`자동건조(알 수 없음)` | 기획·QA |
| 2 | 작업자 필터·`userList`에서 값 1·2 행 처리 | a LFW-553 유지(2 제외, 1 포함) / b 둘 다 포함 / c 둘 다 제외 | **b** — LFW-553의 값 2 제외 로직 제거 | 기획·QA |
| 3 | 앱 이력(`getControlHistoryList`)도 같은 표시로 바꿀지 | a 이번 범위 제외 / b 1·2 행을 다시 노출하고 같은 표시 | **a** — 앱 이력에는 지금 1·2 행이 아예 없어 "표시 변경"이 아니라 "노출 기능 추가"가 된다 | 기획 |
| 4 | `docs/controller/auto-dry-web-integration.md` 부재 | a 다른 저장소(FE·위키)의 원본을 정정 / b 이 저장소에 새로 작성 / c 기존 `docs/store/stores-api.md`·`docs/controller/controller-settings-api.md`에 추가 | 원본 위치 확인 전까지 **이번 코드 계획 범위에서 제외**. 확인 후 구현 완료 뒤 `연동가이드: LFW-561` 단계에서 처리 | 담당자(우기) |
| 5 | (가정 확인) 값 3·4 표시 현행 유지 | 유지 / 3·4도 `자동건조(...)` | **유지** — 3은 스케줄의 미수행 이력, 4는 사용자가 실제로 누른 OFF라 "자동건조가 낸 명령"이 아니다 | 기획·QA |

### 미결 1 — 괄호 안 이름 규칙

**근거: 자동건조 시작(1)·종료(2) order의 userId가 실제로 어디서 오는가**

| 시작 경로 | 시작 order userId | 근거 | 현재 작업자 표시(일반 행 규칙) |
|---|---|---|---|
| 앱·리프웹 수동 OFF (`manual`) | 요청한 실사용자 | `controller.service.ts:805-817`(`resolveAutoDryPlan`), `:2176-2186`(`resolveXAutoDryPlans`) | 사용자 이름 |
| AI 종료 (`aiEnd`) | AI가 호출하는 **어드민 계정** | `auto-dry.interface.ts:6-7`, `controller.service.ts:812` | 어드민 계정의 DB 이름 |
| 스마트 스케줄 종료 (`setEndSchedulesNormal`) | **1004** (`CONTROL_USER.SCHEDULE`) | `schedulers.service.ts:66-67, 2100` | **분기 없음** → 1004 계정의 DB 이름 |
| 통합 스케줄 종료 | **`SPACE_SCHEDULE_ID`**(운영 1118) | `integration-schedule.job.ts:411, 430`, `integration-schedule-auto-dry.ts:92-93`(`...order` 스프레드) | `'스케줄'` (단, 1118 하드코딩이라 다른 환경에서는 DB 이름) |
| 타이머 만료 중 냉방 (`timerExpired`) | **1005** | `schedulers.service.ts:4045, 4139` | `'타이머 '` (끝 공백 포함, `controller.service.ts:2751`) |
| 종료(2) | 시작 order userId **승계** | `schedulers.service.ts:4104`, `auto-dry.service.ts:102` | — |

- 즉 1005·1118·1004 모두 실제로 온다. 1004는 research가 다루지 않은 **새로 발견한 경우**다.
- 이름 없음: `findAllUsers`가 `withDeleted: true`(`controller.repository.ts:805-814`)라 탈퇴자도 이름이 조회된다(탈퇴 처리는 `deletedAt`·`deleteType`만 세팅, `user.repository.ts:592-597`). `'알 수 없음'`은 사용자 행이 아예 없을 때뿐이다(예: `pointerUserId`가 null이면 `Number(null)=0`이 승계됨 — 이론상 경로).

**선택지**

- **A (추천)** 일반 행의 작업자 규칙을 그대로 괄호에 넣는다. 1005 → `자동건조(타이머)`(끝 공백 제거), 1118 → `자동건조(스케줄)`, 1004·어드민 → `자동건조(<DB 이름>)`, 없음 → `자동건조(알 수 없음)`.
  - 같은 컬럼의 다른 행·필터 옵션(`userList`의 1005 → `'타이머'`, 1118 → `'스케줄'`, 2736-2739줄)과 표기가 같다. 분기 추가가 없다.
- **B** 실사용자일 때만 괄호. 시스템 계정(`getSystemControlUserIds()` + 1118)과 이름 없음은 `자동건조`만. "실사용자이름"을 문자 그대로 읽은 안. 분기와 계정 목록 의존이 늘고, 1118이 하드코딩/환경변수로 이원화된 문제를 그대로 안는다.
- **C** 1005·1118도 DB 이름 그대로. 같은 화면의 다른 행 표기(`타이머`·`스케줄`)와 어긋난다.

### 미결 2 — 작업자 필터·`userList`

**근거**: LFW-553은 값 2를 `'자동건조'`로만 표시하므로 실사용자 필터 결과에 "자동건조"라는 행이 섞이지 않게 값 2를 필터(`controller.service.ts:2743`)와 옵션(`:2734`)에서 뺐다. 이번 결정으로 값 2에도 사용자 이름이 보이게 되어 그 근거가 사라진다.

- **a** LFW-553 유지: 값 2 제외, 값 1 포함. 같은 `자동건조(홍길동)` 표시인데 1은 홍길동 필터에 나오고 2는 안 나온다.
- **b (추천)** 값 2 제외 로직 제거: 1·2 모두 원래 userId로 필터·옵션에 포함. 표시와 필터가 일치하고, `isAutoDryEndOrder` 람다가 사라져 코드가 단순해진다. "그 사용자의 OFF가 유발한 건조 세션"이 한 필터에 모인다.
- **c** 1·2 모두 제외: 이름이 보이는데 그 이름으로 필터하면 안 나온다.

### 미결 3 — 앱 이력

**근거(코드 확인 결과)**: 앱 이력에는 지금 1·2 행이 **아예 없다.**
- 값 1: `autoDryType IS NULL OR autoDryType <> 1`로 숨긴다(`controller.repository.ts:686`, LEAF-825 결정 "앱에는 자동건조를 보여주지 않는다").
- 값 2: 만료 배치가 `isTimerActivated: 1`, `activateTime: 0`으로 만들므로(`schedulers.service.ts:4100, 4103`) LEAF-862 타이머 필터(`controller.repository.ts:678-680`)에 걸린다.
- select에 `autoDryType`이 없고(661~670줄), 응답 DTO(`history.response.dto.ts`)에도 없다.

따라서 "같은 표시"를 적용하려면 LEAF-825 결정을 번복하고 행을 다시 노출하는 기능 변경이 된다. 사용자 결정은 "제어자"라고만 했으므로 **a(범위 제외)를 추천**한다.

### 미결 4 — 연동 가이드 문서

- 작업 트리에 `docs/controller/auto-dry-web-integration.md`가 없다. research가 인용한 내용(`timerMinute` 오기, `spaces` API 누락)을 이 저장소에서 확인할 수 없다.
- 관련 기존 문서: `docs/store/stores-api.md`(spaces API 응답 예시 382·400줄), `docs/controller/controller-settings-api.md`(두 API 응답 예시 22-23·263-285줄), `docs/controller/control-log-isactivated-change.md`(controlLog).
- 이 계획은 코드만 다룬다. 문서 작업은 위치가 정해진 뒤 별도 단계로 한다.

### 미결 5 — 값 3·4 (가정)

- 값 3(스케줄 종료 패스): userId 1004(`schedulers.service.ts:1994`) 또는 `SPACE_SCHEDULE_ID`(`integration-schedule-auto-dry.ts:62`). 현재 `'스케줄'` 또는 1004 DB 이름.
- 값 4(사용자 OFF 의도): 실사용자(`auto-dry.service.ts:180`). 현재 이름.
- 계획은 둘 다 **현행 유지**로 쓰고, 회귀 테스트로 고정한다.

---

## 변경 사항

### 1. `src/modules/airearth/controller/controller.service.ts` — `getNormalDetailController` (F1)

589줄 `delete controller['activateTime']`을 정규화로 바꾼다. 568줄 `isAutoDrying(controller)`가 원시값을 이미 쓴 뒤라 순서 문제가 없다.

```ts
      delete controller['pointerAutoDryType'];
      // LFW-561 — 남은 시간 계산용 종료 시각(절대 epoch ms). 타이머·자동건조 공용이며 구분은 isAutoDrying으로 한다.
      // raw 결과라 문자열로 올 수 있어 Number()로 정규화하고, 0(타이머 없음)은 endTime과 같이 null로 내린다.
      const activateTime = Number(controller['activateTime']);
      controller['activateTime'] = activateTime > 0 ? activateTime : null;
```

- `NaN > 0`은 `false`라 `undefined`·비정상 값도 `null`이 된다.
- 응답은 `ControllerDetailResponseDto`가 `data`를 그대로 담으므로(`controllerDetail.response.dto.ts:262-265`) 별도 매핑이 필요 없다.
- 스위치(deviceType 3·7)에도 같은 값이 내려간다. `endTime`도 스위치에 내려가고 있으므로 표현을 맞춘다.

### 2. `src/modules/airearth/controller/dto/controllerDetail.response.dto.ts` (F1)

`isAutoDrying`(220~230줄) 뒤에 추가한다. 기존 `endTime` 설명(159~170줄)은 그대로 둔다.

```ts
  @ApiProperty({
    description: [
      '[LFW-561] 타이머 종료 예정 시각. **Unix epoch ms(절대 시각)**라 타임존과 무관하다.',
      '남은 시간은 `activateTime - 현재시각(ms)`으로 계산한다.',
      '',
      '**타이머가 없으면 `null`이다.**',
      '사용자가 건 타이머와 자동 건조(15분)가 같은 필드를 쓴다. `isAutoDrying`이 `true`면 자동 건조 종료 시각이다.',
      '만료 처리 배치가 분 단위라 종료 시각이 지난 값이 1분 남짓 남을 수 있다. 남은 시간이 음수면 0으로 표시한다.',
      '`GET /api/v1/stores/:storeId/spaces`의 `spaces[].hvac[].activateTime`과 같은 값·같은 타입이다.'
    ].join('\n'),
    type: Number,
    default: 1789637400000,
    nullable: true
  })
  activateTime: number | null;
```

(`1789637400000` = KST 2026-09-17 18:30:00. `endTime`의 기존 예제와 같은 형식의 시각이다.)

### 3. `src/modules/airearth/store/interface/store-repository.interface.ts` (내부 타입)

파일이 탭 들여쓰기다. 기존 표기를 따른다.

```ts
/**
 * LFW-534 — `findSlaveDeviceBySpaceIds`가 controllerConfig 값을 함께 붙여 반환한다.
 * 컨트롤러(deviceType=2)가 아닌 기기는 설정 행이 없어 두 값이 null이다.
 *
 * LFW-561 — 자동건조 판별용 포인터 order의 `autoDryType`도 붙인다.
 * 컨트롤러가 아니거나 포인터 order가 없으면 null이다.
 */
export type SlaveDeviceWithConfig = SlaveDevice & {
	timerPolicy: number | null;
	autoDryEnabled: number | boolean | null;
	pointerAutoDryType: number | null;
};
```

### 4. `src/modules/airearth/store/store.repository.ts` — `findSlaveDeviceBySpaceIds` (F2)

import에 `RemoconOrder` 추가(`@src/entities`에서 export됨, `src/entities/index.ts:17`). controllerConfig 조회(211~219줄) 뒤, 병합(222~227줄) 앞에 포인터 조회를 넣는다.

```ts
    // LFW-561 — 자동건조 판별(isAutoDrying)에는 포인터 order의 autoDryType이 필요하다.
    // getMany()라 JOIN + addSelect로는 값이 오지 않으므로 controllerConfig와 같이 별도 조회 후 붙인다.
    // remoconOrder는 기기당 수십만 행 규모라 기기에 이미 실린 remoconOrderId로 PK만 조회한다.
    const pointerOrderIds = devices
      .filter(device => device.deviceType === 2 && device.remoconOrderId)
      .map(device => device.remoconOrderId);
    // 빈 배열은 `IN ()`으로 렌더링되어 MySQL 1064가 나므로 조회 자체를 하지 않는다.
    const pointerOrders = pointerOrderIds.length
      ? await this.dataSource
          .createQueryBuilder(RemoconOrder, 'pointerOrder')
          .select('pointerOrder.id', 'id')
          .addSelect('pointerOrder.autoDryType', 'autoDryType')
          .where('pointerOrder.id IN (:...pointerOrderIds)', { pointerOrderIds })
          .getRawMany()
      : [];

    const autoDryTypeByOrderId = new Map(pointerOrders.map(order => [Number(order.id), Number(order.autoDryType)]));

    // 컨트롤러가 아닌 기기는 controllerConfig 행이 없어 두 값이 null로 남는다.
    return devices.map(device =>
      Object.assign(device, {
        timerPolicy: configBySlaveId.get(device.id)?.timerPolicy ?? null,
        autoDryEnabled: configBySlaveId.get(device.id)?.autoDryEnabled ?? null,
        // 포인터가 없거나(0·null) 가리키는 행이 없으면 null — remoconOrderId는 FK 제약이 없다(controller.repository.ts:186).
        pointerAutoDryType: autoDryTypeByOrderId.get(Number(device.remoconOrderId)) ?? null,
      })
    );
```

- 포인터가 있는 컨트롤러가 하나도 없으면 쿼리 호출이 없으므로, 기존 테스트 "기기가 있으면 그 slaveId들로 한 번만 조회한다"(fixture에 `remoconOrderId` 없음)는 그대로 통과한다.

### 5. `src/modules/airearth/store/store.service.ts` — `buildSpaceItem` (F2)

import 추가(31줄 `apparent-temp.util` 다음):

```ts
import { isAutoDrying } from '@src/common/utils/auto-dry.util';
```

1409~1432줄 컨트롤러 분기:

```ts
      if (device.deviceType === 2) {
        const timerMinute = device.isTimerActivated && device.timerHour != null && device.timerMinute != null
          ? device.timerHour * 60 + device.timerMinute
          : null;
        // LFW-561 — 남은 시간 계산용 종료 시각(절대 epoch ms). 타이머·자동건조 공용이다.
        // ⚠️ timerEndAt·timerMinute처럼 isTimerActivated로 가드하지 않는다. 자동건조는
        //    isTimerActivated=false로 생성되므로 가드를 걸면 건조 중 값이 항상 null이 된다.
        const activateTime = Number(device.activateTime);
        hvacDevices.push({
          ...common,
          power: device.power ?? null,
          mode: device.mode ?? null,
          setTemp: device.temp ?? null,
          windLevel: device.wind ?? null,
          isAutoMode: device.isAutoMode != null ? (device.isAutoMode === 1) : null,
          timerEnabled: device.isTimerActivated ?? null,
          // (LEAF-867 주석·timerEndAt·timerMinute·timerPolicy 기존 그대로)
          ...
          autoDryEnabled: Number(device.autoDryEnabled) === 1,
          // LFW-561 — 자동건조 진행 중 여부. 상세 조회(normal/:slaveId)와 같은 판별 유틸을 쓴다.
          isAutoDrying: isAutoDrying(device),
          activateTime: activateTime > 0 ? activateTime : null,
          relatedSensorIds: controllerSensorMap.get(device.id) ?? [],
          malfunc: device.malfunc,
        });
```

(`...` 자리는 기존 줄을 그대로 둔다는 뜻이며 실제 코드에 넣지 않는다.)

- `GetSpacesResponseDto`는 `data.spaces`를 그대로 담으므로(`get-spaces.response.dto.ts:189-191`) 필드가 그대로 나간다.
- 오프라인 기기도 DB 상태 기준으로 계산한다. 기존 hvac 필드도 실제로는 오프라인에 null 처리를 하지 않으며(DTO 설명과 다름), ① 상세도 같은 방식이다.

### 6. `src/modules/airearth/store/dto/response/get-spaces.response.dto.ts` (F2)

`autoDryEnabled`(57~58줄) 다음, 빈 줄(59~60줄) 자리에 넣는다.

```ts
  @ApiProperty({
    example: false,
    description:
      '[LFW-561] 자동 건조 진행 중 여부. `true`면 기기는 송풍(강)으로 돌고 있고 `activateTime`이 건조 종료 시각이다. ' +
      '이 동안 타이머 UI는 노출하지 않는다 — 자동 건조 중 `timerEnabled`는 false, `timerEndAt`·`timerMinute`은 null이다.'
  })
  isAutoDrying: boolean;

  @ApiPropertyOptional({
    nullable: true,
    type: Number,
    example: 1789637400000,
    description:
      '[LFW-561] 타이머 종료 예정 시각. Unix epoch ms(절대 시각)라 타임존과 무관하다. 남은 시간은 `activateTime - 현재시각(ms)`. ' +
      '사용자 타이머와 자동 건조가 같은 필드를 쓰며 구분은 `isAutoDrying`으로 한다. 타이머가 없으면 null. ' +
      '종료 시각이 지난 값이 1분 남짓 남을 수 있으니 음수는 0으로 표시한다. ' +
      '`GET /api/v1/controller/normal/:slaveId`의 `activateTime`과 같은 값·같은 타입이다.'
  })
  activateTime: number | null;
```

### 7. `src/modules/airearth/controller/controller.service.ts` — `getXControlLog` (F3·F4·F5) [미결 1·2 추천안 기준]

**7-1. 판별 람다** — 2723~2726줄 `isAutoDryEndOrder`를 대체한다(미결 2-b 채택 시 다른 사용처가 없어진다).

```ts
      // LFW-561 — 자동건조가 장비에 실제로 낸 명령(시작 1·종료 2). 작업자를 `자동건조(이름)`으로 표시한다.
      // 3(스케줄 종료 패스)·4(사용자 OFF 의도)는 자동건조가 낸 명령이 아니라 대상이 아니다.
      const isAutoDryCommandOrder = (order: { autoDryType?: number }): boolean => {
        const autoDryType = Number(order.autoDryType ?? 0);
        return autoDryType === AUTO_DRY_TYPE.START || autoDryType === AUTO_DRY_TYPE.END;
      };
```

**7-2. 필터 옵션** — 2731~2734줄 [미결 2-b]

```ts
      let remoconOrder: any = await this.controllerRepository.findRemoconOrders(slaveIdList, start, end);
      // LFW-561 — 자동건조 행도 괄호 안에 제어자 이름이 보이므로 옵션에서 따로 빼지 않는다.
      const userIdList = _.uniq(remoconOrder.map(e => e.userId));
```

**7-3. 작업자 필터** — 2740~2743줄 [미결 2-b]

```ts
      // LFW-561 — 자동건조 행(1·2)도 `자동건조(이름)`으로 그 사용자가 보이므로 그 사용자 필터에 포함한다.
      // LFW-553은 값 2를 '자동건조'로만 표시해서 필터와 옵션에서 뺐었다.
      if (userId) remoconOrder = remoconOrder.filter(e => e.userId === userId);
```

**7-4. 작업자 표시** — 2745~2754줄 [미결 1-A]

```ts
      remoconOrder.map(e => {
        const isScheduleOrder = e.userId === 1118 ? '수동 ' : '';
        const actorName: string =
          e.userId === 1005
            ? '타이머 '
            : e.userId === 1118
            ? '스케줄'
            : _.find(user, { id: e.userId })?.name ?? '알 수 없음';
        // LFW-561 — 자동건조 명령은 작업자 앞에 자동건조임을 밝히고, 건조를 유발한 제어자를 괄호에 남긴다.
        // 종료(2)는 시작 order의 userId를 승계하므로 괄호 안은 시작을 유발한 제어자다.
        // '타이머 '의 끝 공백은 일반 행 표시(기존)에만 남기고 괄호 안에서는 지운다.
        e.userId = isAutoDryCommandOrder(e) ? `자동건조(${actorName.trim()})` : actorName;
```

- `isScheduleOrder`는 원래 userId로 먼저 계산되므로 1118 출처 자동건조 행의 mode `수동 송풍` 접두어는 그대로다(LFW-553 때 사용자 결정 "mode 라벨은 손대지 않는다", 테스트 `controller-service.spec.ts:3030-3040`).
- 2736~2739줄 `userList` 이름 치환은 `user` 배열 객체를 직접 바꾸지만, 1005·1118은 위에서 먼저 분기하므로 결과에 영향이 없다.
- 엑셀(`excel` 분기, 2808~2812줄)은 같은 `remoconOrder`를 쓰므로 변경이 없다.

**미결 2-a를 고르는 경우**: 7-2·7-3을 바꾸지 않고 `isAutoDryEndOrder`를 남기며, 2731~2733·2740~2742줄 주석만 "값 2는 `자동건조(이름)`으로 표시되지만 필터에서는 제외한다"로 고친다.

### 8. 테스트

#### 8-1. `test/modules/airearth/controller/controller-service.spec.ts` — ① 상세

**기대값이 바뀌는 기존 테스트**

| 줄 | 테스트 | 변경 |
|---|---|---|
| 1813~1820 | `판별용 원시값 pointerAutoDryType·activateTime은 응답에 담지 않는다` | 제목을 `pointerAutoDryType은 응답에 담지 않는다`로 바꾸고 `activateTime` 단언을 지운다 (요구 1 확정 사항) |

**신규** — `describe('LEAF-818 isAutoDrying / autoDryEnabled')` 안에 중첩(같은 `setupAutoDryDetailMocks`, `NOW` 가짜 시계 재사용). 이 spec의 `datetimeService.toFormattedLocalTime`은 항상 `null`을 돌려주는 mock(187줄)이라 `endTime`은 여기서 검증하지 않는다.

```ts
      /** LFW-561 — 남은 시간 계산용 절대 epoch. 타이머·자동건조 공용이다. */
      describe('LFW-561 activateTime', () => {
        it('자동건조 중이면 종료 시각을 epoch ms 숫자로 내린다', async () => {
          setupAutoDryDetailMocks();

          const result = await service.getNormalDetailController(storeId, slaveId, userId);

          expect(result.isAutoDrying).toBe(true);
          expect(result.activateTime).toBe(NOW + 10 * 60 * 1000);
        });

        it('사용자 타이머도 같은 필드에 종료 시각이 실린다', async () => {
          setupAutoDryDetailMocks({ pointerAutoDryType: 0 });

          const result = await service.getNormalDetailController(storeId, slaveId, userId);

          expect(result.isAutoDrying).toBe(false);
          expect(result.activateTime).toBe(NOW + 10 * 60 * 1000);
        });

        it('타이머가 없으면(0) null이다', async () => {
          setupAutoDryDetailMocks({ activateTime: 0, endTime: 0, pointerAutoDryType: 0 });

          const result = await service.getNormalDetailController(storeId, slaveId, userId);

          expect(result.activateTime).toBeNull();
        });

        it('raw 결과가 문자열이어도 숫자로 내린다', async () => {
          setupAutoDryDetailMocks({ activateTime: String(NOW + 10 * 60 * 1000) });

          const result = await service.getNormalDetailController(storeId, slaveId, userId);

          expect(result.activateTime).toBe(NOW + 10 * 60 * 1000);
        });
      });
```

DTO(변경 사항 2)를 먼저 넣어야 `result.activateTime`이 타입 오류가 아니라 동작으로 실패한다.

#### 8-2. `test/modules/airearth/store/find-slave-device-with-config.spec.ts` — ② 리포지토리

기존 기대값 변경 없음. 117~127줄 "한 번만 조회한다"는 fixture에 `remoconOrderId`가 없어 그대로 통과하므로, 제목에 "포인터 order가 없는 기기만 있으면"을 덧붙여 의미를 분명히 한다. `RemoconOrder`를 import에 추가하고 신규 describe를 넣는다.

```ts
  describe('LFW-561 포인터 order 병합', () => {
    let pointerQb: Record<string, jest.Mock>;

    const withPointer = (id: number, remoconOrderId: number | null, deviceType = 2) => ({
      ...device(id, deviceType),
      remoconOrderId
    });

    beforeEach(() => {
      pointerQb = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([])
      };
      createQueryBuilder.mockImplementation((entity: object) => (entity === RemoconOrder ? pointerQb : configQb));
    });

    it('컨트롤러의 remoconOrderId로만(PK) 포인터 order를 조회한다', async () => {
      slaveDeviceQb.getMany.mockResolvedValue([withPointer(101, 9001), withPointer(201, 9002, 1)]);

      await repository.findSlaveDeviceBySpaceIds({ spaceIds: [11] });

      expect(createQueryBuilder).toHaveBeenCalledWith(RemoconOrder, 'pointerOrder');
      expect(pointerQb.where).toHaveBeenCalledWith('pointerOrder.id IN (:...pointerOrderIds)', {
        pointerOrderIds: [9001]
      });
    });

    it('포인터가 있는 컨트롤러가 없으면 조회하지 않는다 — IN () 는 MySQL 1064다', async () => {
      slaveDeviceQb.getMany.mockResolvedValue([withPointer(101, null), withPointer(102, 0)]);

      const result = await repository.findSlaveDeviceBySpaceIds({ spaceIds: [11] });

      expect(createQueryBuilder).not.toHaveBeenCalledWith(RemoconOrder, 'pointerOrder');
      expect(result.map(r => r.pointerAutoDryType)).toEqual([null, null]);
    });

    it('autoDryType을 숫자로 붙이고, 가리키는 행이 없으면 null이다 (getRawMany 문자열 대비)', async () => {
      slaveDeviceQb.getMany.mockResolvedValue([withPointer(101, 9001), withPointer(102, 9002)]);
      pointerQb.getRawMany.mockResolvedValue([{ id: '9001', autoDryType: '1' }]);

      const result = await repository.findSlaveDeviceBySpaceIds({ spaceIds: [11] });

      expect(result[0].pointerAutoDryType).toBe(1);
      expect(result[1].pointerAutoDryType).toBeNull();
    });

    it('controllerConfig 병합은 그대로 유지된다', async () => {
      slaveDeviceQb.getMany.mockResolvedValue([withPointer(101, 9001)]);
      configQb.getRawMany.mockResolvedValue([{ slaveId: 101, timerPolicy: 2, autoDryEnabled: 1 }]);
      pointerQb.getRawMany.mockResolvedValue([{ id: 9001, autoDryType: 1 }]);

      const [result] = await repository.findSlaveDeviceBySpaceIds({ spaceIds: [11] });

      expect(result).toMatchObject({ id: 101, timerPolicy: 2, autoDryEnabled: 1, pointerAutoDryType: 1 });
    });
  });
```

#### 8-3. `test/modules/airearth/store/store-service.spec.ts` — ② 서비스

기존 기대값 변경 없음(hvac 전체 객체를 `toEqual`로 비교하는 테스트 없음 — grep 확인). `describe('hvac timerEndAt (LEAF-867)')`(2811~2925줄) 뒤에 추가한다.

```ts
    // LFW-561 — hvac 자동건조 상태·종료 시각. timerEndAt과 달리 isTimerActivated로 가드하지 않는다.
    describe('hvac isAutoDrying·activateTime (LFW-561)', () => {
      const DRY_END = Date.now() + 10 * 60_000;

      // 기본값은 자동건조 진행 중 — auto-dry.service.ts buildConvertPlan이 만드는 상태와 같다.
      const setup = (device: Record<string, unknown> = {}) => {
        storeRepo.findOneActiveStoreNameById.mockResolvedValue({ id: storeId });
        storeRepo.findOneApprovedStoreRelationByUserIdAndStoreId.mockResolvedValue({ isApprove: 1 });
        storeRepo.findSpacesByStoreId.mockResolvedValue([mockRawSpace]);
        storeRepo.findSlaveDeviceBySpaceIds.mockResolvedValue([
          {
            ...mockHvac,
            power: true, mode: 'W', wind: 3,
            isTimerActivated: false, timerHour: 0, timerMinute: 15,
            activateTime: DRY_END, pointerAutoDryType: 1,
            ...device,
          },
        ]);
        storeRepo.findLatestCityWeatherByStoreId.mockResolvedValue(null);
        storeRepo.findControllerSensorRelations.mockResolvedValue([]);
      };

      const hvacOf = async () => (await service.getSpaces(storeId, userId)).spaces[0].hvac[0];

      it('자동건조 중이면 isAutoDrying=true, activateTime=종료 epoch', async () => {
        setup();

        const hvac = await hvacOf();

        expect(hvac.isAutoDrying).toBe(true);
        expect(hvac.activateTime).toBe(DRY_END);
      });

      /** research 문제 1 회귀 방지 — 기존 가드를 복사하면 건조 중 값이 항상 null이 된다. */
      it('자동건조 중 timerEndAt·timerMinute은 null이어도 activateTime은 값이 있다', async () => {
        setup();

        const hvac = await hvacOf();

        expect(hvac.timerEndAt).toBeNull();
        expect(hvac.timerMinute).toBeNull();
        expect(hvac.activateTime).toBe(DRY_END);
      });

      it('사용자 타이머는 isAutoDrying=false이고 같은 필드에 종료 시각이 실린다', async () => {
        setup({ pointerAutoDryType: 0, mode: 'C', isTimerActivated: true, timerHour: 1, timerMinute: 0 });

        const hvac = await hvacOf();

        expect(hvac.isAutoDrying).toBe(false);
        expect(hvac.activateTime).toBe(DRY_END);
      });

      it.each([[0], [null]])('activateTime이 %p이면 null이고 isAutoDrying=false', async (activateTime: number | null) => {
        setup({ activateTime });

        const hvac = await hvacOf();

        expect(hvac.activateTime).toBeNull();
        expect(hvac.isAutoDrying).toBe(false);
      });

      it('activateTime이 문자열이어도 숫자로 내린다', async () => {
        setup({ activateTime: String(DRY_END) });

        const hvac = await hvacOf();

        expect(hvac.activateTime).toBe(DRY_END);
      });

      it('꺼진 기기는 포인터가 건조 시작이어도 false', async () => {
        setup({ power: false });

        expect((await hvacOf()).isAutoDrying).toBe(false);
      });

      it('포인터 order가 없으면(null) false', async () => {
        setup({ pointerAutoDryType: null });

        expect((await hvacOf()).isAutoDrying).toBe(false);
      });

      it('종료 시각이 지났으면 false — 값은 그대로 내려가며 클램프는 FE가 한다', async () => {
        const past = Date.now() - 60_000;
        setup({ activateTime: past });

        const hvac = await hvacOf();

        expect(hvac.isAutoDrying).toBe(false);
        expect(hvac.activateTime).toBe(past);
      });

      it('스위치에는 두 필드가 붙지 않는다', async () => {
        setup({ id: 401, deviceType: 3 });

        const result = await service.getSpaces(storeId, userId);

        expect(result.spaces[0].switch[0]).not.toHaveProperty('isAutoDrying');
        expect(result.spaces[0].switch[0]).not.toHaveProperty('activateTime');
      });
    });
```

#### 8-4. `test/modules/airearth/controller/controller-service.spec.ts` — 이력 (`getXControlLog`)

**기대값이 바뀌는 기존 테스트** (표시는 미결 1-A, 필터는 미결 2-b 기준)

| 줄 | 테스트 | 현재 기대값 | 변경 후 기대값 | 근거 |
|---|---|---|---|---|
| 2906~2912 | `자동건조 시작(1)의 제어자 이름은 실사용자 그대로다` | `'UserA'` | `'자동건조(UserA)'` (제목도 변경) | 사용자 결정 |
| 2982~2993 | it.each `종료(2) row는 승계 userId가 %i(%s)여도 자동건조로 표시된다` | 전부 `'자동건조'` | 50 → `'자동건조(UserA)'`, 1005 → `'자동건조(타이머)'`, 1118 → `'자동건조(스케줄)'`, 1004 → `'자동건조(스케줄계정)'` (기대값 열 추가) | 결정 + 미결 1 |
| 2996~3005 | it.each `autoDryType %i(%s) row는 실사용자 이름을 유지한다` `[1], [4]` | 둘 다 `'UserA'` | 기대값 열 추가: `[1, '자동건조(UserA)']`, `[4, 'UserA']` (제목: `autoDryType %i row의 작업자는 %s다`) | 결정 + 미결 5 |
| 3021~3027 | `엑셀 경로에서도 종료(2) row는 자동건조로 표시된다` | `'자동건조'` | `'자동건조(UserA)'` | 결정 |
| 3032~3039 | `승계 userId가 1118인 종료(2) row의 mode에는 '수동 ' 접두어가 그대로 붙는다` | userId `'자동건조'`, mode `'수동 송풍'` | userId `'자동건조(스케줄)'`, mode `'수동 송풍'` 유지 | 미결 1 |
| 3050~3056 | `실사용자로 필터하면 종료(2) row가 제외된다` | `[1, 4, 0]` | `[2, 1, 4, 0]` (제목: `종료(2) row도 포함된다`) | 미결 2 |
| 3058~3064 | `실사용자로 필터한 결과에는 자동건조로 표시되는 행이 없다` | `not.toContain('자동건조')` | 자동건조 행(1·2)의 작업자가 모두 `'자동건조(UserA)'` | 미결 2 |
| 3075~3084 | `타이머 계정으로 필터해도 종료(2) row는 제외된다` | `[0]` | `[2, 0]` | 미결 2 |
| 3093~3099 | `종료(2) row만 남긴 사용자는 옵션에서 빠진다` | `[]` | `[50]` | 미결 2 |
| 3112~3121 | `종료(2)로만 등장한 사용자만 빠지고 나머지는 남는다` | `[50]` | `[50, 60]` (`user` 배열 순서) | 미결 2 |

변경 없이 그대로 통과해야 하는 테스트(회귀 기준): 3008~3018 일반 제어(0) 표시(`'UserA'`·`'타이머 '`·`'스케줄'`), 3066~3072 필터 미적용, 3101~3110 옵션 유지, 2897~2903 `autoDryType` 응답 유지, 2740~2889 LEAF-832 운영시간·엑셀 실행여부·정렬. 통합 테스트 `test/integration/controller/controller-service.integration-spec.ts:963-1057`은 자동건조 행이 없어 영향 없음.

주석·제목 갱신: 2891~2896(`이력 표시` 설명), 2905, 2934~2945(`describe("LFW-553 ...")` → LFW-561 기준으로), 3087~3091.

**신규** — 위 describe 안에 추가:

```ts
        /** LFW-561 — 대상 사용자 행이 없으면 일반 행과 같이 '알 수 없음'을 괄호에 넣는다. */
        it.each([[1], [2]])('autoDryType %i row의 사용자를 찾지 못하면 자동건조(알 수 없음)이다', async (autoDryType: number) => {
          setupLog([order({ autoDryType, userId: 9999 })]);

          const result = await service.getXControlLog(baseQuery);

          expect(result.controlLog.data[0].userId).toBe('자동건조(알 수 없음)');
        });

        /** findAllUsers는 withDeleted라 탈퇴자도 이름이 나온다. 옵션(userList)에서는 기존대로 빠진다. */
        it('탈퇴 사용자가 유발한 건조도 괄호에 이름이 보이고 옵션에는 없다', async () => {
          setupLog([order({ autoDryType: 2, userId: 70 })], [...ALL_USERS, { id: 70, name: '탈퇴자', deletedAt: new Date() }]);

          const result = await service.getXControlLog(baseQuery);

          expect(result.controlLog.data[0].userId).toBe('자동건조(탈퇴자)');
          expect(result.userList.map((u: { id: number }) => u.id)).not.toContain(70);
        });

        /** 미결 5 가정 — 3·4는 자동건조가 낸 명령이 아니라 기존 표시를 유지한다. */
        it.each([
          [3, 1118, '스케줄'],
          [3, 1004, '스케줄계정'],
          [4, 50, 'UserA']
        ])('autoDryType %i(userId %i) row는 기존대로 %s로 표시된다', async (autoDryType: number, userId: number, expected: string) => {
          setupLog([order({ autoDryType, userId })]);

          const result = await service.getXControlLog(baseQuery);

          expect(result.controlLog.data[0].userId).toBe(expected);
        });

        it('엑셀 경로에서도 시작(1) row는 자동건조(이름)이다', async () => {
          setupLog([order({ autoDryType: 1, userId: 1005 })]);

          const result = await service.getXControlLog(baseQuery, true);

          expect(result[0].userId).toBe('자동건조(타이머)');
        });
```

### 변경하지 않는 것

- `controller.repository.ts` `getControllerDetailById`·`findRemoconOrders` — 필요한 컬럼이 이미 select돼 있다.
- `auto-dry.util.ts` — 판별식 변경 없음.
- 앱 이력 `getControlHistoryList`·`getControlHistory` — 미결 3 추천안(a).
- `endTime`(①), `timerEndAt`·`timerMinute`·`timerEnabled`(②) — 호환 유지.
- 문서(`docs/**`) — 미결 4.

---

## 스키마 / API 변경사항

**DB**: 없음. DDL·엔티티 변경 없음.

**① `GET /api/v1/controller/normal/:slaveId`** (F1)

```jsonc
{
  "result": {
    "endTime": "2026-09-17 18:30:00",   // 기존 — 매장 로컬 문자열
    "timerMinute": 15,                  // 기존 — 설정된 총 분(잔여 아님)
    "isAutoDrying": true,               // 기존
    "activateTime": 1789637400000       // 신규 — epoch ms, 타이머 없으면 null
  }
}
```

**② `GET /api/v1/stores/:storeId/spaces`** (F2)

```jsonc
"hvac": [{
  "timerEnabled": false,                // 기존 — 자동건조 중 false
  "timerEndAt": null,                   // 기존 — 자동건조 중 null
  "timerMinute": null,                  // 기존 — 자동건조 중 null
  "autoDryEnabled": true,               // 기존
  "isAutoDrying": true,                 // 신규
  "activateTime": 1789637400000         // 신규 — ①과 같은 값·같은 타입
}]
```

**③ `GET /api/v1/controller/x/controlLog` + 엑셀** (F3·F4·F5) — `controlLog.data[].userId`(작업자 표시)

| autoDryType | 원본 userId | 현재(LFW-553) | 변경 후 (미결 1-A) |
|---|---|---|---|
| 0 | 실사용자(홍길동) | `홍길동` | `홍길동` |
| 0 | 1005 | `타이머 ` | `타이머 ` |
| 0 | 1118 | `스케줄` | `스케줄` |
| 1 | 실사용자(홍길동) | `홍길동` | `자동건조(홍길동)` |
| 1 | 1005 | `타이머 ` | `자동건조(타이머)` |
| 1 | 1118 | `스케줄` | `자동건조(스케줄)` |
| 1 | 1004 | `<1004 DB 이름>` | `자동건조(<1004 DB 이름>)` |
| 2 | 실사용자(홍길동) | `자동건조` | `자동건조(홍길동)` |
| 2 | 1005 / 1118 / 1004 | `자동건조` | `자동건조(타이머)` / `자동건조(스케줄)` / `자동건조(<1004 DB 이름>)` |
| 2 | 행 없음 | `자동건조` | `자동건조(알 수 없음)` |
| 3 | 1004 / 1118 | 현행 | 현행 (미결 5 가정) |
| 4 | 실사용자 | `홍길동` | `홍길동` (미결 5 가정) |

필터(미결 2-b): `?userId=<홍길동>` 결과에 값 2 행이 다시 포함되고, 값 2 행만 남긴 사용자도 `userList`에 나타난다.

---

## 고려사항 및 트레이드오프

| 검토한 안 | 채택 여부 | 이유 |
|---|---|---|
| 자동건조 전용 필드(`autoDryEndAt`) | 기각 | research "확정된 사항" — `activateTime`은 두 상태가 의도적으로 공유하는 컬럼이고, 갈라놓은 것은 플래그(`isTimerActivated`)다 |
| 기존 `endTime`·`timerEndAt`을 epoch로 바꾸기 | 기각 | 기존 FE 호환이 깨진다 |
| 서버가 남은 초(`remainingSeconds`)를 계산해 내림 | 기각 | 응답 지연·캐시만큼 어긋나고, 필드 설계가 이미 확정됐다 |
| ②에 LEFT JOIN + addSelect | 기각 | `getMany()`는 엔티티 컬럼만 매핑한다(LFW-534와 같은 이유) |
| ② 포인터 조회를 slaveDevice 기준 JOIN 쿼리로 | 기각 | 기기에 이미 `remoconOrderId`가 실려 있어 PK `IN`이 더 단순하고 대형 테이블에서 안전하다 |
| `0 → null` 정규화를 공통 헬퍼로 추출 | 보류 | 2회 등장이라 Rule of Three 미달. 세 번째 사용처가 생기면 추출한다 |
| research 안 "LFW-553 되돌리기 + FE 배지" | 기각 | 사용자가 `자동건조(이름)` 표시로 결정 |
| ① 상세에 `isTimerActivated` 추가 (research 문제 4) | 범위 밖 ("있으면 좋은") | 두 상태가 양립하지 않아 `isAutoDrying`만으로 분기된다(확정 사항) |
| 만료 직후 지난 `activateTime`을 서버에서 null 처리 | 기각 | 배치가 누적 조건으로 자가치유하고 창은 1분 남짓이다. DTO 설명에 "음수는 0으로" 명시 |

추가로 알아둘 점(이번에 손대지 않음):
- `getXControlLog`의 1118은 하드코딩이고 통합 스케줄 계정은 환경변수(`SPACE_SCHEDULE_ID`)다. 운영 외 환경에서는 `자동건조(<DB 이름>)`으로 보일 수 있다(기존 동작과 같은 성질).
- 엑셀 컬럼 키가 `storName`인데 행에는 `storeName`이 세팅된다(`controller.controller.ts:613` vs `controller.service.ts:2756`). 기존 코드 문제로 언급만 한다.
- `datetimeService.toFormattedLocalTime`은 `timestamp === 0`만 null로 본다(`datetime.service.ts:264`). raw 값이 문자열 `'0'`으로 오는 환경이라면 기존 `endTime`이 잘못 포맷된다. 신규 필드는 `Number()`로 정규화하므로 영향이 없다. 드라이버 반환 타입은 확인하지 못했다(아래 "있으면 좋은" 통합 테스트로 확인 가능).

---

## 웹 서칭 참조

해당 없음. 신규 라이브러리 선택이 없고, 사용하는 TypeORM API(`createQueryBuilder(Entity, alias)`·`select`·`addSelect`·`where`·`getRawMany`)는 같은 메서드(`store.repository.ts:211-217`)가 이미 같은 방식으로 쓰고 있어 버전 불확실성이 없다.

---

## 할일 목록

- [ ] Phase 0: 착수 조건
  - [ ] 미결 1·2·5 결정 받기 (Phase 3 착수 조건. Phase 1·2는 미결과 무관해 먼저 진행 가능)
  - [ ] 미결 3·4 결정 받기 (코드 범위에 영향 없음 — 결정 결과만 기록)
  - [ ] FE에 controlLog `userId`를 문자열 비교(`=== '자동건조'`)하는 코드가 있는지 확인 (F3 배포 순서 판단)
  - [ ] 기준선: `npx jest test/modules/airearth/controller/controller-service.spec.ts test/modules/airearth/store/store-service.spec.ts test/modules/airearth/store/find-slave-device-with-config.spec.ts test/modules/airearth/store/get-spaces-controller-config.spec.ts test/common/utils/auto-dry.util.spec.ts` 통과 확인 (`@seedn-corp/*` 미설치로 실패하면 사용자에게 `npm install` 요청)
  - [ ] 기준선 typecheck: `npx tsc --noEmit -p tsconfig.json` 결과 기록 (기존 오류가 있으면 이후 신규 오류만 비교)
- [ ] Phase 1: ① 상세 조회 `activateTime` (F1)
  - [ ] `controllerDetail.response.dto.ts`에 `activateTime` 필드 선언 (테스트가 타입이 아니라 동작으로 실패하도록 먼저)
  - [ ] 실패하는 테스트: 8-1 신규 4건 추가 + 1813~1820줄 테스트 수정 → 실행해 실패 확인
  - [ ] 구현: `controller.service.ts` 589줄 정규화 (변경 사항 1)
  - [ ] typecheck + 8-1 대상 spec 통과
- [ ] Phase 2: ② 도면 목록 `isAutoDrying`·`activateTime` (F2)
  - [ ] 2a 실패하는 테스트: 8-2 신규 4건 (+ 117줄 테스트 제목 보강) → 실패 확인
  - [ ] 2a 구현: `store-repository.interface.ts` 타입(변경 사항 3), `store.repository.ts` 포인터 조회·병합(변경 사항 4)
  - [ ] 2a typecheck + `find-slave-device-with-config.spec.ts` 통과
  - [ ] 2b 실패하는 테스트: 8-3 신규 describe → 실패 확인
  - [ ] 2b 구현: `store.service.ts` import·`buildSpaceItem`(변경 사항 5), `get-spaces.response.dto.ts`(변경 사항 6)
  - [ ] 2b typecheck + `store-service.spec.ts`·`get-spaces-controller-config.spec.ts` 통과
- [ ] Phase 3: 이력 제어자 `자동건조(이름)` (F3·F4·F5) — **미결 1·2·5 결정 후. 아래는 추천안(1-A, 2-b, 5 유지) 기준**
  - [ ] 실패하는 테스트: 8-4 표의 기존 테스트 10건 기대값 변경 + 신규 테스트 추가 → 실패 확인
  - [ ] 구현: `controller.service.ts` `getXControlLog` 7-1~7-4 (미결 2-a로 결정되면 7-2·7-3 생략, 주석만 수정)
  - [ ] `isAutoDryEndOrder` 미사용 여부 확인 후 제거 (내 변경으로 생긴 미사용만)
  - [ ] typecheck + `controller-service.spec.ts` 통과
- [ ] Phase 4: 전체 검증
  - [ ] `npm run test` 전체 단위 테스트
  - [ ] `npx tsc --noEmit -p tsconfig.json` (기준선 대비 신규 오류 0)
  - [ ] `npm run lint` (내 변경 줄에 대한 지적만 처리, 인접 코드 포맷 변경 금지)
  - [ ] (있으면 좋은) 통합 테스트 `test/integration/controller/controller-service.integration-spec.ts` `getNormalDetailController`(412~433줄)에 `activateTime`이 `number | null`인지 단언 추가 후 `npm run test:integration` — 실제 드라이버 반환 타입 확인용
- [ ] Phase 5 (있으면 좋은, 이번 계획 범위 밖): 미결 4 결정 후 `연동가이드: LFW-561`로 FE 연동 문서 작성 — 신규 필드 사용 규칙(카운트다운은 `activateTime`, 타이머 UI는 `isAutoDrying`으로 분기, 음수 클램프), `timerMinute` 의미 정정, controlLog 작업자 형식 변경
