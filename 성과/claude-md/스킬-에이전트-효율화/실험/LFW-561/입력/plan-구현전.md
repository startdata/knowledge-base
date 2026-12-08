# 계획: LFW-561 자동건조 제어상태 노출

> 작성일: 2026-09-17
> 티켓: [LFW-561](https://seednteam.atlassian.net/browse/LFW-561)
> 리서치: `research.md`
> 브랜치: `LFW-561` (base `e718ef51`, LFW-560 반영 완료)

## 목표

리프웹에서 **자동건조 진행 중인 컨트롤러를 "송풍"이 아니라 "자동건조 + 남은시간"으로 표시**할 수 있게 조회 응답에 필요한 값을 내려준다.

상세 팝업이 두 API를 모두 사용하므로 양쪽에 동일한 필드를 추가한다.

| API | 지금 | 이후 |
|---|---|---|
| `GET /api/v1/controller/normal/:slaveId` | `isAutoDrying` O, 종료시각은 매장 로컬 문자열(`endTime`)뿐 | `activateTime` 추가 |
| `GET /api/v1/stores/:storeId/spaces` | 자동건조 진행 여부 자체가 없음 | `isAutoDrying` · `activateTime` 추가 |

**이 계획은 조회만 수정한다.** 제어 로직·order 생성·`slaveDevice` UPDATE는 건드리지 않는다.

## 접근 방식

### 1. 종료시각은 `activateTime`(epoch ms)을 그대로 내린다

기존 `endTime`·`timerEndAt`은 매장 타임존으로 포맷된 `YYYY-MM-DD HH:mm:ss` 문자열이라 오프셋 표기가 없다. FE가 `new Date(...)`로 파싱하면 브라우저 로컬 타임존으로 해석되어 해외 매장에서 어긋난다. 원본 `slaveDevice.activateTime`은 절대 epoch ms라 변환이 필요 없다 (FE 담당자가 "타임존 무관하게 남은 시간"을 요청한 이유).

잔여 초를 서버가 계산해 내리지 않는다 — 응답 지연·재조회 주기에 영향을 받고, 카운트다운은 FE가 하는 편이 정확하다.

### 2. 자동건조 전용 필드로 분리하지 않는다

코드베이스가 갈라놓은 것은 **플래그(`isTimerActivated`)이지 타임스탬프가 아니다.** `activateTime`은 사용자 타이머와 자동건조가 공유하는 컬럼이고, 자동건조 전환 시 기존 값을 덮어쓰므로 **두 상태는 양립할 수 없다.** 따라서 `isAutoDrying` 하나로 완전히 갈린다.

| | `isTimerActivated` | `activateTime` | 포인터 `autoDryType` |
|---|---|---|---|
| 사용자 타이머 | `true` | 종료 시각 | 0 |
| 자동건조 진행 중 | `false` | 종료 시각(15분 뒤) | 1 |

### 3. 기존 필드는 건드리지 않는다

`endTime`·`timerEndAt`·`timerMinute`은 그대로 둔다. 다른 화면이 쓰고 있고, 이번 변경은 **순수 추가**여야 회귀 위험이 없다.

## 재사용 검토

| 필요한 동작 | 어느 단계에서 해결? | 결정 |
|---|---|---|
| 자동건조 진행 중 판별 | ① `src/common/utils/auto-dry.util.ts`의 `isAutoDrying()` | **재사용** |
| 포인터 order 조회 후 기기에 병합 | ① `store.repository.ts`의 controllerConfig 병합 패턴(LFW-534) | **패턴 재사용** |
| `0` → `null` 정규화 | ② `Number(x) || null` | 표준 연산 |
| epoch ms → 잔여시간 계산 | — | **불필요** (FE가 계산) |

신규 유틸·헬퍼는 만들지 않는다. 판별식을 새로 짜면 포인터 order·`power`·만료 조건 3가지 함정을 다시 밟는다 (`research.md` 참조).

---

## 변경 사항

### A. `src/modules/airearth/controller/controller.service.ts`

`getNormalDetailController` 내 589행. 판정에 쓰고 버리던 값을 정규화해서 응답에 남긴다.

```diff
       delete controller['pointerAutoDryType'];
-      delete controller['activateTime'];
+      // LFW-561 — 타임존 무관 종료시각. endTime(매장 로컬 문자열)은 카운트다운에 쓸 수 없다.
+      // 0(타이머 없음)은 endTime과 표현을 맞춰 null로 내린다. getRawOne이라 문자열일 수 있어 Number로 정규화한다.
+      controller['activateTime'] = Number(controller['activateTime']) || null;
```

- `pointerAutoDryType` 삭제는 **유지**한다 (내부 판별값, 응답에 나가면 안 된다)
- 쿼리(`getControllerDetailById`)는 이미 `activateTime`을 select하므로 **조회 변경 없음**

### B. `src/modules/airearth/controller/dto/controllerDetail.response.dto.ts`

`endTime`(170행) 아래에 추가한다.

```ts
  @ApiProperty({
    description: [
      '타이머·자동건조 종료 예정 시각 (Unix epoch ms). **타임존 무관한 절대 시각**이라 남은시간 카운트다운에 쓴다.',
      '',
      '**타이머·자동건조가 모두 없으면 `null`이다.**',
      '⚠️ `endTime`과 같은 시각의 다른 표현이다. `endTime`은 매장 로컬 문자열이라 오프셋이 없어 카운트다운에 쓸 수 없다.',
      '⚠️ 사용자 타이머와 자동 건조(15분)를 구분하지 않는다 — 둘은 양립하지 않으므로 `isAutoDrying`으로 갈린다.',
      '- `isAutoDrying=true` → 자동 건조 남은시간. 타이머 UI를 노출하지 않는다',
      '- `isAutoDrying=false` → 사용자 타이머 남은시간',
      '만료 배치 주기(분 단위) 사이에는 지난 값이 남을 수 있으므로 음수는 0으로 처리한다.'
    ].join('\n'),
    default: 1758101400000,
    nullable: true
  })
  activateTime: number | null;
```

### C. `src/modules/airearth/store/interface/store-repository.interface.ts`

`SlaveDeviceWithConfig`(8행)에 포인터 order 값을 추가한다.

```diff
 /**
  * LFW-534 — `findSlaveDeviceBySpaceIds`가 controllerConfig 값을 함께 붙여 반환한다.
  * 컨트롤러(deviceType=2)가 아닌 기기는 설정 행이 없어 두 값이 null이다.
+ * LFW-561 — 자동건조 판별용으로 포인터 order(`slaveDevice.remoconOrderId`)의 autoDryType도 붙인다.
  */
 export type SlaveDeviceWithConfig = SlaveDevice & {
 	timerPolicy: number | null;
 	autoDryEnabled: number | boolean | null;
+	pointerAutoDryType: number | null;
 };
```

### D. `src/modules/airearth/store/store.repository.ts`

`findSlaveDeviceBySpaceIds`에 포인터 order 조회를 추가한다. `getMany()`는 엔티티 컬럼만 매핑하므로 `LEFT JOIN + addSelect`로는 값이 오지 않는다 — controllerConfig와 **같은 패턴**으로 별도 조회 후 병합한다.

```diff
+import { RemoconOrder } from '@src/entities';   // 기존 엔티티 import 블록에 추가
```

```diff
     const configBySlaveId = new Map(configs.map(config => [Number(config.slaveId), config]));
 
+    // LFW-561 — 자동건조는 상태 컬럼이 없어 포인터 order(slaveDevice.remoconOrderId)의 autoDryType으로 판별한다.
+    // ⚠️ 빈 배열은 `IN ()`으로 렌더링되어 MySQL 1064로 쿼리 전체가 실패하므로 절 자체를 붙이지 않는다.
+    const pointerOrderIds = [...new Set(devices.map(device => device.remoconOrderId).filter(Boolean))];
+    const pointerOrders = pointerOrderIds.length
+      ? await this.dataSource
+          .createQueryBuilder(RemoconOrder, 'pointerOrder')
+          .select('pointerOrder.id', 'id')
+          .addSelect('pointerOrder.autoDryType', 'autoDryType')
+          .where('pointerOrder.id IN (:...pointerOrderIds)', { pointerOrderIds })
+          .getRawMany()
+      : [];
+    const autoDryTypeByOrderId = new Map(pointerOrders.map(order => [Number(order.id), order.autoDryType]));
+
     // 컨트롤러가 아닌 기기는 controllerConfig 행이 없어 두 값이 null로 남는다.
     return devices.map(device =>
       Object.assign(device, {
         timerPolicy: configBySlaveId.get(device.id)?.timerPolicy ?? null,
         autoDryEnabled: configBySlaveId.get(device.id)?.autoDryEnabled ?? null,
+        // 포인터가 없거나(제어 이력 없음) 조회되지 않으면 null — isAutoDrying이 일반 제어로 본다(안전한 쪽 실패).
+        pointerAutoDryType: autoDryTypeByOrderId.get(Number(device.remoconOrderId)) ?? null,
       })
     );
```

### E. `src/modules/airearth/store/store.service.ts`

`buildSpaceItem`(1372행)의 hvac 항목에 두 필드를 추가한다.

```diff
+import { isAutoDrying } from '@src/common/utils/auto-dry.util';
```

```diff
           timerMinute,
+          // LFW-561 — 자동건조 남은시간. ⛔ isTimerActivated 가드를 붙이지 말 것.
+          // 자동건조는 '사용자가 건 타이머가 아니다'라는 이유로 false로 생성되므로(auto-dry.service.ts)
+          // 가드를 걸면 건조 중 종료시각이 항상 null이 되어 화면에 남은시간이 뜨지 않는다.
+          activateTime: Number(device.activateTime) || null,
+          isAutoDrying: isAutoDrying(device),
           // LFW-534 — 설정 행이 없으면 0(자유롭게 사용) · false. timerEnabled(타이머 활성 여부)와 다른 값이다.
           timerPolicy: device.timerPolicy === null ? TimerPolicy.FREE : Number(device.timerPolicy),
```

`isAutoDrying()`이 요구하는 `deviceType`·`power`·`activateTime`은 엔티티 컬럼이라 이미 `device`에 실려 있고, `pointerAutoDryType`은 D에서 붙는다.

### F. `src/modules/airearth/store/dto/response/get-spaces.response.dto.ts`

`GetSpacesHvacItemDto`의 `timerMinute` 아래에 추가한다.

```ts
  @ApiPropertyOptional({
    nullable: true,
    example: 1758101400000,
    description:
      '[LFW-561] 타이머·자동건조 종료 예정 시각 (Unix epoch ms). 타임존 무관 절대 시각이라 남은시간 카운트다운에 쓴다. ' +
      '위의 `timerEndAt`은 매장 로컬 문자열이고 **자동건조 중에는 null**이므로 카운트다운에 쓸 수 없다. ' +
      '타이머·자동건조가 모두 없으면 null'
  })
  activateTime: number | null;

  @ApiProperty({
    example: false,
    description:
      '[LFW-561] 자동 건조 진행 중 여부. `true`면 실제 기기는 송풍(강)으로 돌고 있고 남은시간은 `activateTime`이 가리킨다. ' +
      '사용자 타이머와 구분해 표시해야 한다 — `true`인 동안 타이머 UI는 노출하지 않는다. ' +
      '컨트롤러(deviceType=2)가 아니면 항상 false'
  })
  isAutoDrying: boolean;
```

### G. `docs/controller/auto-dry-web-integration.md` (연동 가이드 정정)

1. **오기 수정** — `"timerMinute": 15, // 남은 시간(분)`은 틀렸다. `timerMinute`은 설정된 총 분이며 잔여가 아니다. 자동건조가 15분 고정이라 값이 우연히 일치해 오해를 유발했고, 이번 QA의 배경일 가능성이 높다
2. **API 목록에 `GET /api/v1/stores/:storeId/spaces` 추가** — 리프웹 도면·목록이 쓰는데 가이드에 빠져 있었다
3. **신규 필드 사용 규칙 추가**
   - 남은시간 카운트다운은 `activateTime`으로 한다 (`endTime`·`timerEndAt`은 표시용 문자열)
   - 타이머 UI 노출 여부는 `isAutoDrying`으로 분기한다
   - 만료 배치 주기(분 단위) 사이에 지난 값이 남을 수 있으므로 **음수는 0으로 클램프**한다

---

## API 변경사항

**순수 추가이며 기존 필드·동작 변화는 없다.** (공개 API 시그니처 변경 없음 — 응답 필드 추가만)

```jsonc
// GET /api/v1/controller/normal/:slaveId
{
  "result": {
    "endTime": "2026-09-17 18:30:00",   // 유지
    "isAutoDrying": true,               // 유지
+   "activateTime": 1758101400000       // 신규
  }
}

// GET /api/v1/stores/:storeId/spaces — spaces[].devices.hvac[]
{
  "timerEnabled": false,                // 유지 (자동건조는 false)
  "timerEndAt": null,                   // 유지 (자동건조 중엔 null)
  "timerMinute": null,                  // 유지
+ "activateTime": 1758101400000,        // 신규
+ "isAutoDrying": true                  // 신규
}
```

## 고려사항 및 트레이드오프

| 검토안 | 채택 | 이유 |
|---|---|---|
| 서버가 잔여 초(`remainingSeconds`)를 계산해 내린다 | ✗ | 응답 시점 스냅샷이라 지연·재조회 주기에 흔들린다. 종료 시각을 주고 FE가 카운트다운하는 편이 정확하다 |
| 자동건조 전용 필드(`autoDryEndAt`)로 분리 | ✗ | `activateTime`은 타이머·건조가 공유하는 컬럼이고 둘은 양립 불가다. 분리하면 타이머 카운트다운 요구가 왔을 때 필드가 하나 더 생긴다 |
| 기존 `endTime`·`timerEndAt`을 epoch ms로 변경 | ✗ | 파괴적 변경. 다른 화면이 쓰고 있다 |
| 도면 목록에서 `timerEndAt` 가드를 재사용 | ✗ | 자동건조는 `isTimerActivated=false`라 값이 항상 null이 된다. **이번 작업의 핵심 함정** |
| 과거 `activateTime`을 서버가 null로 방어 | ✗ | 만료 배치가 분 단위로 돌고 누적 조건으로 자가치유한다. 노출 창이 최대 1분 안팎이라 FE 클램프로 충분하다 |
| 도면 목록 조회를 join 한 번으로 | ✗ | `getMany()`가 엔티티 컬럼만 매핑해 값이 오지 않는다. LFW-534가 같은 이유로 별도 조회 병합을 택했다 |

## 이력 제어자 표기 (LFW-561 요구사항 2)

사용자 결정(2026-09-17): **자동건조가 만든 행에 실사용자를 괄호로 병기한다.**

```
수동제어 종료 : 홍길동
자동건조 시작 : 자동건조(홍길동)
자동건조 종료 : 자동건조(홍길동)
```

### 변경 — `getXControlLog` (`controller.service.ts`)

| autoDryType | 이전 | 이후 |
|---|---|---|
| 1 건조 시작 | `홍길동` | **`자동건조(홍길동)`** |
| 2 건조 종료 | `자동건조` | **`자동건조(홍길동)`** |
| 4 사용자 OFF 의도 | `홍길동` | 유지 |
| 3 스케줄 종료 패스 | `스케줄` | 유지 |
| 0 일반 제어 | `홍길동`/`타이머 `/`스케줄` | 유지 |

- `isAutoDryEndOrder`(값 2) → `isAutoDryControlOrder`(값 1·2)로 교체
- 제어자 이름 계산을 `operatorName`으로 모아 병기·단독 두 경로가 같은 규칙을 쓰게 함
- **LFW-553이 넣은 작업자 필터·필터 옵션의 값 2 제외를 제거** — 병기 방식에서는 제어자 칸에
  실사용자가 남으므로 뺄 이유가 없고, 빼면 그 사용자의 자동건조 이력을 조회할 수 없다
- 시스템 계정 승계 시 `자동건조(타이머)`·`자동건조(스케줄)`. 병기용 이름에서만 `'타이머 '`의
  후행 공백을 뺀다(괄호 안 `자동건조(타이머 )` 방지). 일반 제어의 `'타이머 '` 표시는 그대로다

### 응답

`controlLog.data[].userId`에 표시명 문자열로 나간다(기존 구조). `autoDryType`도 그대로 내려가
FE가 배지로도 쓸 수 있다. 엑셀(`/x/control/excel`)은 같은 함수 결과라 동일하다.

## 참고 — LFW-560 이후 주의점

`e718ef51`에서 `controlDevice`가 신설되며 **자동건조 조합 로직이 `updateNormalControl`과 두 벌**이 됐다 (Step 3.5 · Step 5). 이번 작업은 조회만 수정하므로 영향이 없으나, 향후 자동건조 쓰기 경로를 고칠 때 한쪽만 고치면 앱·웹이 조용히 갈라진다. 두 메서드에 동기화 의무 주석이 달려 있다.

## 할일 목록

- [ ] **Phase 1: 상세 조회 API**
  - [ ] `controller.service.ts:589` — `delete` 제거 + `Number(...) || null` 정규화
  - [ ] `controllerDetail.response.dto.ts` — `activateTime` 필드 + Swagger 문서 추가
  - [ ] 유닛 테스트: 타이머 있음 / 자동건조 중 / 타이머 없음(`null`) / 문자열 입력 정규화
- [ ] **Phase 2: 도면 목록 API**
  - [ ] `store-repository.interface.ts` — `SlaveDeviceWithConfig`에 `pointerAutoDryType` 추가
  - [ ] `store.repository.ts` — 포인터 order 조회·병합 (빈 배열 가드 포함)
  - [ ] `store.service.ts` — hvac 항목에 `activateTime`·`isAutoDrying` 추가 (가드 없이)
  - [ ] `get-spaces.response.dto.ts` — 두 필드 + Swagger 문서 추가
  - [ ] 유닛 테스트: 자동건조 중 / 사용자 타이머 / 포인터 없음 / 컨트롤러 아닌 기기 / 포인터 order 미조회
- [ ] **Phase 3: 이력 제어자 병기**
  - [ ] `getXControlLog` — 판별 헬퍼 교체 · 제어자 병기 · 필터/옵션 제외 제거
  - [ ] LFW-553 테스트를 새 규칙으로 전환
- [ ] **Phase 4: 문서**
  - [ ] `auto-dry-web-integration.md` — `timerMinute` 오기 정정 · `spaces` API 추가 · 신규 필드 사용 규칙 · 제어자 표시 절 추가
- [ ] **Phase 5: 검증**
  - [ ] `npx tsc -p tsconfig.build.json --noEmit` (⚠️ `tsconfig.json`이 아니라 build 설정)
  - [ ] `npm run test` 전체 통과
  - [ ] `npm run lint`
