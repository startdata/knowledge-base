# 문서 리뷰: plan.md (LFW-561 자동건조 제어상태 노출)

> 검토일: 2026-12-04
> 대상: `plan.md` (작성일 2026-09-17, base `e718ef51`)
> 참고: `research.md` (base `c6d13977`), 프로젝트 `CLAUDE.md`, 전역 CLAUDE.md "DB 이름 규칙"
> 코드 대조 기준: 현재 작업 트리 (LFW-560의 `controlDevice`가 들어 있어 계획 base 이후 코드로 판단)

## 판정: REVISION_REQUIRED

BLOCKER 4건, MAJOR 7건, MINOR 6건.

판정 기준표에는 "BLOCKER 0 · MAJOR 2개 이상"에 해당하는 판정이 없다. BLOCKER를 모두 해소해도 MAJOR가 남아 있으면 APPROVED_WITH_NOTES 조건(MAJOR 1개 이하)을 충족하지 못한다. 따라서 재리뷰에서는 MAJOR 처리 여부도 함께 본다.

## 검토 항목 요약
- 필수 섹션: ✅ — 목표(8행)·접근 방식(21행)·변경 사항(55행)·할일 목록(269행)이 모두 있다. 다만 Phase 3(이력 병기)의 변경 내용은 `변경 사항` 밖(233행 별도 절)에 코드 없이 적혀 있다 → MAJOR M-3
- 실행 가능성: ❌ — 파일 경로 오기(C), 작업 트리에 없는 문서 대상(G), 그대로 구현하면 오동작하는 스니펫(E 가드, D 빈 `IN ()`), 코드 없는 Phase 3
- 이전 단계 정합성: ❌ — research의 확정 사항과 어긋난다: 타입 `number | null`, 두 API 동일, `pointerAutoDryType` 삭제 유지, `isTimerActivated` 가드 복사 금지
- DB 이름 규칙: 해당 없음 — DDL·엔티티 변경이 없다. 계획이 참조하는 컬럼(`activateTime`, `isTimerActivated`, `remoconOrderId`, `autoDryType`)은 모두 기존 camelCase 컬럼이다
- 프로젝트 관례(CLAUDE.md): ⚠️ — 이름(`pointerOrder`, `pointerAutoDryType`)은 기존 코드(`controller.repository.ts:588, 590`)와 같다. 타입 표기(B의 `string | null`)와 raw 값 정규화(D)는 관례와 어긋난다

---

## 이슈 목록

### BLOCKER

- [ ] **B-1. 변경 사항 E — 도면 목록 `activateTime`에 `isTimerActivated` 가드를 그대로 옮겨 와 자동건조 중에는 항상 `null`이 된다**
  - 위치: plan.md 153~154행 (`activateTime: device.isTimerActivated ? Number(device.activateTime) || null : null`, 주석 "timerEndAt과 같은 조건으로 맞춘다")
  - 근거:
    - 자동건조는 `isTimerActivated: false`로 생성된다 — `src/modules/airearth/controller/auto-dry.service.ts:153-154`
    - research.md 153~162행(발견된 문제 1)과 199행("`isTimerActivated` 가드를 복사하지 말 것")이 바로 이 경우를 경고한다
    - 계획 안에서도 서로 어긋난다:
      - 229행 트레이드오프: "`timerEndAt` 가드 재사용 ✗ — 이번 작업의 핵심 함정"
      - 171~172행(F 설명)
      - 214~217행 API 예시: `timerEnabled: false`인데 `activateTime`에 값이 있다
    - A(상세)는 가드 없이 값을 내린다. 그래서 같은 기기가 두 API에서 다른 값을 낸다 → research.md 227행 "두 API 동일" 위반
  - 영향: 티켓의 핵심 요구(도면 목록에 자동건조 남은시간 표시)가 충족되지 않는다. 할일 279행의 "자동건조 중" 테스트도 기대값을 정하는 순간 E와 충돌한다
  - 수정 제안: E의 조건을 A와 같은 규칙(가드 없이 `0 → null` 정규화)으로 맞추고, 주석도 "timerEndAt 가드를 쓰지 않는 이유"로 고친다. 가드를 없애면 드러나는 전원 OFF 잔존값 문제는 M-5에서 함께 정리한다

- [ ] **B-2. 변경 사항 B — 상세 DTO의 `activateTime` 타입이 `string | null`이다**
  - 위치: plan.md 91행
  - 근거:
    - research.md 195행·227행은 타입을 `number | null`로, "두 API 동일"로 확정했다
    - 계획 안에서도 다른 곳과 어긋난다: A(66행, `Number(...) || null`이라 런타임 값은 number), F(175행 `number | null`), B 자신의 예시값(88행 `1758101400000`)
  - 영향: 데코레이터에 `type`이 없어 Swagger는 TS 메타데이터에서 타입을 추론한다. 그래서 문자열로 표시될 가능성이 높다. 그러면 두 API 응답의 같은 필드를 FE가 서로 다른 타입으로 받게 된다
  - 수정 제안: `activateTime: number | null;`로 정정한다

- [ ] **B-3. 변경 사항 A — `pointerAutoDryType`을 응답에 남기기로 했다 (research 결정과 반대이고, 계획 안에서도 문서화되지 않았다)**
  - 위치: plan.md 62행(diff에서 `delete controller['pointerAutoDryType']` 제거), 69행("pointerAutoDryType도 응답에 남긴다")
  - 근거:
    - research.md 197행: "`delete controller['pointerAutoDryType']`는 **유지**한다 (내부 판별값)"
    - 현재 코드 `src/modules/airearth/controller/controller.service.ts:588`이 이 값을 삭제한다
    - 회귀 테스트 `test/modules/airearth/controller/controller-service.spec.ts:1809-1820`이 "판별용 원시값 pointerAutoDryType·activateTime은 응답에 담지 않는다"를 단언한다. 주석에는 "상세는 spread로 통과시키므로 지우지 않으면 새어 나간다"고 적혀 있다
    - 계획의 B(DTO), API 변경사항(202~210행), 할일(272~274행) 어디에도 `pointerAutoDryType` 노출이 없다. 결국 문서화되지 않은 필드가 응답에 나간다
  - 수정 제안: 둘 중 하나로 정하고 문서 전체를 맞춘다.
    - (1) research대로 `delete`를 유지한다. diff에서 62행 삭제를 빼고 69행 문구를 지운다
    - (2) 노출이 필요하다면 research와 다르게 정한 근거와 FE 합의를 적는다. DTO 필드, API 변경사항, 기존 테스트 1818행 수정 항목도 추가한다

- [ ] **B-4. 변경 사항 C — 파일 경로가 존재하지 않는다**
  - 위치: plan.md 94행 `src/modules/airearth/space/interface/store-repository.interface.ts`
  - 근거: 이 경로에는 파일이 없다. `SlaveDeviceWithConfig`는 `src/modules/airearth/store/interface/store-repository.interface.ts:8`에 있다. `store.repository.ts:26`도 `./interface/store-repository.interface`로 import한다
  - 영향: 적힌 경로대로 진행하면 엉뚱한 위치에 새 파일을 만들 위험이 있다
  - 수정 제안: 경로를 `src/modules/airearth/store/interface/store-repository.interface.ts`로 정정한다. 할일 276행에도 디렉터리까지 적는다

### MAJOR

- [ ] **M-1. 변경 사항 D — 포인터 order id가 하나도 없으면 `IN ()` 쿼리가 실행된다**
  - 위치: plan.md 123~129행
  - 근거:
    - 기존 controllerConfig 조회는 `store.repository.ts:206`의 `if (!devices.length) return []`로 빈 배열을 막는다. 그런데 `pointerOrderIds`는 기기가 있어도 비어 있을 수 있다. 예를 들어 센서·스위치만 있는 매장이나 제어 이력이 없는 컨트롤러뿐인 매장에서는 `filter(Boolean)`이 0/null을 모두 걸러낸다
    - 코드베이스가 이 실패를 명시해 둔 곳:
      - `src/modules/airearth/controller/controller.repository.ts:607`: "빈 배열은 `IN ()`으로 렌더링되어 MySQL 1064로 쿼리 전체가 실패"
      - `test/modules/airearth/store/find-slave-device-with-config.spec.ts:27, 108`
    - plan.md 113행은 "controllerConfig와 **같은 패턴**"이라고 했지만, 그 패턴의 빈 입력 방어는 옮겨 오지 않았다
  - 영향: 해당 매장의 `GET /api/v1/stores/:storeId/spaces` 전체가 실패하는 회귀가 생긴다. 할일 279행의 "포인터 없음" 유닛 테스트는 쿼리 빌더를 mock하므로 이 오류를 잡지 못한다
  - 수정 제안: `pointerOrderIds`가 비었을 때 쿼리를 건너뛰는 분기를 스니펫에 넣는다. 테스트 항목에 "포인터 order id가 없으면 포인터 쿼리를 실행하지 않는다"를 추가한다

- [ ] **M-2. 할일 목록 — 계획대로 바꾸면 깨지는 기존 테스트가 할일에 없다**
  - 위치: plan.md 274행, 279행, 282행
  - 근거:
    - `test/modules/airearth/controller/controller-service.spec.ts:1813-1820`은 `activateTime`(과 `pointerAutoDryType`)이 응답에 **없음**을 단언한다. A를 적용하면 실패한다
    - `test/modules/airearth/store/find-slave-device-with-config.spec.ts:117-127`은 `createQueryBuilder`가 **1번만** 호출된다고 단언한다(122행 `toHaveBeenCalledTimes(1)`). D가 두 번째 `dataSource.createQueryBuilder`를 추가하면 실패한다
    - `controller-service.spec.ts:2906-2912`("자동건조 시작(1)의 제어자 이름은 실사용자 그대로다")는 Phase 3을 적용하면 실패한다. 그런데 할일 282행은 "LFW-553 테스트"만 언급하고 파일 경로도 없다. LFW-553 테스트는 같은 파일 2935행부터 있다
  - 수정 제안: Phase별로 "수정할 기존 테스트(파일:줄)"와 "신규 테스트 파일 경로"를 할일에 적는다. Phase 5의 `npm run test`에서 처음 발견되게 두지 않는다

- [ ] **M-3. 이력 제어자 표기(Phase 3) — 코드 스니펫과 위치 없이 서술만 있고, `변경 사항` 절 밖에 있다**
  - 위치: plan.md 233~263행, 할일 280~282행
  - 근거:
    - 실제 수정 대상은 다음과 같은데, 계획에는 줄 번호도 diff도 없다:
      - `src/modules/airearth/controller/controller.service.ts:2700` `getXControlLog`
      - 판별 헬퍼 2725행
      - 옵션에서 값 2 제외 2734행
      - 필터에서 값 2 제외 2743행
      - 표시명 치환 2748~2754행
    - 계획이 말하는 `isAutoDryControlOrder`, `operatorName`은 현재 코드에 없는 신규 이름이다(Grep 0건). 시그니처와 위치가 정의되지 않았다
    - 예외 경로도 정해지지 않았다. 사용자를 찾지 못하면 지금은 `'알 수 없음'`(2754행)으로 표시하는데, 병기하면 `자동건조(알 수 없음)`인지 정해지지 않았다. 필터 옵션(`userList`, 2735~2739행)의 표기 변화도 서술이 없다
  - 수정 제안: A~G와 같은 형식으로 `변경 사항`에 H절을 만든다. 헬퍼 교체, `operatorName` 계산, 필터·옵션 수정을 실제 diff와 줄 번호로 적는다

- [ ] **M-4. 목표·API 변경사항 — "순수 추가, 기존 동작 변화 없음"이 Phase 3과 모순된다**
  - 위치: plan.md 8~19행(목표 표에 이력 API가 없다), 200행("순수 추가이며 기존 필드·동작 변화는 없다"), 222~231행(트레이드오프 표에 이력 관련 결정이 없다)
  - 근거:
    - Phase 3은 `GET /api/v1/controller/x/controlLog`와 엑셀에서 다음을 바꾼다(plan.md 245~256행): 값 1·2 행의 `userId` 표시값, 작업자 필터 결과, 필터 옵션 목록
    - research.md 132~136행에 따르면 이 동작은 LFW-553으로 develop·main에 배포된 상태다. 즉 기존 동작 변경이다
    - B-3을 노출 쪽으로 정리하면 상세 API에도 필드가 하나 더 늘어난다
  - 수정 제안:
    - 목표에 요구사항 2를 추가한다
    - API 변경사항에 controlLog(와 엑셀)의 변경 전/후 예시를 넣는다
    - "순수 추가" 문구는 요구사항 1에만 한정한다

- [ ] **M-5. 접근 방식 2 — "두 상태는 양립 불가 → `isAutoDrying` 하나로 완전히 갈린다"는 전제에 전원 OFF 상태가 빠져 있다 (미검증 가정)**
  - 위치: plan.md 31~36행(2행짜리 상태표), 84~85행(B 설명 "`isAutoDrying=false` → 사용자 타이머 남은시간"), 192~193행(G 사용 규칙)
  - 근거:
    - "폐점 OFF·휴일 OFF·AI 종료는 power=false만 쓰고 activateTime을 리셋하지 않는다": `src/common/utils/auto-dry.util.ts:23-25`, research.md 60행(함정 2)
    - 만료 배치는 전원과 무관하게 `activateTime != 0`만 보고, 만료 시각이 지나야 리셋한다(`src/modules/schedulers/schedulers.service.ts:4069-4074`). 꺼진 기기에 **미래** `activateTime`이 남는 경우는 230행의 "노출 창 최대 1분"(이미 지난 값에 대한 분석)이 다루지 않는다
    - 이때는 `power` 조건 때문에 `isAutoDrying=false`가 된다. B·G의 규칙을 따르면 FE는 꺼진 기기에 "사용자 타이머 남은시간"을 그린다. 상세 응답에는 `isTimerActivated`도 없다(research.md 110행). research.md 180~182행(문제 4)이 경고한 유령 타이머가 다시 생길 여지가 있다
    - 지금 계획(E 가드)에서는 도면 목록이 우연히 이 경우를 가린다. 하지만 B-1을 고치면 두 API 모두에서 드러난다
    - 이 상태가 실제로 얼마나 자주 생기는지는 미확인이다. 상태 자체가 존재한다는 점은 위 유틸 주석이 뒷받침한다
  - 수정 제안:
    - 상태표에 "전원 OFF + `activateTime` 잔존" 행을 추가한다
    - 이 경우의 서버 응답값과 FE 표시 규칙을 계획에 적는다. 서버에서 정규화할지, FE 규칙에 `power` 조건을 넣을지는 계획 작성자가 정한다
    - Swagger 설명(B·F)과 G의 사용 규칙도 그 결정에 맞춘다

- [ ] **M-6. 이력 제어자 표기 — research 미결 사항 #2를 어떻게 결정했는지, 리스크를 어떻게 처리했는지가 불명확하다**
  - 위치: plan.md 235행("사용자 결정(2026-09-17)")
  - 근거:
    - research.md 205~212행과 216~219행에 따르면 이력 변경은 "범위 확정 필요" 상태다. 결정권은 "QA·기획 합의"에 있고, 배포된 LFW-553을 되돌리는 작업이라 보고자·담당자 합의가 필요하다고 적혀 있다
    - research.md 221~228행 "확정된 사항"에는 이력 결정이 없다
    - research가 분석한 안과 계획의 안이 다르다. research는 "제어자를 실사용자로 되돌리고 FE가 `autoDryType` 배지 표시", 계획은 "`자동건조(이름)` 병기"다
    - 그런데 계획에는 병기안의 영향 분석이 없다:
      - research가 지적한 배포 순서 리스크가 병기안에서도 남는지
      - LEAF-832가 이름을 유지했던 이유(`controller-service.spec.ts:2892-2895`, "실사용자 필터에 본인이 안 누른 행이 섞인다")와 어떻게 맞물리는지
  - 수정 제안:
    - 235행에 결정 주체(QA·기획 합의 여부)와 근거를 적는다
    - research의 두 ⚠️ 항목(배포 순서 리스크, 합의 필요)이 병기안에서 어떻게 해소되는지 한두 줄로 적는다
    - research.md의 "확정된 사항"에도 같은 결정을 반영해야 두 문서가 맞는다

- [ ] **M-7. 변경 사항 G — 정정 대상 문서가 작업 트리에 없다 (미확인)**
  - 위치: plan.md 187행, 할일 284행
  - 근거:
    - `docs/controller/auto-dry-web-integration.md`는 현재 작업 트리에 없다. Glob·Grep 결과 0건이고, `docs/controller/`에는 `controller-api.md`, `controller-settings-api.md`, `control-log-isactivated-change.md` 세 개뿐이다
    - `docs`는 `.gitignore:68`에 따라 git 추적 대상이 아니다. 작성자 로컬에만 있을 가능성이 있다
    - 문서의 존재 여부와 research.md 166~174행이 인용한 내용은 **미확인**이다
  - 수정 제안: 문서의 실제 위치(로컬 전용인지, 다른 저장소나 위키인지)와 FE에 전달되는 경로를 적는다. 문서가 없다면 "정정"이 아니라 "신규 작성"으로 바꾼다

### MINOR

- [ ] **m-1. 줄 번호 기준이 어긋난다**
  - 위치: plan.md 59행, 272행
  - 근거:
    - 계획은 "589행"이라고 했지만 diff는 588~589행 두 줄을 지운다(`controller.service.ts:588` pointerAutoDryType, `:589` activateTime)
    - research.md(base `c6d13977`)의 줄 번호도 현재 코드와 다르다. 예: research.md 129행의 `getXControlLog` "2578"은 실제로는 2700행이다
  - 수정 제안: 계획 머리말에 "research와 base가 다르니 줄 번호는 `e718ef51` 기준"이라고 적고, 변경 위치를 줄 범위로 적는다

- [ ] **m-2. 기존 Swagger 설명이 신규 규칙과 충돌한다**
  - 위치: plan.md 38~40행(기존 필드는 건드리지 않음), 82행
  - 근거:
    - `controllerDetail.response.dto.ts:224`의 `isAutoDrying` 설명: "남은 시간은 `endTime`이 가리킨다"
    - `:175`의 `timerMinute` 설명: "남은 시간은 `endTime`으로 계산한다"
    - 두 설명 모두 B의 "`endTime`은 카운트다운에 쓸 수 없다"와 반대다
  - 수정 제안: 이 두 설명을 고칠지 계획에 적는다. "기존 필드는 건드리지 않는다"가 응답값만 말하는지, 설명문까지 포함하는지도 분명히 한다

- [ ] **m-3. D — raw 값 정규화와 타입**
  - 위치: plan.md 130행, 138행
  - 근거:
    - `getRawMany()` 결과의 `order.autoDryType`을 `Number()` 없이 `pointerAutoDryType: number | null`에 넣는다. research.md 146행 관례("raw 쿼리 결과의 숫자 컬럼은 `Number()`로 정규화")와 다르다
    - 기능 영향은 없다. `isAutoDrying()`이 내부에서 `Number()`로 감싸고(`auto-dry.util.ts:27`), 기존 `timerPolicy` 병합(`store.repository.ts:224`)도 같은 방식이다
    - 컬럼의 물리 타입(드라이버가 문자열로 주는지)은 미확인이다
    - `getRawMany()`를 타입 인자 없이 써서 `order`가 암묵적 any가 된다
  - 수정 제안: 인터페이스 타입과 실제 값이 맞도록 정규화 여부를 적는다. 전역 규칙(`any` 금지)에 맞춰 행 타입을 지정할지(`getRawMany<...>()`)도 정해 둔다

- [ ] **m-4. 할일과 G의 항목이 다르다**
  - 위치: plan.md 284행, 189~194행
  - 근거: 할일 284행에는 "제어자 표시 절 추가"가 있는데, 변경 사항 G의 항목 목록에는 없다
  - 수정 제안: G에 4번 항목으로 추가한다

- [ ] **m-5. "참고 — LFW-560 이후 주의점"의 사실 기술이 일부 틀렸다**
  - 위치: plan.md 267행
  - 근거: "두 메서드에 동기화 의무 주석이 달려 있다"고 했지만, 주석은 `controlDevice` 쪽(`controller.service.ts:1008`)에서만 확인됐다. `updateNormalControl`(895행) 앞에는 그런 주석이 없다
  - 수정 제안: 이번 범위 밖이라 영향은 없지만 문장을 정정한다

- [ ] **m-6. Phase 5의 `npm run lint`가 무관한 파일을 고칠 수 있다**
  - 위치: plan.md 288행
  - 근거: 이 명령은 `eslint "{src,apps,libs,test}/**/*.ts" --fix`(`package.json:16`)라서 무관한 파일까지 자동 수정할 수 있다
  - 수정 제안: 전역 규칙("인접 코드 포맷 변경 금지")과 충돌하지 않도록, 변경 파일만 대상으로 돌리거나 `--fix` 없이 확인하는 방법을 적는다

---

## 코드 대조 결과

| 계획이 언급한 대상 | 확인 결과 | 근거 위치 |
|---|---|---|
| `getNormalDetailController` | 있음 | `controller.service.ts:478` |
| `delete controller['pointerAutoDryType']` / `['activateTime']` | 있음 (588 / 589행) | `controller.service.ts:588-589` |
| `getControllerDetailById`가 `activateTime`을 select | 있음 (포인터 `autoDryType`은 590행) | `controller.repository.ts:587` |
| 상세 DTO `endTime` 170행 | 있음 | `controllerDetail.response.dto.ts:170` |
| `SlaveDeviceWithConfig` 8행 | 있음, **경로가 다름** | `store/interface/store-repository.interface.ts:8` (계획의 `space/interface/...`는 없음) |
| `findSlaveDeviceBySpaceIds`, `configBySlaveId`, `this.dataSource` | 있음 | `store.repository.ts:188, 219, 45` |
| `RemoconOrder`의 `@src/entities` export | 있음 | `src/entities/index.ts:17` |
| `SlaveDevice`의 `remoconOrderId` / `activateTime` / `isTimerActivated` / `power` / `deviceType` | 있음 | `slaveDevice.entity.ts:131, 107, 110, 80, 38` |
| `RemoconOrder.autoDryType` | 있음 | `remoconOrder.entity.ts:85` |
| `isAutoDrying()` 시그니처 | `(device: AutoDryStateInput, now = Date.now())`. 내부에서 `Number()`로 정규화한다. `SlaveDeviceWithConfig` + `pointerAutoDryType`과 타입이 호환된다 | `auto-dry.util.ts:4-10, 21-27, 40` |
| `buildSpaceItem` 1372행, `timerMinute` 위치 | 있음 | `store.service.ts:1372, 1426` |
| store.service의 `isAutoDrying` import | 현재 없음 (계획대로 새로 추가해야 함) | `store.service.ts:1-45` |
| `GetSpacesHvacItemDto.timerMinute` | 있음 | `get-spaces.response.dto.ts:33, 47` |
| `getXControlLog` | 있음 (research의 2578행은 이전 base 기준) | `controller.service.ts:2700` |
| `isAutoDryEndOrder` | 있음 | `controller.service.ts:2725` |
| `isAutoDryControlOrder`, `operatorName` | 없음 (신규 이름인데 계획에 정의가 없음) | Grep 0건 |
| LFW-553 테스트 | 있음 | `controller-service.spec.ts:2935~` |
| `controlDevice` / `updateNormalControl` / Step 3.5 두 곳 | 있음 | `controller.service.ts:1010 / 895 / 936, 1050` |
| `tsconfig.build.json`, `npm run test`, `npm run lint` | 있음 (build 설정은 test·spec 제외) | `tsconfig.build.json:3`, `package.json:16-17` |
| `docs/controller/auto-dry-web-integration.md` | **미확인** — 작업 트리에 없음, `docs`는 gitignore 대상 | `.gitignore:68` |

코드로 확인할 수 없어 미확인으로 남긴 항목:
- plan.md 235행 "사용자 결정(2026-09-17)"의 결정 주체와 합의 범위
- `endTime`·`timerEndAt`을 "다른 화면이 쓰고 있다"(plan.md 40, 228행)는 주장 — FE 쪽 사용처
- 만료 배치의 실제 호출 주기(운영 크론 `helm-sdn-batch`) — 서버 코드 밖이다. 코드상 컷오프는 `HH:mm:59`다(`schedulers.service.ts:4052`)
- `slaveDevice.activateTime`·`remoconOrder.autoDryType`의 DB 물리 타입 — 엔티티에 타입 명시가 없어, 드라이버가 문자열로 돌려주는지 알 수 없다
- "전원 OFF + 미래 `activateTime` + 포인터 START" 상태가 실제로 얼마나 자주 생기는지 — 상태 자체가 존재한다는 점은 `auto-dry.util.ts:23-25` 주석이 뒷받침한다

---

## 잘된 점
- research "확정된 사항"(공용 필드 `activateTime`, `0 → null`, 기존 필드 유지)을 접근 방식에 그대로 옮겼다. research 고려사항 3(전용 필드 분리)과 다르게 간 이유도 트레이드오프 표(227행)에 남겼다
- 재사용 검토 표(42~51행)에 `isAutoDrying()` 재사용과 LFW-534 병합 패턴 재사용을 적었다. 새 판별식을 만들지 않는 이유(3가지 함정)를 research와 연결했다
- `getMany()`가 엔티티 컬럼만 매핑해 JOIN으로는 값이 오지 않는다는 제약을 코드 주석(`store.repository.ts:208-210`)과 맞게 기술했다
- A의 `Number(...) || null` 정규화와 그 이유(getRawOne이 문자열을 줄 수 있음)가 research.md 111행·146행과 맞는다
- 트레이드오프 표가 기각한 안마다 이유를 적어 두어, 어노테이션 단계에서 판단 근거를 따라가기 쉽다
