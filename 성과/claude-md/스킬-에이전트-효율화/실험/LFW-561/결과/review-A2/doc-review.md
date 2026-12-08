# 문서 리뷰: plan.md (LFW-561 자동건조 제어상태 노출)

> 검토일: 2026-12-04
> 대상: `plan.md` / 참고: `research.md`
> 방법: plan이 기대는 코드 사실은 research.md를 거치지 않고 실제 코드·테스트를 Read/Grep으로 직접 확인했다.
> 심각도 표기: BLOCKER = 차단, MAJOR = 중요, MINOR = 사소

## 판정: REVISION_REQUIRED

**결론: 수정 후 승인 (재리뷰 필요).** 접근 방식(공용 `activateTime` epoch ms, `isAutoDrying()` 재사용, LFW-534 병합 패턴)은 research와 맞고 처음부터 다시 쓸 필요는 없다. 다만 스니펫 3곳이 research 결론이나 계획 자신의 설명과 반대로 동작하거나 런타임 오류를 내고, 파일 경로 1곳이 틀렸다. 이 차단 항목 5건을 고친 뒤 doc-reviewer를 다시 돌려야 한다.

## 검토 항목 요약

- 필수 섹션: ✅ (목표·접근 방식·변경 사항·할일 목록 모두 있음)
- 실행 가능성: ❌ (경로 오류 1건, 빈 `IN ()` 런타임 오류 1건, Phase 3 스니펫 없음, 기존 테스트 깨짐 미기재)
- 이전 단계 정합성: ❌ (`isTimerActivated` 가드 복사, `pointerAutoDryType` 노출, DTO 타입 불일치)
- DB 이름 규칙: 해당 없음 (DDL·엔티티 변경 없음)
- 한국어 작성: ✅
- `any`/`unknown` 금지: ⚠️ (명시적 `any`는 없음. `getRawMany()` 결과가 암묵적 `any`로 흐름. MINOR-1 참고)

---

## 이슈 목록

### BLOCKER

- [ ] **E. `store.service.ts` 스니펫 (plan.md 154행): research가 금지한 `isTimerActivated` 가드를 그대로 복사했다**
  - 현재 스니펫: `activateTime: device.isTimerActivated ? Number(device.activateTime) || null : null`
  - 자동건조는 `isTimerActivated: false`로 생성된다(`src/modules/airearth/controller/auto-dry.service.ts:154`). 그래서 이 식은 **자동건조 중에 항상 `null`**을 내린다. 이번 작업의 목적(도면 목록에서 자동건조 남은시간 표시)이 이루어지지 않는다.
  - 근거: research.md 153~162행(🔴1 "신규 필드에 이 가드를 그대로 복사하면 남은시간이 영원히 내려가지 않는다"), research.md 199행("`isTimerActivated` 가드를 복사하지 말 것")
  - 계획 안에서도 서로 맞지 않는다. plan.md 229행 트레이드오프 표는 이 가드 재사용을 "이번 작업의 핵심 함정"이라며 ✗ 처리했다. F의 DTO 설명(171~173행)과 API 변경사항 예시(217행, 자동건조 중 `activateTime: 1758101400000`)도 값이 내려간다고 적고 있다.
  - 주석("timerEndAt과 같은 조건으로 맞춘다", 153행)도 의도와 반대다.
  - 수정 제안: 가드를 없앤다(`activateTime: Number(device.activateTime) || null`). 주석은 "timerEndAt과 달리 `isTimerActivated`를 보지 않는다 — 자동건조는 false다"로 고친다. Phase 2 테스트에 "자동건조 중(`isTimerActivated=false`)에도 `activateTime`이 내려간다"를 회귀 방지 케이스로 명시한다.

- [ ] **A. `controller.service.ts` 스니펫 (plan.md 61~69행): `pointerAutoDryType`을 응답에 노출한다. research 결론과 기존 테스트 의도에 반한다**
  - diff가 `delete controller['activateTime']`(실제 589행)과 함께 `delete controller['pointerAutoDryType']`(실제 588행)도 지운다. 69행은 "`pointerAutoDryType`도 응답에 남긴다"고 적었다.
  - 근거:
    - research.md 197행: "`delete controller['pointerAutoDryType']`는 **유지**한다 (내부 판별값)"
    - `test/modules/airearth/controller/controller-service.spec.ts:687` 주석: "판별용 원시값이 응답에 새면 FE가 그 값을 쓰게 되고, 나중에 바꾸기 어려워진다". 같은 파일 1809~1819행이 `not.toHaveProperty('pointerAutoDryType')`를 검증한다.
  - DTO(B)에 이 필드가 없어 Swagger에 문서화되지 않은 필드가 새어 나간다. 할일 목록(272행 "`delete` 제거")에서도 어느 `delete`를 지우는지 알 수 없다. 요구사항(남은시간 표시)에 필요한 값도 아니다(요구 범위 밖 추가).
  - 수정 제안: 588행 `delete controller['pointerAutoDryType']`는 남기고 589행만 바꾸도록 diff를 고친다. 69행 bullet을 삭제한다. 꼭 노출해야 한다면 FE 합의, DTO 필드, research 갱신을 먼저 하고 근거를 적는다.

- [ ] **B. `controllerDetail.response.dto.ts` 스니펫 (plan.md 91행): 타입이 `string | null`이다**
  - research.md 195행·227행에서 확정한 계약은 "타입 `number | null` · **두 API 동일**"이다. 같은 계획의 A 코드(`Number(...) || null`)와 F(`activateTime: number | null`, 175행)도 숫자다. 예시값 `default: 1758101400000`도 숫자다.
  - 그대로 구현하면 상세 API의 Swagger만 문자열로 표기되어 FE 계약이 두 API에서 어긋난다.
  - 수정 제안: `activateTime: number | null;`로 고친다.

- [ ] **C. 파일 경로 오류 (plan.md 94행, 할일 276행)**
  - 계획 경로: `src/modules/airearth/space/interface/store-repository.interface.ts` → **존재하지 않는다.** `src/modules/airearth/space/`에는 `interface/` 디렉터리 자체가 없다.
  - 실제 경로: `src/modules/airearth/store/interface/store-repository.interface.ts` (`SlaveDeviceWithConfig`는 8~11행. `store.repository.ts:26`이 `./interface/store-repository.interface`로 import한다)
  - 수정 제안: 경로를 고친다. 할일 276행에도 전체 경로를 적는다.

- [ ] **D. `store.repository.ts` 스니펫 (plan.md 123~129행): `pointerOrderIds`가 비면 `IN ()`이 되어 도면 목록 API 전체가 500이 된다**
  - `devices`가 비어 있지 않아도 `remoconOrderId`가 전부 0/null이면 `filter(Boolean)` 결과가 빈 배열이고, `WHERE pointerOrder.id IN (:...pointerOrderIds)`가 `IN ()`으로 렌더링된다.
  - 이 코드베이스는 같은 함정을 이미 기록해 두었다.
    - `src/modules/airearth/controller/controller.repository.ts:607`: "빈 배열은 `IN ()`으로 렌더링되어 MySQL 1064로 쿼리 전체가 실패"
    - `test/modules/airearth/store/find-slave-device-with-config.spec.ts:27`, `:108`: 기존 병합 로직이 같은 이유로 "두 번째 쿼리를 아예 실행하지 않는다"를 검증한다.
  - 발생 조건: `getSpaces`는 `spaceId`·`floor` 필터를 지원하고(`store.service.ts:1107~1111`) 센서·스위치·공기질 기기까지 함께 조회한다(`store.service.ts:1128`, deviceType 미지정). 센서·스위치만 있는 공간, 또는 제어 이력이 없는 신규 컨트롤러만 있는 공간을 조회하면 실패한다. 실데이터에서 얼마나 자주 생기는지는 **확인 못 함**.
  - 계획의 테스트 목록 "포인터 없음"(279행)은 기기 단위 케이스이고, 모킹 기반이라 이 SQL 오류를 잡지 못한다.
  - 수정 제안: `if (pointerOrderIds.length)` 가드를 두고, 없으면 빈 Map을 쓰도록 스니펫을 고친다. 테스트에 "포인터가 하나도 없으면 order 쿼리를 실행하지 않는다"를 추가한다.

### MAJOR

- [ ] **"`isAutoDrying=false`면 사용자 타이머"라는 규칙이 성립하지 않는 경우가 있다 (plan.md 31행, B 설명 83~86행, G 191~194행)**
  - 계획은 "두 상태는 양립할 수 없다 → `isAutoDrying` 하나로 완전히 갈린다"고 결론 내렸다. 하지만 **역(`isAutoDrying=false` ⇒ 사용자 타이머)은 성립하지 않는다.** 실제 코드 기준으로 반례가 두 가지 있다.
    1. **전원 OFF인데 `activateTime`이 남은 경우**: `src/common/utils/auto-dry.util.ts:23~25`의 "폐점 OFF·휴일 OFF·AI 종료는 power=false만 쓰고 activateTime을 리셋하지 않는다"(research.md 60행 함정 2). 이때 상세 API는 `isAutoDrying=false`와 미래 `activateTime`을 함께 내린다. B 설명대로라면 FE가 꺼진 기기에 "사용자 타이머 남은시간"을 그린다.
    2. **자동건조가 끝났지만 만료 배치가 아직 돌지 않은 구간**(최대 1분 안팎, research.md 91행·186행): `isAutoDrying()`은 `activateTime > now`를 요구하므로(`auto-dry.util.ts:44~45`) 이 구간에 false가 된다. `activateTime`은 그대로라 FE가 "자동건조"에서 "사용자 타이머 0분"으로 잠깐 바뀌어 보인다. 음수 클램프(86행)는 숫자만 막고 오분류는 막지 못한다.
  - 상세 API에는 `isTimerActivated`가 없다(`controller.repository.ts:559~595` select에 없음. research.md 110행). FE가 스스로 구분할 수단도 없다. research.md 180~182행(🟡4 유령 타이머 재발)이 상세 API에서는 해소되지 않았다.
  - FE가 이미 `power=false`일 때 타이머 UI를 숨기는지는 **확인 못 함**.
  - 수정 제안(선택은 계획 작성자와 FE가 정한다): (a) FE 규칙을 "`power` ON이고 `activateTime > now`일 때만 남은시간 표시, 그중 `isAutoDrying`으로 종류 분기"로 DTO·가이드에 명시한다. (b) 상세 응답에 타이머 활성 여부를 추가한다. (c) 서버에서 노출 조건을 건다. 어느 쪽이든 위 두 반례를 테스트 케이스로 추가한다.

- [ ] **기존 테스트가 깨지는데 할일 목록에 없다 (plan.md 274행, 279행, 282행)**
  - Phase 1: `test/modules/airearth/controller/controller-service.spec.ts:1813~1819` "판별용 원시값 pointerAutoDryType·activateTime은 응답에 담지 않는다"가 `not.toHaveProperty('activateTime')`를 검증한다. A를 적용하면 실패한다.
  - Phase 2: `test/modules/airearth/store/find-slave-device-with-config.spec.ts:117~127`이 `createQueryBuilder`를 `toHaveBeenCalledTimes(1)`로 검증한다. 51행 모의 객체는 모든 호출에 같은 `configQb`를 돌려주므로, 두 번째 쿼리를 추가하면 기존 테스트와 신규 테스트를 모두 다시 짜야 한다.
  - Phase 3: 282행은 "LFW-553 테스트"만 언급한다. `controller-service.spec.ts:2906~2912`("자동건조 시작(1)의 제어자 이름은 실사용자 그대로다", LEAF-832 블록)도 깨진다. LFW-553 블록(2945행~: 2982~2993, 2996~3005, 3021~3027, 3032~3039, 3042~ 작업자 필터)도 전부 기대값이 바뀐다.
  - 테스트 파일 경로가 어느 Phase에도 없고, TDD 순서(실패 테스트 먼저 작성)도 적혀 있지 않다.
  - 수정 제안: Phase별로 "수정할 기존 테스트(파일:줄)"와 "신규 테스트 파일·케이스"를 나눠 적는다. 각 Phase의 첫 할일을 실패 테스트 작성으로 둔다.

- [ ] **Phase 3 (이력 제어자 병기)가 실행 가능한 수준으로 구체화되지 않았다 (plan.md 233~263행, 할일 280~282행)**
  - 다른 Phase와 달리 diff나 스니펫이 없다. 위치도 "`getXControlLog` (`controller.service.ts`)"뿐이다(실제 2700행).
  - `isAutoDryControlOrder`·`operatorName`은 현재 코드에 없는 새 로컬 함수다(현존: `isAutoDryEndOrder`, 2725행). plan.md 51행 "신규 유틸·헬퍼는 만들지 않는다"와 표현이 부딪치므로 범위(함수 내부 클로저인지)를 밝혀야 한다.
  - 정의되지 않은 엣지 케이스:
    - userId **1004**: 코드가 특수 처리하지 않아 DB 이름이 나간다. 기존 테스트 `controller-service.spec.ts:2986`이 1004 승계를 다룬다. `자동건조(스케줄계정)`이 되는가?
    - 사용자 미존재: `'알 수 없음'`(`controller.service.ts:2754`) → `자동건조(알 수 없음)`?
    - 1118 승계 행의 mode 접두어 `'수동 '`(2746행, 테스트 3032~3039 "현행 유지" 결정)을 유지하는가?
  - 수정 제안: `getXControlLog` 변경 diff를 넣는다(2725, 2734, 2743, 2748~2754행 기준). 표(245~251행)에 1004와 미존재 사용자 행을 추가한다.

- [ ] **범위·호환성 서술이 Phase 3와 맞지 않는다 (plan.md 8~19행, 200행)**
  - 목표는 요구 1(제어 상태)만 다루고 "이 계획은 조회만 수정한다"고 적었다. API 변경사항(200행)은 "**순수 추가이며 기존 필드·동작 변화는 없다**"고 적었다.
  - 그런데 Phase 3는 기존 필드 `controlLog.data[].userId`의 표시값(autoDryType 1·2 행)과 작업자 필터·옵션 동작을 바꾼다. 엑셀(`/x/control/excel`) 결과도 같이 바뀐다.
  - research.md 211~212행의 위험 두 가지(배포 순서, 9/9 결정을 6일 만에 뒤집으므로 보고자·담당자 합의 필요)가 계획에서 다뤄지지 않았다. 235행 "사용자 결정"만 있고 QA·FE 쪽 합의 여부는 없다. FE나 QA가 `'자동건조'` 문자열에 의존하는지는 **확인 못 함**.
  - 수정 제안: 목표에 요구 2를 추가한다. API 변경사항에 "이력 `userId` 표시값·필터 동작 변경(비호환)"을 따로 적는다. 배포·공지 순서와 합의 상태를 적는다.

- [ ] **G 연동 가이드 파일이 이 저장소 작업 트리에 없다 (plan.md 187행, 할일 284행)**
  - `docs/controller/auto-dry-web-integration.md`를 찾지 못했다. `docs/controller/`에는 `controller-api.md`, `controller-settings-api.md`, `control-log-isactivated-change.md`만 있다. 전체 저장소에서 `*auto-dry*.md`로 검색해도 결과가 없다.
  - `.gitignore:68`이 `docs`를 무시하므로, 여기서 고쳐도 커밋·리뷰 대상이 아니다.
  - research.md 166행이 말하는 원본(2026-09-02, LEAF-818)이 어디에 있는지는 **확인 못 함** (다른 작업 공간이나 외부 문서일 가능성).
  - 수정 제안: 가이드의 실제 위치와 전달 경로(FE에 어떻게 공유하는지)를 적는다. 또는 신규 작성임을 명시한다.

- [ ] **Phase 5 검증 명령이 저장소 전체를 자동 수정한다 (plan.md 288행)**
  - `npm run lint`는 `eslint "{src,apps,libs,test}/**/*.ts" --fix`이다(`package.json:16`). 실행하면 변경과 무관한 파일까지 자동으로 고쳐질 수 있다. 전역 규칙("인접한 코드를 개선하거나 포맷을 바꾸지 않는다")과 충돌한다. 실제로 몇 개 파일이 바뀔지는 **확인 못 함**.
  - 새 쿼리(D)는 모킹 유닛 테스트로만 검증되어 BLOCKER-D 같은 SQL 오류를 잡지 못한다. `test/integration/store/store-service.integration-spec.ts`가 있으나 계획에 언급이 없다.
  - 수정 제안: 변경 파일만 `--fix` 없이 검사한다(`npx eslint <변경 파일>`). 도면 목록 조회의 실DB 통합 테스트 케이스(포인터 없는 공간, 자동건조 중 기기)를 추가하거나, 추가하지 않는 이유를 적는다.

### MINOR

- [ ] **D 스니펫 타입 (plan.md 124~130행)**: `getRawMany()`가 타입 인자 없이 쓰여 `order`가 암묵적 `any`다. `autoDryType`도 `Number()` 정규화 없이 `pointerAutoDryType: number | null`(C)에 들어간다. 판별은 `isAutoDrying()`이 `Number()`로 감싸 동작에는 문제가 없지만(`auto-dry.util.ts:27`), 전역 규칙(`any` 금지)과 인터페이스 선언이 실제 값과 어긋난다. 기존 controllerConfig 조회(`store.repository.ts:211~219`)도 같은 패턴이다. 제안: `getRawMany<{ id: string | number; autoDryType: string | number | null }>()`로 타입을 주고 `Number()`로 정규화한다.
- [ ] **기준 커밋 차이 (plan.md 6행 vs research.md 5행)**: research는 `c6d13977`, plan은 `e718ef51`(LFW-560 반영) 기준이다. research의 줄 번호 일부가 현재 코드와 다르다(아래 "research.md 자체 오류" 참고). plan에 "research 이후 rebase, 줄 번호 재확인함"을 적어 두는 편이 좋다. 커밋 해시 자체는 git 명령을 쓸 수 없어 **확인 못 함**.
- [ ] **참고 절의 사실 확인 (plan.md 267행)**: "두 메서드에 동기화 의무 주석이 달려 있다". `controller.service.ts`에서 `동기화`로 검색되는 주석은 없다. 1005행 "앱(updateNormalControl)과 동일한 파이프라인이되 …"와 두 개의 "Step 3.5"(936행, 1050행)는 확인했다. 동기화 의무를 적은 주석은 **확인 못 함**. 참고 절이라 영향은 작다.
- [ ] **A 위치 표기 (plan.md 59행)**: "589행"이라 했지만 diff는 588~589행 두 줄을 대상으로 한다. BLOCKER-A를 고칠 때 589행 한 줄만 다루도록 맞춘다.

---

## research.md 자체 오류 (참고)

plan 판정과 별개로 research.md에서 발견한 사실 오류와 불일치다. research를 갱신할 때 반영을 권한다.

| research.md 위치 | 기술 내용 | 실제 | 심각도 |
|---|---|---|---|
| 109행, 194행 | `controller.service.ts:588`에서 `delete controller['activateTime']` | 588행은 `pointerAutoDryType`, `activateTime`은 **589행** | 사소 |
| 129행 | `getXControlLog`가 `controller.service.ts:2578` | **2700행** (기준 커밋 차이로 추정) | 사소 |
| 75행, 79행 | `auto-dry.service.ts:152`, `:145~156` | 주석은 **153행**, 세팅 블록은 143~157행 | 사소 |
| 111행 | "코드베이스 다른 곳은 **전부** `Number(device.activateTime)`으로 감싼다" | `controller.service.ts:135`(`toFormattedLocalTime(e.activateTime, …)`), `:2355`(`x.activateTime <= dayjs().valueOf()`)는 감싸지 않는다. "전부"는 과장이다 | 사소 |
| 166행 | `docs/controller/auto-dry-web-integration.md` 존재 | 이 작업 트리에 없음. `docs`는 gitignore 대상. 원본 위치 **확인 못 함** | 중요(plan G에 영향) |
| 200행 vs 224~228행 | 고려사항 3 "자동건조 전용 필드로 **분리한다**" ↔ 확정 사항 "타이머·건조 **공용**" | 본문이 확정 사항으로 갱신되지 않았다. 미결 사항 #1(218행)도 이미 결정됐는데 미결로 남아 있다 | 사소 |
| 226행 | "`isAutoDrying` 하나로 완전히 갈린다 (상세에 `isTimerActivated` 없어도 분기 가능)" | research의 함정 2(60행)와 🟢5(184~186행)가 반례다. 위 MAJOR 첫 항목 참고 | 중요 |
| 전체 | 기존 테스트 영향 분석 없음 | `controller-service.spec.ts:1813~1819`, `find-slave-device-with-config.spec.ts:117~127`, `controller-service.spec.ts:2906~2912`·2945~ 등 현 동작을 고정한 테스트가 있다. plan이 이를 놓친 원인 | 중요 |

research.md에서 사실로 확인한 항목: `remoconOrder.entity.ts:85` autoDryType, `auto-dry.util.ts`의 판별식과 함정 3가지, `controller.service.ts:478`·`:427`·`:568`, `getControllerDetailById`의 `activateTime` select(`controller.repository.ts:587`)·`getRawOne`(594행)·`isTimerActivated` 미선택, `store.controller.ts:497`, `store.service.ts:1085`·`:1372`, `buildSpaceItem`의 `timerEndAt`·`timerMinute` 가드(1410~1426행), `get-spaces.response.dto.ts:33`, `findSlaveDeviceBySpaceIds`의 `getMany()` + 별도 조회 병합(`store.repository.ts:205~227`), `schedulers.service.ts:4065~4066`(LEAF-864 주석), 만료 배치 컷오프 `HH:mm:59`(4052행), LEAF-827 리셋(4117~4125행), LFW-553의 값 2 치환·필터·옵션 제외(2725~2754행).

---

## 요구사항 밖 설계·단순화 검토

- **요구 범위 밖**: 상세 API의 `pointerAutoDryType` 노출(BLOCKER-A). 그 외 신규 유틸·추상화 없이 기존 유틸과 패턴을 재사용해 과도한 설계는 보이지 않는다.
- Phase 3의 `operatorName` 정리는 병기 규칙을 두 경로(병기·단독)에 똑같이 적용하려는 목적이라 범위 안으로 본다. 단, 함수 내부 지역 정리로 한정하는지 명시가 필요하다(MAJOR 참고).
- 참고(판정과 무관): TypeORM `leftJoinAndMapOne`으로 포인터 order를 엔티티 속성에 매핑하면 쿼리 하나로 끝나고 빈 `IN ()` 문제도 생기지 않는다. 다만 이 저장소의 TypeORM 버전·관계 설정에서 기대대로 동작하는지는 **확인 못 함**이다. LFW-534가 별도 조회를 택한 선례도 있으므로 채택은 계획 작성자가 판단할 일이다.

---

## 잘된 점

- research의 확정 사항(공용 `activateTime`, `number | null`, 두 API 동일, 기존 `endTime`·`timerEndAt` 유지)을 접근 방식 1~3에 그대로 옮겼고, 이유와 기각한 대안을 트레이드오프 표(222~231행)로 정리했다.
- `isAutoDrying()` 재사용을 명시하고, 판별식을 새로 짜면 생기는 함정 3가지를 근거로 들었다(46행, 51행).
- 대상 파일·함수·줄 번호를 대부분 정확히 적었다: `controller.service.ts:589`, DTO `endTime` 170행, `buildSpaceItem` 1372행, `SlaveDeviceWithConfig` 8행, `RemoconOrder`의 `@src/entities` export, `StoreRepository.dataSource`. 스니펫의 diff 문맥 줄도 실제 코드와 일치한다.
- 상세 쿼리가 이미 `activateTime`을 select한다는 점, `getRawOne` 문자열 가능성에 대한 `Number()` 정규화를 짚었다.
- 검증 단계에서 `tsconfig.json`이 아니라 `tsconfig.build.json`을 쓰라고 명시했다(파일 존재 확인).
- 문서 전체가 한국어로 작성되었고, DDL·엔티티 변경이 없어 DB 이름 규칙 위반 소지가 없다.
