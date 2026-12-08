# 계획: LFW-561 자동건조 제어상태 노출

> 작성일: 2026-12-04
> 티켓: [LFW-561](https://seednteam.atlassian.net/browse/LFW-561) — [QA] 자동건조 이력 / 제어 상태
> 브랜치: `LFW-561` · 기준 커밋: `e718ef51`
> 입력: `research.md` (2026-09-17, base `c6d13977`)
> 범위: 요구 1(제어 상태) + 요구 2(이력)

---

## 0. 리서치와 다른 점 (작업 트리 대조 결과)

| # | 항목 | research.md | 현재 작업 트리 | 계획에 미치는 영향 |
|---|---|---|---|---|
| 1 | 기준 커밋 | `c6d13977` | 이 작업 트리에는 **git 커밋이 하나도 없어** `e718ef51`인지 확인할 수 없다 | 줄 번호는 모두 현재 작업 트리에서 다시 확인한 값이다 |
| 2 | `getXControlLog` 위치 | `controller.service.ts:2578` | `controller.service.ts:2700` | 없음. 코드 내용은 research 설명과 같다 |
| 3 | `delete controller['activateTime']` | `:588` | `:589` (`:588`은 `pointerAutoDryType` 삭제) | 없음 |
| 4 | 기존 연동 가이드 `docs/controller/auto-dry-web-integration.md` | 있다고 기술 | **없다** (`docs/` 전체에 자동건조 진행 상태를 설명하는 문서가 없음) | 가이드 정정 작업을 이 계획에서 뺐다 → [Q3](#q3-기존-연동-가이드-정정) |

---

## 확인 필요 (어노테이션 요청)

아래 3건은 사용자 결정("autoDryType 1·2 행의 제어자에 실사용자 이름을 괄호로 병기")만으로는 하나로 정해지지 않는다. 계획 본문은 **추천안 기준**으로 썼고, 해당 위치에 `[Q1]`처럼 표시했다.

### Q1. 작업자 필터·필터 옵션에서 종료(2) 행을 계속 뺄 것인가

LFW-553은 종료(2) 행의 제어자를 `'자동건조'`로 덮었기 때문에, 그 행을 작업자 필터 결과와 필터 옵션(`userList`)에서도 뺐다. 그래야 표시와 필터가 맞았다. 이번 결정으로 종료 행에도 이름이 다시 표시된다(`자동건조(홍길동)`).

| 안 | 동작 | 결과 |
|---|---|---|
| **A (추천)** | LFW-553의 값 2 예외를 지운다 | "홍길동"으로 필터하면 `자동건조(홍길동)` 행(1·2)이 모두 나온다. 표시와 필터가 맞는다는 LFW-553의 원칙이 그대로 유지되고, 필터 코드가 단순해진다 |
| B | 예외를 남긴다 | "홍길동"으로 필터하면 시작(1)의 `자동건조(홍길동)`만 나오고 종료(2)의 `자동건조(홍길동)`는 빠진다. 같은 라벨인데 일부만 걸러지는 결과가 된다 |

### Q2. 괄호 안 이름이 시스템 계정일 때

종료(2)는 시작 order의 userId를 승계한다. 시작 order는 사용자뿐 아니라 시스템 계정(1004 스마트 스케줄, 1005 타이머, 1118 통합 스케줄)도 만든다. 기존 테스트 `controller-service.spec.ts:2979`에도 "실사용자·1004·1005·1118이 모두 나타난다"고 적혀 있다.

| 안 | 예시 |
|---|---|
| **A (추천)** | 그 행이 원래 받았을 제어자 표시명을 그대로 괄호에 넣는다. `자동건조(타이머)`, `자동건조(스케줄)`, `자동건조(<1004 계정명>)`, `자동건조(알 수 없음)` |
| B | 시스템 계정이면 괄호 없이 `자동건조`만 쓴다. 이렇게 하려면 "실사용자 계정"을 판별할 목록이 필요하다. 그런데 그 목록은 코드베이스에 없다(1004·4539 등은 하드코딩된 값만 흩어져 있다) |

A는 규칙이 하나("기존 표시명을 괄호로 감싼다")로 끝나고, 어떤 경로로 건조가 시작됐는지도 남는다. 1005의 기존 표시명은 끝에 공백이 있는 `'타이머 '`다. 괄호 안에서만 `trim()`하고 일반 행 표시는 바꾸지 않는다.

### Q3. 기존 연동 가이드 정정

research는 `auto-dry-web-integration.md`의 `timerMinute: 15 // 남은 시간(분)` 오기를 정정하라고 했지만, 그 파일이 이 작업 트리에 없다.

- **추천:** 구현이 끝난 뒤 `연동가이드: LFW-561`로 프론트 연동 가이드를 새로 쓴다. 신규 필드 사용 규칙(카운트다운, 타이머 UI 분기, 음수 클램프)과 `timerMinute`이 잔여 시간이 아니라는 점을 거기에 적는다. 실제 `LFW-561` 브랜치에 그 파일이 있으면 오기 한 줄만 함께 고친다.
- 이 계획(코드 변경)에는 Swagger 설명 갱신만 넣는다.

---

## 목표

1. **제어 상태(요구 1):** 리프웹 상세 팝업이 쓰는 두 API에 "자동건조 진행 중 여부"와 "타임존과 무관한 종료 시각"을 **같은 이름·같은 타입**으로 내려준다. FE는 이 값으로 건조 중일 때 "자동건조 + 남은시간"을 그린다.
   - `GET /api/v1/controller/normal/:slaveId`: `isAutoDrying`은 이미 있다. `activateTime`을 추가한다.
   - `GET /api/v1/stores/:storeId/spaces` → `spaces[].hvac[]`: `isAutoDrying`과 `activateTime`을 추가한다.
2. **이력(요구 2):** 제어이력(화면·엑셀)에서 자동건조가 만든 행(`autoDryType` 1·2)의 제어자를 `자동건조(실사용자이름)`으로 표시한다. 자동건조 행인지와 누가 유발했는지를 한 칸에서 함께 읽을 수 있게 하려는 것이다.

---

## 접근 방식

### 요구 1 — 원시 종료 시각 공개 + 기존 판정 유틸 재사용

- research의 확정 사항을 따른다. 필드 이름은 `activateTime`, 타입은 `number | null`(epoch ms, `0`→`null`)이고, 두 API에 똑같이 넣는다. 사용자 타이머와 자동건조가 함께 쓰는 값이며 둘은 `isAutoDrying`으로 구분한다.
- epoch ms는 절대 시각이라 서버가 타임존을 변환할 필요가 없다. FE는 `activateTime - Date.now()`로 남은 시간을 계산한다. 기존 `endTime`/`timerEndAt`(매장 로컬 문자열)은 호환을 위해 그대로 둔다.
- 자동건조 판정은 새로 만들지 않는다. 기존 `isAutoDrying()`(`src/common/utils/auto-dry.util.ts:40`)을 쓴다.
- **상세조회:** 쿼리가 이미 `activateTime`·`pointerAutoDryType`을 select하고 있다. 응답 직전에 `activateTime`을 지우던 코드를 없애고 값을 정규화한다.
- **도면 목록:** `findSlaveDeviceBySpaceIds`는 `getMany()` 구조라 조인으로는 값이 오지 않는다. 그래서 포인터 order의 `autoDryType`을 **따로 조회해 병합**한다(LFW-534 `controllerConfig`와 같은 패턴, `store.repository.ts:208~227`). 판정과 정규화는 `buildSpaceItem`에서 한다.
  - ⚠️ 기존 `timerEndAt`의 `isTimerActivated &&` 가드를 복사하지 않는다. 자동건조는 `isTimerActivated=false`라서, 이 가드를 쓰면 건조 중에 값이 항상 `null`이 된다(research 🔴1).

### 요구 2 — 표시명 조합 한 곳 변경 + LFW-553 필터 예외 제거 [Q1·Q2]

- `getXControlLog`의 제어자 표시 분기 하나만 바꾼다. 화면과 엑셀이 같은 함수 결과를 쓰므로 한 곳만 고치면 둘 다 바뀐다.
- 기존 표시명 계산(실사용자 / `'타이머 '` / `'스케줄'` / `'알 수 없음'`)은 그대로 두고, 1·2 행이면 그 결과를 `자동건조(…)`로 감싼다.
- LFW-553이 넣은 "값 2 필터·옵션 예외"를 지운다 [Q1-A]. 그러면 `isAutoDryEndOrder`를 쓰는 곳이 없어지므로 함께 지운다.
- research가 우려한 "BE 먼저 배포 시 회귀" 리스크는 이 방식에 없다. 라벨을 서버가 완성해서 내리므로 FE 배지 구현이 필요 없다.

---

## 재사용 검토

**우선순위:** ① 프로젝트 자체 utils → ② 언어 표준 라이브러리 → ③ 이미 의존성으로 가진 외부 라이브러리 → ④ 신규 작성

| 필요한 동작 | 어느 단계에서 해결? | 결정 |
|---|---|---|
| 자동건조 진행 중 판정 | ① `src/common/utils/auto-dry.util.ts` `isAutoDrying()` | 재사용 (두 API 모두) |
| `autoDryType` 코드값 | ① `src/common/constant/auto-dry.constant.ts` `AUTO_DRY_TYPE` | 재사용 |
| 포인터 order 조회 후 병합 | ① `store.repository.ts:208~227` LFW-534 `controllerConfig` 병합 패턴 | 같은 패턴을 따른다 (`dataSource.createQueryBuilder` + `getRawMany` + `Map` + `Object.assign`) |
| 포인터 order 조인 방식 참고 | ① `controller.repository.ts:286` `findAutoDryJudgmentData` (`RemoconOrder` 원시 조건 조인) | 참고만 함. 저장소가 달라 직접 호출할 수 없다 (store 모듈 → controller 저장소 의존이 생긴다) |
| `activateTime` 숫자 정규화 (`0`→`null`) | ② `Number()` | 표준 API. 두 곳에서 한 줄씩이라 함수로 빼지 않는다 (Rule of Three) |
| 중복 id 제거 | ② `new Set()` | 표준 API |
| 사용자 이름 조회 | ③ `lodash` `_.find` (기존 코드) | 기존 그대로 |
| 1·2 행 판별 | ④ 없음 | 신규 인라인 화살표 함수. 기존 `isAutoDryEndOrder`(값 2 전용)를 대체한다. 기존 유틸·상수에 "1 또는 2" 집합이 없다 |

---

## 변경 사항

### 1. `src/modules/airearth/controller/controller.service.ts` — 상세조회 `getNormalDetailController` (`:566~589`)

`activateTime`을 응답 직전에 지우지 않고 정규화해 내린다. `pointerAutoDryType` 삭제는 유지한다(내부 판별값).

```ts
      // LEAF-818 — 자동건조 상태·설정. 목록(V2)과 같은 판정식을 쓴다.
      // endTime은 activateTime의 별칭이라 판정에는 쓸 수 없어 원시 activateTime을 따로 받았다.
      controller['isAutoDrying'] = isAutoDrying(controller);
      // LFW-561 — 남은 시간 계산용 종료 시각(epoch ms). 타이머·자동건조 공용이며 isAutoDrying으로 구분한다.
      const activateTime = Number(controller['activateTime']);
      controller['activateTime'] = activateTime > 0 ? activateTime : null;
      controller['autoDryEnabled'] = Number(controller['autoDryEnabled']) === 1;
```

```diff
       delete controller['pointerAutoDryType'];
-      delete controller['activateTime'];
```

- `getRawOne()` 결과라 문자열일 수 있어 `Number()`로 바꾼다. `null`/`undefined`/`0`/`NaN`은 모두 `null`이 된다.
- 정규화는 `isAutoDrying()` 호출 **뒤**에 한다. 판정은 원시값으로 한다(순서를 바꿔도 결과는 같지만, 판정 입력을 건드리지 않는 쪽이 읽기 쉽다).

### 2. `src/modules/airearth/controller/dto/controllerDetail.response.dto.ts` — Swagger

`ControllerDetailResultDto`에 필드를 추가한다(`isAutoDrying` 아래).

```ts
  @ApiProperty({
    description: [
      '[LFW-561] 타이머 종료 예정 시각. **Unix epoch ms 숫자**라 타임존과 무관하다. 타이머가 없으면 `null`.',
      '',
      '사용자가 건 타이머와 자동 건조(15분)가 같은 값을 쓴다. 둘은 `isAutoDrying`으로 구분한다.',
      '남은 시간 = `activateTime - 현재시각(ms)`. 만료 배치 주기 사이(1분 안팎)에는 지난 시각이 올 수 있으니 0 미만은 0으로 본다.',
      '`endTime`은 같은 값을 매장 로컬 문자열로 바꾼 것이며 그대로 유지된다.'
    ].join('\n'),
    type: Number,
    nullable: true,
    default: 1788341400000
  })
  activateTime: number | null;
```

기존 설명 중 남은 시간의 출처를 `endTime`으로 안내하던 두 곳을 고친다. `endTime`은 오프셋이 없는 문자열이라 카운트다운에 쓸 수 없다(research 🟡3).

```diff
   // timerMinute 설명
-      '1시간 타이머를 걸고 55분 뒤에 조회해도 60을 반환한다. 남은 시간은 `endTime`으로 계산한다. 타이머가 없으면 0',
+      '1시간 타이머를 걸고 55분 뒤에 조회해도 60을 반환한다. 남은 시간은 `activateTime`으로 계산한다. 타이머가 없으면 0',
```

```diff
   // isAutoDrying 설명
-      '`true`면 실제 기기는 송풍(강)으로 돌고 있고, 남은 시간은 `endTime`이 가리킨다.',
+      '`true`면 실제 기기는 송풍(강)으로 돌고 있고, 남은 시간은 `activateTime`으로 계산한다.',
```

(`default` 값 `1788341400000` = 2026-09-02 18:30:00 KST. 기존 `endTime` 예시와 같은 시각이다.)

### 3. `src/modules/airearth/store/interface/store-repository.interface.ts` — 반환 타입

```ts
/**
 * LFW-534 — `findSlaveDeviceBySpaceIds`가 controllerConfig 값을 함께 붙여 반환한다.
 * 컨트롤러(deviceType=2)가 아닌 기기는 설정 행이 없어 두 값이 null이다.
 * LFW-561 — 자동건조 판별용 포인터 order의 autoDryType도 붙인다. 컨트롤러가 아니거나 포인터가 없으면 null이다.
 */
export type SlaveDeviceWithConfig = SlaveDevice & {
	timerPolicy: number | null;
	autoDryEnabled: number | boolean | null;
	pointerAutoDryType: number | string | null;
};
```

- 타입은 `AutoDryStateInput.pointerAutoDryType`(`number | string | null`)에 맞춘다. raw 조회라서 문자열이 올 수 있다.

### 4. `src/modules/airearth/store/store.repository.ts` — `findSlaveDeviceBySpaceIds` (`:188~228`)

기존 `controllerConfig` 조회 블록은 그대로 두고, 그 뒤에 포인터 order 조회와 병합을 추가한다.

```ts
import {
  CityWeather,
  ControllerConfig,
  MasterDevice,
  RemoconOrder,
  SlaveDevice,
  // ...기존 그대로
} from '@src/entities';
```

```ts
    const configBySlaveId = new Map(configs.map(config => [Number(config.slaveId), config]));

    // LFW-561 — 자동건조 판별용 포인터 order(slaveDevice.remoconOrderId). controllerConfig와 같은 이유로 별도 조회 후 붙인다.
    // 컨트롤러이면서 포인터가 있는 기기만 대상이다. 대상이 없으면 IN () 가 MySQL 1064라 조회하지 않는다.
    const pointerOrderIds = [
      ...new Set(
        devices
          .filter(device => device.deviceType === 2 && device.remoconOrderId)
          .map(device => Number(device.remoconOrderId))
      )
    ];
    const pointerOrders = pointerOrderIds.length
      ? await this.dataSource
          .createQueryBuilder(RemoconOrder, 'pointerOrder')
          .select('pointerOrder.id', 'id')
          .addSelect('pointerOrder.autoDryType', 'autoDryType')
          .where('pointerOrder.id IN (:...pointerOrderIds)', { pointerOrderIds })
          .getRawMany()
      : [];
    const autoDryTypeByOrderId = new Map(pointerOrders.map(order => [Number(order.id), order.autoDryType]));

    // 컨트롤러가 아닌 기기는 controllerConfig 행이 없어 두 값이 null로 남는다.
    return devices.map(device =>
      Object.assign(device, {
        timerPolicy: configBySlaveId.get(device.id)?.timerPolicy ?? null,
        autoDryEnabled: configBySlaveId.get(device.id)?.autoDryEnabled ?? null,
        pointerAutoDryType: autoDryTypeByOrderId.get(Number(device.remoconOrderId)) ?? null,
      })
    );
```

- PK `IN` 조회라 비용이 작다. 요청 1건당 쿼리가 최대 1회 늘어난다.
- 기존 테스트 "기기가 있으면 그 slaveId들로 한 번만 조회한다"(`find-slave-device-with-config.spec.ts:117`)는 픽스처에 `remoconOrderId`가 없다. 그래서 포인터 조회가 생략되고 기존 단언(호출 1회)이 그대로 통과한다.

### 5. `src/modules/airearth/store/store.service.ts` — `buildSpaceItem` (`:1409~1432`)

```ts
import { isAutoDrying } from '@src/common/utils/auto-dry.util';
```

```ts
          autoDryEnabled: Number(device.autoDryEnabled) === 1,
          // LFW-561 — 상세조회(normal/:slaveId)와 같은 판정·같은 표현이다. timerEndAt처럼 isTimerActivated로
          // 막으면 자동건조 중(isTimerActivated=false)에는 항상 null이 된다.
          isAutoDrying: isAutoDrying(device),
          activateTime: Number(device.activateTime) > 0 ? Number(device.activateTime) : null,
          relatedSensorIds: controllerSensorMap.get(device.id) ?? [],
```

- `device`는 `deviceType`·`power`·`activateTime`(엔티티 컬럼)과 `pointerAutoDryType`(4번에서 병합)을 갖고 있어 `AutoDryStateInput`을 만족한다.
- 스위치·센서 항목에는 넣지 않는다(hvac 분기 안에서만 추가한다).

### 6. `src/modules/airearth/store/dto/response/get-spaces.response.dto.ts` — Swagger

`GetSpacesHvacItemDto`의 `autoDryEnabled` 아래에 추가한다.

```ts
  @ApiProperty({
    example: false,
    description:
      '[LFW-561] 자동건조 진행 중 여부. `true`면 실제 기기는 송풍(강)으로 돌고 있고 남은 시간은 `activateTime`으로 계산한다. ' +
      '`true`인 동안 타이머 UI는 노출하지 않는다. `GET /api/v1/controller/normal/:slaveId`의 같은 이름 필드와 판정이 같다.'
  })
  isAutoDrying: boolean;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 1788341400000,
    description:
      '[LFW-561] 타이머 종료 예정 시각 (Unix epoch ms, 타임존 무관). 사용자 타이머와 자동건조가 같은 값을 쓰며 `isAutoDrying`으로 구분한다. ' +
      '없으면 null. 남은 시간 = activateTime - 현재시각(ms), 0 미만은 0으로 본다. ' +
      '`timerEndAt`과 달리 자동건조 중에도 값이 있다.'
  })
  activateTime: number | null;
```

### 7. `src/modules/airearth/controller/controller.service.ts` — 제어이력 `getXControlLog` (`:2723~2754`) [Q1-A · Q2-A]

**판별 함수 교체**: `isAutoDryEndOrder`(값 2 전용)를 지우고 1·2 판별 함수를 넣는다.

```diff
-      // LFW-553 — 만료 배치가 끈 행. 시작 order의 userId를 승계하므로 사용자가 끈 것처럼 보인다.
-      // 시작(1)은 사용자 OFF가 유발한 제어이므로 대상이 아니다.
-      const isAutoDryEndOrder = (order: { autoDryType?: number }): boolean =>
-        Number(order.autoDryType ?? 0) === AUTO_DRY_TYPE.END;
+      // LFW-561 — 자동건조가 만든 행. 시작(1)은 사용자 OFF가 유발한 송풍 전환이고, 종료(2)는 만료 배치가 끈 OFF로
+      // 시작 order의 userId를 승계한다. 둘 다 제어자를 '자동건조(원래 제어자)'로 표시한다.
+      const isAutoDryControlOrder = (order: { autoDryType?: number }): boolean => {
+        const autoDryType = Number(order.autoDryType ?? 0);
+        return autoDryType === AUTO_DRY_TYPE.START || autoDryType === AUTO_DRY_TYPE.END;
+      };
```

**필터 옵션·필터의 값 2 예외 제거** [Q1-A]

```diff
       let remoconOrder: any = await this.controllerRepository.findRemoconOrders(slaveIdList, start, end);
-      // LFW-553 — 작업자 필터 옵션. 값 2는 아래 필터에서 빠지므로 옵션에서도 빼야 한다.
-      // 이 목록은 필터 이전 데이터로 만들어지므로, 안 빼면 '옵션은 있는데 고르면 0건'이 된다
-      // (조회 시작 경계 15분 안에 만료된 건조가 그 사용자의 유일한 행일 때).
-      const userIdList = _.uniq(remoconOrder.filter(e => !isAutoDryEndOrder(e)).map(e => e.userId));
+      // LFW-561 — 자동건조 행도 제어자 이름이 괄호로 남으므로 LFW-553의 값 2 제외를 두지 않는다(표시와 필터 일치).
+      const userIdList = _.uniq(remoconOrder.map(e => e.userId));
       const userList = user.filter(e => userIdList.includes(e.id) && !e.deletedAt);
       ...
-      // LFW-553 — 값 2는 작업자를 '자동건조'로 표시하므로 실사용자 필터 결과에서 뺀다. 이 필터는
-      // 표시명 치환보다 먼저 돌아 DB의 숫자 userId를 보므로, 여기서 걸러야 표시와 필터가 일치한다.
-      // 그 사용자가 한 일은 값 4(OFF 누름)·값 1(송풍 전환)로 남으므로 이력이 끊기지 않는다.
-      if (userId) remoconOrder = remoconOrder.filter(e => e.userId === userId && !isAutoDryEndOrder(e));
+      if (userId) remoconOrder = remoconOrder.filter(e => e.userId === userId);
```

**제어자 표시명** [Q2-A]

```diff
       remoconOrder.map(e => {
         const isScheduleOrder = e.userId === 1118 ? '수동 ' : '';
-        // LFW-553 — 값 2 분기가 맨 앞이어야 한다. userId를 승계하므로 1005·1118 분기에 먼저 잡힌다.
-        e.userId = isAutoDryEndOrder(e)
-          ? '자동건조'
-          : e.userId === 1005
-          ? '타이머 '
-          : e.userId === 1118
-          ? '스케줄'
-          : _.find(user, { id: e.userId })?.name ?? '알 수 없음';
+        const userName =
+          e.userId === 1005
+            ? '타이머 '
+            : e.userId === 1118
+            ? '스케줄'
+            : _.find(user, { id: e.userId })?.name ?? '알 수 없음';
+        // '타이머 '의 끝 공백은 기존 표시값이라 일반 행은 그대로 두고 괄호 안에서만 뺀다.
+        e.userId = isAutoDryControlOrder(e) ? `자동건조(${userName.trim()})` : userName;
```

- `isScheduleOrder`(`'수동 '` 접두어)는 숫자 `userId`로 먼저 계산되므로 순서 영향이 없다. mode 라벨은 기존과 같다.
- `autoDryType` 3·4 행, 일반(0) 행의 표시는 바뀌지 않는다.
- 응답의 `autoDryType` 필드는 기존처럼 그대로 내려간다.

---

## 스키마 / API 변경사항

**DB:** 변경 없음 (컬럼 추가·인덱스 없음).

**API 응답** — ⚠️ 공개 API 변경 (FE 공유 필요)

| API | 위치 | 변경 | 호환성 |
|---|---|---|---|
| `GET /api/v1/controller/normal/:slaveId` | `result.activateTime` | **추가** `number \| null` | 순수 추가 |
| `GET /api/v1/stores/:storeId/spaces` | `spaces[].hvac[].isAutoDrying` | **추가** `boolean` | 순수 추가 |
| `GET /api/v1/stores/:storeId/spaces` | `spaces[].hvac[].activateTime` | **추가** `number \| null` | 순수 추가 |
| `GET /api/v1/controller/x/controlLog` + `/x/control/excel` | `controlLog[].userId` (표시명 문자열) | autoDryType **1**: `홍길동` → `자동건조(홍길동)` / **2**: `자동건조` → `자동건조(홍길동)` | ⚠️ **값 변경**. FE가 LFW-553 이후 `userId === '자동건조'`로 분기하고 있다면 깨진다. FE 확인 필요 |
| 같은 API | `userId` 쿼리 필터 · `userList` | 종료(2) 행이 필터 결과·옵션에 다시 포함된다 [Q1-A] | ⚠️ 동작 변경 |

메서드 시그니처는 바뀌지 않는다. `IStoreRepository.findSlaveDeviceBySpaceIds`의 반환 타입에 필드 하나가 추가될 뿐이고, 호출처는 `store.service.ts:1128` 하나뿐이다.

---

## 고려사항 및 트레이드오프

| 검토한 방안 | 채택 여부 | 이유 |
|---|---|---|
| 포인터 order를 `controllerConfig` 조회 쿼리에 합쳐 한 번에 가져오기 (`SlaveDevice`에서 시작해 두 테이블을 LEFT JOIN) | ✗ | 쿼리 1회는 줄지만 LFW-534 쿼리의 시작 엔티티와 조건이 바뀌어 기존 테스트 단언(`ControllerConfig, 'controllerConfig'`)과 의미가 흔들린다. PK 조회 하나를 더하는 편이 변경 범위가 작다 |
| 포인터 조회와 config 조회를 `Promise.all`로 병렬화 | ✗ | 기존 config 블록을 다시 짜야 한다. PK `IN` 조회라 순차로 해도 지연이 작다 |
| controller 모듈의 `findAutoDryJudgmentData` 재사용 | ✗ | store 모듈에서 controller 저장소를 의존하게 되고, 필요 없는 컬럼과 조인(`controllerConfig`)이 중복된다 |
| 전원 OFF인데 `activateTime`이 남아 있는 경우(폐점 OFF·휴일 OFF·AI 종료는 `power=false`만 쓴다) 서버에서 `null`로 가리기 | ✗ | 확정 사항이 "원시값, `0`→`null`"이다. 기존 `endTime`·`timerEndAt`도 같은 값을 그대로 노출한다. 한쪽만 가리면 두 필드가 서로 어긋난다. FE는 `isAutoDrying`(건조)과 `power`·`timerEnabled`(타이머)를 보고 표시하라고 연동 가이드에 적는다 |
| 지난 `activateTime`(만료 배치 전 1분 안팎) 서버 방어 | ✗ | 배치가 누적 조건으로 스스로 정리한다(research 🟢5). FE에서 0으로 클램프하도록 가이드에 적는다 |
| 이력에서 LFW-553만 되돌리고 FE가 `autoDryType` 배지 표시 (research 원안) | ✗ | 사용자 결정(괄호 병기)으로 대체됐다. 서버가 라벨을 완성하므로 FE 배지 작업과 배포 순서 리스크가 없다 |
| `GET /api/v2/controller/normal`(앱 목록)에도 `activateTime` 추가 | ✗ | research ③에서 범위 밖으로 정했다. 리프웹 상세 팝업은 ①·② 두 API만 쓴다 |
| 앱 이력(`getControlHistoryList`) 표시 변경 | 해당 없음 | 쿼리가 값 1(`autoDryType <> 1`)과 값 2(`isSafeMode`/`isScheduled` NULL)를 이미 걸러 내서 1·2 행이 나오지 않는다(`controller.repository.ts:682~686`) |
| 엑셀 제어자 열 너비 | 참고 | 라벨이 `자동건조(…)`만큼 길어진다. 열 너비는 `excelService`가 정한다. 시각적 문제가 있으면 QA에서 확인한다 |

---

## 할일 목록

TDD 순서로 진행한다. 각 Phase는 **실패하는 테스트 작성 → 구현 → `npx tsc --noEmit` → 해당 spec 실행**으로 검증한다.

- [ ] Phase 1: 상세조회 `activateTime` 노출
  - [ ] `test/modules/airearth/controller/controller-service.spec.ts` `LEAF-818 isAutoDrying / autoDryEnabled`(`:1702`) 안에 `LFW-561 activateTime` 테스트를 추가한다
    - [ ] 자동건조 중: `activateTime`이 숫자 epoch로 내려가고 `isAutoDrying=true`
    - [ ] 사용자 타이머(`pointerAutoDryType: 0`, 미래 시각): `activateTime`은 있고 `isAutoDrying=false`
    - [ ] 문자열(`'1756000600000'`)도 숫자로 바꾼다
    - [ ] `0`·`null`이면 `null`
  - [ ] 기존 테스트 `:1813` "판별용 원시값 pointerAutoDryType·activateTime은 응답에 담지 않는다"를 나눈다. `pointerAutoDryType`은 여전히 없고, `activateTime`은 있다
  - [ ] `controller.service.ts` 변경 1 구현
  - [ ] `controllerDetail.response.dto.ts` 변경 2 (Swagger)
- [ ] Phase 2: 도면 목록 포인터 order 병합 (repository)
  - [ ] `test/modules/airearth/store/find-slave-device-with-config.spec.ts`에 `LFW-561 포인터 order 병합` describe를 추가한다
    - [ ] 컨트롤러이면서 `remoconOrderId`가 있는 기기만 `RemoconOrder` 조회 대상이고, id가 중복되면 하나로 합친다
    - [ ] 대상이 없으면(포인터 없음 / 비컨트롤러만) 두 번째 조회를 하지 않는다
    - [ ] `pointerAutoDryType`이 기기별로 병합되고, 없으면 `null`이다
    - [ ] 문자열 id가 와도 숫자 키로 맞춰진다
  - [ ] 기존 테스트가 그대로 통과하는지 확인한다 (특히 `:117` 호출 1회 단언)
  - [ ] `store-repository.interface.ts` 변경 3, `store.repository.ts` 변경 4 구현
- [ ] Phase 3: 도면 목록 응답 필드 (service)
  - [ ] `test/modules/airearth/store/get-spaces-controller-config.spec.ts` 안에 `LFW-561 isAutoDrying · activateTime` describe를 추가한다 (기존 `controller()` 픽스처 재사용)
    - [ ] 포인터 1 + 전원 ON + 미래 `activateTime` → `isAutoDrying=true`, `activateTime` 숫자
    - [ ] **자동건조 중(`isTimerActivated=false`)에도 `activateTime`이 null이 아니다** (research 🔴1 회귀 방지). 같은 상황에서 `timerEndAt`은 기존대로 null
    - [ ] 사용자 타이머(`isTimerActivated=true`, 포인터 0) → `isAutoDrying=false`, `activateTime` 숫자
    - [ ] `activateTime` `0`/`null` → `null`, 지난 시각이면 `isAutoDrying=false`
    - [ ] 스위치 항목에는 두 필드가 없다
  - [ ] `store.service.ts` 변경 5, `get-spaces.response.dto.ts` 변경 6 구현
- [ ] Phase 4: 제어이력 제어자 병기 [Q1·Q2 결정 반영]
  - [ ] `controller-service.spec.ts` 기존 테스트를 갱신한다
    - [ ] `:2906` 시작(1) 제어자 `'UserA'` → `'자동건조(UserA)'`
    - [ ] `:2945` describe 제목·주석을 LFW-561 기준으로 바꾼다
    - [ ] `:2982` 종료(2) it.each 기대값: 50 → `자동건조(UserA)`, 1005 → `자동건조(타이머)`, 1118 → `자동건조(스케줄)`, 1004 → `자동건조(스케줄계정)`
    - [ ] `:2996` it.each를 나눈다: 시작(1) → `자동건조(UserA)`, 의도(4) → `UserA` (유지)
    - [ ] `:3008` 일반(0) 행 회귀(`'타이머 '` 끝 공백 포함)는 그대로 둔다
    - [ ] `:3021` 엑셀 기대값 → `자동건조(UserA)`
    - [ ] `:3032` mode 라벨: `userId` → `자동건조(스케줄)`, `mode`는 `'수동 송풍'` 유지
    - [ ] `:3042` 작업자 필터 [Q1-A]: 50으로 필터하면 `[2, 1, 4, 0]`, 1005로 필터하면 `[2, 0]`, 필터 결과의 자동건조 행 괄호 안은 그 사용자다
    - [ ] `:3092` 필터 옵션 [Q1-A]: 종료(2) 행만 있는 사용자도 옵션에 포함된다
    - [ ] 신규: autoDryType 3 행은 실사용자 이름 그대로다
  - [ ] `controller.service.ts` 변경 7 구현. `isAutoDryEndOrder`와 LFW-553 주석을 지운다
- [ ] Phase 5: 전체 검증
  - [ ] `npx tsc --noEmit` 통과
  - [ ] `npm run test -- controller-service store` 관련 spec 전체 통과
  - [ ] `npm run lint`로 변경 파일 린트 확인 (변경하지 않은 줄의 포맷은 건드리지 않는다)
  - [ ] `npm run test:integration` 중 `controller-service.integration-spec.ts`의 `getXControlLog`(`:963`)가 통과하는지 확인 (DB 환경이 있을 때)
- [ ] 후속 (이 계획 범위 밖)
  - [ ] `연동가이드: LFW-561` — 신규 필드 사용 규칙(카운트다운 = `activateTime`, 타이머 UI는 `isAutoDrying`으로 분기, 음수 0 클램프, `timerMinute`은 잔여 시간이 아님), 이력 라벨 변경 공지 [Q3]
