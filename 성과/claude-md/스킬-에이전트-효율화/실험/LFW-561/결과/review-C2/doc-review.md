# 문서 리뷰: plan.md (LFW-561 자동건조 제어상태 노출)

> 검토일: 2026-12-04
> 대상: `plan.md` / 참고: `research.md`
> 코드 확인 기준: 현재 작업 트리 (research.md·plan.md의 base 커밋과 다를 수 있음)

## 판정: REVISION_REQUIRED

## 검토 항목 요약
- 필수 섹션: ✅ (목표 · 접근 방식 · 변경 사항 · 할일 목록 모두 있음)
- 실행 가능성: ⚠️ (A·B·D·F는 실제 코드 스니펫. C는 경로가 틀렸고, 이력 변경(Phase 3)은 스니펫이 없으며, D에 런타임 오류 가능성이 있음)
- 이전 단계 정합성: ❌ (research.md와 어긋나는 곳 3건, plan 안에서 서로 모순되는 곳 1건)
- DB 이름 규칙: 해당 없음 (DDL·엔티티 변경 없음. 기존 컬럼 `activateTime`, `remoconOrderId`, `autoDryType`만 조회함)

## 이슈 목록

### BLOCKER

- [ ] **변경 사항 E (`store.service.ts`) — 자동건조 중 `activateTime`이 항상 `null`이 됨**
  계획 코드는 `activateTime: device.isTimerActivated ? Number(device.activateTime) || null : null`이고, 주석도 "timerEndAt과 같은 조건으로 맞춘다"라고 적혀 있다. research.md "발견된 문제 1"과 "구현 시 고려사항 2"(`isTimerActivated` 가드를 복사하지 말 것)는 바로 이 가드를 금지한다. 자동건조는 `isTimerActivated=false`(research.md "activateTime vs isTimerActivated" 표)라서 이 코드대로면 건조 중 남은시간이 내려가지 않는다.
  plan 안에서도 맞지 않는다.
  - "고려사항 및 트레이드오프" 표: "`timerEndAt` 가드를 재사용 ✗ — 이번 작업의 핵심 함정"
  - F의 DTO 설명: "타이머·자동건조 종료 예정 시각"
  - "API 변경사항" 예시: `isAutoDrying: true`이면서 `activateTime: 1758101400000`

  같은 섹션 아래의 "`isAutoDrying()`이 요구하는 … `activateTime`은 … 이미 `device`에 실려 있고"라는 설명과도 어긋난다.
  근거: plan.md 변경 사항 E(153~155행), 트레이드오프 표(229행), 현재 가드는 `src/modules/airearth/store/store.service.ts:1410`, `:1423`

- [ ] **변경 사항 C — 파일 경로가 틀림**
  plan은 `src/modules/airearth/space/interface/store-repository.interface.ts`라고 적었지만, 이 파일은 없다. `SlaveDeviceWithConfig`는 `src/modules/airearth/store/interface/store-repository.interface.ts:8`에 있다. `store.repository.ts:26`도 `./interface/store-repository.interface`에서 import한다. 할일 목록 Phase 2에는 파일명만 있어서 경로를 정할 근거가 없다.

- [ ] **변경 사항 A — `pointerAutoDryType`을 응답에 남기는 결정이 research.md와 반대임**
  diff는 `delete controller['pointerAutoDryType'];`(현재 `controller.service.ts:588`)도 지운다. plan 본문에도 "`pointerAutoDryType`도 응답에 남긴다"라고 적혀 있다. research.md "구현 시 고려사항 1"은 "`delete controller['pointerAutoDryType']`는 **유지**한다 (내부 판별값)"라고 했다. plan은 이 결정을 뒤집는 근거나 합의를 적지 않았다. 할일 목록(272행)은 "`delete` 제거"라고만 해서 둘 다 지우는지 알 수 없다. B의 DTO 변경에 `pointerAutoDryType` 필드 선언이 없어 Swagger에 없는 필드가 응답에 섞이게 된다. "순수 추가, 응답 필드는 `activateTime`만 신규"라는 "API 변경사항" 섹션과도 맞지 않는다.
  근거: plan.md 61~69행, research.md 197행, `src/modules/airearth/controller/controller.service.ts:588-589`

- [ ] **변경 사항 B — 상세 DTO 타입이 `string | null`이어서 확정 사항과 다름**
  B의 `activateTime: string | null;`은 다음 내용과 맞지 않는다.
  - research.md "확정된 사항"(227행): 이름 `activateTime`, 타입 `number | null`, **두 API 동일**
  - plan F: `activateTime: number | null`
  - plan A: `Number(...) || null`로 숫자를 내려줌
  - B의 `default: 1758101400000`: 숫자 예시

  FE 계약(Swagger)이 실제 값과 달라진다.
  근거: plan.md 91행, 175행, research.md 227행

### MAJOR

- [ ] **변경 사항 D — 포인터 order ID가 하나도 없으면 `IN ()` 쿼리 오류 가능성**
  `pointerOrderIds`는 `.filter(Boolean)` 뒤에 빈 배열이 될 수 있다(공간의 모든 기기에 제어 이력이 없는 경우). 그래도 바로 `WHERE pointerOrder.id IN (:...pointerOrderIds)`를 실행한다. 기존 controllerConfig 조회는 `if (!devices.length) return [];`(`store.repository.ts:206`) 덕분에 빈 배열이 들어오지 않았다. 새 조회에는 그런 보호가 없다. TypeORM은 빈 배열을 `IN ()`으로 펼치고, MySQL은 이를 문법 오류로 처리한다(추측이 아니라 TypeORM의 알려진 동작이다. 다만 이 프로젝트의 TypeORM 버전에서 직접 실행해 보지는 않았다). 그러면 `GET /stores/:storeId/spaces` 전체가 실패할 수 있다. Phase 2 테스트 목록에도 "포인터 ID가 모두 없는 경우"가 빠져 있다.
  근거: plan.md 123~129행, `src/modules/airearth/store/store.repository.ts:205-217`

- [ ] **변경 사항 G / Phase 4 — 고칠 대상 문서가 저장소에 없음**
  `docs/controller/auto-dry-web-integration.md`가 현재 작업 트리에 없다(`**/auto-dry*.md` 검색 결과 0건, `docs/controller/`에는 `control-log-isactivated-change.md`, `controller-settings-api.md`, `controller-api.md`만 있음). 다른 브랜치에만 있거나 저장소 밖에서 관리되는 문서일 수 있지만(추측), plan은 "기존 문서 정정"을 전제로 오기 수정 항목을 적었다. 실제 파일 위치를 확인하거나, 새로 만드는 것이라면 그렇게 고쳐 적어야 한다.

- [ ] **이력 제어자 표기 / Phase 3 — 실행할 코드가 없음**
  A~F와 달리 `getXControlLog` 변경에는 코드 스니펫이 하나도 없다. 할일 항목 "판별 헬퍼 교체 · 제어자 병기 · 필터/옵션 제외 제거"는 세 가지 변경을 한 줄에 묶었다. 그래서 다음 내용을 계획에서 확인할 수 없다.
  - `isAutoDryControlOrder` 정의
  - `operatorName` 계산 순서: 현재는 `isAutoDryEndOrder` 분기가 1005/1118 분기보다 먼저 와야 한다(`controller.service.ts:2747-2754`)
  - `'타이머 '` 후행 공백 처리
  - `userIdList`(`:2734`)와 `userId` 필터(`:2743`)를 어떻게 바꾸는지

  "LFW-553 테스트를 새 규칙으로 전환"에도 파일 경로가 없다. 해당 테스트는 `test/modules/airearth/controller/controller-service.spec.ts`에 있다.
  research.md는 이력 변경을 "범위 확정 필요"(205~212행)로 남겼고, 제안한 방식도 "실사용자 이름 + FE `autoDryType` 배지"였다. plan의 "괄호 병기"와는 다르다. plan이 사용자 결정(2026-09-17)을 적어 두었으므로 방향이 어긋났다고 보지는 않는다. 다만 research에 적힌 배포 순서 리스크와 보고자·담당자 합의 필요 항목을 plan이 다루지 않았다.

### MINOR

- [ ] **할일 목록 Phase 1·2 — 테스트 파일 경로가 없음.** 기존 테스트 파일인 `test/modules/airearth/controller/controller-service.spec.ts`, `test/modules/airearth/store/find-slave-device-with-config.spec.ts`, `test/modules/airearth/store/get-spaces-controller-config.spec.ts` 중 어디에 추가할지 적으면 할일이 더 명확해진다.
- [ ] **research.md와 plan의 base 커밋이 다름.** research.md는 `c6d13977`, plan은 `e718ef51`(LFW-560 반영)을 base로 한다. research에 적힌 줄 번호 일부가 현재 코드와 다르다. 예를 들어 `delete controller['activateTime']`은 research에 588행으로 적혀 있지만 실제로는 589행이고, `getXControlLog`는 research의 2578행이 실제로는 2700행이다. plan의 줄 번호(589, 170, 1372)는 현재 코드와 맞는다. research를 새 base로 다시 확인했다는 기록이 있으면 좋다.
- [ ] **research.md "미결 사항" 표가 남아 있음.** 필드명(미결 1)과 이력 범위(미결 2)는 각각 "확정된 사항"과 plan의 사용자 결정으로 정해졌다. 그런데 research의 미결 표가 갱신되지 않아 독자가 혼동할 수 있다(plan 결함은 아니고 참고 사항이다).

## 확인한 사실 (지적 없음)

- `isAutoDrying()`의 위치와 시그니처는 `src/common/utils/auto-dry.util.ts:40`에 있고, `AutoDryStateInput.pointerAutoDryType` 필드도 있다. plan E의 import 경로와 맞다.
- `getControllerDetailById`가 이미 `activateTime`을 select하고 있다(`src/modules/airearth/controller/controller.repository.ts:587`). plan A의 "조회 변경 없음"은 사실이다.
- `RemoconOrder`는 `src/entities/index.ts:17`에서 export되고, `autoDryType` 컬럼이 있다(`src/entities/remoconOrder.entity.ts:85`). `SlaveDevice.remoconOrderId`도 있다(`src/entities/slaveDevice.entity.ts:131`).
- `findSlaveDeviceBySpaceIds`의 별도 조회·병합 패턴(`store.repository.ts:208-227`)은 research와 plan이 설명한 내용과 같다.
- `controllerDetail.response.dto.ts:170`의 `endTime`, `get-spaces.response.dto.ts:33`의 `GetSpacesHvacItemDto`, `:47`의 `timerMinute` 위치가 plan과 맞다.
- `controlDevice`와 `updateNormalControl`의 동기화 주석이 있다(`controller.service.ts:1008`).
- `tsconfig.build.json`이 있다.

## 잘된 점

- 목표 표(API별 지금/이후)와 "조회만 수정"이라는 범위 선언이 분명하다.
- 재사용 검토 표에서 기존 유틸(`isAutoDrying`)과 LFW-534 병합 패턴을 명시적으로 재사용하고, 새 판별식을 만들지 않는 이유를 research의 함정 3가지와 연결했다.
- 트레이드오프 표가 버린 대안과 그 이유(잔여 초 계산, 전용 필드 분리, 기존 필드 변경, join 한 번으로 조회)를 근거와 함께 남겼다.
- A의 `Number(...) || null` 정규화는 research의 "raw 쿼리 결과는 Number 정규화" 관례와 "0 → null" 확정 사항을 그대로 따른다.
- 검증 단계에서 `tsconfig.build.json`을 써야 한다는 주의 사항까지 적었다.
