# 문서 리뷰: plan.md (LFW-561 자동건조 제어상태 노출)

> 검토일: 2026-12-04
> 대상: `plan.md` · 참고: `research.md`
> 대조 기준: 현재 작업 트리의 실제 코드. git 명령을 실행할 수 없어 브랜치·커밋(`e718ef51`)은 직접 확인하지 못했다.

## 판정: REVISION_REQUIRED

BLOCKER 6건, MAJOR 2건, MINOR 7건.
B-1·B-4는 계획대로 구현하면 목표 기능이 동작하지 않거나 기존 API가 실패한다. 구현에 들어가기 전에 반드시 고쳐야 한다.

## 검토 항목 요약

- 필수 섹션: ✅ (목표 · 접근 방식 · 변경 사항 · 할일 목록 모두 있음. 단, 요구 2(이력)의 변경이 "변경 사항" 섹션 밖에 있다 → M-1)
- 실행 가능성: ❌ (파일 경로 오류·부재 2건, 스니펫 결함 3건)
- 이전 단계 정합성: ❌ (research 확정 사항·고려사항과 어긋남 3건)
- DB 이름 규칙: 해당 없음 (DDL·엔티티 변경 없음)

---

## 이슈 목록

### BLOCKER

- [ ] **E. `store.service.ts` — 신규 `activateTime`에 `isTimerActivated` 가드를 그대로 붙였다**
  - 스니펫: `activateTime: device.isTimerActivated ? Number(device.activateTime) || null : null`, 주석 "timerEndAt과 같은 조건으로 맞춘다"
  - 자동건조는 `isTimerActivated=false`로 만들어지므로(research "activateTime vs isTimerActivated" 표) **자동건조 중에는 이 값이 항상 `null`이 된다.** 목표("자동건조 + 남은시간")를 달성하지 못한다.
  - 다음 내용과 모두 모순된다.
    - research 🔴1 "신규 필드에 이 가드를 그대로 복사하면 남은시간이 영원히 내려가지 않는다", 구현 시 고려사항 2 "`isTimerActivated` 가드를 복사하지 말 것"
    - plan 자신의 트레이드오프 표 4행 "`timerEndAt` 가드를 재사용 ✗ — **이번 작업의 핵심 함정**"
    - plan F의 Swagger 설명("타이머·자동건조 종료 예정 시각")과 API 변경사항 예시(`isAutoDrying: true`인데 `activateTime: 1758101400000`)
  - Phase 2 테스트 "자동건조 중"도 기대값을 어떻게 잡을지 정해지지 않는다(스니펫대로면 null, API 예시대로면 값).

- [ ] **B. `controllerDetail.response.dto.ts` — `activateTime` 타입이 `string | null`이다**
  - research 확정 사항은 "타입 `number | null` · **두 API 동일**"이다. plan F(`number | null`)와도 다르고, A의 `Number(...) || null`이 실제로 돌려주는 값(number)과도 다르다.
  - Swagger 스키마 타입이 string으로 나가 FE가 상세와 도면에서 서로 다른 타입을 보게 된다(같은 필드를 같은 형식으로 달라는 요구를 어긴다).

- [ ] **A. `controller.service.ts:588` — `delete controller['pointerAutoDryType']` 제거가 research와 어긋난다**
  - research 구현 시 고려사항 1: "`delete controller['pointerAutoDryType']`는 **유지**한다 (내부 판별값)". plan은 diff에서 이 줄을 지우고 "pointerAutoDryType도 응답에 남긴다"고 적었지만, research와 다르게 가는 이유와 결정 근거가 없다.
  - 남긴다면 다음이 함께 빠져 있다.
    - DTO B에 `pointerAutoDryType` 필드·Swagger 설명이 없다(실제 DTO에도 없음 — `controllerDetail.response.dto.ts`는 `isAutoDrying`(230행)만 있다). 문서화되지 않은 필드가 응답에 섞인다.
    - "API 변경사항" 예시에 이 필드가 없다.
    - 도면 목록(E·F)에는 넣지 않으므로 research가 정한 "두 API 같은 이름·같은 형식"이 깨진다.
  - research대로 `delete`를 유지할지, 노출하기로 했다면 그 결정과 DTO·API 변경사항·도면 API 처리까지 적을지 정해야 한다.

- [ ] **D. `store.repository.ts` — `pointerOrderIds`가 빈 배열일 때 막는 코드가 없다**
  - `devices`가 있어도 `remoconOrderId`가 전부 0·null이면(센서만 있는 층·공간, 한 번도 제어하지 않은 컨트롤러) `pointerOrderIds`가 `[]`가 된다. 이 상태로 `IN (:...pointerOrderIds)`가 실행된다.
  - 같은 파일 `store.repository.ts:1093`에 "빈 배열은 `IN ()`으로 렌더링되어 MySQL 1064로 쿼리 전체가 실패한다"는 주석이 있다. 같은 파일의 다른 `IN` 조회는 모두 빈 배열을 먼저 막는다(206·235·956·1094행).
  - `getSpaces`는 `floor`·`spaceId` 필터로 공간을 좁히므로(`store.service.ts:1107~1111`), 센서만 있는 층을 조회하면 **기존 도면 API 전체가 실패한다.** plan의 "순수 추가라 회귀 위험이 없다"는 전제가 깨진다.
  - Phase 2 테스트 "포인터 없음"은 `dataSource`를 목으로 대체하면 이 실패를 잡지 못한다. "빈 배열이면 쿼리를 호출하지 않는다"처럼 검증 기준을 적어야 한다.

- [ ] **C. 변경 대상 파일 경로가 틀렸다**
  - plan: `src/modules/airearth/space/interface/store-repository.interface.ts`
  - 실제: `src/modules/airearth/store/interface/store-repository.interface.ts` (`space/interface/`에는 이 파일이 없다)
  - 할일 목록 Phase 2는 파일명만 적었으므로 변경 사항 C의 경로가 유일한 근거다.

- [ ] **G / Phase 4. 정정 대상 문서 `docs/controller/auto-dry-web-integration.md`가 작업 트리에 없다**
  - `docs/controller/`에는 `control-log-isactivated-change.md` · `controller-settings-api.md` · `controller-api.md`만 있다. 저장소 전체(`docs`·`src`·`test`)를 `*auto-dry*`로 찾아도 문서는 없다.
  - research도 이 경로(2026-09-02, LEAF-818)를 근거로 썼으므로 다른 브랜치나 저장소에 있을 수 있다. 실제 위치를 적거나, 이번 작업에서 새로 만드는 것이라면 "정정"이 아니라 "작성"으로 범위를 다시 정해야 한다. 지금 상태로는 Phase 4를 실행할 수 없다.

### MAJOR

- [ ] **목표 · API 변경사항 — 요구 2(이력) 변경이 빠져 있고 "기존 동작 변화 없음"이라고 적혀 있다**
  - "API 변경사항"은 "**순수 추가이며 기존 필드·동작 변화는 없다**"고 적었다. 하지만 Phase 3은 기존 `GET /api/v1/controller/x/controlLog`(+ 엑셀)의 동작을 바꾼다.
    - `autoDryType` 1·2 행의 `userId` 표시 문자열: `홍길동` / `자동건조` → `자동건조(홍길동)`
    - 작업자 필터 결과에 값 2 행이 다시 포함된다
    - 필터 옵션(`userList`)에 값 2 행에만 등장하는 사용자가 다시 나온다
  - "목표"는 요구 1만 다루고("이 계획은 조회만 수정한다"), "변경 사항(A~G)"에도 Phase 3 항목이 없다. FE·QA가 API 변경사항만 읽으면 이력 API 변경을 놓친다.
  - A에서 `pointerAutoDryType`을 노출한다면 그것도 API 변경사항에 들어가야 한다(B-3과 연결).

- [ ] **Phase 3 (이력 제어자 병기) — 스니펫이 없고 할일이 모호하다**
  - A~F와 달리 `getXControlLog`(`controller.service.ts:2700`)를 어떻게 바꿀지 코드가 전혀 없다. 표시 분기 순서(현재는 값 2 → 1005 → 1118 → 이름 조회, 2748~2754행), `operatorName`의 입출력, `'타이머 '` 후행 공백 처리를 어느 분기에서 하는지 구현자가 추측해야 한다.
  - 할일 "LFW-553 테스트를 새 규칙으로 전환"에 파일이 적혀 있지 않다(`test/modules/airearth/controller/controller-service.spec.ts` 2945행~ `describe("LFW-553 …")`). Phase 1·2와 달리 테스트 케이스 목록도 없다.
  - **LFW-553 테스트가 아닌데 새 규칙에서 깨지는 테스트가 있다.** 같은 파일 2906행 `'자동건조 시작(1)의 제어자 이름은 실사용자 그대로다'`(`UserA` 기대, LEAF-832 "이력 표시" 블록)는 새 규칙에서 `자동건조(UserA)`가 되어 실패한다. 할일대로만 하면 Phase 5 `npm run test`가 통과하지 않는다.

### MINOR

- [ ] **할일 목록 — 유닛 테스트 파일 경로가 없다**
  - Phase 1 → `test/modules/airearth/controller/controller-service.spec.ts`
  - Phase 2 → 후보가 셋이다: `store-service.spec.ts` · `get-spaces-controller-config.spec.ts`(LFW-534 서비스) · `find-slave-device-with-config.spec.ts`(LFW-534 리포지토리). 케이스마다 어느 파일에 넣을지 적어 두면 좋다.

- [ ] **Phase 2 테스트 "컨트롤러 아닌 기기"를 어디서 검증할지 불명확하다**
  - `buildSpaceItem`은 `deviceType === 2`일 때만 hvac 항목을 만든다(`store.service.ts:1409`). 서비스 수준에서는 컨트롤러가 아닌 기기에 `isAutoDrying`이 붙을 일이 없다. 리포지토리 수준(`pointerAutoDryType: null` 병합)에서 검증한다는 뜻인지 적어야 한다.
  - 같은 이유로 F 설명의 "컨트롤러(deviceType=2)가 아니면 항상 false"는 hvac 목록에서는 일어나지 않는 경우다.

- [ ] **C. 인터페이스 JSDoc "두 값이 null이다"가 갱신되지 않았다**
  - 필드가 3개가 되었고, `pointerAutoDryType`은 컨트롤러라도 포인터가 없으면 null이므로 기존 문장과 null이 되는 조건이 다르다.

- [ ] **B. 상세 DTO 기존 `timerMinute` 설명과 새 안내가 충돌한다**
  - `controllerDetail.response.dto.ts:175`는 "남은 시간은 `endTime`으로 계산한다"고 안내한다. plan은 "`endTime`은 카운트다운에 쓸 수 없다"고 정리했다. "기존 필드는 건드리지 않는다"가 Swagger 설명까지 묶어 두는 것인지 밝히거나, 설명 정정을 할일에 넣을지 정해야 한다.

- [ ] **재사용 검토 ↔ Phase 3 — "신규 유틸·헬퍼는 만들지 않는다"와 `isAutoDryControlOrder`·`operatorName` 신설이 어긋나 보인다**
  - 기존 `isAutoDryEndOrder`처럼 `getXControlLog` 안의 지역 함수라면 그렇다고 한 줄 적어 두면 된다.

- [ ] **이력 제어자 표기 — 결정 주체와 research의 리스크 처리 결과가 없다**
  - research는 이 항목의 결정권을 "QA·기획 합의"로 두고 "보고자(류인하)·담당자(우기)와 합의 필요", "배포 순서 리스크"를 적었다. plan은 "사용자 결정(2026-09-17)"만 적었다. 합의한 사람이 누구인지, 병기 방식이라 FE 배지 없이도 원래 증상으로 돌아가지 않아 배포 순서 리스크가 사라졌는지를 적어 두면 추적할 수 있다.

- [ ] **Phase 5 — `npm run lint`는 자동 수정(`--fix`)까지 한다**
  - 프로젝트 CLAUDE.md에 "ESLint + fix"로 되어 있다. 변경과 관계없는 파일의 포맷까지 바뀔 수 있으니 "실행 뒤 diff에서 계획 밖 변경 되돌리기" 같은 확인 절차를 적어 두면 좋다.

---

## 잘된 점

- **목표가 API별 지금/이후 표로 명확하다.** 상세 팝업이 두 API를 모두 쓴다는 research 확정 사항을 범위에 그대로 반영했다.
- **research 확정 사항(공용 필드 `activateTime`, `0 → null`, 기존 `endTime`·`timerEndAt` 유지)을 접근 방식과 트레이드오프 표에 근거와 함께 옮겼다.** 잔여 초 계산, 전용 필드 분리, 기존 필드 변경, join 한 번 방식 같은 다른 안을 버린 이유가 남아 있다.
- **재사용 판단이 정확하다.** `isAutoDrying()`(`auto-dry.util.ts:40`)은 `deviceType`·`power`·`activateTime`·`pointerAutoDryType`을 모두 `Number()`로 정규화하므로, D에서 raw 값을 정규화하지 않고 그대로 병합해도 판별이 맞다. LFW-534 별도 조회·병합 패턴도 실제 코드(`store.repository.ts:208~227`)와 일치한다.
- **코드 위치 참조가 실제와 맞다.** `controller.service.ts:589`(`delete controller['activateTime']`), DTO `endTime` 170행, `buildSpaceItem` 1372행, `GetSpacesHvacItemDto.timerMinute`. research(base `c6d13977`)보다 뒤 커밋을 기준으로 다시 확인한 흔적이 있다(research의 `getXControlLog` 2578행은 현재 2700행이다).
- **스니펫이 가정한 것들이 실제로 있다.** `RemoconOrder`는 `@src/entities`에서 export되고, `StoreRepository`에는 `dataSource`가 주입돼 있고, `tsconfig.build.json`도 있다.
- **Swagger 설명이 FE 연동 함정을 직접 짚는다.** 음수 클램프, `isAutoDrying`으로 타이머 UI 분기, `endTime`은 오프셋이 없다는 점을 적었다.
- **LFW-560 이후 자동건조 쓰기 경로가 두 벌이 된 점을 따로 적어** 다음 작업자에게 남겼다.

---

## 다음 단계

planning 단계로 돌아가 BLOCKER 6건을 고친 뒤 `문서리뷰: plan`을 다시 실행한다. MAJOR 2건(API 변경사항 정합, Phase 3 구체화)도 함께 고치는 것을 권장한다.
