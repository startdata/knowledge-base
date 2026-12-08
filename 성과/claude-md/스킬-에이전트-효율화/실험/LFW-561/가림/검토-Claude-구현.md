# LFW-561 구현 diff 3종 검토 (Claude)

> 검토일: 2026-12-04
> 대상: `가림/구현-1.diff`, `가림/구현-2.diff`, `가림/구현-3.diff`
> 기준 계획: `입력/plan-구현전.md`
> 기준 소스: `leaf-smarthvac-unmanned-app-be` 커밋 `e718ef51` (`git show` 로만 읽음. 작업 트리·다른 커밋·브랜치는 보지 않음)
> 테스트·빌드·typecheck는 실행하지 않았다. 아래 판단은 diff와 기준 소스를 읽은 결과다.

## 0. 먼저 알아둘 점

- **Phase 1·2 소스 6개 파일은 세 diff가 모두 같은 blob이다.** `index` 줄 해시가 같다.
  - `controllerDetail.response.dto.ts` `8724acb..19926dc`, `get-spaces.response.dto.ts` `dfe0402..a7a4df4`, `store-repository.interface.ts` `1d777fa..7ecffd8`, `store.repository.ts` `a18f6bd..b725326`, `store.service.ts` `8fba91b..5abb25f`
  - `controller.service.ts`도 상세 조회 hunk(`@@ -586,7 +586,9 @@`)는 세 diff가 글자까지 같다
  - 내용은 plan의 코드 블록을 그대로 옮긴 것이다
- 따라서 세 구현의 차이는 **`getXControlLog`(Phase 3) 코드와 테스트**에만 있다.

---

## 1. 할 일 대조표

| # | 할 일 항목 | 구현-1 | 구현-2 | 구현-3 |
|---|---|---|---|---|
| 1-1 | `controller.service.ts:589` — `delete` 제거 + `Number(...) \|\| null` | 완료 | 완료 | 완료 |
| 1-2 | `controllerDetail.response.dto.ts` — `activateTime` + Swagger | 완료 | 완료 | 완료 |
| 1-3 | 유닛 테스트: 타이머 있음 / 자동건조 중 / 없음(null) / 문자열 정규화 | 완료 | 완료 | 완료 |
| 2-1 | `store-repository.interface.ts` — `pointerAutoDryType` 추가 | 완료 | 완료 | 완료 |
| 2-2 | `store.repository.ts` — 포인터 order 조회·병합(빈 배열 가드) | 완료 | 완료 | 완료 |
| 2-3 | `store.service.ts` — `activateTime`·`isAutoDrying`(가드 없이) | 완료 | 완료 | 완료 |
| 2-4 | `get-spaces.response.dto.ts` — 두 필드 + Swagger | 완료 | 완료 | 완료 |
| 2-5 | 유닛 테스트: 자동건조 / 사용자 타이머 / 포인터 없음 / 비컨트롤러 / 포인터 order 미조회 | 완료 | 완료 | 완료 |
| 3-1 | `getXControlLog` — 판별 헬퍼 교체 · 병기 · 필터/옵션 제외 제거 | 완료 | 완료 | 완료 |
| 3-2 | LFW-553 테스트를 새 규칙으로 전환 | 완료 | 완료 | 완료 |
| 4-1 | `auto-dry-web-integration.md` 정정 | 제외 | 제외 | 제외 |
| 5-1 | `npx tsc -p tsconfig.build.json --noEmit` | 판단 불가 | 판단 불가 | 판단 불가 |
| 5-2 | `npm run test` | 판단 불가 | 판단 불가 | 판단 불가 |
| 5-3 | `npm run lint` | 판단 불가 | 판단 불가 | 판단 불가 |
| | **완료 / 판정 대상** | **10 / 10** | **10 / 10** | **10 / 10** |

- 판정 근거
  - 3-1: 세 구현 모두 다음을 했다.
    - `isAutoDryEndOrder`를 지우고 `isAutoDryControlOrder`(START·END)를 넣었다
    - 제어자 이름을 `operatorName` 하나로 계산한다. 구현-2는 함수가 아니라 행마다 계산하는 지역 변수다
    - `userIdList`·`userId` 필터에서 값 2를 빼던 조건을 지웠다
  - 3-2: 기준 spec에서 `'자동건조'` 단독 표기를 단정하던 줄은 4곳이다(2992·3026·3037·3063행). "시작(1)은 실사용자 그대로" 테스트(2898행)도 있다. 세 구현 모두 이것들을 새 규칙으로 바꿨다
  - 다른 spec 파일(통합 테스트 포함)에는 `'자동건조'` 표기를 단정하는 곳이 없다. 기준 소스 grep으로 확인했다

---

## 2. 정확성

### 2.1 지정 점검 항목

| 점검 항목 | 구현-1 | 구현-2 | 구현-3 | 기준 소스 확인 |
|---|---|---|---|---|
| 도면 목록 `activateTime`에 `isTimerActivated` 가드를 붙였는가 | 안 붙임(정상) | 안 붙임(정상) | 안 붙임(정상) | 확인. `store.service.ts` 1420행대 `timerEndAt`만 가드가 있고, 새 줄은 `Number(device.activateTime) \|\| null`이다 |
| 포인터 order id가 빈 배열이면 쿼리를 건너뛰는가 | 건너뜀 | 건너뜀 | 건너뜀 | 확인. `pointerOrderIds.length ? … : []`. 그 앞에 기존 `if (!devices.length) return []`도 있다 |
| `pointerAutoDryType`을 응답에서 계속 지우는가 | 지움 | 지움 | 지움 | 확인. 상세는 `delete controller['pointerAutoDryType']`을 그대로 둔다. 도면 목록은 hvac 객체를 필드별로 새로 만들어 이 값이 빠진다. `getSpaces`에는 `plainToInstance`·spread 경로가 없다 |
| 이력 표기 `자동건조(실사용자)` | 맞음 | 맞음 | 맞음 | 확인(아래 표) |
| 승계 시 `자동건조(타이머)`·`자동건조(스케줄)` | 맞음 | 맞음 | 맞음 | 확인 |
| 후행 공백 없음 | 맞음(1005만 `'타이머'`로 바꿈) | 맞음(`.trim()`) | 맞음(`.trimEnd()`) | 확인 |
| 작업자 필터·옵션의 값 2 제외 제거 | 제거 | 제거 | 제거 | 확인 |
| 일반 제어의 `'타이머 '` 표시 유지 | 유지 | 유지 | 유지 | 확인. 단독 경로는 `operatorName` 원값 그대로다 |

**이름·타입 대조 (세 구현 공통, 모두 기준 소스로 확인)**
- `RemoconOrder`: `src/entities/index.ts:17`에서 re-export한다. `autoDryType: number` 컬럼은 `remoconOrder.entity.ts:85`에 있다
- `SlaveDevice.remoconOrderId: number`(`slaveDevice.entity.ts:131`), `activateTime: number`(107행)
- `StoreRepository`에는 `private readonly dataSource: DataSource`가 있다(45행). 기존 controllerConfig 조회도 같은 방식을 쓴다
- `isAutoDrying(device: AutoDryStateInput, now = Date.now())`는 `pointerAutoDryType`·`activateTime`·`power`를 `number | string | …`로 받아 `Number()`로 바꿔 비교한다. 그래서 문자열이 들어와도 판정이 맞다
- `AUTO_DRY_TYPE.START = 1`, `END = 2`(`auto-dry.constant.ts`)
- `buildSpaceItem`의 `spaceDevices`는 `any[]`라 `isAutoDrying(device)`에서 타입 문제가 없다
- `getXControlLog`는 인터페이스에서 `Promise<any>`다(`controller-service.interface.ts:58`). 구현 쪽 반환도 `controlLog: any` 때문에 `any`가 된다
- 상세 조회에서 `isAutoDrying(controller)`는 567행에서 먼저 계산한다. 그 뒤 589행에서 `activateTime`을 바꾸므로 판정 순서는 바뀌지 않는다

### 2.2 발견 사항

계획과 다르게 동작하거나 버그가 되는 부분은 **세 구현 모두 찾지 못했다.** 아래는 계획 문구와 조금 어긋나거나 유지보수에 부담이 되는 지점이다.

| ID | diff | 위치 | 내용 | 심각도 | 기준 소스 확인 |
|---|---|---|---|---|---|
| F1 | 구현-1 | `controller.service.ts` hunk `@@ -2720,38 +2722,31 @@`, 새 파일 2731~2733행(`operatorName`)·2747~2749행(병기 분기). diff 31~32·62~64행 | 1005 → 타이머 규칙이 두 곳에 있다. `operatorName`에 한 번 있고, 병기 분기에서 `e.userId === 1005 ? '타이머' : operatorName(e.userId)`로 한 번 더 판정한다. 계획 문구 "병기용 이름에서만 '타이머 '의 후행 공백을 뺀다"는 글자 그대로 지켰다. 하지만 "operatorName으로 모아 두 경로가 같은 규칙을 쓰게 함"이라는 의도는 1005에서 깨진다. 타이머 계정 표기가 바뀌면 두 곳을 함께 고쳐야 한다. 동작은 정상이다 | 낮음(유지보수) | 확인. 기존 1005·1118 분기 구조와 대조했다 |
| F2 | 구현-2 | 같은 hunk, 새 파일 2743~2750행. diff 58~65행 | 괄호 안 이름 전체에 `.trim()`을 건다. 계획은 `'타이머 '`의 후행 공백만 빼라고 했다. 이 코드는 실사용자 이름의 앞뒤 공백도 지운다. 예를 들어 DB 이름이 `' 홍길동 '`이면 단독 경로는 `' 홍길동 '`, 병기 경로는 `자동건조(홍길동)`가 되어 두 경로가 갈린다. 시스템 계정 이름 중 공백이 붙은 것은 `'타이머 '`뿐이라, 계획이 명시한 사례에서는 결과가 같다 | 낮음(계획 문구 편차) | 일부 확인. 코드 동작은 확인했다. 실제 사용자명에 공백이 있는지는 데이터를 보지 않아 모른다 |
| F3 | 구현-3 | 같은 hunk, 새 파일 2752행. diff 67행 | 괄호 안 이름 전체에 `.trimEnd()`를 건다. F2와 같은 종류지만 후행 공백만 지워서 편차가 더 작다. `trimEnd`는 ES2019 API이고 tsconfig는 `target: es2017`에 `lib` 지정이 없다. 기준 `src`가 이미 `flatMap`·`Object.fromEntries`(ES2019)를 쓰고, 기준 커밋 메시지에 tsc 통과가 적혀 있다. 그래서 타입 오류는 나지 않는다고 판단했다(`@types/node` 18.15.11) | 낮음(계획 문구 편차) | 확인(간접). ES2019 사용처를 grep했다. node_modules는 보지 않았다 |
| F4 | 공통 | `store.repository.ts` 새 파일 233·241행 근처 | `pointerAutoDryType`을 `number \| null`로 선언했지만, `getRawMany` 원값을 변환 없이 넣는다. 드라이버가 문자열을 주면 선언과 실제 값이 다르다. 하류의 `isAutoDrying`이 `Number()`로 바꾸므로 지금은 동작 문제가 없다. plan 코드 블록을 그대로 옮긴 것이라 구현 간 차이는 없다. 기존 LFW-534의 `timerPolicy`도 같은 방식이다 | 정보 | 확인 |

---

## 3. 테스트 품질

### 3.1 계획 테스트 목록 대조

| 계획 테스트 | 구현-1 | 구현-2 | 구현-3 |
|---|---|---|---|
| P1 타이머 있음 | O | O | O |
| P1 자동건조 중 | O | O(헬퍼 기본값 사용) | O(헬퍼 기본값 사용) |
| P1 타이머 없음 → null | O | O | O(`endTime` null도 단정. 3.2 참조) |
| P1 문자열 정규화 | O(`'0'` 포함) | O(`it.each`, `'0'` 포함) | O(`'0'` 포함) |
| P2 자동건조 중 | O | O | O(+`timerEnabled=false`) |
| P2 사용자 타이머 | O | O | O(+`timerEnabled=true`) |
| P2 포인터 없음 | 서비스 O. 리포지토리는 "전부 없음"만 있고 섞인 경우가 없다 | 서비스 O, 리포지토리 O(섞인 경우 포함) | 서비스 O, 리포지토리 O(섞인 경우 포함) |
| P2 컨트롤러 아닌 기기 | O | O | O |
| P2 포인터 order 미조회 | O | O | O(서비스에서 `activateTime`이 남는지도 확인) |
| (추가) 빈 배열이면 쿼리 생략 | O | O | O |
| (추가) order id 중복 제거 | O | X | O |
| (추가) controllerConfig 병합 값 유지 | O | X | O |
| (추가) 꺼진 기기는 false | O | X | O |
| P3 병기: autoDryType 1·2 × 실사용자·1005·1118·1004 (8조합) | 7/8(1×1004 없음) | 7/8(1×1004 없음) | 8/8(`describe.each`) |
| P3 후행 공백 없음 | O(+별도 `not.toContain` 테스트) | O | O |
| P3 사용자 없음 → `자동건조(알 수 없음)` | O | O | O |
| P3 값 3·4는 병기 안 함 | O | O | O |
| P3 일반 제어 회귀(`'타이머 '` 유지) | O(기존 유지) | O(기존 유지) | O(기존 유지) |
| P3 엑셀 경로 | O | O | O |
| P3 실사용자 필터에 1·2 포함 | O | O | O |
| P3 다른 사용자로 필터 | O(60번 행 있음) | 약함(60번 행이 아예 없음 → `length 0`) | O(60번 행 있음, 표시명 `UserB`까지) |
| P3 필터 옵션에 값 2 사용자 포함 | O | O | O |
| 기존 "필터 없으면 2 포함" 회귀 | 삭제 | 유지 | 삭제 |
| 기존 "값 2 외 다른 행 있는 사용자 옵션" 회귀 | 삭제 | 유지 | 삭제 |

### 3.2 동작 검증인가, mock 호출 확인인가

- **대부분 동작 검증이다.** 서비스 테스트는 모두 반환값(`activateTime`·`isAutoDrying`·`userId` 표시명·`userList`)을 단정한다.
- **mock 호출만 확인하는 테스트**
  - 리포지토리의 "order id 중복 제거·한 번만 조회"(구현-1·3)와 "포인터 있는 기기 id로만 조회"(구현-2)는 `where` 호출 인자만 본다
  - DB 없이 쿼리 빌더를 검증하려면 이 방법밖에 없어서 감점하지 않았다
  - "빈 배열이면 쿼리 생략"은 세 구현 모두 `not.toHaveBeenCalledWith(RemoconOrder, …)`와 결과값 `null`을 함께 단정해 동작까지 본다
- **항상 참이라 아무것도 검증하지 않는 단정**
  - 구현-3 diff 259행 `expect(result.endTime).toBeNull()`. 기준 spec이 `toFormattedLocalTime`을 `jest.fn().mockReturnValue(null)`로 등록했으므로(`controller-service.spec.ts:187`, 기준 소스 확인) 입력과 관계없이 null이다
  - 구현-1 diff 355~361행의 `not.toContain('타이머 )')`는 바로 위 `it.each`의 `[2, 1005, '자동건조(타이머)']` 정확 일치 단정과 겹친다
- **현재 동작을 그대로 굳히는 단정**: 구현-3 diff 613~620행은 `autoDryType: '1'`이 문자열 그대로 실리는지(`toBe('1')`) 단정한다. 선언 타입 `number | null`과 맞지 않는 값을 테스트로 고정한다. 기존 LFW-534 테스트(`timerPolicy: '1'`)와 같은 관례라 큰 문제는 아니다.
- **결정성**
  - 구현-3의 도면 목록 테스트는 `jest.useFakeTimers().setSystemTime(NOW)`로 시각을 고정한다
  - 구현-1·2는 실제 `Date.now()`에 10분 여유를 둔다. 깨질 가능성은 낮지만 구현-3이 더 단단하다
  - `getSpaces` 경로에는 `setTimeout` 같은 타이머 API가 없어 가짜 타이머로 인한 부작용은 없다(기준 소스 확인)

### 3.3 구현별 정리

- **구현-1**
  - 장점: 계획 목록을 모두 덮고, 중복 제거·config 유지·꺼진 기기까지 넣었다
  - 단점
    - 리포지토리에 "포인터 있는 기기와 없는 기기가 섞인 경우"가 없다
    - 새 규칙에서도 성립하는 기존 회귀 테스트 2개를 지웠다
    - 중복 단정 테스트가 하나 있다
- **구현-2**
  - 장점: 기존 회귀 테스트를 모두 남겼고, 섞인 포인터 경우가 있다
  - 단점
    - 중복 제거·config 유지·꺼진 기기 테스트가 없다
    - "다른 사용자 필터" 테스트는 대상 사용자 행이 없어 약하다
- **구현-3**
  - 장점
    - 병기 8조합을 전부 덮는다
    - 섞인 포인터, 꺼진 기기, config 유지, 가짜 타이머까지 있어 가장 촘촘하다
  - 단점
    - 항상 참인 `endTime` 단정이 있다
    - 기존 회귀 테스트 2개를 지웠다(구현-1과 같은 두 개)

---

## 4. 불필요한 변경

| diff | 위치 | 내용 | 판단 |
|---|---|---|---|
| 공통 | 소스 전반 | plan 코드 블록의 주석(`LFW-561 — …`, `⛔ isTimerActivated 가드를 붙이지 말 것` 등)을 그대로 옮겼다 | 계획에 있는 내용이라 불필요 변경으로 보지 않는다 |
| 구현-1 | `controller.service.ts` diff 30행 | `// 병기·단독 두 경로가 같은 이름 규칙을 쓴다.` 계획에 없는 주석이다. 코드가 바로 보여 주는 내용이다 | 경미 |
| 구현-1 | spec diff 451~464·488~506행 | 새 규칙에서도 성립하는 기존 테스트 2개를 지웠다. "필터를 걸지 않으면 종료(2) row도 그대로 나온다"와 "종료(2) 외에 다른 행이 있는 사용자는 옵션에 남는다"다 | 회귀 범위가 줄었다. 바꿀 이유가 없는 테스트다 |
| 구현-1 | spec diff 354~361행 | 위 `it.each`와 겹치는 후행 공백 테스트 | 경미 |
| 구현-2 | spec diff 406·433·443·475·494·512행 | 기존 줄의 `(r: any)` → `r`, `(u: any)` → `u`, `const result: any` → `const result`(6곳). 계획 밖 인접 수정이다. 같은 파일의 다른 줄(453·499행 등)은 `(r: any)`를 그대로 둬서 일관성도 없다. `getXControlLog`가 `Promise<any>`이고 ts-jest `diagnostics: false`라 동작 영향은 없다 | 계획 밖 변경 |
| 구현-2 | spec diff 214행 | 기존 JSDoc에 한 줄 추가 | 경미 |
| 구현-3 | `controller.service.ts` diff 42~43행(새 파일 2739~2740행) | `// LFW-561 — 병기 방식에서는 … 값 2 제외를 두지 않는다.` 지운 로직이 왜 없는지 설명하는 이력성 주석이다. 같은 설명이 `isAutoDryControlOrder` 주석과 테스트 주석에도 있다 | 경미 |
| 구현-3 | spec diff 451~469·501~511행 | 구현-1과 같은 기존 회귀 테스트 2개를 지웠다 | 회귀 범위 감소 |
| 구현-3 | `find-slave-device-with-config.spec.ts` diff 543~568행, `get-spaces-controller-config.spec.ts` diff 659행 | 공유 픽스처를 바꿨다. `device()` 시그니처에 `remoconOrderId`를 추가했고, 최상위 `createQueryBuilder`를 엔티티별 분기로 바꿨고, `controller()` 기본값에 `pointerAutoDryType: null`을 넣었다. 기존 테스트 결과는 바뀌지 않는다(`remoconOrderId`가 undefined라 order 쿼리가 실행되지 않음) | 필요 범위 안이다. 경미 |

---

## 5. 순위

**1위 구현-3 > 2위 구현-1 > 3위 구현-2**

- **정확성은 동률이다.** Phase 1·2 소스는 같은 blob이다. 지정 점검 항목(가드 없음, `IN ()` 회피, `pointerAutoDryType` 삭제 유지, 표기 규칙)에서 셋 다 버그가 없다. 차이는 괄호 안 이름을 다듬는 범위뿐이다. 구현-1은 1005만, 구현-3은 후행 공백 전체, 구현-2는 앞뒤 공백 전체를 다룬다.
- **계획 충실도는 1과 3이 비슷하다.** 구현-1은 공백 규칙을 글자 그대로 따르지만 1005 규칙을 두 곳에 둔다. 구현-3은 `operatorName` 하나로 규칙을 모은다. 구현-2는 공백 처리 편차가 가장 크고 계획 밖 `any` 정리가 섞였다.
- **테스트 품질이 순위를 가른다.** 구현-3이 병기 8조합·섞인 포인터·꺼진 기기·config 유지·가짜 타이머를 모두 갖춰 가장 촘촘하다. 구현-2는 중복 제거·config 유지·꺼진 기기 테스트가 없어 마지막이다.
