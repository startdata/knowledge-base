# 계획: LFW-561 자동건조 제어상태 노출 + 이력 표기

> 티켓: LFW-561 · 브랜치: `LFW-561` · 기준 커밋: `e718ef51` (사용자 지정)
> 입력: `research.md` (작성일 2026-09-17, "확정된 사항 (2026-09-17)"이 최종 결정)
>
> ⚠️ **기준 커밋 확인 필요** — research.md는 base를 `c6d13977`로 적었고, 사용자는 `e718ef51`을 지정했다. 이 작업 디렉터리의 git 저장소에는 커밋이 없어 어느 쪽인지 검증할 수 없다. 이 계획의 경로·줄 번호는 research.md를 옮긴 것이 아니라 **현재 작업 트리 소스를 직접 Read/Grep해 확인한 값**이다. 구현 착수 전에 `e718ef51` 체크아웃 상태에서 아래 "리서치 대비 현재 소스 차이"와 본문 줄 번호가 같은지 다시 확인해야 한다 (미결 #6).

---

## 목표

1. **제어 상태 (요구 1)** — 건조 중인 컨트롤러가 리프웹 상세 팝업에서 "송풍"으로만 보이는 문제를 없앤다. 리프웹 상세 팝업이 쓰는 두 API에 **타임존과 무관한 종료 예정 시각**(`activateTime`, epoch ms)을 내려주고, 도면 API에는 빠져 있던 **자동건조 진행 여부**(`isAutoDrying`)를 추가한다. FE는 이 값으로 "자동건조 + 남은 시간"을 그린다.
2. **이력 (요구 2)** — 웹 제어이력(화면·엑셀)에서 자동건조가 만든 행(`autoDryType` 1·2)을 `자동건조(실사용자 이름)` 형식으로 표시해, 자동건조로 생긴 송풍 전환과 종료를 일반 제어와 구분할 수 있게 한다.
3. 기존 연동 가이드에 있던 `timerMinute`의 잘못된 설명을 바로잡는다. 이 오기는 QA가 "남은시간이 안 나온다"고 제기한 원인으로 추정된다.

## 접근 방식

### 요구 1 — 제어 상태

- **필드 설계는 확정 사항을 따른다.** 신규 필드 이름은 `activateTime`, 타입은 `number | null`(`0`이면 `null`)이며 두 API에서 같다. 이 필드는 타이머와 자동건조가 함께 쓴다. 두 상태는 동시에 성립하지 않으므로 `isAutoDrying` 하나로 구분된다. 기존 `endTime`(상세)과 `timerEndAt`(도면)은 손대지 않는다.
- **상세 API (`GET /api/v1/controller/normal/:slaveId`)** — 쿼리는 이미 `activateTime` 원시값을 select하고 있다. 응답 직전에 하던 `delete controller['activateTime']`를 `Number()` 정규화 + `0 → null` 치환으로 바꾸기만 하면 된다. `delete controller['pointerAutoDryType']`는 그대로 둔다.
- **도면 API (`GET /api/v1/stores/:storeId/spaces`)**
  - `findSlaveDeviceBySpaceIds`는 `getMany()`라 JOIN + addSelect로는 값이 오지 않는다. 그래서 LFW-534의 `controllerConfig` 병합과 같은 방식으로 **포인터 order의 `autoDryType`을 따로 조회해 `Object.assign`으로 병합**한다.
  - `buildSpaceItem`에서는 **반드시 기존 `isAutoDrying()` 유틸**로 판별한다. `activateTime`은 `isTimerActivated` 가드 없이 내려준다. 자동건조는 `isTimerActivated=false`로 생성되므로, 가드를 복사하면 건조 중에 항상 `null`이 된다 (research 문제 1).
- 타임존 변환은 하지 않는다. `activateTime`은 절대 epoch ms다 (LEAF-867 교훈).

### 요구 2 — 이력

- 대상은 `ControllerService.getXControlLog` 하나다 (`src/modules/airearth/controller/controller.service.ts:2700`). 화면과 엑셀이 같은 결과를 쓴다.
- 현재 코드의 작업자 표시 분기 (`:2745-2754`)는 아래와 같다.
  1. `isAutoDryEndOrder(e)`(값 2) → `'자동건조'` (LFW-553. 맨 앞에 있는 이유는 종료 order가 시작 order의 userId를 이어받기 때문)
  2. `e.userId === 1005` → `'타이머 '` (뒤에 공백 포함. 기존 테스트가 이 값을 고정하고 있다)
  3. `e.userId === 1118` → `'스케줄'`
  4. 그 외 → `_.find(user, { id: e.userId })?.name ?? '알 수 없음'`. 이름의 출처는 `findAllUsers()`(`controller.repository.ts:805`, **`withDeleted: true`**)다. 따라서 **soft-delete된 사용자는 이름이 그대로 나오고**, 행 자체가 없을 때만 `'알 수 없음'`이 된다.
- 변경 방향: 위 2~4의 기존 표시명 규칙을 그대로 써서 `userName`을 먼저 구한다. 값 1·2 행이면 `자동건조(${userName.trim()})`로 감싸고, 그 외에는 `userName`을 그대로 쓴다. 일반 행(0·3·4)의 표시는 바이트 단위까지 그대로다.
- ⚠️ **값 1·2 행의 userId가 시스템 계정인 경우가 실제로 자주 생긴다.** 소스로 확인한 내용은 다음과 같다.
  - 사용자 타이머가 만료될 때 냉방 중이면 자동건조로 전환된다. 이때 시작 order(값 1)의 userId는 **1005**다 (`schedulers.service.ts:4045`, `:4139`).
  - 통합 스케줄 종료로 전환되면 시작 order가 스케줄 order의 userId를 그대로 가진다. 운영 값은 **1118**이다 (`integration-schedule-auto-dry.ts:92-106`).
  - 스마트 스케줄 종료 경로의 userId는 `CONTROL_USER.SCHEDULE` = **1004**다 (`schedulers.service.ts:67`, `:1994` 부근).
  - 종료 order(값 2)는 위 userId를 이어받는다 (`schedulers.service.ts:4104`).
  - 그래서 "실사용자 이름을 구할 수 없는 경우"가 경계 상황에 그치지 않고 **흔한 경로**가 된다 → 미결 #1.

## 재사용 검토

**우선순위:** ① 프로젝트 자체 utils → ② 언어 표준 라이브러리 → ③ 이미 의존성으로 가진 외부 라이브러리 → ④ 신규 작성

| 필요한 동작 | 어느 단계에서 해결? | 결정 |
|------------|-------------------|------|
| 자동건조 진행 중 판별 (도면) | ① `src/common/utils/auto-dry.util.ts` `isAutoDrying()` | 재사용 (필수. 새 판별식 금지) |
| 판별 입력 타입 | ① 같은 파일 `AutoDryStateInput` (문자열·숫자·boolean 모두 받음) | 재사용. `SlaveDeviceWithConfig`가 구조적으로 충족한다 |
| 포인터 order `autoDryType` 일괄 조회 (도면) | ① `ControllerRepository.findAutoDryJudgmentData` (`controller.repository.ts:286`) | **재사용하지 않음**. 다른 모듈의 리포지토리라 StoreModule에 ControllerRepository 의존을 새로 들여야 하고, 필요 없는 컬럼 9개를 함께 가져온다. 같은 파일 안의 LFW-534 병합 블록과 같은 형태로 쿼리 1개를 추가한다 |
| 조회 후 병합 | ① `store.repository.ts:208-227` LFW-534 패턴 (`Map` + `Object.assign`) | 재사용 (같은 블록 확장) |
| 숫자 정규화 · `0 → null` | ② `Number()` + 삼항 | 표준 API. 두 곳(상세·도면)에서 각 1줄이라 Rule of Three에 따라 함수로 빼지 않는다 |
| 이력 작업자 표시명 | ① `getXControlLog` 안의 기존 1005/1118/`findAllUsers` 분기 | 재사용 (분기를 `userName` 변수로 받고 감싸기만 함) |
| 이력 자동건조 타입 판정 | ① `AUTO_DRY_TYPE` 상수 (`src/common/constant/auto-dry.constant.ts`) | 재사용. 판정은 1회 호출·3줄 이하라 인라인한다 |
| 문자열 공백 제거 | ② `String.prototype.trim` | 표준 API (`'타이머 '`의 뒤 공백) |

신규 작성: 없음. 리포지토리 쿼리 1개는 기존 LFW-534 블록을 확장하는 것이다.

---

## 변경 사항

### 1. `src/modules/airearth/controller/controller.service.ts` — 상세 `activateTime` 노출

현재 `:588-589`:

```ts
      delete controller['pointerAutoDryType'];
      delete controller['activateTime'];
```

변경:

```ts
      delete controller['pointerAutoDryType'];
      controller['activateTime'] = Number(controller['activateTime']) > 0 ? Number(controller['activateTime']) : null;
```

- `:568`의 `isAutoDrying(controller)`가 원시값으로 먼저 판별한 뒤에 치환하므로 판별 결과는 달라지지 않는다.
- `Number(null)`은 `0`, `Number('abc')`는 `NaN`이다. 둘 다 `> 0`이 거짓이라 `null`이 된다.
- 쿼리 `getControllerDetailById`(`controller.repository.ts:559-596`)는 변경하지 않는다. `:587`에서 이미 `activateTime`을 select한다.

### 2. `src/modules/airearth/controller/dto/controllerDetail.response.dto.ts` — DTO 필드 추가

`endTime`(`:159-170`) 바로 아래에 추가한다:

```ts
  @ApiProperty({
    description: [
      '[LFW-561] 타이머·자동건조 종료 예정 시각. **Unix epoch ms**(타임존과 무관한 절대 시각)다.',
      '',
      '사용자 타이머와 자동 건조(15분)가 같은 값을 쓴다. 둘은 `isAutoDrying`으로 구분한다.',
      '없으면 `null`이다. 만료 처리 주기(약 1분) 사이에는 지난 시각이 올 수 있으므로 남은 시간이 음수면 0으로 표시한다.'
    ].join('\n'),
    default: 1758101400000,
    nullable: true
  })
  activateTime: number | null;
```

`isAutoDrying` 설명(`:224`)의 남은 시간 출처를 신규 필드로 바꾼다:

```ts
      '`true`면 실제 기기는 송풍(강)으로 돌고 있고, 남은 시간은 `activateTime`(epoch ms)으로 계산한다.',
```

### 3. `src/modules/airearth/store/interface/store-repository.interface.ts` — 반환 타입 확장

`:4-11`:

```ts
/**
 * LFW-534 — `findSlaveDeviceBySpaceIds`가 controllerConfig 값을 함께 붙여 반환한다.
 * 컨트롤러(deviceType=2)가 아닌 기기는 설정 행이 없어 두 값이 null이다.
 * LFW-561 — 포인터 order(`remoconOrderId`)의 autoDryType도 붙인다. 포인터가 없으면 null이다.
 */
export type SlaveDeviceWithConfig = SlaveDevice & {
	timerPolicy: number | null;
	autoDryEnabled: number | boolean | null;
	pointerAutoDryType: number | string | null;
};
```

### 4. `src/modules/airearth/store/store.repository.ts` — 포인터 order 병합

import(`:3-16`)에 `RemoconOrder`를 추가한다:

```ts
import {
  CityWeather,
  ControllerConfig,
  MasterDevice,
  RemoconOrder,
  SlaveDevice,
  ...
} from '@src/entities';
```

`findSlaveDeviceBySpaceIds`의 `:211-227`을 아래로 바꾼다 (LFW-534 쿼리 자체는 그대로 둔다):

```ts
    const slaveIds = devices.map(device => device.id);

    const configs = await this.dataSource
      .createQueryBuilder(ControllerConfig, 'controllerConfig')
      .select('controllerConfig.slaveId', 'slaveId')
      .addSelect('controllerConfig.timerPolicy', 'timerPolicy')
      .addSelect('controllerConfig.autoDryEnabled', 'autoDryEnabled')
      .where('controllerConfig.slaveId IN (:...slaveIds)', { slaveIds })
      .getRawMany();

    // LFW-561 — isAutoDrying 판별에 포인터 order의 autoDryType이 필요하다. 위와 같은 이유로 별도 조회 후 붙인다.
    const pointerOrders = await this.dataSource
      .createQueryBuilder(SlaveDevice, 'slave')
      .innerJoin(RemoconOrder, 'pointerOrder', 'pointerOrder.id = slave.remoconOrderId')
      .select('slave.id', 'slaveId')
      .addSelect('pointerOrder.autoDryType', 'pointerAutoDryType')
      .where('slave.id IN (:...slaveIds)', { slaveIds })
      .getRawMany();

    const configBySlaveId = new Map(configs.map(config => [Number(config.slaveId), config]));
    const pointerAutoDryTypeBySlaveId = new Map(
      pointerOrders.map(pointerOrder => [Number(pointerOrder.slaveId), pointerOrder.pointerAutoDryType])
    );

    // 컨트롤러가 아닌 기기는 controllerConfig 행이 없어 두 값이 null로 남는다.
    return devices.map(device =>
      Object.assign(device, {
        timerPolicy: configBySlaveId.get(device.id)?.timerPolicy ?? null,
        autoDryEnabled: configBySlaveId.get(device.id)?.autoDryEnabled ?? null,
        pointerAutoDryType: pointerAutoDryTypeBySlaveId.get(device.id) ?? null,
      })
    );
```

- 조인 조건 `pointerOrder.id = slave.remoconOrderId`는 상세(`controller.repository.ts:588`)·목록(`:187`)·판정(`:293`)과 같은 표현이다.
- `slaveIds`는 `:206`의 `if (!devices.length) return [];` 뒤라 비어 있을 수 없다. 따라서 `IN ()` 1064 위험이 없다.
- `innerJoin`을 쓰는 이유: 포인터가 없는 기기(`remoconOrderId=0`)는 행이 아예 빠지고, `?? null`로 처리된다.
- 이 메서드를 호출하는 곳은 `StoreService.getSpaces`(`store.service.ts:1128`) 하나뿐이다. 스케줄러에 같은 이름의 메서드가 있지만(`schedules.repository.ts:90`) 별개 클래스다.

### 5. `src/modules/airearth/store/store.service.ts` — `isAutoDrying`·`activateTime` 추가

import 추가 (`:30-31` 부근의 utils import 옆):

```ts
import { isAutoDrying } from '@src/common/utils/auto-dry.util';
```

`buildSpaceItem`의 hvac push(`:1413-1432`)에서 `autoDryEnabled` 다음에 추가한다:

```ts
          autoDryEnabled: Number(device.autoDryEnabled) === 1,
          // LFW-561 — 자동건조는 isTimerActivated=false로 생성되므로 timerEndAt의 가드를 쓰면 건조 중 항상 null이 된다.
          isAutoDrying: isAutoDrying(device),
          activateTime: Number(device.activateTime) > 0 ? Number(device.activateTime) : null,
```

- `device`는 `findSlaveDeviceBySpaceIds`가 반환한 엔티티다. `deviceType`·`power`·`activateTime`은 엔티티 컬럼이고 `pointerAutoDryType`은 4번에서 병합된다. `isAutoDrying()`이 요구하는 입력이 모두 갖춰진다.
- `timerEnabled`·`timerEndAt`·`timerMinute`(`:1410-1426`)는 변경하지 않는다.

### 6. `src/modules/airearth/store/dto/response/get-spaces.response.dto.ts` — DTO 필드 추가

`autoDryEnabled`(`:57-58`) 아래에 추가한다:

```ts
  @ApiProperty({
    example: false,
    description:
      '[LFW-561] 자동 건조 진행 중 여부. `true`면 기기는 송풍(강)으로 돌고 있고 종료 예정 시각은 `activateTime`이다. ' +
      '`true`인 동안 타이머 UI는 노출하지 않는다.'
  })
  isAutoDrying: boolean;

  @ApiPropertyOptional({
    nullable: true,
    example: 1758101400000,
    description:
      '[LFW-561] 타이머·자동건조 종료 예정 시각 (Unix epoch ms, 타임존 무관). 사용자 타이머와 자동건조가 같은 값을 쓰며 ' +
      '`isAutoDrying`으로 구분한다. 없으면 null. 지난 시각이 올 수 있으므로 남은 시간이 음수면 0으로 표시한다.'
  })
  activateTime: number | null;
```

### 7. `src/modules/airearth/controller/controller.service.ts` — 이력 작업자 표기 (`getXControlLog`)

> 아래 코드는 **미결 #1 권장안 A + 미결 #2 권장안 A + 미결 #3 권장안(유지)** 기준이다. 다른 안을 고르면 표시된 부분만 바뀐다 ("미결 사항" 표 참조).

현재 `:2723-2726`(`isAutoDryEndOrder` 정의), `:2731-2734`(`userIdList`), `:2740-2743`(필터), `:2745-2754`(표시).

변경 후:

```ts
      const user = await this.controllerRepository.findAllUsers();

      let remoconOrder: any = await this.controllerRepository.findRemoconOrders(slaveIdList, start, end);
      const userIdList = _.uniq(remoconOrder.map(e => e.userId));
      const userList = user.filter(e => userIdList.includes(e.id) && !e.deletedAt);
      userList.map(e => {
        if (e.id === 1005) e.name = '타이머';
        if (e.id === 1118) e.name = '스케줄';
      });
      // LFW-561 — 자동건조 행도 제어자 이름을 함께 표시하므로 필터는 다른 행과 같은 규칙이다.
      if (userId) remoconOrder = remoconOrder.filter(e => e.userId === userId);

      remoconOrder.map(e => {
        const isScheduleOrder = e.userId === 1118 ? '수동 ' : '';
        const userName =
          e.userId === 1005
            ? '타이머 '
            : e.userId === 1118
            ? '스케줄'
            : _.find(user, { id: e.userId })?.name ?? '알 수 없음';
        const autoDryType = Number(e.autoDryType ?? 0);
        // LFW-561 — 자동건조가 만든 시작(1)·종료(2) 행은 트리거한 제어자를 괄호로 함께 표시한다.
        e.userId =
          autoDryType === AUTO_DRY_TYPE.START || autoDryType === AUTO_DRY_TYPE.END
            ? `자동건조(${userName.trim()})`
            : userName;
        ...이하 기존 그대로 (storeName, spaceName, ... operationTime)
```

- `isAutoDryEndOrder`(`:2723-2726`)는 이 변경으로 쓰이지 않게 되므로 삭제한다 (미결 #2 안 B를 고르면 남긴다).
- 같은 이유로 LFW-553 주석 3블록(`:2731-2733`, `:2740-2742`, `:2747`)도 함께 지운다. 코드가 사라지면서 설명 대상이 없어지기 때문이다.
- `isScheduleOrder`(mode 앞의 `'수동 '` 접두어)는 손대지 않는다. LFW-553 테스트 "mode 라벨 (현행 유지)"가 이 동작을 고정하고 있다.
- `e.userId === 1118` 하드코딩은 다른 곳에서 환경변수(`SPACE_SCHEDULE_ID`, `user-control.util.ts:29-39`)로 읽는 값과 어긋나지만, 기존 코드라 이번에 건드리지 않고 기록만 한다.

### 8. 연동 가이드 — `docs/controller/auto-dry-web-integration.md`

> ⚠️ **현재 작업 트리에는 이 파일이 없다** (`docs/controller/`에는 `control-log-isactivated-change.md`, `controller-settings-api.md`, `controller-api.md`만 있다). research.md가 말한 "2026-09-02 LEAF-818 가이드"가 `e718ef51`에 있는지 확인이 필요하다 → 미결 #5. 아래 정정 내용은 파일 위치가 정해지면 그대로 반영한다.

반영할 내용:

1. **`timerMinute` 오기 정정**
   ```jsonc
   "timerMinute": 15,           // 설정된 총 분(timerHour*60 + timerMinute). 남은 시간이 아니다 — 자동건조는 15분 고정이라 우연히 15다
   ```
2. **API 목록에 `GET /api/v1/stores/:storeId/spaces` 추가**: `spaces[].hvac[]`에 `isAutoDrying`·`activateTime`(신규)을 추가하고 기존 `autoDryEnabled`도 함께 적는다.
3. **상세 `GET /api/v1/controller/normal/:slaveId`에 `activateTime`(신규) 추가**
4. **신규 필드 사용 규칙**
   - 남은 시간 = `max(0, activateTime - Date.now())`. 음수는 0으로 클램프한다 (만료 처리 주기 사이에 지난 시각이 남을 수 있다).
   - 타이머 UI와 자동건조 UI는 `isAutoDrying`으로 나눈다. `true`면 "자동건조 + 남은 시간"을 표시하고 타이머 UI는 숨긴다. `false`이고 `activateTime != null`이면 사용자 타이머다.
   - `activateTime`만 보고 `> 0`이면 타이머 UI를 그리지 않는다. 자동건조 중인 기기가 타이머로 보이게 된다 (LEAF-827 유령 타이머 재발).
   - `endTime`/`timerEndAt`은 매장 로컬 문자열(오프셋 없음)이라 카운트다운에 쓰지 않는다. 표시 전용이다.
   - (미결 #7 결정에 따라) `power=false`인 기기의 `activateTime` 처리 규칙.
5. **이력**: 웹 제어이력의 작업자가 `자동건조(이름)` 형식으로 바뀐다는 점과 필터 동작 변경(미결 #2 결정)을 적는다.

---

## 스키마 / API 변경사항

DB 스키마 변경 없음 (DDL 없음, 엔티티 변경 없음).

| API | 변경 | 호환성 | 플래그 |
|---|---|---|---|
| `GET /api/v1/controller/normal/:slaveId` | 최상위에 `activateTime: number \| null` 추가 | 필드 추가만 (기존 필드 불변) | 🚩 공개 응답 확장 |
| `GET /api/v1/stores/:storeId/spaces` | `spaces[].hvac[]`에 `isAutoDrying: boolean`, `activateTime: number \| null` 추가 | 필드 추가만 | 🚩 공개 응답 확장 |
| `GET /api/v1/controller/x/controlLog` (+ 엑셀) | `controlLog.data[].userId`(표시명) **값 변경**: 값 1 `'홍길동'` → `'자동건조(홍길동)'`, 값 2 `'자동건조'` → `'자동건조(홍길동)'`. 시스템 계정이면 미결 #1 결정에 따름 | ⚠️ **표시 문자열이 바뀐다.** FE가 `userId === '자동건조'`처럼 문자열로 비교하고 있다면 깨진다 | 🚩🚩 **FE·QA 확인 필요** |
| 위와 같음 | (미결 #2 안 A) `userId` 필터 결과에 값 2 행이 다시 포함되고, `userList` 옵션에도 값 2 행만 남긴 사용자가 다시 나타난다 | 결과 건수가 바뀐다 | 🚩 QA 시나리오 갱신 필요 |
| 내부 타입 `SlaveDeviceWithConfig` | `pointerAutoDryType` 추가 | 내부 인터페이스 (서비스 메서드 시그니처 변경 없음) | - |

공개 메서드 시그니처(`getNormalDetailController`, `getSpaces`, `getXControlLog`) 변경은 없다.

---

## 고려사항 및 트레이드오프

### 채택하지 않은 안

| 안 | 내용 | 채택하지 않은 이유 |
|---|---|---|
| 자동건조 전용 필드로 분리 (research "구현 시 고려사항 3", 미결 #1의 `autoDryEndAt` 등) | 타이머용·자동건조용 종료시각을 별도 필드로 둔다 | **2026-09-17 확정 사항으로 대체됐다.** 코드베이스가 나눈 것은 플래그(`isTimerActivated`)이지 타임스탬프가 아니다. `activateTime`은 두 상태가 의도적으로 공유하는 컬럼이고, 두 상태는 동시에 성립하지 않으므로 `isAutoDrying` 하나로 구분된다 |
| 기존 `endTime`/`timerEndAt`에 오프셋을 붙이거나 형식을 바꾸기 | ISO 8601 + 오프셋 | 기존 소비처(앱 포함) 호환성이 깨진다. 확정 사항이 "그대로 둔다"이다 |
| 도면에 `isTimerActivated` 가드 복사 | `device.isTimerActivated && device.activateTime ? ... : null` | 자동건조 중에는 항상 null이 된다 (research 문제 1) |
| `findAutoDryJudgmentData` 재사용 | ControllerRepository의 판정용 쿼리 | 모듈 간 의존이 새로 생기고 필요 없는 컬럼까지 가져온다 (재사용 검토 참조) |
| `leftJoinAndMapOne`으로 `getMany()`에 포인터 order 매핑 | 쿼리 1개로 해결 | RemoconOrder 전 컬럼을 엔티티로 하이드레이트한다. 지시 사항(LFW-534 패턴)과 기존 관례(`store.repository.ts:208-210` 주석)를 따르는 편이 리뷰와 유지보수에 낫다 |
| config·포인터 두 쿼리를 `Promise.all`로 병렬화 | 왕복 1회 절감 | 기존 LFW-534 코드의 구조까지 바꾸게 된다. PK 조인 1회라 비용이 작다. "있으면 좋은" 항목으로만 남긴다 |
| 이력: LFW-553 되돌리기 + FE 배지 (research "이력" 절) | 제어자를 실사용자로 되돌리고 FE가 `autoDryType`으로 배지를 그린다 | 사용자 결정은 BE 표시 문자열 `자동건조(이름)`이다. 배포 순서 리스크(BE만 먼저 나가면 원래 증상으로 회귀)도 없다 |

### 리스크

- **`activateTime`과 전원 OFF**: research에 따르면 폐점 OFF·휴일 OFF·AI 종료는 `power=false`만 쓰고 `activateTime`을 리셋하지 않는다. 그래서 꺼진 기기에 미래의 `activateTime`이 남을 수 있다. `isAutoDrying`은 `power`를 먼저 확인하므로 안전하지만, `activateTime`은 그대로 노출된다 (기존 `endTime`도 마찬가지) → 미결 #7.
- **오프라인 기기**: 도면 DTO 설명에는 "offline이면 null"이라고 적힌 필드가 많지만, 실제 `buildSpaceItem`은 offline 여부로 값을 지우지 않는다. 신규 필드도 상세 API와 맞춰 offline 여부와 무관하게 계산한다.
- **이력 문자열 변경**: 엑셀을 내려받는 운영 담당자, FE 문자열 비교, QA 기대값이 모두 영향을 받는다.

---

## 미결 사항

| # | 내용 | 선택지와 영향 | 권장 | 결정권 |
|---|---|---|---|---|
| 1 | **실사용자 이름을 구할 수 없을 때의 표기** (시스템 계정 1005/1118/1004, 사용자 행 없음, 이름 빈 값) | **A. 기존 표시명 규칙을 괄호 안에 그대로 쓴다** → `자동건조(타이머)`, `자동건조(스케줄)`, 1004는 DB 이름(예: `자동건조(스케줄계정)`), 사용자 행 없음은 `자동건조(알 수 없음)`, 이름이 빈 문자열이면 `자동건조()`. 영향: 트리거 원인(타이머 만료/스케줄 종료/사용자 OFF)을 구분할 수 있다. 괄호 안이 항상 "실사용자"는 아니다.<br>**B. 시스템 계정·이름 없음이면 괄호 없이 `자동건조`** → LFW-553 현행 표기와 같다. 영향: 단순하고 "실사용자 이름" 원칙에 맞는다. 대신 타이머·스케줄로 시작된 건조와 사용자 OFF로 시작된 건조를 구분할 수 없다. 시스템 계정 목록을 이 함수에 따로 정의해야 한다 (1004·1005·1118, `SYSTEM_CONTROL_USER_IDS` 재사용 여부도 함께 정해야 함).<br>**C. 시스템 계정은 A, 사용자 행 없음·빈 이름은 B** | **A**. 값 1의 상당수가 1005·1118·1004에서 나오므로(접근 방식 참조) 원인 정보가 QA 식별 목적에 맞는다. 일반 행과 같은 이름 규칙이라 코드도 가장 단순하다. 1004의 운영 DB 이름은 확인해야 한다 | 기획·QA (보고자) |
| 2 | **작업자 필터 처리** — LFW-553은 값 2를 필터와 `userList`에서 뺐다 | **A. 예외를 제거한다**: 그 사용자로 필터하면 값 1·2 행(`자동건조(그 이름)`)도 나오고, `userList`도 모든 행으로 만든다. 영향: 표시와 필터가 일치한다 (보이는 이름으로 고르면 그 행이 나온다). `isAutoDryEndOrder` 제거로 코드가 단순해진다. LFW-553 필터 테스트 4건을 반대로 바꿔야 한다.<br>**B. 현행 유지 (값 2만 제외)**: 영향: 같은 `자동건조(홍길동)` 표기인데 값 1은 필터에 걸리고 값 2는 안 걸려 비일관하다.<br>**C. 값 1·2 모두 제외**: 실사용자 필터는 사용자가 직접 한 행(0·4)만 보여준다. 영향: "사용자가 직접 누른 것만" 의미는 지켜진다. 하지만 표시에 이름이 있는데 필터에 안 걸린다. 예외 로직이 넓어진다 | **A** | 기획·QA |
| 3 | **값 3(`SCHEDULE_END_PASS`)·4(`USER_OFF_INTENT`) 표기** | **유지**: 값 3은 스케줄 계정명(`스케줄` 등), 값 4는 실사용자 이름 그대로. 영향 없음.<br>**값 3도 `자동건조(…)`**: 값 3은 "건조 중이라 수행하지 않은 스케줄 종료"라 자동건조 로직이 만든 행이기도 하다. 영향: 표시가 늘어나고 결정문 범위를 넘는다.<br>값 4는 사용자가 실제로 누른 OFF라 바꿀 근거가 약하다 | **둘 다 유지** (결정문이 1·2만 언급) | 기획 |
| 4 | **앱 이력 `getControlHistoryList` 포함 여부** | **제외**: 웹 제어이력만 바꾼다.<br>**포함**: 앱 이력은 현재 값 1을 쿼리에서 숨기고(`controller.repository.ts:686`), 값 2는 `isSafeMode/isScheduled`가 NULL이라 이미 빠지며, select에 `autoDryType`도 없다. 포함하려면 LEAF-825가 일부러 숨긴 행을 다시 노출하는 **쿼리 변경**이 필요하다. 영향: 앱 화면 변경, 앱 QA, LEAF-825 결정 번복 | **제외** (결정문은 "제어자 표시" 변경이지 앱 노출 범위 변경이 아니다) | 기획 |
| 5 | **연동 가이드 파일 부재** — `docs/controller/auto-dry-web-integration.md`가 현재 작업 트리에 없다 | **a.** `e718ef51`에 있으면 그 파일을 정정한다.<br>**b.** 없으면 같은 경로에 새로 작성한다 (정정 대상 오기 자체가 없으므로 "정정"이 아니라 "작성").<br>**c.** 기존 `docs/controller/controller-settings-api.md` §6에 추가한다 | 먼저 a를 확인하고, 없으면 b | 개발 (확인 사항) |
| 6 | **기준 커밋 차이** — research `c6d13977` vs 사용자 지정 `e718ef51` | 리서치가 인용한 줄 번호·코드가 `e718ef51`에서도 같은지 확인해야 한다. 아래 "리서치 대비 현재 소스 차이"에 이미 어긋난 지점이 있다 | 구현 착수 전 Phase 0에서 확인 | 개발 (확인 사항) |
| 7 | **`power=false` 기기의 `activateTime`** | **a. 확정 사항대로 그대로 노출**하고(`0`만 `null`), 가이드에 "전원 OFF면 무시"를 적는다. 영향: 기존 `endTime`과 같은 의미다. FE 규칙이 하나 늘어난다.<br>**b. 서버에서 `power=false`면 `null`**. 영향: FE 실수 여지가 줄지만 확정 사항(`0 → null`만)과 다르고 `endTime`과 의미가 갈린다 | **a** (확정 사항 준수). 다만 안정성 측면에서 b도 타당하므로 확인을 요청한다 | 개발 + FE |

---

## 리서치 대비 현재 소스 차이 (현재 작업 트리 기준)

| research.md 서술 | 현재 소스 | 영향 |
|---|---|---|
| `controller.service.ts:588` `delete controller['activateTime']` | `:589`. `:588`은 `delete controller['pointerAutoDryType']` | 줄 번호만 다르다 |
| `controller.service.ts:2578` `getXControlLog` | `:2700` | 줄 번호만 다르다 |
| `auto-dry.service.ts:152` "유령 타이머" 주석, `:145~156` | `:153`, `:143-157` | 줄 번호만 다르다 |
| `docs/controller/auto-dry-web-integration.md` 존재 (2026-09-02) | **파일 없음** | 미결 #5 |
| LFW-553 "userId 1005/1118 분기보다 앞" | 같음. 다만 테스트(`controller-service.spec.ts:2982-2993`)는 1004(스마트 스케줄)도 승계 userId로 다룬다. 1004는 별도 분기 없이 DB 이름으로 표시된다 | 미결 #1 경계 케이스에 1004 추가 |
| 이름의 출처 (서술 없음) | `findAllUsers()`가 `withDeleted: true` → soft-delete 사용자도 이름이 나온다 | "사용자 삭제" 경계는 hard-delete(행 없음)일 때만 해당 |
| `store.controller.ts:497` | `:497`은 `@Get(':storeId/spaces')`, 메서드는 `:512` | 같다 |
| 나머지 (`controller.service.ts:427`, `:478`, `store.service.ts:1085`/`:1372`, `remoconOrder.entity.ts:85`, `get-spaces.response.dto.ts:33`, `schedulers.service.ts:4066`) | 일치 | - |

---

## 테스트 계획

관례 확인 결과:
- 유닛: `test/**/*.spec.ts` (jest `testMatch`). 경로 alias `@src/`, `@testing/` → `test/helpers/`
- 통합: `test/integration/**/*.integration-spec.ts`, 실제 MySQL(`test/integration/setup.ts`). 실행은 `npm run test:integration`
- 도메인별 위치: 컨트롤러는 `test/modules/airearth/controller/`, 매장은 `test/modules/airearth/store/`. 기능 단위 별도 파일이 관례다 (예: `get-spaces-controller-config.spec.ts`, `find-slave-device-with-config.spec.ts`)

### T1. `test/modules/airearth/controller/controller-service.spec.ts` — 상세 (수정 + 추가)

`describe('getNormalDetailController') > describe('LEAF-818 isAutoDrying / autoDryEnabled')`(`:1702-1830`)의 `setupAutoDryDetailMocks`와 `NOW`를 재사용한다.

- **수정** `:1813` "판별용 원시값 pointerAutoDryType·activateTime은 응답에 담지 않는다" → "pointerAutoDryType은 응답에 담지 않는다"로 바꾸고 `not.toHaveProperty('activateTime')` 단언을 제거한다.
- **추가** `describe('LFW-561 activateTime')`
  - 건조 중(pointer 1, `activateTime = NOW + 10분`) → `isAutoDrying === true`, `activateTime === NOW + 600000`
  - 사용자 타이머(pointer 0, `activateTime = NOW + 60분`) → `isAutoDrying === false`, `activateTime === NOW + 3600000`
  - `activateTime: 0` → `null`
  - `activateTime: null` → `null`
  - 문자열 raw `activateTime: String(NOW + 600000)`, `pointerAutoDryType: '1'` → `activateTime`이 **number** `NOW + 600000`(`typeof === 'number'`)이고 `isAutoDrying === true`
  - 만료 직후(`activateTime = NOW - 1`) → `isAutoDrying === false`, `activateTime === NOW - 1` (과거 값이 그대로 나간다. FE가 클램프)
  - `endTime`은 기존대로 유지 (기존 `:1823` 케이스가 이미 검증)

### T2. `test/modules/airearth/store/find-slave-device-with-config.spec.ts` — 리포지토리 (수정 + 추가)

- **수정** `createQueryBuilder` mock을 엔티티별로 나눈다: `jest.fn((entity) => (entity === ControllerConfig ? configQb : pointerQb))`. `pointerQb`에는 `innerJoin/select/addSelect/where/getRawMany`를 둔다.
- **수정** `:117` "기기가 있으면 그 slaveId들로 한 번만 조회한다" → `ControllerConfig` 호출 1회 + `SlaveDevice` 호출 1회를 각각 단언한다.
- **유지** `:108` 기기가 없으면 `createQueryBuilder`가 한 번도 호출되지 않는다 (두 쿼리 모두).
- **추가** `describe('LFW-561 포인터 order 병합')`
  - 포인터 쿼리가 `innerJoin(RemoconOrder, 'pointerOrder', 'pointerOrder.id = slave.remoconOrderId')`와 `where('slave.id IN (:...slaveIds)', { slaveIds: [101, 102] })`로 호출된다
  - `getRawMany`가 `[{ slaveId: 101, pointerAutoDryType: 1 }]`이면 101은 `1`, 102는 `null`
  - `slaveId: '101'`(문자열)이어도 숫자 키로 매칭된다
  - 기존 `timerPolicy`·`autoDryEnabled` 병합이 그대로다 (회귀)

### T3. 신규 `test/modules/airearth/store/get-spaces-auto-dry.spec.ts` — 도면 서비스

`get-spaces-controller-config.spec.ts`의 TestingModule 구성과 `controller()` 팩토리 형태를 그대로 따른다 (`pointerAutoDryType: null` 기본값 추가). `jest.useFakeTimers().setSystemTime(NOW)`를 쓴다.

- 건조 중: `power: true, pointerAutoDryType: 1, isTimerActivated: false, activateTime: NOW + 600000` → `isAutoDrying === true`, `activateTime === NOW + 600000`, **`timerEndAt === null`, `timerEnabled === false`** (기존 필드는 바뀌지 않았고, 신규 필드가 가드 없이 나간다는 것을 함께 고정)
- 사용자 타이머: `pointerAutoDryType: 0, isTimerActivated: true, activateTime: NOW + 3600000, timerHour: 1, timerMinute: 0` → `isAutoDrying === false`, `activateTime === NOW + 3600000`, `timerEndAt`이 문자열
- `activateTime: 0` → `null` / `activateTime: null` → `null`
- 문자열 raw: `activateTime: String(NOW + 600000)`, `pointerAutoDryType: '1'` → `activateTime`이 number, `isAutoDrying === true`
- 전원 OFF(`power: false`, pointer 1, 미래 activateTime) → `isAutoDrying === false`. `activateTime`은 미결 #7 결정에 따라 단언한다 (안 a: number)
- 포인터 없음(`pointerAutoDryType: null`) → `isAutoDrying === false`
- 만료(`activateTime = NOW - 1`, pointer 1) → `isAutoDrying === false`
- 스위치(deviceType 3)에는 `isAutoDrying`·`activateTime`이 붙지 않는다

### T4. `test/modules/airearth/controller/controller-service.spec.ts` — 이력 (수정 + 추가)

`describe('getXControlLog')`의 LFW-553 블록(`:2945-3123`)과 `order()`·`ALL_USERS`·`setupLog()`를 재사용한다. describe 이름을 `LFW-561 자동건조 행 작업자 '자동건조(이름)' 표시`로 바꾸고, 그 위의 LFW-553 설명 주석도 새 규칙으로 고친다.

- **수정** `:2906` "자동건조 시작(1)의 제어자 이름은 실사용자 그대로다" → `'자동건조(UserA)'`
- **수정** `:2982-2993` 종료(2) it.each → 기대값: 50 → `'자동건조(UserA)'`, 1005 → `'자동건조(타이머)'`, 1118 → `'자동건조(스케줄)'`, 1004 → `'자동건조(스케줄계정)'` *(미결 #1 안 A 기준)*
- **추가** 시작(1)에도 같은 it.each(50/1005/1118/1004)
- **수정** `:2996-3005` it.each에서 값 1을 빼고 값 4만 남긴다 → `'UserA'`
- **추가** 값 3(userId 1118) → `'스케줄'` *(미결 #3 유지 기준)*
- **유지** `:3008-3018` 일반 제어(0) 회귀: `'UserA'`, `'타이머 '`(뒤 공백 유지), `'스케줄'`
- **추가 — 미결 #1 경계 케이스**
  - 사용자 행 없음(userId 999) 값 2 → `'자동건조(알 수 없음)'` *(안 A)*
  - soft-delete 사용자(`{ id: 70, name: '퇴사자', deletedAt: new Date() }`) 값 1 → `'자동건조(퇴사자)'`
  - 이름이 빈 문자열(`{ id: 80, name: '' }`) 값 2 → 결정된 표기 (안 A면 `'자동건조()'`. 이 결과가 어색하다고 판단되면 미결 #1 안 C)
- **수정** 엑셀 `:3021` → `'자동건조(UserA)'`, 값 1 엑셀 케이스 추가
- **유지** mode 라벨 `:3032` → userId 기대값만 `'자동건조(스케줄)'`로, mode `'수동 송풍'`은 그대로
- **수정 — 작업자 필터 (미결 #2 안 A 기준)**
  - `:3050` → 필터 50 결과 `autoDryType` `[2, 1, 4, 0]`
  - `:3058` → "필터 결과의 자동건조 행은 모두 그 사용자 이름을 괄호에 담는다": `userId`가 `['자동건조(UserA)', '자동건조(UserA)', 'UserA', 'UserA']`
  - `:3075` → 1005 필터 결과 `[2, 0]`
- **수정 — 필터 옵션 (미결 #2 안 A 기준)**
  - `:3093` → 값 2만 남긴 사용자도 옵션에 `[50]`
  - `:3112` → `[60, 50]` 순서는 `userList`가 `user` 배열 순서를 따르므로 `ALL_USERS` 순서 기준 `[50, 60]`

### T5. 통합 테스트

- **T5-1 (필수)** `test/integration/store/store-service.integration-spec.ts`에 `describe('getSpaces — LFW-561 자동건조')`를 추가한다. 포인터 조인 SQL은 유닛 mock으로 검증할 수 없기 때문이다.
  - 시드: 컨트롤러 A에 `RemoconOrder(autoDryType: 1)`를 저장한 뒤 `slaveDevice.remoconOrderId`를 그 id로, `power: true`, `activateTime: Date.now() + 10분`으로 갱신. 컨트롤러 B는 `remoconOrderId: 0`, `activateTime: 0`
  - 기대: A `isAutoDrying === true`, `typeof activateTime === 'number'`. B `isAutoDrying === false`, `activateTime === null`
  - `TABLES_TO_CLEAN`에 `'remoconOrder'`를 `'slaveDevice'`보다 앞에 추가한다 (FK 순서)
- **T5-2 (있으면 좋은)** `test/integration/controller/controller-service.integration-spec.ts`의 `getXControlLog`에 별도 describe(독립 시드)를 추가한다: 값 1·2 행 → `'자동건조(로그유저)'`. 기존 `'유저 필터링'`의 3건 기대값을 건드리지 않도록 시드를 분리한다.

---

## 할일 목록

- [ ] **Phase 0: 착수 전 확인** (코드 변경 없음)
  - [ ] `e718ef51` 체크아웃 상태에서 "리서치 대비 현재 소스 차이" 표의 줄 번호·코드를 재확인한다 (미결 #6)
  - [ ] `docs/controller/auto-dry-web-integration.md` 존재 여부를 확인한다 (미결 #5)
  - [ ] 미결 #1·#2·#3·#4·#7 결정을 받아 이 문서 본문(7번, T3·T4)에 반영한다
  - [ ] 운영 DB에서 userId 1004의 `user.name`을 확인한다 (미결 #1 표기 확인)
  - 검증 기준: 미결 표의 모든 행에 결정이 기록되어 있다
- [ ] **Phase 1: 상세 API `activateTime`** (TDD)
  - [ ] Red: T1 케이스 작성 및 수정 → `npx jest test/modules/airearth/controller/controller-service.spec.ts -t "getNormalDetailController"`에서 신규 케이스만 실패하는지 확인
  - [ ] Green: 변경 사항 1(서비스), 2(DTO)
  - 검증 기준: 위 명령 전체 통과, `npx tsc --noEmit -p tsconfig.json` 에러 0
- [ ] **Phase 2: 도면 리포지토리 포인터 병합** (TDD)
  - [ ] Red: T2 수정 및 추가 → `npx jest test/modules/airearth/store/find-slave-device-with-config.spec.ts` 실패 확인
  - [ ] Green: 변경 사항 3(타입), 4(리포지토리)
  - 검증 기준: 해당 spec 통과, typecheck 에러 0
- [ ] **Phase 3: 도면 서비스 `isAutoDrying`·`activateTime`** (TDD)
  - [ ] Red: T3 신규 파일 → 실패 확인
  - [ ] Green: 변경 사항 5(서비스), 6(DTO)
  - 검증 기준: `npx jest test/modules/airearth/store/` 전체 통과 (`get-spaces-controller-config.spec.ts`, `store-service.spec.ts` 회귀 포함), typecheck 에러 0
- [ ] **Phase 4: 이력 표기** (TDD, Phase 0 결정 반영 후)
  - [ ] Red: T4 수정 및 추가 → `npx jest test/modules/airearth/controller/controller-service.spec.ts -t "getXControlLog"` 실패 확인
  - [ ] Green: 변경 사항 7. `isAutoDryEndOrder`와 LFW-553 주석 제거 (미결 #2 안 A일 때)
  - 검증 기준: 해당 describe 전체 통과, 미사용 변수 없음(`npm run lint`), typecheck 에러 0
- [ ] **Phase 5: 통합 테스트**
  - [ ] T5-1 작성 및 통과 (`npm run test:integration` — 로컬 MySQL 필요)
  - [ ] (있으면 좋은) T5-2
  - 검증 기준: T5-1 통과. 기존 store·controller 통합 테스트 회귀 없음
- [ ] **Phase 6: 연동 가이드**
  - [ ] 미결 #5 결정 위치에 변경 사항 8 반영 (`timerMinute` 정정, spaces 추가, 신규 필드 사용 규칙, 이력 표기 변경)
  - 검증 기준: 가이드의 필드명·타입·예시가 두 DTO의 `@ApiProperty`와 일치한다
- [ ] **Phase 7: 전체 검증**
  - [ ] `npm run test` 전체 통과
  - [ ] `npx tsc --noEmit -p tsconfig.json` 에러 0
  - [ ] `npm run lint` 신규 경고 0
  - [ ] Swagger(로컬 실행)에서 두 API에 신규 필드가 nullable·예시와 함께 노출되는지 확인
  - 검증 기준: 위 4개 모두 충족
