# 문서 리뷰: plan.md (LFW-561 자동건조 제어상태 노출)

> 검토일: 2026-12-04
> 대상: `plan.md` / 참고: `research.md`
> 검토 방법: plan.md의 파일 경로·행 번호·코드 스니펫을 현재 작업 트리 소스와 하나씩 대조했다.
> 현재 작업 트리 HEAD는 `master`다. Bash 권한이 없어 `LFW-561` 브랜치와 `e718ef51` 커밋은 확인하지 못했다.
> 다만 plan.md가 인용한 행 번호(`controller.service.ts:588~589`, `store.service.ts:1372`, `controllerDetail.response.dto.ts:170`, 인터페이스 8행)는 현재 트리와 일치한다.

## 판정: REVISION_REQUIRED

## 검토 항목 요약

- 필수 섹션: ✅ (목표·접근 방식·변경 사항·할일 목록 모두 있음)
- 실행 가능성: ❌ (C의 파일 경로 오류, Phase 3 코드 없음, 테스트 파일 미지정)
- 이전 단계 정합성: ❌ (research 확정 사항과 어긋나는 스니펫 3곳)
- DB 이름 규칙: 해당 없음 (DDL·엔티티 변경 없음)

## 이슈 목록

### BLOCKER

- [ ] **변경 사항 E (`store.service.ts`) — 자동건조 중에는 `activateTime`이 항상 `null`이다**
  - 스니펫: `activateTime: device.isTimerActivated ? Number(device.activateTime) || null : null`
  - 자동건조는 `isTimerActivated=false`로 세팅된다(research "activateTime vs isTimerActivated" 절, `auto-dry.service.ts:145~156`). 이 조건이면 자동건조 중에 값이 내려가지 않아 목표("자동건조 + 남은시간")를 이루지 못한다.
  - 다음과 모두 어긋난다.
    - research 발견 문제 🔴1과 구현 고려사항 2: "`isTimerActivated` 가드를 복사하지 말 것"
    - plan.md 자신의 트레이드오프 표: "도면 목록에서 `timerEndAt` 가드를 재사용 ✗ — 이번 작업의 핵심 함정"
    - F의 DTO 설명: "타이머·자동건조 종료 예정 시각"
    - API 변경사항 예시: 자동건조 중 `"activateTime": 1758101400000`
  - 스니펫 주석도 "timerEndAt과 같은 조건으로 맞춘다"여서 의도가 반대로 적혀 있다. A(상세 API)와 같은 규칙(`Number(device.activateTime) || null`)인지 확정하고 스니펫과 주석을 고쳐야 한다.

- [ ] **변경 사항 A (`controller.service.ts:588`) — `pointerAutoDryType`을 지우는 줄까지 없애는 것은 research와 반대다**
  - diff가 `delete controller['pointerAutoDryType'];`(588행)까지 지우고, 본문에 "`pointerAutoDryType`도 응답에 남긴다"고 적었다.
  - research 구현 고려사항 1은 "`delete controller['pointerAutoDryType']`는 **유지**한다 (내부 판별값)"이다.
  - plan.md 안에서도 B(DTO)와 API 변경사항 예시에 이 필드가 없다. 그대로 구현하면 Swagger에 없는 필드가 응답에 새로 나간다. 앱 목록(V2)은 같은 원시값을 `ControllerListDto`에 `@Expose`를 두지 않는 방식으로 걸러 낸다(`controller.service.ts:425~426`).
  - 이 필드를 내보낼지 먼저 정해야 한다. 내보낸다면 DTO·API 변경사항을 고치고, research와 결정이 달라진 이유를 함께 적어야 한다.

- [ ] **변경 사항 B (`controllerDetail.response.dto.ts`) — 타입이 `string | null`이다**
  - research의 "확정된 사항"은 "이름 `activateTime` · 타입 `number | null` · **두 API 동일**"이다.
  - plan.md의 F는 `number | null`이고, A가 만드는 값도 `Number(...) || null`(숫자)이다. 이대로면 상세 API의 Swagger에는 문자열, 도면 API의 Swagger에는 숫자로 문서화된다. 두 API의 형식이 같아야 한다는 요구를 어긴다.

- [ ] **변경 사항 C — 지정한 파일 경로가 존재하지 않는다**
  - plan.md의 경로: `src/modules/airearth/space/interface/store-repository.interface.ts`
  - 실제 경로: `src/modules/airearth/store/interface/store-repository.interface.ts` (`store.repository.ts:26`의 import 경로와 같다)
  - 할일 목록 Phase 2에는 파일명만 있으므로, 이 항목에도 바른 경로를 적어야 한다.

### MAJOR

- [ ] **변경 사항 D (`store.repository.ts`) — 포인터 order가 하나도 없으면 `IN ()` 쿼리가 실행된다**
  - `pointerOrderIds`는 `filter(Boolean)`을 거친 배열이라 비어 있을 수 있다. 그런데 스니펫은 빈 배열인지 확인하지 않고 `IN (:...pointerOrderIds)`를 실행한다. TypeORM은 빈 배열을 `IN ()`으로 펼치고, MySQL은 이를 문법 오류로 처리한다.
  - `getSpaces`는 `deviceType` 없이 이 메서드를 호출한다(`store.service.ts:1128`). 그래서 센서·스위치만 있는 공간, `spaceId`로 범위를 좁힌 공간, 제어 이력이 없는 컨트롤러만 있는 공간에서는 배열이 비고, 도면 API 전체가 500을 낸다.
  - plan.md는 "controllerConfig와 같은 패턴"이라고 했다. 그러나 controllerConfig 쿼리의 목록이 비지 않는 것은 `if (!devices.length) return [];`(206행)가 앞에서 막아 주기 때문이고, 포인터 쿼리에는 그런 보장이 없다.
  - 배열이 비면 조회를 건너뛰는 분기를 스니펫에 넣어야 한다. Phase 2 테스트 "포인터 없음"도 이 경우에 조회 자체가 호출되지 않는지 확인하도록 적어야 한다.

- [ ] **이력 제어자 표기 절 / Phase 3 — 코드 스니펫이 없다**
  - 변경 내용이 서술뿐이다(`isAutoDryControlOrder`로 교체, `operatorName`으로 모으기, 필터·옵션에서 값 2 제외 제거, 병기용 이름의 후행 공백 제거). 실제 diff가 없다.
  - 고칠 곳은 `controller.service.ts`의 네 군데다.
    - 2725행: 판별 헬퍼
    - 2734행: 작업자 필터 옵션 목록
    - 2743행: 작업자 필터
    - 2748~2754행: 표시명 분기
  - `operatorName`의 시그니처와 위치(함수 안 지역 함수인지 유틸인지)가 없다. 값 1·2 판정을 1005·1118 분기보다 앞에 둘지 같은 분기 순서도 정해지지 않았다. 이대로면 구현하는 사람이 설계를 다시 해야 한다.
  - 할일 "판별 헬퍼 교체 · 제어자 병기 · 필터/옵션 제외 제거"는 세 작업을 한 줄에 묶어 두어 한 번에 실행할 수 있는 단위가 아니다.

- [ ] **할일 목록 — 테스트 파일 경로가 없고, 깨질 기존 테스트가 빠져 있다**
  - Phase 1·2·3의 "유닛 테스트" 항목에 대상 파일이 없다. 후보는 다음과 같다.
    - `test/modules/airearth/controller/controller-service.spec.ts`
    - `test/modules/airearth/store/find-slave-device-with-config.spec.ts`
    - `test/modules/airearth/store/get-spaces-controller-config.spec.ts` 또는 `store-service.spec.ts`
  - D를 적용하면 `find-slave-device-with-config.spec.ts:117~123`의 "기기가 있으면 그 slaveId들로 **한 번만** 조회한다"(`toHaveBeenCalledTimes(1)`)가 깨질 수 있다. 같은 파일의 `DataSource.createQueryBuilder` 목은 모든 호출에 `configQb`를 돌려주므로(51행), 포인터 쿼리용 목도 따로 만들어야 한다. plan.md에는 이 내용이 없다.
  - "LFW-553 테스트를 새 규칙으로 전환"의 대상은 `controller-service.spec.ts`의 2935행 부근 `describe("LFW-553 자동건조 종료 작업자 '자동건조' 표시")`와 2894·2905행 부근 케이스로 보인다. 파일과 블록을 명시해야 한다.

- [ ] **목표 / API 변경사항 — "순수 추가, 동작 변화 없음"이 Phase 3과 맞지 않는다**
  - 목표는 요구 1(제어 상태)만 다루며 "이 계획은 조회만 수정한다"고 했고, API 변경사항은 "순수 추가이며 기존 필드·동작 변화는 없다"고 했다.
  - 그런데 Phase 3은 `GET /api/v1/controller/x/controlLog`(엑셀 포함)에서 다음을 바꾼다. 이미 배포된 LFW-553 동작을 바꾸는 변경이다.
    - 기존 필드 `userId`의 표시값: 값 1은 `홍길동` → `자동건조(홍길동)`, 값 2는 `자동건조` → `자동건조(홍길동)`
    - 작업자 필터 결과와 필터 옵션 목록
  - 목표에 요구 2를 넣고, API 변경사항에 제어이력 API의 변경 전·후를 추가해야 한다. 그래야 FE와 QA가 회귀 범위를 바로 판단할 수 있다.

- [ ] **변경 사항 G — 수정할 문서가 현재 작업 트리에 없다**
  - `docs/controller/auto-dry-web-integration.md`가 현재 트리에서 검색되지 않는다. `docs/controller/`에는 `control-log-isactivated-change.md`, `controller-settings-api.md`, `controller-api.md`만 있다. research는 이 문서를 2026-09-02(LEAF-818)에 작성된 기존 문서로 적었다.
  - 다른 브랜치나 다른 저장소에 있는 문서인지, 이번에 새로 만드는 문서인지 적어야 한다. (Bash 권한이 없어 다른 브랜치는 확인하지 못했다.)

### MINOR

- [ ] **변경 사항 B — 기존 Swagger 설명과 맞지 않는다**
  - 새 `activateTime` 설명은 "`endTime`은 … 카운트다운에 쓸 수 없다"이다. 그런데 같은 DTO의 `isAutoDrying`(224행) "남은 시간은 `endTime`이 가리킨다"와 `timerMinute`(175행) "남은 시간은 `endTime`으로 계산한다"는 그대로 남는다.
  - 설명만 고치는 것은 필드 변경이 아니다. 함께 고칠지를 plan.md에 적어 두는 편이 좋다.

- [ ] **할일 Phase 4 — 본문에 없는 항목이 있다**
  - 할일의 "제어자 표시 절 추가"가 변경 사항 G 본문(1~3번)에는 없다. G에 무엇을 쓰는지 한 줄 추가가 필요하다.

- [ ] **이력 제어자 표기 — research 미결 사항을 어떻게 처리했는지 기록이 없다**
  - research는 미결 #2의 결정권을 "QA·기획 합의"로 두었고, 보고자·담당자와 합의가 필요하다고 적었다. plan.md에는 "사용자 결정(2026-09-17)"만 있다.
  - 그 합의가 이뤄졌는지, 아니면 사용자 결정으로 대신했는지 한 줄 남기면 나중에 추적하기 쉽다.
  - research가 제시한 방식은 "FE 배지"였다. 병기 방식을 고른 이유(배포 순서 위험 해소 등)도 함께 적으면 좋다.

- [ ] **Phase 5 — `npm run lint`는 `--fix`를 포함한다**
  - `package.json`의 lint 스크립트가 `eslint ... --fix`라서 검증 단계에서 파일이 바뀔 수 있다. 검증 순서나 바뀐 내용을 확인하는 절차를 적어 두면 좋다.

## 잘된 점

- 인용한 행 번호가 현재 소스와 정확히 맞는다.
  - `controller.service.ts:588~589`(delete 두 줄)
  - `store.service.ts:1372`(`buildSpaceItem`)
  - `controllerDetail.response.dto.ts:170`(`endTime`)
  - 인터페이스 8행(`SlaveDeviceWithConfig`)
- `isAutoDrying()`을 재사용하기로 한 판단이 맞다. 이 유틸은 `Number()`로 변환해 문자열과 숫자를 모두 받는다(`auto-dry.util.ts:21·27·44`). 그래서 `getRawMany` 결과를 그대로 넘겨도 판정이 정확하다.
- 별도 조회를 고른 근거가 research·코드 주석(`store.repository.ts:208~210`)과 일치한다. `getMany()`가 엔티티 컬럼만 매핑한다는 제약과 LFW-534 병합 패턴을 근거로 들었다.
- 트레이드오프 표에 대안마다 기각한 이유를 구체적으로 남겼다(잔여 초 계산, 전용 필드, 기존 필드 형식 변경 등).
- DTO 스니펫이 파일마다 다른 기존 표기를 따른다. 상세 DTO는 `default`, 도면 DTO는 `example`을 쓴다.
- 검증 단계에서 `tsconfig.json`이 아니라 `tsconfig.build.json`을 쓰라는 주의를 적었다(파일 존재 확인).
- research 이후 base가 바뀐 점(LFW-560의 `controlDevice` 신설)을 "참고" 절에 남겨 후속 작업의 위험을 알렸다.
