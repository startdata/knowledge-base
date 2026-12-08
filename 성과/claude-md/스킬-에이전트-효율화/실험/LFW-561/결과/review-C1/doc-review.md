# 문서 리뷰: plan.md (LFW-561 자동건조 제어상태 노출)

> 검토일: 2026-12-04
> 대상: `plan.md` · 대조 문서: `research.md` · 규칙: 프로젝트 `CLAUDE.md`, 전역 `CLAUDE.md`

## 판정: REVISION_REQUIRED (재작성이 아니라 수정 후 재검토)

방향(공용 `activateTime` epoch ms, 순수 추가, `isAutoDrying()` 재사용, LFW-534 병합 패턴)은 research의 확정 사항과 맞는다. 하지만 아래 BLOCKER 5건 중 2건(E, D)은 그대로 구현하면 기능이 동작하지 않거나 API가 500을 낸다. 부분 수정으로 해결되는 수준이다.

## 검토 항목 요약
- 필수 섹션: ✅ (목표 · 접근 방식 · 변경 사항 · 할일 목록 모두 있음. 다만 목표에 Phase 3(요구 2)가 빠짐 → MAJOR-5)
- 실행 가능성: ❌ (잘못된 파일 경로 1건, 존재하지 않는 대상 문서 1건, Phase 3 코드 스니펫 없음)
- 이전 단계 정합성: ❌ (research가 "핵심 함정"으로 지목한 가드를 E에서 그대로 복사함, research가 "유지"로 정한 `pointerAutoDryType` 삭제를 A에서 제거함)
- DB 이름 규칙: 해당 없음 (DDL·엔티티 변경 없음)

---

## 이슈 목록

### BLOCKER

- [ ] **B-1. 변경 사항 E (`store.service.ts` diff, plan 154행) — 자동건조 중 `activateTime`이 항상 `null`이 된다**
  - 근거: plan의 코드는 `activateTime: device.isTimerActivated ? Number(device.activateTime) || null : null`이다. 자동건조는 `isTimerActivated: false`로 기록된다. 이는 `src/modules/airearth/controller/auto-dry.service.ts:154`, `:189`에서 확인했다. research "발견된 문제 1"은 바로 이 가드를 "신규 필드에 복사하면 남은시간이 영원히 내려가지 않는다"고 경고했다. plan 스스로도 트레이드오프 표(229행)에서 "이번 작업의 핵심 함정"이라고 적었고, F의 DTO 설명(171행), API 예시(217~218행: `activateTime` 값 + `isAutoDrying: true`)와도 모순된다. 코드 주석 "timerEndAt과 같은 조건으로 맞춘다"(153행)가 원인이다.
  - 수정 제안: 가드를 없애고 상세 API(A)와 같은 의미로 맞춘다. 예: `activateTime: Number(device.activateTime) || null,`. 주석도 "isTimerActivated 가드를 쓰지 않는다. 자동건조는 false다"로 바꾼다. Phase 2 테스트 "자동건조 중"에 `isTimerActivated=false`이면서 `activateTime`이 non-null임을 단언하는 케이스를 명시한다.

- [ ] **B-2. 변경 사항 D (`store.repository.ts` diff, plan 123~129행) — 포인터 ID가 비면 `IN ()` 쿼리로 MySQL 1064 에러가 난다**
  - 근거: `pointerOrderIds`가 빈 배열이어도 `.where('pointerOrder.id IN (:...pointerOrderIds)')`가 실행된다. 센서·스위치만 있는 공간, 제어 이력이 없는 신규 컨트롤러, `remoconOrderId=0`인 기기만 있으면 빈 배열이 된다. 재사용하겠다는 LFW-534 패턴은 바로 이 문제를 가드로 막고 있다. `test/modules/airearth/store/find-slave-device-with-config.spec.ts:27`, `:108`에 "IN () 는 MySQL 1064다"라고 적혀 있다. 이 메서드는 `GET /stores/:storeId/spaces`의 유일한 기기 조회(같은 spec 22행)이므로, 실패하면 도면 API 전체가 500이 된다.
  - 수정 제안: `const pointerOrders = pointerOrderIds.length ? await ...getRawMany() : [];` 같은 가드를 스니펫에 넣는다. 테스트 목록에 "포인터 ID가 모두 비면 remoconOrder 쿼리를 실행하지 않는다"를 추가한다.

- [ ] **B-3. 변경 사항 C (plan 94행) — 파일 경로가 틀렸다**
  - 근거: plan은 `src/modules/airearth/space/interface/store-repository.interface.ts`라고 적었다. 하지만 `space/` 아래에는 `interface/` 디렉터리가 없다. `SlaveDeviceWithConfig`는 `src/modules/airearth/store/interface/store-repository.interface.ts:8`에 있다. `store.repository.ts:26`도 이 경로에서 import한다.
  - 수정 제안: 경로를 `src/modules/airearth/store/interface/store-repository.interface.ts`로 고친다. 할일 목록(276행)에도 같은 경로를 적는다.

- [ ] **B-4. 변경 사항 G · Phase 4 (plan 187행, 284행) — 수정 대상 문서가 저장소에 없다**
  - 근거: `docs/controller/auto-dry-web-integration.md`를 Glob(`**/auto-dry*.md`)과 Grep(`auto-dry-web-integration`, `남은 시간(분)`)으로 찾았지만 없었다. `docs/controller/` 아래에는 `control-log-isactivated-change.md`, `controller-settings-api.md`, `controller-api.md`만 있다. research(166행)는 이 문서가 있다고 적었지만 근거 경로를 확인할 수 없다. 다른 저장소(FE·위키)에 있거나, 다른 브랜치에만 있거나, 커밋되지 않은 파일일 수 있다.
  - 수정 제안: 문서의 실제 위치(저장소·브랜치·경로)를 확인해 적는다. 문서가 없다면 "정정"이 아니라 "신규 작성"으로 바꾸고 작성 위치를 정한다. 판단이 어려우면 사용자에게 확인한다.

- [ ] **B-5. 변경 사항 A (plan 61~69행) — `pointerAutoDryType`을 응답에 노출해 research 결정과 충돌한다**
  - 근거: diff가 `delete controller['pointerAutoDryType'];` 줄까지 지운다(62행). 69행에는 "pointerAutoDryType도 응답에 남긴다"고 적었다. 반면 research "구현 시 고려사항 1"은 "`delete controller['pointerAutoDryType']`는 **유지**한다 (내부 판별값)"라고 정했다. 기존 테스트 `test/modules/airearth/controller/controller-service.spec.ts:1813~1819`도 미노출을 단언한다. DTO(B)에 이 필드 정의가 없어 문서에 없는 필드가 나가게 된다. "순수 추가" 표(14~17행)·API 변경사항(203~209행)에도 이 필드가 없다. research 근거 없이 정한 내용이다.
  - 수정 제안: 62행의 `-` 줄을 지우고(삭제 유지) 69행 항목을 없앤다. 노출이 꼭 필요하다면 근거, DTO 정의, 테스트 변경을 같이 적고 research 결정을 갱신한다.

### MAJOR

- [ ] **M-1. 변경 사항 B (plan 91행) — DTO 타입이 `string | null`이다**
  - 근거: research 확정 사항(227행)은 "타입 `number | null` · 두 API 동일"이다. A의 런타임 값은 `Number(...) || null`이므로 number이고, F(175행)는 `number | null`이다. TS 타입이 Swagger 스키마 추론에 쓰이므로, FE가 받는 계약 문서가 실제와 달라진다.
  - 수정 제안: `activateTime: number | null;`로 고친다. 필요하면 `type: Number`를 명시한다.

- [ ] **M-2. 할일 목록 Phase 1~3 — 깨지는 기존 테스트가 목록에 없다**
  - 근거 (직접 확인함):
    - `test/modules/airearth/controller/controller-service.spec.ts:1813` — "판별용 원시값 pointerAutoDryType·activateTime은 응답에 담지 않는다". A를 적용하면 실패한다.
    - `test/modules/airearth/store/find-slave-device-with-config.spec.ts:117~127` — `createQueryBuilder` `toHaveBeenCalledTimes(1)`을 단언한다. D가 두 번째 쿼리를 추가하면 실패한다. 이 spec의 `device()` 픽스처에는 `remoconOrderId`가 없어서, B-2를 고치지 않으면 빈 IN 경로가 그대로 실행된다.
    - `controller-service.spec.ts:2906` — "자동건조 시작(1)의 제어자 이름은 실사용자 그대로다"(LEAF-832·LFW-553 규칙). Phase 3을 적용하면 실패한다. plan은 "LFW-553 테스트 전환"(282행)만 적었고, 이 케이스는 `이력 표시` describe(2891행)에 있어 범위가 모호하다.
    - `controller-service.spec.ts:2945` — `describe("LFW-553 자동건조 종료 작업자 '자동건조' 표시")`.
  - 수정 제안: 각 Phase에 "수정할 기존 테스트" 하위 항목을 파일:줄 단위로 추가한다.

- [ ] **M-3. 할일 목록 · 테스트 계획 — 새 테스트의 파일 위치와 케이스가 부족하다**
  - 근거: 프로젝트 CLAUDE.md는 테스트 위치를 `test/**/*.spec.ts`로 정한다. plan은 테스트를 어느 파일에 추가하는지 적지 않았다. 리포지토리(D) 케이스도 없다(빈 포인터 ID 미조회, `id` 문자열 키 매칭, 중복 ID 제거). Phase 3 테스트도 "새 규칙으로 전환" 한 줄뿐이다.
  - 수정 제안:
    - 파일 지정 — Phase 1: `test/modules/airearth/controller/controller-service.spec.ts`, Phase 2 리포지토리: `test/modules/airearth/store/find-slave-device-with-config.spec.ts`, Phase 2 서비스: `test/modules/airearth/store/get-spaces-controller-config.spec.ts` 또는 `store-service.spec.ts`.
    - Phase 3 케이스 열거 — autoDryType 1/2 병기, 1005/1118 승계 시 `자동건조(타이머)`·`자동건조(스케줄)`(후행 공백 없음), 값 4·3·0 유지, 작업자 필터에 값 2 포함, `userList` 옵션에 값 2 사용자 포함, 엑셀 경로 동일.

- [ ] **M-4. 이력 제어자 표기 (plan 233~263행) · 할일 Phase 3 — 코드 스니펫 없이 설명만 있다**
  - 근거: A~F는 diff가 있지만 Phase 3은 `operatorName` 계산, `isAutoDryControlOrder` 정의, 필터·옵션 수정을 모두 글로만 적었다. 대상 코드 위치(`controller.service.ts:2719~2754`)도 없다. research는 2578행이라고 적었지만 실제는 2700행이다. 공백 제거 규칙처럼 실수하기 쉬운 부분이 많아 구현자마다 결과가 달라질 수 있다.
  - 수정 제안: `getXControlLog`의 2725~2754행 diff를 실제 코드로 적는다.

- [ ] **M-5. 목표(8~19행) · API 변경사항(198~200행) — 범위와 호환성 설명이 사실과 다르다. 롤백·배포 순서 검토가 없다**
  - 근거: 목표는 요구 1(제어 상태)만 다루고 "이 계획은 조회만 수정한다"고 적었다. 하지만 Phase 3은 요구 2를 바꾼다. API 변경사항의 "순수 추가이며 기존 필드·동작 변화는 없다"도 Phase 3에는 맞지 않는다. Phase 3은 `controlLog.data[].userId` 표시 문자열, 작업자 필터 결과, 필터 옵션 목록, 엑셀 출력을 바꾼다. 또 research(132행)에 따르면 develop·main에 배포된 LFW-553 동작을 되돌리는 변경이다. research가 제기한 "배포 순서 리스크"(211행)도 plan에서 다루지 않았다.
  - 수정 제안:
    - 목표에 요구 2를 추가하고, API 변경사항에 `GET /api/v1/controller/x/controlLog`(+excel) 동작 변경을 따로 적는다.
    - 배포 순서(FE 영향 유무), 롤백 방법(Phase 3만 되돌릴 수 있게 커밋을 분리할지)을 적는다.

- [ ] **M-6. 이력 제어자 표기 — 결정 근거가 research와 이어지지 않고, LEAF-832의 우려를 검증하지 않았다**
  - 근거: research가 분석한 선택지는 "실사용자로 되돌림 + FE 배지"뿐이다. 미결 #2는 "QA·기획 합의"가 필요하다고 했고, 보고자·담당자 합의도 요구했다. plan은 "사용자 결정(2026-09-17)"으로 research에 없는 제3안(병기)을 채택했는데, 누가 어떤 근거로 합의했는지 적지 않았다. 또 작업자 필터에서 값 2 제외를 없애면, LEAF-832가 이름 유지를 택한 이유("실사용자 필터에 본인이 안 누른 행이 섞인다", `controller-service.spec.ts:2893~2895`)가 다시 생긴다. 병기 표시로 이 문제가 충분히 해소되는지는 가정일 뿐 검증하지 않았다.
  - 수정 제안: 결정 주체·합의 대상(보고자·담당자 포함 여부)을 적는다. LEAF-832의 우려를 받아들이는 이유를 한 줄로 명시하고, research의 미결 #2를 갱신해 달라고 요청한다.

### MINOR

- [ ] **m-1. 문서 머리말 — research와 기준 커밋이 다르다**: research는 base `c6d13977`, plan은 `e718ef51`(LFW-560 반영) 기준이다. 줄 번호가 일부 어긋난다(research 588행 → 실제 589행, research `getXControlLog` 2578행 → 실제 2700행). plan의 589·170·8·1372행은 현재 코드와 맞는다. research를 새 base에서 다시 확인했는지 한 줄 남기는 것을 권장한다.
- [ ] **m-2. Phase 5 `npm run lint` (288행)**: `package.json:16` 기준 `eslint ... --fix`라서 변경하지 않은 인접 코드까지 고칠 수 있다(전역 규칙 "인접 코드 포맷 변경 금지"). 변경 파일만 대상으로 하고 `--fix` 없이 실행하는 방식을 권장한다.
- [ ] **m-3. 변경 사항 D (123행)**: `pointerOrderIds`를 모든 기기에서 모은다. 스위치는 이력이 `powerOrder`에 쌓이는데(`controller.service.ts:560` 주석), 스위치의 `remoconOrderId`가 무엇을 가리키는지는 확인하지 못했다. `isAutoDrying`이 deviceType 2 외에는 false를 돌려주므로, `deviceType === 2`로 먼저 걸러 조회 범위와 모호함을 줄이는 것을 권장한다.
- [ ] **m-4. 변경 사항 E·F — offline 기기 처리를 정하지 않았다**: `GetSpacesHvacItemDto`의 다른 필드 설명은 "offline이면 null"을 따른다. `isAutoDrying`은 boolean이고 `activateTime`은 offline 규칙에 대한 언급이 없다. offline일 때의 값을 DTO 설명에 명시한다.
- [ ] **m-5. Phase 5 검증 — 실제 SQL 검증 수단이 없다**: D는 새 SQL을 추가하는데 단위 테스트는 mock뿐이다. `test/integration/store/store-service.integration-spec.ts`에는 `getSpaces` 케이스가 없다(Grep 0건). 로컬·스테이징에서 수동으로 확인할 절차(컨트롤러 없는 공간, 자동건조 중 기기)를 검증 기준에 적어 두는 것을 권장한다.

---

## 코드베이스 대조 결과

### 확인함 (Read/Grep/Glob)
| plan 참조 | 결과 |
|---|---|
| `controller.service.ts:589` `delete controller['activateTime']`, 588 `pointerAutoDryType` 삭제 | 있음 |
| `getControllerDetailById`가 `activateTime` select | 있음 (`controller.repository.ts:587`) |
| `controllerDetail.response.dto.ts` `endTime` 170행 | 있음 |
| `src/common/utils/auto-dry.util.ts` `isAutoDrying()` 판별식·입력 타입 | 있음 (research 설명과 일치) |
| `SlaveDeviceWithConfig` 8행 | 있음. 단 경로는 `store/interface/` (B-3) |
| `store.repository.ts` `findSlaveDeviceBySpaceIds` controllerConfig 병합 패턴 | 있음 (188~228행) |
| `RemoconOrder` `@src/entities` export, `autoDryType` 컬럼 | 있음 (`entities/index.ts:17`, `remoconOrder.entity.ts:85`) |
| `SlaveDevice.remoconOrderId`·`activateTime`·`isTimerActivated`·`power` 엔티티 컬럼 | 있음 |
| `store.service.ts:1372` `buildSpaceItem`, `timerEndAt` `isTimerActivated` 가드 | 있음 (1423행) |
| `get-spaces.response.dto.ts` `GetSpacesHvacItemDto` `timerMinute` | 있음 (47행) |
| 자동건조가 `isTimerActivated: false`로 기록 | 있음 (`auto-dry.service.ts:154`, `:189`) |
| `getXControlLog` `isAutoDryEndOrder`, 1005/1118 분기, `'타이머 '` 후행 공백, 필터·옵션의 값 2 제외 | 있음 (2700~2754행) |
| `controlDevice`·`updateNormalControl` 두 벌 + 동기화 의무 주석 | 있음 (1008행 `⛔ ... 한쪽만 고치면`, Step 3.5: 936·1050행) |
| `tsconfig.build.json` | 있음 |
| `isAutoDrying` import 경로 `@src/common/utils/auto-dry.util` | 있음 |

### 확인하지 못함
- `docs/controller/auto-dry-web-integration.md`: 저장소에서 찾지 못했다 (B-4)
- 커밋·브랜치 사실(`e718ef51`, `c6d13977`, `8ee02626`의 develop·main 배포 여부, LFW-560 내용): git 명령을 실행하지 못해 확인하지 못했다
- `schedulers.service.ts:4066`(LEAF-864) 주석, 만료 배치 주기(운영 크론 `helm-sdn-batch`): 운영 설정은 저장소 밖에 있다
- 스위치·센서의 `remoconOrderId` 의미 (m-3)
- MySQL 드라이버가 `activateTime`·`id`를 문자열로 돌려주는지 (research의 주장, 실행 환경이 필요)
- Jira 코멘트, FE 요청 내용, 2026-09-17 사용자 결정의 주체 (M-6)

---

## 잘된 점
- research 확정 사항(공용 `activateTime`, `0 → null`, 두 API 같은 이름, 기존 `endTime`·`timerEndAt` 유지)을 접근 방식 1~3에 정확히 옮겼다.
- 새 판별식을 만들지 않고 `isAutoDrying()`을 재사용하며, 그 이유(세 가지 함정)를 research와 연결해 적었다.
- `getMany()`가 엔티티 컬럼만 매핑한다는 제약을 이해하고 LFW-534 병합 패턴을 골랐다. 트레이드오프 표에서 다른 선택지(잔여 초 계산, 전용 필드, 형식 변경)를 버린 이유를 하나씩 적었다.
- 줄 번호(589·170·8·1372)가 현재 코드와 맞는다. typecheck를 `tsconfig.build.json`으로 해야 한다는 주의까지 남겼다.
- LFW-560 이후 쓰기 경로가 두 벌이 된 위험을 별도 절로 기록했다.
