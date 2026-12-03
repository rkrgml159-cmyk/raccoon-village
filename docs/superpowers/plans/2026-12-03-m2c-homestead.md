# M2c 살림 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 너구리 1마리와 빈 터에서 시작해 건물 6종을 놓고, 마음으로 주민을 초대하고, 스킨 8종으로 꾸미고, 껐다 켜도 마을이 남으며, 돌아오면 주민이 모아 둔 것을 들고 나오게 한다.

**Architecture:** 살림 상태(`Homestead`: 자원·건물·스킨·초대 수)를 `VillageState.home` 에 넣고, 기존 순수 함수 `stepVillage` 가 `SimEnv.rules` 가 있을 때만 살림 규칙(나무 흔들기·우물·숨숨집 잠·마음)을 돌린다. `rules` 가 없으면 M2b 와 한 글자도 다르지 않게 돈다(구경 마을). 저장은 순수 스냅샷 함수(`save/Snapshot.ts`) + 저장소를 만지는 얇은 앱 모듈(`app/store.ts`·`app/session.ts`)로 나눈다. 꾸미기 화면은 순수 상태 기계(`homestead/DecorMenu.ts`)가 결정하고 Phaser 레이어는 그리기와 탭 전달만 한다.

**Tech Stack:** Phaser 4.2.1 · TypeScript strict · Vite 8 · Vitest 5 · Playwright 1.63 · tsx · localStorage

**Spec:** `docs/superpowers/specs/2026-12-03-m2c-homestead-design.md` (사용자 승인 2026-12-03). 아래 "스펙 n절"은 이 문서를 가리킨다.

## Global Constraints

- `src/domain/**` 은 phaser·DOM·`localStorage`·`Date.now()` 를 쓰지 않는다(시각은 인자로 받는다). 커버리지 90%+ (lines/branches/functions). TDD.
- 코드에 한국어 문자열 금지. 화면 글자는 숫자뿐이고, 숫자는 **꾸미기 모드 안에서만** 보인다(`?debug=1` 제외). 숫자 팝업·남은 시간·카운트다운 금지.
- 갑작스러운 등장 없음: 새 건물·새 주민·메뉴 줄은 200 ms 이상 페이드(코드는 250 ms).
- 누르는 것은 전부 화면 기준 44 px 이상.
- **구경 마을과 월페이퍼의 기존 동작은 그대로다.** `SimEnv.rules` 가 없으면 `stepVillage` 는 `rng` 를 한 번도 더 뽑지 않고 `home` 을 읽지 않는다. 기존 단위·e2e 시험과 스크린샷 기준(`tests/capture/baseline`)을 고치지 않는다.
- 시간: 재고 회복은 시뮬 시간(`dtMs × speed`), 걷기·행동·듀엣·`carry` 는 실제 `dtMs`. `savedAt`·`pettedAt` 은 실제 시각(`Date.now()`, `?at` 과 무관)이며 앱 층이 넣어 준다.
- 저장소 접근은 `src/app/store.ts` 한 곳. 키 `rv.village`, 실패한 원문은 `rv.village.bad`. 쓰기 실패는 콘솔 경고 1번 후 저장 없이 계속 돈다.
- 한 번 배포한 저장 형식은 계속 읽는다: `tests/unit/save/fixtures/v1.json` 은 만든 뒤로 지우거나 고치지 않는다.
- 값은 전부 `data/economy.json`. 스펙 4.2 는 시작값이고 **구속력은 스펙 4.3 의 목표**다. 값으로 못 맞춰 규칙을 더 넣어야 하면 멈추고 사용자에게 먼저 알린다.
- 자리 15칸(줄 3 × 5), `x = lo + (i + 0.5) / 5 × (hi − lo)`, 보이는 범위는 가로 `[0.05, 0.95]`·세로 `[0.25, 0.75]`.
- 전력은 클라우드 세션에서만 잰다(로컬 수치는 기록하지 않는다).
- 커밋: `git -c user.name=Claude -c user.email=noreply@anthropic.com commit`, 트레일러 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. 커밋마다 `npm run lint && npm test` 녹색. main 병합은 사용자에게 묻는다.

## 스펙에서 정해 넘긴 것 (13절) — 이 계획의 결정

| 항목 | 결정 | 이유 |
|---|---|---|
| 스킨 데이터 꼴 | `data/sprites/skins/<id>.json` 한 파일에 리그 6종의 오프셋(`rigs`)과 자기 색(`colors`) | 리그마다 오프셋이 달라 `PartDef` 로는 안 됨. 종족 팔레트와 무관한 색 |
| 스킨 합성 | `composeFrame` 에 스킨 층을 넘겨 한 번 합성, `SpriteBank` 가 `종족\|변형\|스킨조합` 키로 캐시 | 매 프레임 합성 없음. 스프라이트 수가 늘지 않아 전력 영향 없음 |
| 건물 그림 | 기존 타일 꼴(`TileDef`) + 계절 팔레트(숲과 같은 역할 문자) + 고정 색(`fixed`) | `paintTile` 재사용, 잎 색이 계절을 따름 |
| 창고 위치 | 보이는 범위의 20% 지점, 가운데 줄과 앞 줄 사이(y 0.77). 칸이 아님 | 칸 0·1 사이라 건물과 겹치지 않음 |
| 꾸미기 버튼 | 오른쪽 아래, `cameras.main.worldView` 기준 + `1/zoom` (디버그 글자와 같은 방식) | 세로 화면 줌 2 에서도 화면 고정 |
| 새 건물의 재고 | 0 에서 시작 | 가득 채워 시작하면 치우기(전액 환불)·다시 짓기로 무한히 얻는다 |
| 같은 짝 마음 제한 기록 | 저장하지 않음(접속마다 새로) | 스냅샷 꼴(스펙 8.1)을 그대로 둠. 경제 시뮬 시험도 이 조건으로 잰다 |
| 주소에 `n`·`seed` 가 붙은 `/w/` | 저장이 있어도 구경 마을 | 전력 측정 주소(`/w/?n=30&seed=1`)가 그대로여야 함 |

**스펙과 다르게 가는 한 곳**: 스펙 5.1 의 "건물 그림 너비는 세로 화면의 한 칸 간격을 넘지 않는다"는 지킬 수 없다. 세로 화면(390 px)의 한 칸은 39 px 인데 너구리 한 마리가 이미 42~62 px 이다. 건물은 주민보다 커야 하므로 **세로 화면에서는 옆 칸 건물이 겹쳐 보이는 것을 받아들인다**(같은 줄은 x 순서, 다른 줄은 줄 순서로 겹침). Task 16 의 모바일 스크린샷으로 사람이 확인한다.

## Review Focus

1. **저장소를 못 쓰는 브라우저**(사생활 보호 모드, 용량 초과, `localStorage` 없음): 게임은 뜨고 저장만 안 된다. 예외가 화면을 멈추지 않는다. (Task 11: `store` 시험)
2. **시계가 뒤로 갔거나 `savedAt` 이 미래·NaN**: 방치 보상 0, 자원이 음수가 되지 않는다. (Task 8: `elapsedSince` 시험)
3. **화면을 돌리거나 창 크기를 바꾼 뒤**: 걸어가던 주민의 목표가 새 칸 자리로 바뀌고, 불러온 주민은 새 범위 안에 선다. (Task 4: `slotX` 가 바뀌는 시험, Task 7: `u` 시험)
4. **쓰는 중인 건물이 사라짐**: 주민이 향하던 나무를 치우거나 옮기면 그 주민은 `idle` 로 풀리고 자원은 생기지 않는다. 주민이 자고 있는 숨숨집을 치우면 주민이 다시 보인다. (Task 4·5 시험)
5. **연타와 두 탭**: 같은 것을 빠르게 두 번 눌러도 값이 두 번 빠지거나 음수가 되지 않는다. 두 탭이 동시에 보이면 한쪽만 저장한다. (Task 10: `applyAction` 시험, Task 11: `ownerStep` 시험, Task 16: e2e)

## 파일 구조

```
data/economy.json                          값 전부(시작 자원·건물 값·재고·스킨 값·초대·방치)
data/artifacts.json                        건물 종류: 최대 개수·단계·그림 id
data/behavior/traits.json                  glutton.gather 1.5, curious.peek 1.5 추가
data/sprites/artifacts/*.json              건물·창고 그림(타일 꼴 + fixed)
data/sprites/skins/*.json                  스킨 8종
data/sprites/ui/*.json                     버튼·자원·메뉴 아이콘·숫자 글리프
data/sprites/parts/cane.json               "slot": "hand" 추가
src/domain/economy/Inventory.ts            Inventory, gain, spend
src/domain/economy/Rules.ts                EconomyRules, ArtifactKind, validateRules, costOf, inviteCost
src/domain/economy/Offline.ts              elapsedSince, offlineReward, applyOffline
src/domain/homestead/Slots.ts              SlotRef, slotX
src/domain/homestead/Homestead.ts          Homestead, build/move/upgrade/remove, capacity, regenStock
src/domain/homestead/DecorMenu.ts          DecorState, menuItems, decorReduce, applyAction
src/domain/homestead/ArtifactSprite.ts     ArtifactSprite, composeArtifact, validateArtifactSprite
src/domain/skins/Skins.ts                  SkinDef, validateSkin, unlock, wear, skinKey, skinLayers
src/domain/sprites/Icon.ts                 IconDef, composeIcon
src/domain/sprites/{types,Compose,SpriteRegistry,catalog}.ts  스킨 층, PartDef.slot, 새 카탈로그
src/domain/resident/{Resident,UtilityAI}.ts  errand·gather·peek·carry
src/domain/mind/{Needs,Weights}.ts         음수·NaN 방어, gather·peek 가중치
src/domain/social/{Matchmaker,Duets}.ts    새 상태는 만남 대상 아님, 벤치 배수
src/domain/village/Simulation.ts           home, rules, 새 이벤트, pet, startCarry
src/domain/village/Joining.ts              createHomeVillage, nextSpecies, invite
src/domain/village/Demo.ts                 demoVillage (?demo=full)
src/domain/save/Snapshot.ts                toSnapshot, fromSnapshot, parseSnapshot, migrate
src/domain/save/Ownership.ts               ownerStep (탭 주인 규칙)
src/app/query.ts                           demo, spectate, villageKind
src/app/store.ts                           localStorage 를 만지는 유일한 곳
src/app/session.ts                         저장 시점·불러오기·탭 주인 연결
src/app/{boot,main,wallpaper,global.d}.ts  Session 연결, __rv 확장
src/render/homestead/HomesteadLayer.ts     건물·창고·불빛·💤 그리기
src/render/ui/DecorLayer.ts                버튼·빈 칸 표시·자원 숫자·메뉴 줄
src/render/scenes/villageSetup.ts          모드별 마을 만들기(저장·새 마을·데모·구경)
src/render/scenes/VillageScene.ts          연결만(새 로직은 위 파일들에)
src/render/sprites/SpriteBank.ts           스킨 조합 캐시
scripts/capture-sheet.ts                   --skins --artifacts --demo --decor
tests/unit/{economy,homestead,skins,save}/*.test.ts, tests/unit/{village,resident,app,sprites}/*.test.ts
tests/e2e/homestead.spec.ts
```

작업 순서와 권장 모델: 1~3·7·10·11(규칙이 표로 정해진 도메인) = 중간 모델, 4·5·6·8·14·15(시뮬레이션·장면 연결) = 가장 좋은 모델, 9(값 맞추기) = 가장 좋은 모델, 12·13(그림 데이터) = 중간 모델 + 스크린샷을 직접 읽고 고치기. 작업마다 새 검토자, 마지막에 브랜치 전체 검토.

---

### Task 1: 인벤토리와 경제 규칙 데이터

**Files:**
- Create: `src/domain/economy/Inventory.ts`, `src/domain/economy/Rules.ts`, `data/economy.json`, `data/artifacts.json`
- Modify: `src/domain/sprites/catalog.ts` (`ECONOMY`, `ARTIFACT_DEFS` export)
- Test: `tests/unit/economy/Inventory.test.ts`, `tests/unit/economy/Rules.test.ts`

**Interfaces:**
```ts
// Inventory.ts
export interface Inventory { acorn: number; glint: number; heart: number }   // 0 이상의 정수
export type Resource = keyof Inventory
export function gain(inv: Inventory, r: Resource, n: number): Inventory        // n 이 양의 정수가 아니면 그대로
export function spend(inv: Inventory, r: Resource, n: number): Inventory | null // 모자라거나 n 이 음수·NaN 이면 null
// Rules.ts
export type ArtifactKind = 'den' | 'tree' | 'well' | 'bench' | 'lantern' | 'tunnel'
export const ARTIFACT_KINDS: readonly ArtifactKind[]   // 위 순서
export interface ArtifactRule {
  max: number; stages: number; sprites: string[]; glow?: string
  cost: number[]; upgrade?: number[]
  stock?: { gives: 'acorn' | 'glint'; everyMs: number; max: number }
}
export interface EconomyRules {
  start: Inventory
  artifacts: Record<ArtifactKind, ArtifactRule>
  skins: Record<string, number>                 // id → 반짝이. 키 순서 = 메뉴 순서
  invite: { base: number; perJoin: number }
  capacityMax: number
  forageAcornChance: number
  weights: { gather: number; peek: number }
  relief: { gather: Partial<Needs>; peek: Partial<Needs> }
  actMs: [number, number]; errandMs: number
  heart: { pairEveryMs: number; petEveryMs: number }
  benchSit: number
  offline: { capMs: number; minMs: number; rerollNeedsMs: number; acornPerTreeHour: number; acornPerResidentHour: number; glintPerWellHour: number; glintPerResidentHour: number; heartPerResidentHour: number }
  stashLevels: [number, number]
  carry: { max: number; ms: number }
}
export function validateRules(economy: unknown, artifacts: unknown): EconomyRules   // 실패 시 `economy: …` 로 throw
export function costOf(rules: EconomyRules, kind: ArtifactKind, built: number): number   // cost[min(built, 길이-1)]
export function inviteCost(rules: EconomyRules, joins: number): number                  // base + perJoin × joins
```

`data/economy.json` 시작값(스펙 4.2·5.4·8.2 그대로. `offline` 의 다섯 속도만 이 계획이 정한 출발점):
```json
{
  "start": { "acorn": 8, "glint": 0, "heart": 0 },
  "artifacts": {
    "den": { "cost": [5], "upgrade": [15, 30] },
    "tree": { "cost": [3, 8, 15], "stock": { "gives": "acorn", "everyMs": 600000, "max": 3 } },
    "well": { "cost": [12], "stock": { "gives": "glint", "everyMs": 1800000, "max": 2 } },
    "bench": { "cost": [8, 12] },
    "lantern": { "cost": [15, 20] },
    "tunnel": { "cost": [60] }
  },
  "skins": { "flower": 3, "ribbon": 3, "scarf": 4, "sunglasses": 4, "hardhat": 5, "candy": 5, "handlamp": 6, "backpack": 8 },
  "invite": { "base": 2, "perJoin": 1 },
  "capacityMax": 12,
  "forageAcornChance": 0.2,
  "weights": { "gather": 0.08, "peek": 0.05 },
  "relief": { "gather": { "hunger": 0.3 }, "peek": { "bored": 0.2 } },
  "actMs": [6000, 10000],
  "errandMs": 20000,
  "heart": { "pairEveryMs": 3600000, "petEveryMs": 180000 },
  "benchSit": 1.5,
  "offline": { "capMs": 28800000, "minMs": 60000, "rerollNeedsMs": 1800000, "acornPerTreeHour": 4, "acornPerResidentHour": 3, "glintPerWellHour": 1.5, "glintPerResidentHour": 1, "heartPerResidentHour": 0.5 },
  "stashLevels": [10, 30],
  "carry": { "max": 5, "ms": 12000 }
}
```
`data/artifacts.json`: `den {max 4, stages 3, sprites ["den-1","den-2","den-3"]}`, `tree {3, 1, ["tree"]}`, `well {1, 1, ["well"]}`, `bench {2, 1, ["bench"]}`, `lantern {2, 1, ["lantern"], glow "lantern-glow"}`, `tunnel {1, 1, ["tunnel"]}`.

- [ ] **Step 1: 실패하는 시험** — `gain({acorn:8,glint:0,heart:0},'acorn',1).acorn === 9`; `gain(inv,'acorn',-1 | NaN | 0.5)` 는 `toEqual(inv)`; `spend(inv8,'acorn',5)!.acorn === 3`; `spend(inv8,'acorn',9) === null`; `spend(inv8,'acorn',NaN) === null`; `costOf(ECONOMY,'tree',0|1|2|3)` = `3, 8, 15, 15`; `costOf(ECONOMY,'den',3) === 5`; `inviteCost(ECONOMY,0) === 2`, `inviteCost(ECONOMY,10) === 12`; `ECONOMY.start` = `{acorn:8,glint:0,heart:0}`; `ECONOMY.artifacts.den.max === 4`; `validateRules` 는 음수 값·빠진 종류·`max < 1`·`everyMs <= 0`·`sprites.length !== stages` 에서 `/^economy:/` 로 throw.
- [ ] **Step 2: 실패 확인** — `npx vitest run tests/unit/economy` → 모듈 없음으로 FAIL.
- [ ] **Step 3: 구현** — 위 시그니처. `validateRules` 는 두 JSON 을 종류별로 합친다.
- [ ] **Step 4: 통과 확인** — `npx vitest run tests/unit/economy` PASS, `npm run lint`.
- [ ] **Step 5: 커밋** — `feat(economy): 인벤토리와 경제 규칙 데이터`

### Task 2: 자리와 살림 규칙

**Files:**
- Create: `src/domain/homestead/Slots.ts`, `src/domain/homestead/Homestead.ts`
- Test: `tests/unit/homestead/Slots.test.ts`, `tests/unit/homestead/Homestead.test.ts`

**Interfaces:**
- Consumes: Task 1 의 `Inventory`, `spend`, `gain`, `EconomyRules`, `ArtifactKind`, `costOf`
```ts
// Slots.ts
export const SLOT_COLS = 5
export interface SlotRef { lane: 0 | 1 | 2; i: number }
export function slotX(i: number, visible: readonly [number, number]): number
export function sameSlot(a: SlotRef, b: SlotRef): boolean
export function validSlot(s: { lane: number; i: number }): s is SlotRef
export function slotKey(s: SlotRef): string            // `${lane}:${i}`
// Homestead.ts
export interface Artifact extends SlotRef { kind: ArtifactKind; stage?: number; stock?: number; spent: number }
export type SkinSlot = 'head' | 'hand' | 'neck' | 'back'
export type SkinSet = Partial<Record<SkinSlot, string>>
export interface Homestead {
  seed: number; joins: number
  inventory: Inventory
  artifacts: Artifact[]
  unlockedSkins: string[]
  skins: Record<string, SkinSet>      // 주민 id →
  pettedAt: Record<string, number>    // 주민 id → 실제 시각(ms)
  heartAt: Record<string, number>     // pairKey → 시뮬 ms. 저장하지 않는다
}
export type Refusal = 'occupied' | 'max' | 'short' | 'capacity' | 'bigBeds' | 'invalid'
export interface Census { residents: number; big: number }   // big = 리그 quad-l·quad-deer 주민 수
export function emptyHome(seed: number, start: Inventory): Homestead
export function artifactAt(home: Homestead, at: SlotRef): Artifact | undefined
export function beds(home: Homestead): number                 // 숨숨집 단계의 합
export function bigBeds(home: Homestead): number              // 2단계 이상 숨숨집 단계의 합
export function capacity(home: Homestead, rules: EconomyRules): number   // min(capacityMax, 1 + beds)
export function build(home: Homestead, kind: ArtifactKind, at: SlotRef, rules: EconomyRules): Homestead | Refusal
export function move(home: Homestead, from: SlotRef, to: SlotRef): Homestead | Refusal
export function upgrade(home: Homestead, at: SlotRef, rules: EconomyRules): Homestead | Refusal
export function remove(home: Homestead, at: SlotRef, rules: EconomyRules, census: Census): Homestead | Refusal
export function regenStock(home: Homestead, simDtMs: number, rules: EconomyRules): Homestead
```
`stock` 은 소수를 가진다(쓸 수 있는 개수 = `Math.floor(stock)`). 모든 함수는 입력을 바꾸지 않는다. 거부면 문자열을 돌려준다.

- [ ] **Step 1: 실패하는 시험**
  - `slotX(0,[0.05,0.95])` ≈ `0.14`, `slotX(2,[0.05,0.95])` ≈ `0.5`, `slotX(4,[0.25,0.75])` ≈ `0.7`
  - `build(emptyHome(1,start),'den',{lane:1,i:2},R)` → `inventory.acorn === 3`, `artifacts[0]` = `{kind:'den',lane:1,i:2,stage:1,spent:5}`
  - 나무를 지으면 `stock === 0`, `spent === 3`; 두 번째 나무 `spent === 8`
  - 같은 칸 → `'occupied'`; 나무 4번째 → `'max'`; 도토리 2개로 나무 → `'short'`; `{lane:3,i:0}`·`{lane:0,i:5}`·`i:1.5` → `'invalid'`
  - `move` 뒤 `stage`·`stock`·`spent` 그대로, 인벤토리 그대로; 찬 칸으로 → `'occupied'`; 빈 칸에서 → `'invalid'`
  - `upgrade`: 1단계 숨숨집 → `stage 2`, `spent 20`, 도토리 −15; 다시 → `stage 3`, `spent 50`, −30; 3단계 → `'max'`; 나무 → `'invalid'`; 모자라면 `'short'`
  - `remove`: 인벤토리에 `spent` 만큼 돌아온다(3단계 숨숨집 → +50). 숨숨집을 치워 `capacity < census.residents` 가 되면 `'capacity'`, `bigBeds < census.big` 이 되면 `'bigBeds'`
  - `capacity`: 숨숨집 없음 → 1; 3·3·3·3단계 → 12(상한); 1·2단계 → 4
  - `regenStock`: 나무 재고 0 + `600_000` → 1; + `6_000_000` → 3(최대); `−1`·`NaN` → `toBe(home)`; 우물 `1_800_000` → 1, 최대 2
- [ ] **Step 2: 실패 확인** — `npx vitest run tests/unit/homestead` FAIL.
- [ ] **Step 3: 구현** — 위 시그니처.
- [ ] **Step 4: 통과 확인** — PASS, lint.
- [ ] **Step 5: 커밋** — `feat(homestead): 자리 15칸과 짓기·옮기기·올리기·치우기`

### Task 3: 스킨 규칙

**Files:**
- Create: `src/domain/skins/Skins.ts`
- Test: `tests/unit/skins/Skins.test.ts`

**Interfaces:**
- Consumes: `Homestead`, `SkinSlot`, `SkinSet`, `Refusal`, `EconomyRules`, `spend`
```ts
export interface SkinDef {
  id: string; slot: SkinSlot; anchor: string; layer: 'above' | 'below'
  rows: string[]; colors: Record<string, string>          // 역할 문자 → #rrggbb ('.' 은 투명)
  rigs: Record<string, { offset: [number, number]; rows?: string[] }>   // 리그 6종 전부
  species?: Record<string, [number, number]>               // 종족별 추가 오프셋(뿔·머리카락 보정)
  hide?: SpriteState[]
}
export interface SkinLayer { anchor: string; layer: 'above' | 'below'; offset: [number, number]; rows: string[]; colors: Record<string, string>; slot: SkinSlot; hide: readonly SpriteState[] }
export function validateSkin(def: unknown, rigs: Record<string, RigDef>): SkinDef   // 실패 시 `skin <id>: …`
export function unlock(home: Homestead, id: string, rules: EconomyRules): Homestead | Refusal
export function wear(home: Homestead, residentId: string, id: string, defs: Record<string, SkinDef>): Homestead | Refusal
export function skinKey(set: SkinSet | undefined): string           // '' 또는 id 를 정렬해 ',' 로 이은 것
export function skinLayers(set: SkinSet | undefined, defs: Record<string, SkinDef>, rig: string, species: string): SkinLayer[]
```

- [ ] **Step 1: 실패하는 시험**
  - `unlock`: 반짝이 3 으로 `flower` → 반짝이 0, `unlockedSkins` = `['flower']`; 반짝이 2 → `'short'`; 이미 해금 → `toBe(home)`(값을 다시 받지 않음); 모르는 id → `'invalid'`
  - `wear`: 해금 안 된 것 → `'invalid'`; `flower` 다음 `sunglasses`(둘 다 머리) → `skins[id].head === 'sunglasses'`; 같은 것을 다시 → `head` 가 없어짐; `candy`(손)는 머리와 같이 유지
  - `skinKey({head:'flower',hand:'candy'}) === 'candy,flower'`, `skinKey(undefined) === ''`, `skinKey({}) === ''`
  - `validateSkin`: 리그 하나가 빠짐 / 어떤 프레임에 `anchor` 가 없음 / 색이 `#rrggbb` 가 아님 / `rows` 폭이 들쭉날쭉 / `rows` 에 `colors` 에 없는 문자 → throw
  - `skinLayers`: `species` 보정이 `rigs[rig].offset` 에 더해진다; 리그의 `rows` 가 있으면 그것을 쓴다
- [ ] **Step 2: 실패 확인** — FAIL.
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인** — PASS, lint.
- [ ] **Step 5: 커밋** — `feat(skins): 해금·착용 규칙과 스킨 데이터 검증`

### Task 4: 시뮬레이션 — 살림 상태, 나무 흔들기와 우물

**Files:**
- Modify: `src/domain/resident/Resident.ts`, `src/domain/resident/UtilityAI.ts`, `src/domain/mind/Weights.ts`, `src/domain/mind/Needs.ts`, `src/domain/social/Matchmaker.ts`, `src/domain/village/Simulation.ts`, `src/domain/sprites/types.ts`(`Weights` 에 `gather?`·`peek?`), `data/behavior/traits.json`
- Test: `tests/unit/village/Homesteading.test.ts`(새 파일), `tests/unit/resident/UtilityAI.test.ts`, `tests/unit/mind/{Needs,Weights}.test.ts`, `tests/unit/social/Matchmaker.test.ts`

**Interfaces:**
- Consumes: `Homestead`, `emptyHome`, `artifactAt`, `regenStock`, `SlotRef`, `EconomyRules`, `gain`
```ts
// Resident.ts
export type ResidentState = 'idle' | 'walk' | 'sit' | 'sleep' | 'forage' | 'approach' | 'duet' | 'errand' | 'gather' | 'peek' | 'carry'
export interface Errand { act: 'gather' | 'peek' | 'sleep' | 'carry'; at?: SlotRef; load?: 'acorn' | 'glint'; amount?: number }
// Resident 에 추가: errand?: Errand; hidden?: boolean
// spriteStateOf: errand·carry → 'walk', gather → 'shake', peek → 'interact_a'
// Simulation.ts
// VillageState 에 추가: home: Homestead   (createVillageState 는 emptyHome(seed, {0,0,0}) 을 넣는다)
// SimEnv 에 추가: rules?: EconomyRules; slotX?: (i: number) => number; stashX?: number
export type SimEvent = /* 기존 */ | { kind: 'gain'; id: string; resource: Resource } | { kind: 'deliver'; id: string; load: 'acorn' | 'glint'; amount: number } | { kind: 'join'; id: string }
// Weights.ts
export function composeWeights(base, needs, traits, table, extra?: { gather: number; peek: number }): FullWeights   // FullWeights 에 gather·peek (extra 없으면 0)
```
규칙: `errand` = 목표로 걷는 상태(최대 `rules.errandMs`). 목표 x 는 매 틱 `env.slotX(errand.at.i)` 에서 다시 읽는다. 닿으면 `errand.act` 상태로 바뀌고 `rules.actMs` 범위에서 길이를 뽑는다. `gather`·`peek` 가 끝나면 자원 +1·재고 −1·`rules.relief`. 가중치는 `rules.weights.gather × (1 + 2·hunger)`, `rules.weights.peek × (1 + bored)` 에 성격 배수(`gather`·`peek` 키). 재고 1 이상인 건물이 없으면 0. 건물 고르기는 같은 줄 먼저, 그다음 가까운 x. `errand`·`gather`·`peek`·`carry` 주민은 만남 대상이 아니다(`Matchmaker` 의 `UNAVAILABLE`).

- [ ] **Step 1: 실패하는 시험**
  - **구경 마을 불변**: `rules` 없는 env 로, `home.artifacts` 에 재고 3 나무를 넣은 상태와 빈 상태를 같은 시드로 2,000 스텝 → `residents`·`duetLog` 가 `toEqual`, `rng` 호출 횟수도 같다. 기존 `Simulation.test.ts` 는 고치지 않고 통과한다.
  - `gather`: 가운데 줄 `i:2` 에 재고 1 나무, 가중치를 `gather` 만 남긴 주민 → 상태가 `errand` → `gather` 로 가고, 끝나면 `home.inventory.acorn` +1, 나무 `stock` 0, `hunger` 가 0.3 줄고, 이벤트에 `{kind:'gain',resource:'acorn'}`
  - 재고 0 → 3,000 스텝 동안 `errand` 에 들어가지 않는다
  - 같은 줄 먼저: 줄 0·1 에 재고 있는 나무, 줄 1 주민 → `errand.at.lane === 1`. 줄 0 에만 있으면 그 x 로 걷고 `lane` 은 1 그대로
  - 20초 안에 못 닿으면(`slotX` 를 닿을 수 없는 곳으로) `idle`, 자원 변화 없음
  - **Review Focus 4**: `errand` 와 `gather` 도중 `home.artifacts` 에서 그 나무를 빼거나 다른 칸으로 옮기면 다음 스텝에 `idle`, 도토리 변화 없음
  - **Review Focus 3**: `errand` 도중 `env.slotX` 가 다른 값을 돌려주면 주민이 새 값 쪽으로 걷는다
  - `peek`: 반짝이 +1, 우물 재고 −1, `bored` −0.2, 스프라이트 상태 `interact_a`
  - `forage` 끝: `rules` 있고 `rng() < 0.2` → 도토리 +1, 아니면 변화 없음
  - 재고 회복: `speed 60`, `dt 10_000` 한 스텝 → 나무 `stock` +1
  - `advanceNeeds(n, -5, {})` 와 `advanceNeeds(n, NaN, {})` 는 `toEqual(n)`
  - 첫 만남은 `met` 으로만 판정: `met` 에 있는 짝은 `relations` 에 항목이 없어도 인사 끝에 `question` 아이콘이 없다. `met` 에 없는 짝은 있다(`met.add` 를 듀엣 끝으로 옮긴다)
  - `pickTarget`: `errand`·`gather`·`peek`·`carry` 주민은 뽑히지 않는다
- [ ] **Step 2: 실패 확인** — `npx vitest run tests/unit/village tests/unit/resident tests/unit/mind tests/unit/social` FAIL(새 시험만).
- [ ] **Step 3: 구현** — `approach` → 듀엣의 꼴을 따른다: `tick` 이 `gather`·`peek` 를 고르면 `errand`(목표 없음)로 시작하고, `stepVillage` 가 들어온 틱에 건물을 정해 `errand.at` 을 채우거나 `idle` 로 돌린다.
- [ ] **Step 4: 통과 확인** — `npm test` 전체 PASS(기존 시험 포함), lint.
- [ ] **Step 5: 커밋** — `feat(sim): 살림 상태와 나무 흔들기·우물 들여다보기`

### Task 5: 시뮬레이션 — 숨숨집 잠, 벤치, 마음

**Files:**
- Modify: `src/domain/village/Simulation.ts`, `src/domain/social/Duets.ts`
- Test: `tests/unit/village/Homesteading.test.ts`, `tests/unit/social/Duets.test.ts`

**Interfaces:**
```ts
// Duets.ts: DuetCtx 에 추가 — bench?: boolean; benchSit?: number   (true 면 sitTogether 가중치 × benchSit)
// Simulation.ts
export function freeBeds(state: VillageState, at: SlotRef): number   // 단계 − 그 숨숨집으로 가는 중이거나 자는 주민 수
export function pet(state: VillageState, id: string, nowMs: number, rules: EconomyRules): { state: VillageState; got: boolean }
```
규칙: `sleep` 이 뽑혔고 빈 침대가 있으면 가장 가까운 그 숨숨집으로 `errand{act:'sleep'}`, 닿으면 `sleep` + `hidden: true`. 침대는 출발할 때 잡는다. 잠이 끝나면 `hidden`·`errand` 를 지운다. 침대가 없으면 M2b 대로 그 자리에서 잔다. 벤치: 같은 줄에 벤치가 있으면 `ctx.bench`. `sitTogether` 가 벤치에서 `REACH`(0.06) 안에서 시작하면 두 주민의 x 를 벤치 x 로 옮긴다. 마음: 다툼이 아닌 듀엣이 끝날 때 `home.heartAt[pairKey]` 가 없거나 `simMs − heartAt >= rules.heart.pairEveryMs` 이면 마음 +1.

- [ ] **Step 1: 실패하는 시험**
  - 1단계 숨숨집 + 졸린 주민 둘 → 하나는 `sleep` 이면서 `hidden === true`, 다른 하나는 `hidden` 없이 제자리에서 잔다
  - 잠이 끝나면 `hidden` 없음, `sleepy` 0, `freeBeds` 가 1 로 돌아온다
  - **Review Focus 4**: 안에서 자는 중에 숨숨집이 `home.artifacts` 에서 빠지면 다음 스텝에 `hidden` 없음(상태는 `sleep` 유지)
  - 숨숨집 없음 → `errand` 없이 `sleep`(M2b 와 같음)
  - `chooseDuetType`: 친구 사이 2,000번 표본에서 `bench: true, benchSit: 1.5` 의 `sitTogether` 수가 `bench: false` 의 1.2배보다 많다
  - 같은 줄 벤치에서 0.05 떨어진 곳에서 `sitTogether` 가 시작되면 두 주민 x 가 `slotX(bench.i)` 에서 0.001 안. 다른 줄 벤치는 영향 없음
  - 마음: 인사 듀엣이 끝나면 `heart` +1; 같은 짝이 시뮬 `3_599_999` ms 안에 또 끝내면 그대로(관계는 쌓임); `3_600_000` 뒤에는 +1; 다툼은 0; `rules` 없으면 `home` 이 `toEqual` 그대로
  - `pet(s,'raccoon-1',1_000_000,R)` → `got true`, `heart` +1, `pettedAt` 기록; `+179_999` → `got false`; `+180_000` → `true`; 모르는 id·`NaN` → `false` 이고 `toBe(s)`
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인** — `npm test` PASS, lint.
- [ ] **Step 5: 커밋** — `feat(sim): 숨숨집에서 자기, 벤치, 마음 얻기`

### Task 6: 새 마을, 초대, 데모 마을

**Files:**
- Create: `src/domain/village/Joining.ts`, `src/domain/village/Demo.ts`
- Test: `tests/unit/village/Joining.test.ts`, `tests/unit/village/Demo.test.ts`

**Interfaces:**
- Consumes: `createVillage`, `createVillageState`, `assignTraits`, `initialNeeds`, `mulberry32`, `capacity`, `bigBeds`, `inviteCost`, `spend`
```ts
// Joining.ts
export const BIG_RIGS: readonly string[]      // ['quad-l', 'quad-deer']
export interface JoinInput {
  species: Record<string, SpeciesDef>
  variantsOf: (id: string, sp: SpeciesDef) => string[]
  bodyScaleOf: (id: string, variant: string) => number
}
export function census(residents: Resident[], species: Record<string, SpeciesDef>): Census
export function createHomeVillage(seed: number, input: JoinInput, rules: EconomyRules): VillageState   // 너구리 1, 줄 1, x 0.5
export function nextSpecies(home: Homestead, residents: Resident[], species: Record<string, SpeciesDef>): string
export function invite(state: VillageState, input: JoinInput, env: SimEnv, rules: EconomyRules): { state: VillageState; joined: Resident } | Refusal
// Demo.ts
export function demoVillage(seed: number, n: number, input: VillageInput, rules: EconomyRules, skins: Record<string, SkinDef>): VillageState
```
규칙(스펙 5.5): 난수는 `mulberry32(home.seed + 7919 × (home.joins + 1))`. 1·2번째 합류는 너구리. 그 뒤로는 `(너구리 수) / (주민 수 + 1) >= 0.6` 이면 다른 종족을 `share` 가중으로, 아니면 너구리. 사람은 최대 2명이고 합류 전 주민이 6명 이상일 때만. 큰 종족은 `census.big + 1 <= bigBeds(home)` 일 때만. 허용된 종족이 없으면 너구리. 줄: 1~3번째는 1, 그 뒤는 종족 `lanes` 가중. id 는 `` `${species}-j${joins + 1}` ``. 등장 x 는 터널이 있으면 `env.slotX(tunnel.i)`, 없으면 자기 걷기 범위의 가까운 끝. 상태는 `walk` 이고 `targetX` 는 걷기 범위 안.

- [ ] **Step 1: 실패하는 시험**
  - `createHomeVillage(7, input, R)`: 주민 1, `species 'raccoon'`, `lane 1`, `home.inventory` = `R.start`, `home.seed 7`, `joins 0`; 같은 시드 두 번 → `toEqual`
  - 숨숨집 없이 `invite` → `'capacity'`; 1단계 숨숨집 + 마음 1 → `'short'`; 마음 2 → 주민 2, `heart 0`, `joins 1`, `joined.species 'raccoon'`, `joined.lane 1`, `joined.state 'walk'`
  - 결정성: 같은 상태를 복제해 두 번 초대 → `joined` 와 그 `minds` 가 `toEqual`
  - 3·3·3·2단계 숨숨집, 마음 넉넉히, 12명까지: 매 합류 뒤 `너구리 수 / 주민 수 >= 0.6`, 사람 ≤ 2, 사람은 합류 전 주민 6명 이상에서만, 1~3번째 합류자 `lane 1`, 마지막에 너구리 8, 13번째 → `'capacity'`, 마음 총 77 소비
  - 2단계 이상 숨숨집이 없으면 시드 1~200 에서 큰 리그 합류자가 없다. 어느 경우든 `census.big <= bigBeds(home)`
  - 터널이 있으면 `joined.x === env.slotX(tunnel.i)`
  - `demoVillage(1, 12, …)`: 주민 12, 건물 종류 6, 숨숨집 3채가 1·2·3단계, 스킨 8종이 전부 누군가에게 입혀져 있고 `unlockedSkins.length === 8`
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현** — 첫 너구리는 `createVillage({seed, n: 1, …})` 결과의 줄만 1 로 바꿔 쓴다.
- [ ] **Step 4: 통과 확인** — PASS, lint.
- [ ] **Step 5: 커밋** — `feat(village): 새 마을, 주민 초대, 데모 마을`

### Task 7: 저장 스냅샷

**Files:**
- Create: `src/domain/save/Snapshot.ts`, `tests/unit/save/fixtures/v1.json`
- Test: `tests/unit/save/Snapshot.test.ts`

**Interfaces:**
```ts
export const SAVE_VERSION = 1
export const MAX_RAW = 1_000_000
export interface VillageSnapshot { /* 스펙 8.1 그대로 */ }
export interface SaveCatalog { species: readonly string[]; skins: readonly string[]; kinds: readonly string[] }
export function toSnapshot(state: VillageState, visible: readonly [number, number], savedAt: number): VillageSnapshot
export function fromSnapshot(snap: VillageSnapshot, visible: readonly [number, number]): VillageState
export function migrate(obj: unknown): unknown | null       // v === 1 은 그대로, 그 밖은 null
export function parseSnapshot(raw: string, catalog: SaveCatalog): VillageSnapshot | null
```

- [ ] **Step 1: 실패하는 시험**
  - 왕복: 주민 3·건물 4·스킨·관계·`met`·`pettedAt` 이 있는 상태 → `toSnapshot(s,[0.05,0.95],1_700_000_000_000)` → `JSON.stringify` → `parseSnapshot` → `fromSnapshot(…,[0.05,0.95])` 의 주민(id·종족·변형·크기·줄·특성·욕구, x 는 1e-9 안)·`home`(자원·건물·해금·착용·`pettedAt`·`seed`·`joins`)·관계·`met`·`simMs` 가 같다. 주민은 전부 `idle`, `duets` `[]`, `lastDuetAt`·`avoidUntil`·`quarrelAt`·`heartAt` `{}`
  - **Review Focus 3**: x 0.5 를 `[0.05,0.95]` 에서 저장 → `u 0.5` → `[0.25,0.75]` 에서 불러오면 x 0.5; x 0.05 → `u 0` → 0.25; 범위 밖 x 는 `u` 0..1 로 자른다
  - `v === 1`, `savedAt` 은 넘긴 값
  - `parseSnapshot` 이 `null`: JSON 아님, `'{}'`, `v: 2`, 자원이 음수·소수·NaN, 주민 0명, `raw.length > MAX_RAW`
  - 부분 복구: 모르는 종족 주민만 빠진다(남은 주민이 없으면 `null`); 모르는 스킨 id 는 `unlockedSkins` 와 주민 `skins` 에서 빠진다; 모르는 종류·`i: 5`·`lane: 3`·같은 칸 두 번째 건물은 빠진다; 욕구는 0..1 로, 관계 값이 유한수가 아니면 그 항목을 뺀다; 없는 주민을 가리키는 관계·`met` 항목은 뺀다
  - `"__proto__"` 를 키로 가진 원문이 `Object.prototype` 을 바꾸지 않는다
  - `fixtures/v1.json`(이 작업에서 실제 `toSnapshot` 결과로 만든다)은 `parseSnapshot` 이 `null` 이 아니고 주민·건물 수가 맞다. 시험에 "이 파일은 고치지 않는다" 주석
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인** — PASS, lint.
- [ ] **Step 5: 커밋** — `feat(save): 마을 스냅샷 왕복과 검사`

### Task 8: 방치 보상과 들고 오기

**Files:**
- Create: `src/domain/economy/Offline.ts`
- Modify: `src/domain/village/Simulation.ts`(`startCarry`, `carry` 틱), `src/domain/resident/UtilityAI.ts`
- Test: `tests/unit/economy/Offline.test.ts`, `tests/unit/village/Homesteading.test.ts`

**Interfaces:**
```ts
// Offline.ts
export interface Reward { acorn: number; glint: number; heart: number }
export function elapsedSince(savedAt: number, nowMs: number, rules: EconomyRules): number
export function offlineReward(home: Homestead, residents: number, elapsedMs: number, rules: EconomyRules): Reward
export function applyOffline(state: VillageState, elapsedMs: number, rules: EconomyRules, rng: () => number): { state: VillageState; reward: Reward }
// Simulation.ts
export function startCarry(state: VillageState, reward: Reward, env: SimEnv, rules: EconomyRules): VillageState
```
식(시간 `h = elapsedMs / 3_600_000`): 도토리 `floor(min(나무 수 × acornPerTreeHour, 주민 수 × acornPerResidentHour) × h)`, 반짝이 `floor(min(우물 수 × glintPerWellHour, 주민 수 × glintPerResidentHour) × h)`, 마음 주민 2명 이상일 때 `floor(주민 수 × heartPerResidentHour × h)`. `applyOffline` 은 보상을 인벤토리에 넣고, 재고를 최대로 채우고, `elapsedMs >= rerollNeedsMs` 면 욕구를 0.2~0.6 으로 새로 뽑고, 관계를 `elapsedMs` 만큼 복귀시킨다. `carry`: 듀엣 중이 아닌 주민 최대 `rules.carry.max` 명이 숨숨집 x(없으면 걷기 범위의 끝)에서 `env.stashX` 로, **남은 거리 ÷ 남은 시간**의 속도로 걸어 `rules.carry.ms` 안에 닿고 `deliver` 이벤트를 낸 뒤 `idle`.

- [ ] **Step 1: 실패하는 시험**
  - **Review Focus 2** `elapsedSince(t, t + 59_999, R) === 0`; `+60_000` → `60_000`; `+9h` → `28_800_000`; `now < savedAt` → 0; `savedAt` 이나 `now` 가 `NaN`·`Infinity` → 0
  - `offlineReward`(시험용 규칙 `acornPerTreeHour 3, acornPerResidentHour 2, glintPerWellHour 1, glintPerResidentHour 0.5, heartPerResidentHour 0.5`): 나무 2·우물 1·주민 3·2시간 → `{acorn: 12, glint: 2, heart: 3}`; 주민 1 → `heart 0`; 나무 0 → `acorn 0`; `elapsed 0` → 전부 0
  - `applyOffline`: 인벤토리가 보상만큼 늘고 나무·우물 재고가 최대; `elapsed 0` → `toBe(state)`; 30분 이상 → 욕구가 전부 `[0.2, 0.6]`; 29분 → 욕구 그대로; 관계 값이 `RelationTable.decay(elapsed)` 와 같다
  - `startCarry(s,{acorn:12,glint:2,heart:0},env,R)`: 주민 7명 중 5명이 `carry`, `amount` 합이 종류별로 12 와 2; 보상이 전부 0 이면 `toBe(s)`; 듀엣 중인 주민은 뽑히지 않는다
  - 창고에서 0.9 떨어진 `carry` 주민(걷기 속도 0.06)이 실제 12,000 ms 안에 닿아 `{kind:'deliver', load, amount}` 를 내고 `idle` 이 된다. `env.stashX` 가 없으면 바로 `deliver` 하고 `idle`
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인** — PASS, lint.
- [ ] **Step 5: 커밋** — `feat(economy): 방치 보상 계산과 들고 오기`

### Task 9: 경제 시뮬 시험과 값 맞추기

**Files:**
- Create: `tests/unit/economy/harness.ts`, `tests/unit/economy/Pacing.test.ts`
- Modify: `data/economy.json`(값만), 필요하면 `tests/unit/economy/Rules.test.ts` 의 값 기대

**Interfaces:**
- Consumes: `createHomeVillage`, `stepVillage`, `pet`, `invite`, `build`, `upgrade`, `unlock`, `wear`, `applyOffline`, `elapsedSince`
```ts
// harness.ts
export interface DayLog { day: number; residents: number; kinds: number; skins: number; inventory: Inventory; complete: boolean }
export function runPlayer(seed: number, days: number, rules: EconomyRules): { days: DayLog[]; at10min: DayLog }
export function hourlyOnline(state: VillageState, hours: number, rules: EconomyRules, seed: number): Reward   // 사지 않고 켜 둔 평균
```
기준 플레이어(스펙 4.3): 1일차는 20분 한 번, 2일차부터 하루 10분씩 두 번. 접속 사이는 `applyOffline(…, 28_800_000)`(8시간 상한) 후 `startCarry` 없이 진행. `speed 1`, `dt 1000`, 낮(`phase 'day'`). 접속 중 5초마다: ① 쓰다듬을 수 있는 주민 전부 쓰다듬기 ② 아래 순서에서 살 수 있는 첫 번째를 산다(더 살 것이 없을 때까지 반복).
구매 순서: 숨숨집 1채 → 나무 1 → 초대(자리와 마음이 되면 언제나 먼저) → 우물 → 정원이 찼으면 숨숨집 올리기·새 숨숨집 중 싼 것 → 나무 2·3 → 벤치·랜턴·터널을 싼 것부터 → 스킨은 반짝이가 되면 싼 것부터 해금해 첫 주민에게 입힌다. 건물은 빈 칸을 앞에서부터 쓴다.

- [ ] **Step 1: 실패하는 시험** (시드 1~5 전부, `timeout 120_000`)
  - 첫 10분: `at10min` 에서 숨숨집 ≥ 1, 나무 ≥ 1, 주민 ≥ 2
  - 1일차 끝: 주민 3~4, 우물 있음
  - 7일차 끝: 주민 6~9, 건물 종류 4~5, 스킨 2~5, `complete === false`
  - 처음으로 `complete`(주민 12·종류 6·스킨 8)인 날이 11~17
  - 막힘 없음: 건물이 하나도 없고 주민 1명인 마을에서 60분(쓰다듬기 포함) 뒤 도토리나 마음이 늘어 있다
  - 방치 대 접속: 주민 12·나무 3·우물 1 마을에서 `offlineReward(2시간) / hourlyOnline(2시간)` 이 도토리·반짝이·마음 각각 0.5~1.0
- [ ] **Step 2: 실패 확인** — 시작값으로 돌려 어느 목표가 얼마나 어긋나는지 날짜별 표를 출력해 원장에 붙인다.
- [ ] **Step 3: `data/economy.json` 값을 고쳐 맞춘다.** 출발점 진단(계획 시점의 암산): 시작값으로는 하루 16시간의 방치가 수입 대부분을 차지해, 나무 3그루면 하루 도토리 100개 이상·우물 하나면 하루 반짝이 10개 이상이 들어온다. 건물 값의 합이 약 320, 스킨 값의 합이 38 이라 2~4일이면 끝난다. 반대로 1일차(20분)에 우물까지 가려면 초반 수입은 지금보다 빨라야 한다. 그래서 **초반 값(첫 숨숨집·첫 나무·우물)은 낮게 두고, 뒤쪽 값(숨숨집 올리기·랜턴·터널·스킨)과 재고 회복 시간을 크게** 잡는 쪽으로 간다. 고칠 수 있는 것은 값·재고 속도·마음 제한 시간·방치 값이다. 스펙 4.3 의 범위와 "50~100%" 는 고치지 않는다. 값만으로 안 되면 멈추고 사용자에게 알린다(스펙 4.3).
- [ ] **Step 4: 통과 확인** — `npx vitest run tests/unit/economy` PASS. 최종 값 표와 시드별 날짜 표를 `docs/metrics/M2c.md` 초안에 적는다.
- [ ] **Step 5: 커밋** — `feat(economy): 경제 시뮬 시험과 값 조정`

### Task 10: 꾸미기 메뉴 상태 기계

**Files:**
- Create: `src/domain/homestead/DecorMenu.ts`
- Test: `tests/unit/homestead/DecorMenu.test.ts`

**Interfaces:**
```ts
export type DecorState =
  | { mode: 'off' } | { mode: 'on' }
  | { mode: 'build'; at: SlotRef } | { mode: 'artifact'; at: SlotRef } | { mode: 'move'; at: SlotRef }
  | { mode: 'resident'; id: string }
export type DecorTap =
  | { t: 'button' } | { t: 'slot'; at: SlotRef } | { t: 'artifact'; at: SlotRef } | { t: 'resident'; id: string }
  | { t: 'item'; key: string } | { t: 'outside' } | { t: 'esc' }
export type HomeAction =
  | { a: 'build'; kind: ArtifactKind; at: SlotRef } | { a: 'move'; from: SlotRef; to: SlotRef }
  | { a: 'remove'; at: SlotRef } | { a: 'upgrade'; at: SlotRef } | { a: 'invite' }
  | { a: 'skin'; id: string; skin: string }
export interface MenuItem { key: string; cost?: number; resource?: Resource; enabled: boolean; on?: boolean }
export interface ActionCtx { rules: EconomyRules; join: JoinInput; env: SimEnv; skins: Record<string, SkinDef> }
export function menuItems(s: DecorState, v: VillageState, ctx: ActionCtx): MenuItem[]
export function decorReduce(s: DecorState, tap: DecorTap, items: MenuItem[]): { state: DecorState; action?: HomeAction }
export function applyAction(v: VillageState, action: HomeAction, ctx: ActionCtx): VillageState   // 거부면 toBe(v)
```
메뉴 줄: `build` = 종류 6개(`ARTIFACT_KINDS` 순서, 키는 종류 이름). `artifact` = `move`, `remove`, 숨숨집이고 3단계 미만이면 `upgrade`, 숨숨집이면 `invite`. `resident` = 스킨 8개(`rules.skins` 키 순서). `skin` 동작은 잠겨 있으면 해금하고 입히고, 해금돼 있으면 입히기/벗기기.

- [ ] **Step 1: 실패하는 시험**
  - `button`: `off` → `on` → `off`. `off` 에서 `slot`·`artifact`·`resident`·`item` 탭은 상태를 바꾸지 않고 동작도 없다
  - `on` + 빈 칸 → `build`. 도토리 8: `den`(5)·`tree`(3)·`bench`(8) `enabled`, `well`(12)·`lantern`(15)·`tunnel`(60) 아님. 최대 개수에 닿은 종류는 `enabled false`
  - `build` + 켜진 `den` → `action {a:'build',kind:'den',at}`, 상태 `on`. 꺼진 항목 → 동작 없음, 상태 그대로
  - `artifact` 줄: 나무 = `['move','remove']`; 1단계 숨숨집 = `['move','remove','upgrade','invite']` 이고 `upgrade.cost 15`(도토리), `invite.cost 2`(마음); 3단계 = `upgrade` 없음; 치우면 정원이나 큰 종족 규칙이 깨지는 숨숨집은 `remove.enabled false`; 정원이 찼거나 마음이 모자라면 `invite.enabled false`
  - `move`: 항목 `move` → `mode 'move'`; 빈 칸 탭 → `action {a:'move',from,to}`, 상태 `on`; `outside` → `on`
  - `resident` 줄: 항목 8개. 잠긴 것은 `cost`(반짝이)와 `enabled = 반짝이 >= cost`. 해금된 것은 `enabled true`, 입고 있으면 `on true`
  - `esc`·`outside`: 줄(`build`·`artifact`·`move`·`resident`) → `on` → `off`
  - 가리키던 건물이 사라진 `artifact` 상태 → `menuItems` `[]`, 다음 탭에 `on`
  - **Review Focus 5** `applyAction`: 도토리 5 에서 같은 `build` 를 두 번 → 두 번째는 `toBe` 첫 결과(값이 한 번만 빠짐, 음수 없음). 잠긴 스킨 + 반짝이 충분 → 해금되고 입혀짐. `invite` → 주민 +1. 모든 거부 → `toBe(v)`
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인** — PASS, lint.
- [ ] **Step 5: 커밋** — `feat(homestead): 꾸미기 메뉴 상태 기계`

### Task 11: 앱 — 모드, 저장소, 탭 주인

**Files:**
- Create: `src/domain/save/Ownership.ts`, `src/app/store.ts`, `src/app/session.ts`
- Modify: `src/app/query.ts`, `src/app/boot.ts`, `src/app/main.ts`, `src/app/wallpaper.ts`
- Test: `tests/unit/save/Ownership.test.ts`, `tests/unit/app/store.test.ts`, `tests/unit/app/session.test.ts`, `tests/unit/app/query.test.ts`

**Interfaces:**
```ts
// query.ts — BootOptions 에 추가: demo?: 'full'; spectate: boolean  (n·seed·species·sheet·duet·demo 중 하나라도 주소에 있으면 true)
export type VillageKind = 'saved' | 'readonly' | 'spectator'
export function villageKind(mode: Mode, spectate: boolean, hasSave: boolean): VillageKind
// Ownership.ts
export interface Owner { saving: boolean; decor: boolean }
export type OwnerEvent = 'hidden' | 'visible' | 'external'
export type OwnerDo = 'save' | 'reload' | 'reward'
export function ownerStep(o: Owner, ev: OwnerEvent, kind: 'saved' | 'readonly', hidden: boolean): { owner: Owner; do: OwnerDo[] }
// store.ts
export const KEY = 'rv.village'; export const BAD_KEY = 'rv.village.bad'
export interface Store { read(): string | null; write(raw: string): boolean; quarantine(raw: string): void; onExternal(cb: () => void): () => void }
export function createStore(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined, win: Pick<Window, 'addEventListener' | 'removeEventListener'>): Store
// session.ts
export const AUTOSAVE_MS = 30_000
export interface SceneApi { snapshot(savedAt: number): VillageSnapshot; restart(snap: VillageSnapshot): void; reward(elapsedMs: number): void; setOwner(o: Owner): void }
export interface SessionEnv { now: () => number; doc: Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'>; win: Pick<Window, 'addEventListener' | 'removeEventListener' | 'setInterval' | 'clearInterval'> }
export class Session {
  constructor(kind: 'saved' | 'readonly', store: Store, catalog: SaveCatalog, env: SessionEnv)
  initial(): VillageSnapshot | null     // 못 읽은 원문은 quarantine
  attach(api: SceneApi): void           // saved: 처음 불러온 경과로 api.reward → 저장, 30초 타이머·visibilitychange·pagehide 연결
  changed(): void                       // 조작 직후 저장
  dispose(): void
}
// boot.ts — BootDeps 에 추가: village: VillageKind; session?: Session; rules: EconomyRules
```
`ownerStep` 표: `saved`+`hidden` → 저장 중이면 `['save']`, `saving false`. `saved`+`visible` → `['reload','reward']`, `{saving:true, decor:true}`. `saved`+`external`+보이는 중 → `[]`, `{saving:false, decor:false}`. `saved`+`external`+숨겨짐 → 변화 없음. `readonly`+`external` → `['reload']`. `readonly` 는 어떤 경우에도 `'save'` 가 없다. `reload` 는 저장소의 `savedAt` 이 내가 마지막으로 쓴 것보다 새것일 때만 `api.restart`.

- [ ] **Step 1: 실패하는 시험**
  - `parseQuery('?at=2026-04-10T12:00&speed=60&debug=1&still=1').spectate === false`; `?n=3`, `?seed=1`, `?species=all`, `?sheet=fox`, `?duet=greet`, `?demo=full` 은 각각 `true`; `?demo=x` → `demo` 없음, `spectate false`
  - `villageKind('play',false,false|true) === 'saved'`; `('play',true,true) === 'spectator'`; `('wallpaper',false,true) === 'readonly'`; `('wallpaper',false,false) === 'spectator'`; `('wallpaper',true,true) === 'spectator'`
  - **Review Focus 1** `createStore(undefined, win)`: `read() === null`, `write('x') === false`, throw 없음. `setItem` 이 던지는 저장소: `write` 가 `false`, 세 번 써도 `console.warn` 은 1번. `getItem` 이 던지면 `null`. `quarantine` 은 `BAD_KEY` 에 쓰고 실패해도 던지지 않는다. `onExternal` 은 `key === KEY` 인 `storage` 이벤트에만 불린다
  - **Review Focus 5** `ownerStep`: 위 표의 여섯 줄 각각
  - `Session`(가짜 저장소·api·시계): 빈 저장소 → `initial() === null`. 깨진 원문 → `null` 이고 `quarantine(원문)` 1번. `attach`: `api.reward(now − savedAt 을 elapsedSince 로 자른 값)` 다음에 `write` 1번. `changed()` → `write` 1번. 30초 타이머 → `write`. `hidden` → `write` 1번, 그 뒤 타이머로는 쓰지 않음. `visible` + 저장소가 더 새것 → `api.restart(snap)` 다음 `api.reward`. `visible` + 내 것 그대로 → `restart` 없이 `reward`. 보이는 중 `external` → `api.setOwner({saving:false,decor:false})`, 그 뒤 `changed()` 는 쓰지 않음. `readonly`: 어떤 일에도 `write` 0번, `external` → `restart`. `snapshot` 에 넘기는 시각은 `env.now()`
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현** — `makeDeps` 가 `villageKind` 를 정하고 `spectator` 가 아니면 `Session` 을 만든다. `rules` 는 `spectator` 이고 `demo` 가 없을 때만 장면에서 쓰지 않는다(Task 14).
- [ ] **Step 4: 통과 확인** — `npm test` PASS, `npm run build`, lint.
- [ ] **Step 5: 커밋** — `feat(app): 마을 모드, 저장소, 탭 주인 규칙`

### Task 12: 그림 — 건물, 창고, 화면 아이콘

**Files:**
- Create: `data/sprites/artifacts/{den-1,den-2,den-3,tree,well,bench,lantern,lantern-glow,tunnel,stash-0,stash-1,stash-2,stash-3,stash-glint}.json`, `data/sprites/ui/{button-leaf,acorn,glint,heart,move,remove,upgrade,invite,slot,digits}.json`, `src/domain/homestead/ArtifactSprite.ts`, `src/domain/sprites/Icon.ts`
- Modify: `src/domain/sprites/catalog.ts`(`ARTIFACT_SPRITES`, `UI_ICONS`)
- Test: `tests/unit/homestead/ArtifactSprite.test.ts`, `tests/unit/sprites/Icon.test.ts`

**Interfaces:**
```ts
// ArtifactSprite.ts
export interface ArtifactSprite extends TileDef { fixed?: Record<string, string> }   // fixed: 계절과 무관한 색(역할 문자 → #rrggbb)
export function validateArtifactSprite(def: unknown): ArtifactSprite                // `artifact <id>: …`
export function composeArtifact(def: ArtifactSprite, palette: Record<string, string>): FrameBuffer
// Icon.ts
export interface IconDef { id: string; size: [number, number]; rows: string[]; colors: Record<string, string>; glyphs?: Record<string, string[]> }
export function validateIcon(def: unknown): IconDef
export function composeIcon(def: IconDef, glyph?: string): FrameBuffer
```
크기(픽셀): `den-1` 32×22, `den-2` 40×26, `den-3` 48×30, `tree` 32×56, `well` 22×20, `bench` 32×14, `lantern` 12×44, `lantern-glow` 28×28, `tunnel` 44×30, `stash-0..3` 20×12~20, UI 아이콘 12×12, `digits` 는 `glyphs` 에 `0`~`9` 3×5. 톤은 `docs/05-art-audio-direction.md` 와 기존 타일(`trunk-moss-a`, `ruin-cabin`)을 따른다: 이끼 낀 폐허, 따뜻한 불빛. 숨숨집은 단계가 오를수록 폭과 입구가 커진다. 창고는 그루터기 + 도토리 더미 0·1·2·3단계.

- [ ] **Step 1: 실패하는 시험** — 실제 파일 전부가 `validateArtifactSprite`/`validateIcon` 을 통과; `ARTIFACT_DEFS` 가 가리키는 그림 id(`sprites`·`glow`)가 전부 있다; 건물 그림 폭 ≤ 48; `composeArtifact` 가 계절 팔레트 4개 각각에서 던지지 않고, `tree` 의 봄·가을 버퍼가 다르다; `fixed` 문자는 팔레트와 무관한 색으로 칠해진다; 숨숨집 1·2·3단계의 불투명 픽셀 수가 단조 증가; `stash-0 < stash-1 < stash-2 < stash-3`; `digits` 에 `0`~`9` 가 있고 서로 다르다; 팔레트에 없는 역할 문자·들쭉날쭉한 줄 → throw.
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현과 그림** — `composeArtifact` 는 `paintTile` 을 쓰고 `fixed` 만 덧칠한다.
- [ ] **Step 4: 통과 확인** — PASS, lint.
- [ ] **Step 5: 커밋** — `feat(art): 건물 6종·창고·화면 아이콘 픽셀맵`

### Task 13: 그림 — 스킨 8종과 합성

**Files:**
- Create: `data/sprites/skins/{flower,ribbon,scarf,sunglasses,hardhat,candy,handlamp,backpack}.json`
- Modify: `src/domain/sprites/Compose.ts`, `src/domain/sprites/types.ts`(`PartDef.slot?: SkinSlot`), `src/domain/sprites/SpriteRegistry.ts`(`animKey` 에 스킨 키), `src/domain/sprites/catalog.ts`(`SKINS`), `data/sprites/parts/cane.json`(`"slot": "hand"`), `src/render/sprites/SpriteBank.ts`
- Test: `tests/unit/sprites/Compose.test.ts`, `tests/unit/skins/skinData.test.ts`

**Interfaces:**
- Consumes: `SkinDef`, `SkinLayer`, `skinLayers`, `skinKey`, `validateSkin`
```ts
// Compose.ts — ComposeInput 에 추가: skins?: SkinLayer[]
// SpriteRegistry.ts
export function animKey(species: string, variant: string, state: SpriteState, skin?: string): string   // skin 이 '' 이거나 없으면 기존 키 그대로
// SpriteBank.ts
ensure(species: string, variant: string, states?: readonly SpriteState[], set?: SkinSet): void
textureKey(species: string, variant: string, state: SpriteState, index: number, skin?: string): string
```
그리는 순서: `below` 조각 → `below` 스킨 → 몸 → `above` 조각 → `above` 스킨. 스킨이 차지한 슬롯과 같은 `slot` 을 가진 조각(지팡이)은 그리지 않는다. `hide` 에 든 상태에서는 그 스킨을 그리지 않는다. 손 스킨의 `hide` 출발점은 `sleep`·`shake`·`interact_a`·`interact_b`(스펙 6절: `sit`·`happy` 는 시트를 보고 정한다).

- [ ] **Step 1: 실패하는 시험**
  - `skins` 없는 `composeFrame` 결과는 지금과 바이트까지 같다(리그 6종 `idle[0]`)
  - 스킨 층의 픽셀이 `앵커 + offset` 자리에 `colors` 의 색으로 칠해진다. `hide` 상태에서는 스킨 없는 결과와 같다
  - 지팡이를 든 사람 변형 + 손 스킨 → 지팡이 픽셀이 없다. 머리 스킨만이면 지팡이가 있다
  - 실제 스킨 8개가 리그 6종에 대해 `validateSkin` 통과. `Object.keys(ECONOMY.skins)` 와 스킨 파일 id 가 같다. 슬롯이 스펙 6절 표와 같다(`flower`·`sunglasses`·`hardhat` 머리, `ribbon`·`scarf` 목, `candy`·`handlamp` 손, `backpack` 등)
  - 25종 × 8스킨: 종족의 리그 `idle[0]` 에 합성하면 스킨 픽셀이 1개 이상 프레임 안에 그려진다
  - `animKey('fox','red','idle','candy,flower')` 는 스킨 없는 키와 다르고, `animKey('fox','red','idle','')` 는 기존 키와 같다
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현과 그림.**
- [ ] **Step 4: 통과 확인 + 눈으로 확인** — `npm test` PASS. 장면에 `?sheet=skins`(25종 × 8스킨 격자, 구경 모드)를 넣고 `scripts/capture-sheet.ts --skins` 로 찍어 PNG 를 직접 읽는다. 뿔·머리카락·부리와 어색하게 겹치는 조합은 `species` 보정으로 고친다. 손에 든 것이 `sit`·`happy` 에서 괜찮으면 `hide` 에서 뺀다.
- [ ] **Step 5: 커밋** — `feat(art): 스킨 8종과 스킨 합성·캐시`

### Task 14: 렌더 — 살림 그리기와 모드 연결

**Files:**
- Create: `src/render/homestead/HomesteadLayer.ts`, `src/render/scenes/villageSetup.ts`
- Modify: `src/render/scenes/VillageScene.ts`, `src/domain/events.ts`(`homeChanged: Record<string, never>`), `src/app/global.d.ts`
- Test: `tests/unit/homestead/stashView.test.ts`(아래 순수 함수), 나머지는 Task 16 의 e2e

**Interfaces:**
- Consumes: Task 1~13 전부, `Session`, `SceneApi`
```ts
// villageSetup.ts
export function makeVillage(deps: BootDeps, ctx: { visible: readonly [number, number]; input: VillageInput }): { state: VillageState; rules?: EconomyRules }
//   demo=full → demoVillage + rules / session.initial() 있음 → fromSnapshot + rules / kind 'saved' → createHomeVillage + rules / 그 밖 → 기존 createVillage, rules 없음
// src/domain/homestead/Homestead.ts 에 추가(순수)
export function stashLevel(acorn: number, levels: [number, number]): 0 | 1 | 2 | 3   // 0 / 1~9 / 10~29 / 30+
// HomesteadLayer.ts
export class HomesteadLayer {
  constructor(scene: Phaser.Scene, sprites: Record<string, ArtifactSprite>, rules: EconomyRules, palettes: SceneDef['palettes'])
  sync(v: { home: Homestead; visible: readonly [number, number]; view: { width: number; height: number }; season: Season; phase: Phase; sleepers: ReadonlySet<string>; stash: { acorn: number; glint: number }; sleepy: string }): void
  boundsOf(at: SlotRef): { x: number; y: number; w: number; h: number } | undefined   // 화면 좌표
  destroy(): void
}
// global.d.ts — __rv 에 추가
//   village: VillageKind; inventory: Inventory; artifacts: Artifact[]; mode: DecorState['mode']
//   hit: { key: string; x: number; y: number; w: number; h: number }[]; snapshot(): VillageSnapshot
```
그리기 규칙: 건물 텍스처는 `(그림 id, 계절)` 마다 한 번 합성해 캐시한다. 크기는 주민과 같은 줄 배율(`spriteScale(LANES[lane].scale, view)`), 깊이는 `lane × 1000 + py − 1`(같은 줄 주민 뒤). 새 건물은 알파 0 → 1, 250 ms. 랜턴 불빛(`glow`)은 `phase` 가 `dusk`·`night` 일 때만. 주민이 안에서 자는 숨숨집 위에는 `UI.icons.sleepy`. 창고는 `x = lo + 0.2 × (hi − lo)`, `y = 0.77 × height`, 깊이 1999, 그림은 `stash-{stashLevel}` 이고 반짝이가 1 이상이면 `stash-glint` 를 겹친다.
장면 연결:
- `env.rules`·`env.slotX`·`env.stashX` 를 `applyLayout` 마다 갱신한다. `rules` 가 없으면(구경 마을) `HomesteadLayer` 를 만들지 않는다.
- 주민 스프라이트는 주민 목록을 따라 늘린다(초대). 새 주민은 알파 0 → 1, 250 ms. `hidden` 주민은 보이지 않는다. 스킨이 바뀌면 `bank.ensure(…, set)` 후 새 `animKey` 로 재생.
- `carry` 주민 머리 위에 `acorn`/`glint` 아이콘을 붙인다. 화면의 창고 양은 `인벤토리 − 아직 안 내려놓은 양`이고 `deliver` 이벤트마다 따라잡는다.
- 플레이 + `saved` 에서 꾸미기 모드가 아닐 때 주민을 탭하면 지금처럼 속마음, 그리고 `pet()` 이 `got` 이면 `heart` 아이콘 풍선을 한 번 더 넣고 `homeChanged` 를 낸다.
- `SceneApi`: `snapshot(savedAt)` = `toSnapshot(sim, visible, savedAt)`; `restart(snap)` = 그 스냅샷으로 `scene.restart()`; `reward(elapsed)` = `applyOffline` → `startCarry`; `setOwner` 는 Task 15 의 버튼을 켜고 끈다. `create()` 끝에서 `deps.session?.attach(api)`, `bus.on('homeChanged', () => deps.session?.changed())`.
- 불러온 주민 x 는 `applyLayout` 의 기존 `clampX` 로 걷기 범위 안에 넣는다(첫 배치의 `remapX` 는 구경 마을에만).

- [ ] **Step 1: 실패하는 시험** — `stashLevel(0,[10,30]) === 0`, `(1) === 1`, `(9) === 1`, `(10) === 2`, `(29) === 2`, `(30) === 3`, `(-1 | NaN) === 0`.
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현** — 새 로직은 `HomesteadLayer`·`villageSetup` 에 두고 `VillageScene` 은 연결만 한다.
- [ ] **Step 4: 통과 확인** — `npm test`, `npm run build`, lint, `npm run e2e`(기존 시험·기준 스크린샷이 그대로 통과 = 구경 마을 불변). `npm run dev` 로 `/`(너구리 1마리와 창고), `/?demo=full&seed=1`(건물 6종·스킨), 새로 고침 후 유지를 눈으로 확인하고 스크린샷을 읽는다.
- [ ] **Step 5: 커밋** — `feat(render): 건물·창고 그리기와 저장 마을 연결`

### Task 15: 렌더 — 꾸미기 화면

**Files:**
- Create: `src/render/ui/DecorLayer.ts`
- Modify: `src/render/scenes/VillageScene.ts`
- Test: `tests/unit/homestead/DecorLayout.test.ts`(아래 순수 함수), 나머지는 Task 16 의 e2e

**Interfaces:**
```ts
// src/domain/homestead/DecorMenu.ts 에 추가(순수)
export const MIN_TOUCH = 44
export interface Box { key: string; x: number; y: number; w: number; h: number }
export function layoutRow(keys: string[], view: { width: number; height: number }, buttonBox: Box): Box[]   // 아래쪽 한 줄, 넘치면 두 줄. 화면 밖으로 나가지 않고 서로·버튼과 겹치지 않는다
export function buttonBox(view: { width: number; height: number }): Box                                    // 오른쪽 아래, 가장자리에서 12 px
// DecorLayer.ts
export class DecorLayer {
  constructor(scene: Phaser.Scene, icons: Record<string, IconDef>, onTap: (tap: DecorTap) => void)
  sync(v: { state: DecorState; items: MenuItem[]; inventory: Inventory; slots: { at: SlotRef; x: number; y: number; empty: boolean }[]; enabled: boolean; iconKeyOf: (itemKey: string) => string }): Box[]
  destroy(): void
}
```
화면(스펙 7절): 평소엔 버튼 하나. 모드에 들어가면 빈 칸에 옅은 표시(`slot` 아이콘, 알파 0.5), 오른쪽 위에 자원 3종 아이콘 + 숫자(`digits` 글리프). 메뉴 줄은 아이콘 + 값, 꺼진 항목은 알파 0.35 이고 눌리지 않는다. 줄은 250 ms 로 나타난다. 건물·스킨 항목의 아이콘은 본 그림 텍스처를 줄여 쓴다. `Esc` 는 `{t:'esc'}`, 아무것도 없는 곳의 탭은 `{t:'outside'}`. 모드 중에는 주민 탭이 `{t:'resident'}`, 건물 탭이 `{t:'artifact'}`, 빈 칸 탭이 `{t:'slot'}` 이다. 마을은 멈추지 않는다. 동작이 나오면 `applyAction` → 상태가 바뀌었으면 `homeChanged`. `enabled false`(구경·월페이퍼·저장 주인이 아님)면 버튼도 그리지 않는다. `sync` 가 돌려준 상자를 `__rv.hit` 에 넣는다(키: `button`, `slot:<lane>:<i>`, `artifact:<lane>:<i>`, `item:<key>`).

- [ ] **Step 1: 실패하는 시험** — `buttonBox({width:390,height:844})` 와 `({width:1920,height:1080})` 의 `w`·`h` ≥ 44 이고 화면 안; `layoutRow` 를 항목 2·4·6·8개 × 화면 390×844·1920×1080 으로: 모든 상자 `w`·`h` ≥ 44, 화면 안, 서로와 버튼 상자와 겹치지 않음; 390 폭에서 8개는 두 줄.
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인** — `npm test`, build, lint. `npm run dev` 로 숨숨집 짓기 → 옮기기 → 올리기 → 초대 → 스킨 입히기 → 치우기를 직접 해 보고 데스크톱·모바일 폭 스크린샷을 읽는다.
- [ ] **Step 5: 커밋** — `feat(render): 꾸미기 모드 화면`

### Task 16: e2e, 캡처

**Files:**
- Create: `tests/e2e/homestead.spec.ts`
- Modify: `scripts/capture-sheet.ts`(`--skins`, `--artifacts`, `--demo`, `--decor`), `src/render/scenes/VillageScene.ts`(`?sheet=artifacts`), `scripts/measure-wallpaper.ts`(`--demo`)

저장된 마을 시험은 구경 매개변수 없이 연다(`?at=2026-04-10T12:00` 은 붙여도 된다). 미리 채운 마을이 필요하면 `/?demo=full&seed=1` 에서 `__rv.snapshot()` 을 받아 `localStorage['rv.village']` 에 넣고 `/` 를 연다. 화면 탭은 `__rv.hit` 의 상자 가운데를 누른다.

- [ ] **Step 1: 실패하는 시험** (데스크톱·모바일 두 프로젝트)
  - 새 `/`: `village 'saved'`, 주민 1명 `raccoon`, `inventory.acorn === 8`, `hit` 에 `button`
  - 버튼 → 빈 칸 `slot:1:2` → `item:den` → `artifacts.length === 1`, `acorn === 3`; 새로 고치면 그대로
  - **Review Focus 5**: `item:den` 을 연속 두 번 눌러도 숨숨집 1채, 도토리 음수 아님
  - 채운 마을의 `savedAt` 을 2시간 전으로 바꾸고 열면 `inventory.acorn` 이 늘어 있고, 3초 안에 `state === 'carry'` 주민이 있고, 20초 안에 없어진다
  - `localStorage['rv.village'] = '{broken'` → 주민 1명, `localStorage['rv.village.bad'] === '{broken'`, 콘솔 오류 없음
  - **Review Focus 1**: `localStorage.setItem` 을 던지게 바꾼 페이지(`addInitScript`)에서 `/` 가 뜨고 `ready`, 콘솔 **오류** 없음(경고는 허용)
  - `/w/`(채운 저장 있음): `village 'readonly'`, `hit` 에 `button` 없음, 건물이 보임(`artifacts.length > 0`), 3초 + `visibilitychange` 뒤에도 저장 문자열이 그대로. 저장이 없으면 주민 12명
  - `/?seed=5&n=12`: 3초 + `pagehide` 뒤에도 `localStorage['rv.village'] === null`, `hit` 에 `button` 없음. 저장이 있을 때도 문자열이 그대로
  - 꾸미기의 세 줄(빈 칸·숨숨집·주민) 각각에서 `hit` 의 모든 상자가 44 px 이상; `Escape` 두 번이면 `mode === 'off'`
  - 주민을 탭하면 `heart` +1, 바로 다시 탭하면 그대로
  - 두 탭: 같은 컨텍스트의 B 에서 숨숨집을 지으면 A 의 `hit` 에서 `button` 이 사라지고 A 는 더 쓰지 않는다
  - `/?demo=full&seed=1&at=2026-01-15T22:00&still=1`: 건물 종류 6, 주민 12, 저장 건드리지 않음, `toHaveScreenshot('demo.png')`
- [ ] **Step 2: 실패 확인** — `npm run build && npm run e2e`.
- [ ] **Step 3: 빠진 것 고치기와 캡처 옵션 구현.**
- [ ] **Step 4: 통과 확인과 캡처** — `npm run e2e` PASS(기존 16개 포함). `capture:sheet -- --demo`(계절 4 × 낮·밤 8장, 데스크톱·모바일), `--decor`(3장), `--skins`, `--artifacts` 를 찍어 직접 읽고, 6종 건물과 8종 스킨이 서로 구분되는지·세로 화면의 겹침이 봐줄 만한지 본다. 어색한 것은 그림 데이터를 고친다. 결과 폴더 경로를 원장에 적는다(사람 확인용, DoD 4).
- [ ] **Step 5: 커밋** — `test(e2e): 살림 e2e 와 캡처 옵션`

### Task 17: 측정, 문서, 마무리

**Files:**
- Create: `docs/metrics/M2c.md`
- Modify: `docs/03-gameplay-design.md`, `docs/04-tech-architecture.md`, `docs/05-art-audio-direction.md`, `docs/09-roadmap.md`, `docs/10-open-questions.md`, `docs/decisions.md`, `README.md`, `CLAUDE.md`

- [ ] **Step 1: 전력 측정(클라우드 세션에서만)** — `npm run measure:wall -- --n=30` 10분: 활성 ≤ `20.646 × 1.1 = 22.71` cpu_s/30s, 숨김 ÷ 활성 < 10%. `--demo`(`/w/?demo=full&seed=1`)는 새 기준값으로 기록. 로컬에서는 재지 않는다. 클라우드 세션을 쓸 수 없으면 이 단계만 남기고 사용자에게 알린다.
- [ ] **Step 2: `docs/metrics/M2c.md`** — 경제 시뮬 표(Task 9), 전력, 시험 수, 스킨·건물 시트 경로.
- [ ] **Step 3: 문서 갱신(스펙 10절)** — 03(자원·건물·스킨·초대의 확정 규칙과 최종 값, 저장 문구), 04(localStorage·방치 계산·탭 주인), 05(건물·스킨·아이콘 데이터 목록), 09(M2c 줄), decisions(스펙 12절 12개 + 이 계획의 결정 표 + 세로 화면 겹침), README(현재 단계·`?demo=full`), CLAUDE.md(모드·저장 키·명령), 10(주민 이름 대 "자유 입력은 닉네임 하나"의 충돌을 M3 질문으로).
- [ ] **Step 4: 전체 확인** — `npm test && npm run test:cov && npm run build && npm run lint && npm run e2e` 전부 통과, 도메인 커버리지 90%+.
- [ ] **Step 5: 검토** — 브랜치 전체 `/code-review high`, `/security-review`(저장 파싱·`storage` 이벤트·`localStorage` 예외). 나온 것을 한 번에 고치고 다시 본다.
- [ ] **Step 6: 커밋, PR** — `docs: M2c 살림 문서·측정`. PR 을 열고 CI 를 확인한다. main 병합은 사용자에게 묻는다.

## 셀프 리뷰

- **스펙 대응**: 3절 → Task 6·11·14 / 4절 → Task 1·4·5·9 / 5절 → Task 2·4·5·6·12 / 6절 → Task 3·13 / 7절 → Task 10·15 / 8절 → Task 7·8·11·14 / 9절 → 각 작업의 시험 + Task 9·16·17 / 10절 → Task 17 / 11절 DoD 1~7 → Task 15(1)·16(2·3·4)·9와 17(5)·17(6·7). M2b 에서 미룬 두 항목(첫 만남 판정, `advanceNeeds` 방어)은 Task 4.
- **이름 맞춤**: `SlotRef`·`Homestead`·`Refusal`·`EconomyRules`·`SkinSet`·`Reward`·`DecorState`·`VillageSnapshot`·`SceneApi` 는 한 곳에서만 정의하고 뒤 작업은 그 이름을 쓴다. 건물은 배열 번호가 아니라 칸(`SlotRef`)으로 가리킨다(치우기로 번호가 밀려도 안전).
- **Review Focus**: 1 → Task 11·16, 2 → Task 8, 3 → Task 4·7, 4 → Task 4·5, 5 → Task 10·11·16.
- **분량**: 계획이 코드를 대신 쓰지 않도록 본문은 시그니처·값·시험 기대값만 적었다. 본문 구현은 작업자의 몫이다.
