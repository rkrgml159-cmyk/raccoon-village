# M3a 챕터와 발굴 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 저장된 마을에 챕터 0~4, 챕터가 거르는 초대 종족, 첫 산짐승·첫 사람이 들어올 때의 멈춤, 유물 17종 발굴과 도감을 넣는다. 구경 마을과 기준 그림은 픽셀 하나 바뀌지 않는다.

**Architecture:** 이야기는 도메인 `src/domain/story/**` 의 순수 함수(상태 `StoryState` 는 `VillageState.story?`)로 두고, 씬은 시각(`now`)·계절을 넘겨 부르고 결과 이벤트를 그림(챕터 이름, ✨ 풍선)으로만 바꾼다. 유물 굴림은 시뮬 난수를 쓰지 않는 따로 정해진 굴림이라 이야기가 없는 마을의 난수 소비는 한 번도 달라지지 않는다. 도감 배치는 `DecorMenu` 처럼 도메인 상자 계산 + 렌더 그리기다.

**Tech Stack:** Phaser 4.2.1, TypeScript strict, Vite, Vitest, Playwright.

**Spec:** M3a 설계서. 브랜치를 따기 전 사본은 `.superpowers/m3a/spec.md`(이 계획은 `.superpowers/m3a/plan.md`). Task 1 의 첫 커밋에서 설계서를 아래 경로로, 이 계획을 `docs/superpowers/plans/2026-12-04-m3a-chapters-relics.md` 로 옮긴다.
`docs/superpowers/specs/2026-12-04-m3a-chapters-relics-design.md`

**브랜치:** `feat/m3a-chapters` 를 다 끝난 `feat/m2c-polish` 의 `cb098e2`(기록 `docs/superpowers/ledgers/2026-12-04-m2c-polish.md`)에서 딴다. main 에 합치지 않는다(PR 만). 이 계획은 다듬기가 만든 것을 이미 있는 코드로 쓴다:
- `src/domain/save/Snapshot.ts`: `VillageSnapshot.heartAge`(짝 마음 제한을 나이로 저장, 파싱 결과에는 늘 있고 옛 저장은 `[]`), `fromSnapshot` 은 `heartAt = simMs - age`, `MIN_SCALE`·`MAX_SCALE`·`MAX_STOCK` 자르기, `followSnapshot(cur, snap, visible): VillageState | null`(다른 마을·주민이 줄었음·기존 주민의 id/종/변이/줄이 다르면 `null` → 통째로 다시 짓기. 제자리 따라가기면 저장의 `heartAt`·인벤토리·건물·관계·`met`·`pettedAt` 과 남은 주민의 욕구·크기를 쓰고 위치·상태는 `cur` 것). 결과는 `{ ...cur, residents, minds, relations, met, home }` 이라 `cur` 의 다른 키가 그대로 따라온다 — Task 3·7 이 `story`·`hush` 를 여기서 정한다.
- `src/domain/save/RebuildGate.ts`(`request()`·`pending`·`take()`), 씬 `sceneApi().restart(snap)` 은 `followSnapshot` 이 되면 `setSim(followed)`, 아니면 `setSim(fromSnapshot(snap))` 뒤 다시 짓기(`makeSim` 의 `rebuild.take()` 가 그 `sim` 을 쓴다).
- `src/app/query.ts`: `at`(맞는 값)·`speed > 1`·`still`·`n`·`seed`·`species`·`sheet`·`duet`·`demo` 주소는 저장을 읽지도 쓰지도 않는 구경 마을. `villageKind(mode, spectate, hasSave: () => boolean)`. 저장된 마을의 시계는 시험 훅 `window.__rvTest = { at, speed }`(`withTestHook`)로만 — e2e 는 `tests/e2e/homestead.spec.ts` 의 `openAt`(`page.addInitScript`, `AT = '2026-04-10T12:00'`, `FixedClock`). 저장된 마을 e2e 에 `?at=` 를 쓰지 않는다.
- 렌더: `actorTint`(밤 어둡게: 주민·건물·창고, `HomesteadView.tint`, `CarryIcons.sync(residents, spriteOf, tint)`), `GLOW_DEPTH = 999_000`. 풍선(`BubbleLayer`, 깊이 2_000_000)과 꾸미기 UI(`DecorLayer`, 깊이 3_000_000)는 어둡게 받지 않는다. `isPortrait(view)`·`PORTRAIT_RATIO = 1.2`(`src/domain/village/Lanes.ts`). `buttonBox(view)`(가로 `{ x: w-60, y: h-60 }`, 세로 `{ x: w-60, y: 60 }`)·`layoutRow`·`counterBoxes`·`slotBox`·`clearOf`·`hitAt`·`tapOf`·`MIN_TOUCH`·`Box` 는 `src/domain/homestead/DecorMenu.ts`(그 파일의 `View` 형은 export 되지 않은 `{ width: number; height: number }`).
- `src/domain/village/Joining.ts`: `invite` 는 셋째 합류 뒤 `pickLaneSpread`(난수 한 번, 전과 같은 수). `VillageInput.spread?`. `joinerRange`(villageSetup.ts)는 `Object.hasOwn(SPECIES, species)` 로 거른다.
- 경제: `data/economy.json` `start.heart` 2, `heart.petEveryMs` 72000000, `heart.pairEveryMs` 604800000, `offline.heartPerResidentHour` 0.005(비운 동안 마음은 0). `applyOffline` 은 `heartAt` 을 비운 시간만큼 늙힌다. `tests/unit/economy/harness.ts` 의 `runPlayer` 는 `{ days, at10min, heartWaits }` 를 돌려주고, 첫 방문 뒤 모든 방문 전에 `reopen`(저장 왕복: `toSnapshot` → `parseSnapshot(catalogFor(rules))` → `fromSnapshot`) 뒤 `applyOffline` 한다. 그 안의 `act(state, nowMs, rules, heartWaits)` 는 인자가 넷이다. `Pacing.test.ts` 목표: 다 채우는 날 13~15일차, 14일차 마음 ≤ 3 × (초대 11번 값의 합) = 231, `heartWaits.length ≥ 3`, 비운 시간 비율 시험은 `offline.capMs` 동안이고 비운 동안 마음 0.

## Global Constraints

- `src/domain/**` 는 Phaser·DOM·localStorage 를 import 하지 않고 `Date.now()` 를 부르지 않는다(시간은 인자). 순수 TS, TDD(RED→GREEN→REFACTOR), 도메인 커버리지 90%+ (`npm run test:cov`). `src/domain/story/**` 는 `Simulation.ts` 를 `import type` 으로만 쓴다(순환 import 금지).
- 한국어 문자열은 `data/dialogue/*.json` 에만(기존 `data/ui.json` 제외). 코드와 시험 코드에 한국어 글자를 쓰지 않는다 — 시험은 JSON 을 읽거나 `'\uac00'` 같은 이스케이프를 쓴다. 화면 숫자는 꾸미기 모드에서만, 도감·챕터 이름에는 숫자가 없다. 자유 텍스트 입력 없음.
- 저장은 `v: 1` 그대로, `story` 는 선택 필드. `tests/unit/save/fixtures/v1.json` 은 고치지 않는다. 저장소 접근은 `src/app/store.ts` 로만. 경제 값은 `data/economy.json` 에만.
- 구경 마을(주소에 `n`·`seed`·`species`·`sheet`·`duet`·`demo`, 맞는 `at`, 1 보다 큰 `speed`, `still`)과 저장 없는 `/w/`: `env.rules` 가 없거나 `state.story` 가 없거나 `env.relics` 가 없으면 새 난수 뽑기·새 이벤트·새 스프라이트가 없다. `tests/unit/village/SpectatorGolden.test.ts` 는 고치지 않고 통과한다. 기준 그림은 하나도 바뀌지 않는다: 매 작업 끝에 `git status --short tests/capture/baseline` 이 비어 있어야 한다.
- "이야기가 도는 마을"(`storyLive`) = `rules` 가 있고 `deps.village === 'saved'` 이고 `deps.mode === 'play'` 이고 `interactive`(정지·시트·쇼케이스·듀엣 아님) — 씬이 `DecorLayer` 를 만드는 조건(VillageScene `create()`)과 같다. 챕터 점검·유물 굴림(`env.relics`)·멈춤·챕터 이름·도감은 여기서만. 없는 `story` 를 만드는 것(`ensureStory`)은 `deps.village === 'saved'` 일 때만(불러오기·새 마을·따라가기·다시 짓기 모두). 읽기 전용 `/w/` 는 저장의 `story` 를 들고만 있다.
- 저장이 기준: 따라가기(`followSnapshot`)는 저장의 `story` 를 쓰고 `cur.story` 를 버리며, `hush` 는 따라가지 않는다(Task 3·7).
- 밤 어둡게: 이 계획은 땅 위 스프라이트를 더하지 않는다. ✨ 는 풍선(어둡게 없음, 하트 풍선과 같음), 챕터 이름·책 버튼·도감 판은 화면 UI(어둡게 없음). 멈춘 주민은 기존 스프라이트에 `idle` 애니메이션만 바꾸므로 `actorTint` 를 그대로 받는다.
- 단위 시험은 살아 있는 `data/*.json` 경제 값에 기대지 않는다(`tests/unit/economy/fixtures.ts` 의 `TEST_RULES`). 실제 값은 `Pacing.test.ts`·`StoryPacing.test.ts` 만. 데이터 파일 검증 시험(유물·글·아이콘)은 실제 파일을 읽는다. 기존 `Pacing.test.ts` 의 목표는 고치지 않고 통과한다.
- 관문(작업마다, 완료 보고 전에 실제 출력 확인): `npm test`(약 40초), `npx tsc --noEmit`, `npm run build`, `npx eslint . && npx prettier -c --end-of-line auto .` (`npm run lint` 는 이 PC 의 autocrlf 때문에 실패한다). `npm run measure:wall` 은 돌리지 않는다.
- e2e: 포트 4173 은 다른 프로젝트 서버다. `npm run e2e`·`npm run capture` 를 그대로 돌리지 않는다. M3a 작업 폴더의 scratch 설정(포트 4178) `.superpowers/sdd/2026-12-04-m3a-chapters-relics/scratch/pw.config.ts` 로 `npm run build` 뒤 `npx playwright test -c .superpowers/sdd/2026-12-04-m3a-chapters-relics/scratch/pw.config.ts` 를 돌린다(그 파일이 없으면 `.superpowers/sdd/2026-12-04-m2c-polish/scratch/pw.config.ts` 를 그 경로로 복사한다. 같은 깊이라 상대 경로가 그대로 맞다). 프로젝트는 `desktop`(1920×1080)·`mobile`(390×844) 둘. `--update-snapshots` 는 쓰지 않는다(바뀌는 기준 그림이 없어야 한다). 다른 프로젝트 프로세스를 죽이지 않는다.
- 커밋: 작업 하나에 커밋 하나(수정 라운드는 추가 커밋), 한국어, conventional prefix. 신원은 작업 폴더 `common.md` 의 것(`git -c user.name=Claude -c user.email=noreply@anthropic.com commit`), 메시지 끝 줄은 각자 하네스가 주는 `Co-Authored-By:` 줄. 파일은 이름으로 스테이징(`git add -A` 금지). push 하지 않는다.
- 줄 끝만 바뀐 파일이 "modified" 로 보이면 `git diff --ignore-cr-at-eol --stat` 이 비었는지 확인하고 그 파일은 커밋에 넣지 않는다.

## Review Focus

1. 멈춘 동안 저장된 마을을 다시 연다: 멈춤은 없고 `firsts` 는 기록된 채라, 같은 종류가 다시 들어와도 멈추지 않고 아무도 굳어 있지 않다. → Task 7 `saved mid-hush` 시험.
2. 주민 12명(산짐승·사람 섞임) M2c 저장을 연다: 챕터 2, 주민은 한 명도 빠지지 않고, `firsts` 는 구성대로, 초대는 여전히 `'capacity'`. → Task 3 `a full M2c village` 시험.
3. 도감이 열린 채 유물을 찾는다: 격자에 바로 보이고 `unseen` 은 0 으로 남는다(점이 뜨지 않는다). → Task 10 `found while the book is open` 시험.
4. 한 점검에 두 챕터 조건이 함께 맞는다(챕터 2 에서 7일이 지났고 유물이 이미 10개): 한 번에 한 칸(3), 다음 점검에서 4, 챕터 이름 두 개가 순서대로. → Task 2 `one step per call`, Task 7 `two chapters in one tick` 시험.
5. 세로·작은 폰의 도감: 판·칸·글이 화면 안, 칸 44px 이상, 22자 한 줄이 판 안, 책 버튼이 판보다 먼저 탭을 받는다. → Task 10 `BookLayout` 시험(390×844, 320×568).

---

### Task 1: 유물·챕터 글 데이터

**Files:**
- Create: `data/story/relics.json`, `data/dialogue/relics.json`, `data/dialogue/story.json`, `src/domain/story/RelicData.ts`, `tests/unit/story/relicData.test.ts`
- Modify: `src/domain/sprites/catalog.ts`, `src/domain/speech/Thoughts.ts`(줄 규칙을 함께 쓰도록 `isEmoji` 와 `MAX_CHARS` export)
- Move: `.superpowers/m3a/spec.md` → `docs/superpowers/specs/2026-12-04-m3a-chapters-relics-design.md`, `.superpowers/m3a/plan.md` → `docs/superpowers/plans/2026-12-04-m3a-chapters-relics.md`

**Interfaces:**
- Consumes: `FORBIDDEN`(catalog), `isEmoji(cp: number): boolean`·`MAX_CHARS`(= 22) — 지금은 `src/domain/speech/Thoughts.ts` 안의 export 안 된 함수·상수라 `export` 만 붙인다(코드 포인트를 받으므로 `lineProblem` 은 `[...line]` 의 각 글자의 `codePointAt(0)` 을 넘긴다).
- Produces (`src/domain/story/RelicData.ts`):
  - `type RelicFrom = 'fixed' | 'dig'`; `interface RelicDef { id: string; from: RelicFrom; weight: number }`
  - `const FIXED_RELICS = ['rusty-spoon', 'calendar', 'translator'] as const`; `const RELIC_COUNT = 17`
  - `validateRelics(data: unknown): RelicDef[]` — 길이 17, id 는 `/^[a-z][a-z-]*$/` 이고 겹치지 않음, `fixed` 인 id 가 정확히 `FIXED_RELICS`(그 순서)이고 weight 0, `dig` weight 는 유한한 양수. 틀리면 `relics: …` 로 던진다(메시지에 `17`, `duplicate`, `fixed`, `weight` 중 하나가 들어간다).
  - `interface RelicText { name: string; belief: string; trace: string }`
  - `lineProblem(line: string, forbidden: readonly string[]): 'empty' | 'long' | 'digit' | 'emoji' | 'forbidden' | undefined` — 빈 줄, `[...line].length > MAX_CHARS`, `/[0-9]/`, 이모지(`isEmoji`), 금지어 포함 순으로 처음 걸린 것.
  - `validateRelicText(data: unknown, ids: readonly string[], forbidden: readonly string[]): Record<string, RelicText>` — 자기 키가 `ids` 와 정확히 같고 세 줄 모두 `lineProblem` 없음. 틀리면 `relic text <id>: …`.
  - `interface StoryText { chapters: [string, string, string, string, string] }`; `validateStoryText(data: unknown, forbidden: readonly string[]): StoryText` — 문자열 5개, 각 줄 `lineProblem` 없음.
  - catalog: `RELICS: RelicDef[]`, `RELIC_TEXT: Record<string, RelicText>`, `STORY_TEXT: StoryText`.
- 데이터(설계서 7절 그대로): `data/story/relics.json` 은 설계서 표 순서(rusty-spoon, calendar, translator, wristwatch, ticket, poster, keys, phone, coin, remote, umbrella, bulb, speaker, signal-lens, id-card, fence-wire, clock-hand), 가중치 coin·keys·umbrella·bulb 3, ticket·wristwatch·phone·remote·speaker·poster 2, id-card·fence-wire·signal-lens·clock-hand 1. `data/dialogue/relics.json` 은 설계서 표의 이름·belief·trace 를 한 글자도 바꾸지 않고. `data/dialogue/story.json` 은 `{ "chapters": ["서막", "정착", "이웃", "계절", "번역기"] }`.

- [ ] **Step 1: 설계서·계획 옮기기** — 위 Move 두 줄(`git mv` 가 아니라 새 경로에 쓰고 `.superpowers/m3a/` 는 그대로 둔다. `.superpowers/` 는 추적하지 않는 작업 폴더다). 브랜치 `feat/m3a-chapters` 위에서(`git merge-base HEAD feat/m2c-polish` 가 `cb098e2`).
- [ ] **Step 2: 실패하는 시험** — `tests/unit/story/relicData.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import { FORBIDDEN, RELICS, RELIC_TEXT, STORY_TEXT } from '@domain/sprites/catalog'
import {
  FIXED_RELICS,
  lineProblem,
  validateRelicText,
  validateRelics,
  validateStoryText,
} from '@domain/story/RelicData'

const def = (id: string, from: 'fixed' | 'dig', weight: number) => ({ id, from, weight })
const valid = () => [
  def('rusty-spoon', 'fixed', 0),
  def('calendar', 'fixed', 0),
  def('translator', 'fixed', 0),
  ...Array.from({ length: 14 }, (_, i) => def(`thing-${String.fromCharCode(97 + i)}`, 'dig', 1)),
]
const HANGUL = '가'

describe('relic data (real files)', () => {
  it('17 relics: the 3 fixed first and in order, 14 dig weighing 28', () => {
    expect(RELICS).toHaveLength(17)
    expect(RELICS.slice(0, 3).map((r) => r.id)).toEqual([...FIXED_RELICS])
    const dig = RELICS.filter((r) => r.from === 'dig')
    expect(dig).toHaveLength(14)
    expect(dig.reduce((s, r) => s + r.weight, 0)).toBe(28)
  })
  it('every relic has exactly its three lines, each passing the line rules', () => {
    expect(Object.keys(RELIC_TEXT).sort()).toEqual(RELICS.map((r) => r.id).sort())
    for (const r of RELICS)
      for (const k of ['name', 'belief', 'trace'] as const)
        expect(lineProblem(RELIC_TEXT[r.id][k], FORBIDDEN), `${r.id}.${k}`).toBeUndefined()
  })
  it('five chapter names', () => {
    expect(STORY_TEXT.chapters).toHaveLength(5)
    for (const c of STORY_TEXT.chapters) expect(lineProblem(c, FORBIDDEN)).toBeUndefined()
  })
})

describe('validateRelics', () => {
  it('accepts 17', () => expect(validateRelics(valid())).toHaveLength(17))
  it('rejects 16', () => expect(() => validateRelics(valid().slice(0, 16))).toThrow(/relics: .*17/))
  it('rejects a duplicate id', () => {
    const d = valid()
    d[16].id = d[15].id
    expect(() => validateRelics(d)).toThrow(/relics: .*duplicate/)
  })
  it('rejects a missing fixed relic', () => {
    const d = valid()
    d[2] = def('thing-z', 'dig', 1)
    expect(() => validateRelics(d)).toThrow(/relics: .*fixed/)
  })
  it.each([0, -1, NaN])('rejects dig weight %s', (w) => {
    const d = valid()
    d[5].weight = w
    expect(() => validateRelics(d)).toThrow(/relics: .*weight/)
  })
})

describe('lineProblem', () => {
  it.each([
    ['', 'empty'],
    [HANGUL.repeat(23), 'long'],
    ['door 2', 'digit'],
    ['shine ✨', 'emoji'],
    [`a ${FORBIDDEN[0]} b`, 'forbidden'],
  ])('%j -> %s', (line, why) => expect(lineProblem(line, FORBIDDEN)).toBe(why))
  it('22 characters pass', () => expect(lineProblem(HANGUL.repeat(22), FORBIDDEN)).toBeUndefined())
})

describe('validateRelicText / validateStoryText', () => {
  const ok = { name: 'a', belief: 'b', trace: 'c' }
  it('needs every id and no other', () => {
    expect(() => validateRelicText({ x: ok }, ['x', 'y'], [])).toThrow(/relic text y/)
    expect(() => validateRelicText({ x: ok, z: ok }, ['x'], [])).toThrow(/relic text z/)
  })
  it('checks every line', () =>
    expect(() => validateRelicText({ x: { ...ok, trace: '7' } }, ['x'], [])).toThrow(/relic text x/))
  it('needs five chapter names', () =>
    expect(() => validateStoryText({ chapters: ['a', 'b', 'c', 'd'] }, [])).toThrow())
})
```

- [ ] **Step 3: 실패 확인** — `npx vitest run tests/unit/story/relicData.test.ts` → FAIL(모듈 없음).
- [ ] **Step 4: 구현** — 위 Interfaces 의 함수와 세 JSON 파일. `catalog.ts` 는 `RELICS = validateRelics(relicsJson)`, `RELIC_TEXT = validateRelicText(relicTextJson, RELICS.map((r) => r.id), FORBIDDEN)`, `STORY_TEXT = validateStoryText(storyJson, FORBIDDEN)`.
- [ ] **Step 5: 통과 확인** — 같은 명령 PASS, 그리고 관문 넷.
- [ ] **Step 6: 커밋** — `feat(story): 유물 17종과 챕터 이름 데이터, 글 규칙 검사` (설계서·계획 사본 포함)

### Task 2: 이야기 상태와 챕터 넘어가기

**Files:**
- Create: `src/domain/story/Story.ts`, `tests/unit/story/Story.test.ts`
- Modify: `src/domain/village/Simulation.ts`(`VillageState.story?`, `cloneState`)

**Interfaces:**
- Consumes: `Homestead`, `Resident`, `Season`(`@domain/time/DateContext`), `FIXED_RELICS`.
- Produces (`src/domain/story/Story.ts`):
  - `type Chapter = 0 | 1 | 2 | 3 | 4`
  - `interface StoryState { chapter: Chapter; relics: string[]; ch2At?: number; ch2Season?: Season; peak: number; firsts: { beast: boolean; human: boolean }; unseen: number }`
  - `interface StoryClock { now: number; season: Season }` (`now` = epoch ms)
  - `const CH3_AFTER_MS = 604_800_000`, `const CH4_RELICS = 10`
  - `isBeast(species: string): boolean` — `raccoon`·`human` 이 아니면 true.
  - `growth(home: Homestead): number` — `Σ (a.stage ?? 1)`.
  - `addRelic(story: StoryState, id: string): StoryState` — 끝에 붙이고 `unseen + 1`. 이미 있으면 같은 객체.
  - `advanceChapter(story: StoryState, home: Homestead, clock: StoryClock): StoryState` — 설계서 4절 표의 한 칸만. 바뀐 게 없으면 **같은 객체**.
  - `deriveStory(home: Homestead, residents: readonly Resident[], clock: StoryClock): StoryState` — 설계서 9절. 챕터 2 가 아니면 `ch2At`·`ch2Season` 키 자체가 없다.
  - `ensureStory(state: VillageState, clock: StoryClock): VillageState` — `state.story` 가 있으면 같은 객체, 없으면 `{ ...state, story: deriveStory(state.home, state.residents, clock) }`.
  - `VillageState.story?: StoryState`. `cloneState` 는 `...(s.story ? { story: s.story } : {})` 로 옮긴다(이야기 없는 상태에 `story` 키가 생기지 않는다).

- [ ] **Step 1: 실패하는 시험** — `tests/unit/story/Story.test.ts`

```ts
const DAY = 86_400_000
const T0 = 1_780_000_000_000
const at = (now: number, season: Season = 'winter'): StoryClock => ({ now, season })
const W = at(T0)
function home(...arts: [ArtifactKind, number?][]): Homestead {
  const base = emptyHome(1, { acorn: 0, glint: 0, heart: 0 })
  return {
    ...base,
    artifacts: arts.map(([kind, stage], i) => ({ kind, lane: 0, i, spent: 0, ...(stage ? { stage } : {}) })),
  }
}
const res = (...species: string[]): Resident[] =>
  species.map((sp, i) => createResident(`${sp}-${i}`, 0.5, { species: sp }))
const BEAST = Object.keys(SPECIES).find((id) => id !== 'raccoon' && id !== 'human')!
const DIG = RELICS.filter((r) => r.from === 'dig').map((r) => r.id)

describe('growth', () => {
  it('sums stages, a stage-less building counts 1', () => {
    expect(growth(home())).toBe(0)
    expect(growth(home(['den', 3], ['den', 2], ['tree']))).toBe(6)
    expect(growth(home(['well'], ['bench']))).toBe(2)
  })
})

describe('deriveStory', () => {
  it('an empty village is chapter 0', () => {
    const s = deriveStory(home(), res('raccoon'), W)
    expect(s).toEqual({ chapter: 0, relics: [], peak: 0, firsts: { beast: false, human: false }, unseen: 0 })
    expect('ch2At' in s).toBe(false)
  })
  it('a den: chapter 1 and the spoon, unseen 1', () =>
    expect(deriveStory(home(['den', 1]), res('raccoon'), W)).toMatchObject({ chapter: 1, relics: ['rusty-spoon'], peak: 1, unseen: 1 }))
  it('a den and a well: chapter 2 from now (the v1 fixture shape)', () =>
    expect(deriveStory(home(['den', 2], ['tree'], ['bench'], ['well']), res('raccoon', 'raccoon'), at(T0, 'spring'))).toEqual({
      chapter: 2, relics: ['rusty-spoon'], ch2At: T0, ch2Season: 'spring', peak: 5,
      firsts: { beast: false, human: false }, unseen: 1,
    }))
  it('a well alone stays chapter 0', () => expect(deriveStory(home(['well']), res('raccoon'), W).chapter).toBe(0))
  it('firsts follow who lives there', () =>
    expect(deriveStory(home(), res('raccoon', BEAST, 'human'), W).firsts).toEqual({ beast: true, human: true }))
})

describe('advanceChapter', () => {
  const s0 = deriveStory(home(), res('raccoon'), W)
  const h = home(['den', 1], ['well'])
  const s1 = advanceChapter(s0, h, W)
  const s2 = advanceChapter(s1, h, W)

  it('one step per call (Review Focus 4)', () => {
    expect(s1).toMatchObject({ chapter: 1, relics: ['rusty-spoon'], unseen: 1 })
    expect(s2).toMatchObject({ chapter: 2, relics: ['rusty-spoon'], ch2At: T0, ch2Season: 'winter' })
  })
  it('chapter 3 exactly seven days after chapter 2, with the calendar', () => {
    expect(advanceChapter(s2, h, at(T0 + CH3_AFTER_MS - 1))).toBe(s2)
    expect(advanceChapter(s2, h, at(T0 + CH3_AFTER_MS))).toMatchObject({
      chapter: 3, relics: ['rusty-spoon', 'calendar'], unseen: 2,
    })
  })
  it('or as soon as the season changes', () =>
    expect(advanceChapter(s2, h, at(T0 + 1, 'spring')).chapter).toBe(3))
  it('a clock set back does not count as seven days', () =>
    expect(advanceChapter(s2, h, at(T0 - DAY))).toBe(s2))
  it('chapter 4 at ten relics, with the translator', () => {
    const s3: StoryState = { ...s2, chapter: 3, relics: ['rusty-spoon', 'calendar', ...DIG.slice(0, 7)] }
    expect(advanceChapter(s3, h, W)).toBe(s3)
    const ten = { ...s3, relics: [...s3.relics, DIG[7]] }
    const s4 = advanceChapter(ten, h, W)
    expect(s4.chapter).toBe(4)
    expect(s4.relics).toHaveLength(11)
    expect(s4.relics[10]).toBe('translator')
    expect(advanceChapter(s4, h, at(T0 + 99 * DAY, 'summer'))).toBe(s4)
  })
  it('never goes back when buildings go', () => expect(advanceChapter(s2, home(), W)).toBe(s2))
  it('a den is not enough for chapter 2', () => expect(advanceChapter(s1, home(['den', 1]), W)).toBe(s1))
})

describe('addRelic / ensureStory / stepVillage', () => {
  it('addRelic never repeats', () => {
    const s = addRelic(deriveStory(home(), res('raccoon'), W), 'coin')
    expect(s).toMatchObject({ relics: ['coin'], unseen: 1 })
    expect(addRelic(s, 'coin')).toBe(s)
  })
  it('ensureStory keeps a story and derives a missing one', () => {
    const v = createHomeVillage(3, JOIN_INPUT, R)
    const withStory = ensureStory(v, W)
    expect(withStory.story).toEqual(deriveStory(v.home, v.residents, W))
    expect(ensureStory(withStory, at(T0 + DAY))).toBe(withStory)
  })
  it('a step keeps the story object and adds no key to a village without one', () => {
    const v = ensureStory(createHomeVillage(3, JOIN_INPUT, R), W)
    expect(stepVillage(v, 16, ENV, mulberry32(1)).state.story).toBe(v.story)
    const bare = createHomeVillage(3, JOIN_INPUT, R)
    expect('story' in stepVillage(bare, 16, ENV, mulberry32(1)).state).toBe(false)
  })
})
```
(`JOIN_INPUT`·`ENV` 는 `tests/unit/village/Joining.test.ts` 의 `input`·`env` 와 같은 모양으로 파일 안에 만든다. `R` 은 `TEST_RULES`.)

- [ ] **Step 2: 실패 확인** — `npx vitest run tests/unit/story/Story.test.ts` → FAIL.
- [ ] **Step 3: 구현** — Interfaces 의 함수. 넘어가기 순서는 `switch (story.chapter)` 한 번(조건이 맞는 다음 칸 하나만).
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS, `npx vitest run tests/unit/village/SpectatorGolden.test.ts` PASS, 관문 넷.
- [ ] **Step 5: 커밋** — `feat(story): 이야기 상태와 챕터 0~4 넘어가기, 옛 마을에서 이야기 만들기`

### Task 3: 저장 왕복, 옛 저장 채우기, 따라가기

**Files:**
- Modify: `src/domain/save/Snapshot.ts`, `src/app/boot.ts`(catalog 에 `relics`), `src/render/scenes/villageSetup.ts`, `src/render/scenes/VillageScene.ts`(`sceneApi().restart` 의 두 길), `tests/unit/economy/harness.ts`(`catalogFor` 에 `relics` 만 — `SaveCatalog.relics` 가 필수가 되므로)
- Create: `tests/unit/save/fixtures/v1-story.json`
- Test: `tests/unit/save/Snapshot.test.ts`(그 파일의 `catalog` 상수에 `relics` 를 더함), `tests/unit/app/session.test.ts`(catalog 리터럴에 `relics` 만 더함)

**Interfaces:**
- Consumes: `StoryState`, `StoryClock`, `ensureStory`, `deriveStory`(Task 2), `RELICS`(Task 1), `followSnapshot`·`fromSnapshot`(다듬기 뒤 모양, 머리말 참고), `RebuildGate`.
- Produces:
  - `VillageSnapshot.story?: StoryState`, `SaveCatalog.relics: readonly string[]`(필수; boot 는 `RELICS.map((r) => r.id)`).
  - `parseStory(v: unknown, relics: ReadonlySet<string>): StoryState | undefined`(export) — 설계서 9절 검증. 통째로 버리는 경우는 `undefined`. `parseSnapshot` 은 결과가 있을 때만 `story` 키를 둔다.
  - `toSnapshot` 은 `story` 가 있을 때만 `story` 키를 쓴다(깊은 복사). `hush` 는 쓰지 않는다. `fromSnapshot` 은 `snap.story` 가 있으면 깊은 복사로 옮긴다.
  - `followSnapshot(cur, snap, visible)`: 제자리 따라가기 결과의 `story` 는 `snap.story`(깊은 복사)이고, `snap.story` 가 없으면 결과에 `story` 키가 없다(`cur.story` 를 버린다 — 지금 구현은 `...cur` 라 그대로 두면 `cur.story` 가 남는다). `null` 을 돌리는 조건은 그대로.
  - `storyClock(clock: Clock): StoryClock` (`villageSetup.ts`, `{ now: clock.now().getTime(), season: computeDateContext(clock.now()).season }`). `makeVillage` 는 `deps.village === 'saved'` 일 때만 저장 가지(`snap`)와 새 마을 가지에서 `ensureStory(…, storyClock(deps.clock))` 를 부른다. 읽기 전용(`readonly`) 저장 가지·데모·구경 가지는 그대로.
  - 씬 `restart(snap)`: 따라가기가 된 길(`setSim(followed)`)과 다시 짓는 길(`setSim(fromSnapshot(snap))`, 뒤이어 `rebuild.request()`) 모두 `deps.village === 'saved'` 면 `ensureStory(…, storyClock(deps.clock))` 를 거친 마을을 `setSim` 한다. `makeSim` 의 `rebuild.take()` 길은 그 `sim` 을 그대로 쓴다(두 번 만들지 않는다).
- `v1-story.json` = `v1.json` 에 `"story": { "chapter": 3, "relics": ["rusty-spoon", "calendar", "coin"], "ch2At": 1699000000000, "ch2Season": "autumn", "peak": 7, "firsts": { "beast": false, "human": false }, "unseen": 2 }` 를 더한 것.

- [ ] **Step 1: 실패하는 시험** — `Snapshot.test.ts` 에 (기존 `catalog` 상수에 `relics: RELICS.map((r) => r.id)` 를 더하고. 아래의 `input`·`env`·`R`·`RANGE`·`SAVED_AT`·`catalog` 는 그 파일에 이미 있다)

```ts
const T0 = 1_780_000_000_000
const STORY: StoryState = {
  chapter: 3, relics: ['rusty-spoon', 'calendar', 'coin'], ch2At: 1_699_000_000_000,
  ch2Season: 'autumn', peak: 7, firsts: { beast: true, human: false }, unseen: 2,
}
const fixture = (name: string): any => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))
const withStory = (story: unknown): string => JSON.stringify({ ...fixture('v1.json'), story })

describe('story in the save', () => {
  it('round-trips', () => {
    const s = { ...createHomeVillage(11, input, R), story: STORY }
    const snap = parseSnapshot(JSON.stringify(toSnapshot(s, RANGE, SAVED_AT)), catalog)!
    expect(snap.story).toEqual(STORY)
    expect(fromSnapshot(snap, RANGE).story).toEqual(STORY)
  })
  it('no story, no key', () => {
    const bare = toSnapshot(createHomeVillage(11, input, R), RANGE, SAVED_AT)
    expect(Object.hasOwn(bare, 'story')).toBe(false)
    expect(Object.hasOwn(parseSnapshot(JSON.stringify(bare), catalog)!, 'story')).toBe(false)
  })
  it('the M2c fixture has no story and derives chapter 2 from its den and well', () => {
    const snap = parseSnapshot(JSON.stringify(fixture('v1.json')), catalog)!
    expect(snap.story).toBeUndefined()
    expect(ensureStory(fromSnapshot(snap, RANGE), { now: T0, season: 'spring' }).story).toEqual({
      chapter: 2, relics: ['rusty-spoon'], ch2At: T0, ch2Season: 'spring', peak: 5,
      firsts: { beast: false, human: false }, unseen: 1,
    })
  })
  it('v1-story.json keeps its story', () =>
    expect(parseSnapshot(JSON.stringify(fixture('v1-story.json')), catalog)!.story).toEqual(fixture('v1-story.json').story))
  it.each([
    ['chapter 5', { ...STORY, chapter: 5 }],
    ['chapter 1.5', { ...STORY, chapter: 1.5 }],
    ['chapter as text', { ...STORY, chapter: '2' }],
    ['negative peak', { ...STORY, peak: -1 }],
    ['peak null', { ...STORY, peak: null }],
    ['unseen 1e300', { ...STORY, unseen: 1e300 }],
    ['firsts not boolean', { ...STORY, firsts: { beast: 1, human: false } }],
    ['negative ch2At', { ...STORY, ch2At: -5 }],
    ['unknown season', { ...STORY, ch2Season: 'monsoon' }],
    ['chapter 2 without ch2At', { ...STORY, chapter: 2, ch2At: undefined }],
    ['not an object', 'x'],
  ])('drops a broken story: %s', (_, story) =>
    expect(parseSnapshot(withStory(story), catalog)!.story).toBeUndefined())
  it('drops unknown and repeated relic ids and clamps unseen', () =>
    expect(parseSnapshot(withStory({ ...STORY, relics: ['coin', 'nope', 'coin', 'keys'], unseen: 9 }), catalog)!.story)
      .toMatchObject({ relics: ['coin', 'keys'], unseen: 2 }))
  it('relics that are not a list become empty', () =>
    expect(parseSnapshot(withStory({ ...STORY, relics: 'coin' }), catalog)!.story!.relics).toEqual([]))
  it('a full M2c village keeps every resident and still refuses invites (Review Focus 2)', () => {
    const full = fullVillage(1, R) // tests/unit/economy/harness.ts
    const snap = parseSnapshot(JSON.stringify(toSnapshot(full, RANGE, SAVED_AT)), catalog)!
    const back = ensureStory(fromSnapshot(snap, RANGE), { now: T0, season: 'spring' })
    expect(back.residents.map((r) => r.id)).toEqual(full.residents.map((r) => r.id))
    expect(back.story).toMatchObject({ chapter: 2, relics: ['rusty-spoon'] })
    expect(back.story!.firsts).toEqual({
      beast: full.residents.some((r) => isBeast(r.species)),
      human: full.residents.some((r) => r.species === 'human'),
    })
    expect(invite({ ...back, home: { ...back.home, inventory: { acorn: 0, glint: 0, heart: 999 } } }, input, env, R)).toBe('capacity')
  })
})

describe('following a save keeps the save as the truth (spec 9)', () => {
  const CLOCK = { now: T0, season: 'spring' as const }
  const mine = (): VillageState => ({ ...village(), story: { ...STORY, relics: ['rusty-spoon'], unseen: 0 } })
  it('an in-place follow takes the saved story, not ours', () => {
    const cur = mine()
    const next = followSnapshot(cur, toSnapshot({ ...cur, story: STORY }, RANGE, SAVED_AT), RANGE)!
    expect(next.residents.map((r) => r.id)).toEqual(cur.residents.map((r) => r.id)) // in place
    expect(next.story).toEqual(STORY)
    expect(next.story).not.toBe(STORY)
  })
  it('a save without a story drops ours and derives it the way a load does', () => {
    const cur = mine()
    const { story: _, ...rest } = toSnapshot(cur, RANGE, SAVED_AT)
    const bare = parseSnapshot(JSON.stringify(rest), catalog)!
    const next = followSnapshot(cur, bare, RANGE)!
    expect(Object.hasOwn(next, 'story')).toBe(false)
    expect(ensureStory(next, CLOCK).story).toEqual(ensureStory(fromSnapshot(bare, RANGE), CLOCK).story)
  })
})
```
(`village()` 는 그 파일의 세 주민·네 건물 마을. `fullVillage` 가 쓰는 dens `[3,3,3,2]` 는 `TEST_RULES.artifacts.den.stages` 3 안이다. 거기 깃든 주민은 실제 `SPECIES` 로 뽑혀 저장 catalog 를 통과한다. 멈춤이 따라가지 않는 시험은 `hush` 가 생기는 Task 7 에 있다.)

- [ ] **Step 2: 실패 확인** — `npx vitest run tests/unit/save/Snapshot.test.ts` → FAIL.
- [ ] **Step 3: 구현** — Interfaces 대로. `parseStory` 는 기존 `own`·`isCount`·`isNum`·`knownNames` 를 쓴다(`relics` 는 `knownNames` 가 처음 순서·중복 제거를 이미 한다). 계절 이름 목록은 `['spring','summer','autumn','winter']`.
- [ ] **Step 4: 확인** — `npm test`(Snapshot·session·Golden, `Pacing.test.ts` 고치지 않고 통과: 하네스의 저장 왕복은 `story` 없는 마을이라 그대로), 관문 넷, scratch 설정 e2e 전체 PASS(다듬기의 따라가기 e2e 셋 — `a tab shown again follows…`, `the wallpaper follows a save in place…`, `the wallpaper rebuilds for another village…` — 포함), `git status --short tests/capture/baseline` 비어 있음.
- [ ] **Step 5: 커밋** — `feat(save): 저장에 이야기(story) 선택 필드, 옛 저장은 불러올 때 채우기, 따라가면 저장의 이야기`

### Task 4: 챕터가 거르는 초대 종족

**Files:**
- Modify: `src/domain/village/Joining.ts`
- Test: `tests/unit/village/Joining.test.ts`

**Interfaces:**
- Consumes: `Chapter`(Task 2), `VillageState.story`.
- Produces: `nextSpecies(home: Homestead, residents: Resident[], species: Record<string, SpeciesDef>, chapter?: Chapter): string`. 내부 `pickSpecies(home, residents, species, rng, chapter?)`: 1·2번째 합류 규칙 바로 뒤에 `if (chapter !== undefined && chapter < 2) return 'raccoon'`(난수 안 뽑음), 후보 거르기에 `chapter !== undefined && chapter < 3` 이면 `human` 제외. `invite` 는 `state.story?.chapter` 를 넘긴다. 나머지 규칙·난수 순서는 그대로 — `chapter` 가 `undefined` 인 길(이야기 없는 마을)은 지금과 난수를 한 번도 더 뽑거나 덜 뽑지 않는다(`joinRng` 한 줄에서 종 → 변이 → 셋째 합류 뒤 `pickLaneSpread` → 성격 → 욕구 → 목표 x 순).

- [ ] **Step 1: 실패하는 시험** — `describe('nextSpecies')` 안(기존 `sp`·`home`·`crowd` 도우미 사용)과 `invite` 묶음에

```ts
it('the chapter gates the pool (M3a 5)', () => {
  const fox = { raccoon: sp('raccoon', 0), fox: sp('quad-s', 5) }
  const human = { raccoon: sp('raccoon', 0), human: sp('biped', 1) }
  const both = { raccoon: sp('raccoon', 0), fox: sp('quad-s', 5), human: sp('biped', 1000) }
  expect(nextSpecies(home(2), crowd(3), fox, 0)).toBe('raccoon')
  expect(nextSpecies(home(2), crowd(3), fox, 1)).toBe('raccoon')
  expect(nextSpecies(home(2), crowd(3), fox, 2)).toBe('fox')
  expect(nextSpecies(home(5), crowd(6), human, 2)).toBe('raccoon')
  expect(nextSpecies(home(5), crowd(6), both, 2)).toBe('fox')
  expect(nextSpecies(home(5), crowd(6), human, 3)).toBe('human')
  expect(nextSpecies(home(5), crowd(6), human)).toBe('human')
})

it('invite follows the story chapter', () => {
  let s = village(7, [3, 3], 99)
  s = join(join(s).state).state // joins 1-2 are raccoons anyway
  const base = deriveStory(s.home, s.residents, { now: 0, season: 'winter' })
  const ch1 = { ...s, story: { ...base, chapter: 1 as const } }
  expect(join(ch1).joined.species).toBe('raccoon')
  const ch2 = { ...s, story: { ...base, chapter: 2 as const } }
  const want = nextSpecies(ch2.home, ch2.residents, SPECIES, 2)
  expect(want).not.toBe('raccoon')
  expect(want).not.toBe('human')
  expect(join(ch2).joined.species).toBe(want)
  // no story: the chapter-less path, same species and same draws as before
  expect(join(s).joined.species).toBe(nextSpecies(s.home, s.residents, SPECIES))
})
```
(`describe('nextSpecies')` 의 `sp`·`home`·`crowd` 와 파일 위쪽의 `village`·`join` 은 이미 있다. `deriveStory` 는 Task 2.) 이야기 없는 길의 난수가 그대로인 것은 고치지 않은 기존 시험이 지킨다: `invite` 묶음의 `is deterministic…`·`fills a 12-resident village…`, `invite lanes` 의 4/4/4, `SpectatorGolden.test.ts`.

- [ ] **Step 2: 실패 확인** — `npx vitest run tests/unit/village/Joining.test.ts` → FAIL.
- [ ] **Step 3: 구현** — Interfaces 대로.
- [ ] **Step 4: 확인** — `npm test`(Pacing·Golden 그대로 통과: 하네스 마을에는 `story` 가 없다), 관문 넷.
- [ ] **Step 5: 커밋** — `feat(village): 초대 종족이 챕터를 따른다(1까지 너구리, 2부터 산짐승, 3부터 사람)`

### Task 5: 유물 찾기 — 짓기·올리기, 들여다보기, 냄새 맡기

**Files:**
- Create: `src/domain/story/Relics.ts`, `tests/unit/story/Relics.test.ts`
- Modify: `src/domain/economy/Rules.ts`, `data/economy.json`, `tests/unit/economy/fixtures.ts`, `tests/unit/economy/Rules.test.ts`(검증 대상 JSON 에 `relics` 추가 + 새 시험), `src/domain/village/Simulation.ts`

**Interfaces:**
- Consumes: `StoryState`, `addRelic`, `growth`(Task 2), `RelicDef`(Task 1), `mulberry32`.
- Produces:
  - `EconomyRules.relics: { onBuild: number; onPeek: number; onForage: number }`. `validateRules`: 없거나 객체가 아니면 `economy: relics must be an object`, 각 값이 0~1 밖이면 `economy: relics.<key> must be in 0..1`. `data/economy.json` 시작값 `{ "onBuild": 0.3, "onPeek": 0.05, "onForage": 0.01 }`(Task 6 에서 맞춤). `TEST_RULES.relics = { onBuild: 0.5, onPeek: 0.5, onForage: 0.5 }`.
  - `const PICK_PRIME = 104729`, `const CHANCE_PRIME = 6151`
  - `relicChance(seed: number, salt: number): number` = `mulberry32((seed ^ 0x9e37) + CHANCE_PRIME * salt)()`
  - `pickRelic(seed: number, story: StoryState, table: readonly RelicDef[]): string | undefined` — 아직 없는 `dig` 가운데 weight 가중, `mulberry32(seed + PICK_PRIME * (story.relics.length + 1))` 의 첫 값 하나(`pickWeighted` 와 같은 누적 방식). 남은 게 없으면 undefined.
  - `rollBuildRelic(state: VillageState, rules: EconomyRules, table: readonly RelicDef[]): { state: VillageState; relic?: string }` — `story` 가 없거나 `growth(home) <= peak` 면 `{ state }`(같은 객체). 아니면 `peak = growth`, `relicChance(home.seed, growth) < rules.relics.onBuild` 이면 `pickRelic` 해서 `addRelic`.
  - `SimEnv.relics?: readonly RelicDef[]`. `SimEvent` 에 `{ kind: 'relic'; id: string; relic: string }`.
  - `stepVillage`: `rules && env.relics && s.story` 일 때만 (a) `stepHomeAct` 가 `gained.act === 'peek'` 를 돌려준 주민, (b) 단계 (4) 에서 `was === 'forage'` 로 끝난 주민(기존 도토리 굴림 **뒤**)에 대해 `relicChance(s.home.seed, Math.floor(s.simMs) * 31 + i * 2 + (peek ? 0 : 1)) < rules.relics.onPeek|onForage` 이면 `pickRelic` → `addRelic` → `homeEvents` 에 relic 이벤트(`i` 는 주민 순번). 시뮬 `rng` 는 부르지 않는다.

- [ ] **Step 1: 실패하는 시험** — `tests/unit/story/Relics.test.ts`

```ts
const TABLE: RelicDef[] = [
  { id: 'rusty-spoon', from: 'fixed', weight: 0 },
  { id: 'calendar', from: 'fixed', weight: 0 },
  { id: 'translator', from: 'fixed', weight: 0 },
  { id: 'a', from: 'dig', weight: 3 },
  { id: 'b', from: 'dig', weight: 1 },
]
const story = (relics: string[] = [], peak = 0): StoryState =>
  ({ chapter: 1, relics, peak, firsts: { beast: false, human: false }, unseen: 0 })
const rules = (r: Partial<EconomyRules['relics']>): EconomyRules =>
  ({ ...R, relics: { onBuild: 0, onPeek: 0, onForage: 0, ...r } })

describe('relicChance', () => {
  it('is in [0, 1) and fixed by its arguments', () => {
    const v = relicChance(1, 2)
    expect(v).toBeGreaterThanOrEqual(0)
    expect(v).toBeLessThan(1)
    expect(relicChance(1, 2)).toBe(v)
    expect(relicChance(1, 3)).not.toBe(v)
  })
})

describe('pickRelic', () => {
  it('never a fixed or found one; undefined when every dig relic is found', () => {
    for (let seed = 1; seed <= 200; seed++) expect(['a', 'b']).toContain(pickRelic(seed, story(), TABLE))
    expect(pickRelic(1, story(['a']), TABLE)).toBe('b')
    expect(pickRelic(1, story(['a', 'b']), TABLE)).toBeUndefined()
    const allDig = RELICS.filter((r) => r.from === 'dig').map((r) => r.id)
    expect(pickRelic(1, story(allDig), RELICS)).toBeUndefined()
  })
  it('follows the weights (3:1)', () => {
    let a = 0
    for (let seed = 1; seed <= 4000; seed++) if (pickRelic(seed, story(), TABLE) === 'a') a++
    expect(a / 4000).toBeGreaterThan(0.72)
    expect(a / 4000).toBeLessThan(0.78)
  })
  it('the k-th find depends only on the seed and what is left', () =>
    expect(pickRelic(9, story(['rusty-spoon']), TABLE)).toBe(pickRelic(9, story(['calendar']), TABLE)))
})

describe('rollBuildRelic', () => {
  const v = (artifacts: Artifact[], st?: StoryState): VillageState => {
    const s = createHomeVillage(4, JOIN_INPUT, R)
    return { ...s, home: { ...s.home, artifacts }, ...(st ? { story: st } : {}) }
  }
  const tree = (i: number): Artifact => ({ kind: 'tree', lane: 1, i, stock: 0, spent: 0 })
  it('no story or no new peak: the same state', () => {
    const bare = v([tree(0)])
    expect(rollBuildRelic(bare, rules({ onBuild: 1 }), TABLE).state).toBe(bare)
    const flat = v([tree(0)], story([], 1))
    expect(rollBuildRelic(flat, rules({ onBuild: 1 }), TABLE).state).toBe(flat)
  })
  it('a new peak with chance 0 only raises the peak', () => {
    const r = rollBuildRelic(v([tree(0), tree(1)], story([], 1)), rules({ onBuild: 0 }), TABLE)
    expect(r.relic).toBeUndefined()
    expect(r.state.story).toMatchObject({ peak: 2, relics: [], unseen: 0 })
  })
  it('a new peak with chance 1 finds the picked relic', () => {
    const before = v([tree(0), tree(1)], story([], 1))
    const r = rollBuildRelic(before, rules({ onBuild: 1 }), TABLE)
    expect(r.relic).toBe(pickRelic(before.home.seed, before.story!, TABLE))
    expect(r.state.story).toMatchObject({ peak: 2, relics: [r.relic], unseen: 1 })
  })
})

describe('stepVillage relics', () => {
  // File helpers, built like `village`/`patch` in tests/unit/village/Homesteading.test.ts:
  // `withStory(st)`: a seed-4 home village with a well at {2,3} (stock 1) and a tree, story `st`;
  // `peeker(s)`: its first resident in 'peek' with errand { act: 'peek', at: {2,3} }, stateT 10;
  // `forager(s)`: its first resident in 'forage', stateT 10.
  it('a peek that ends finds a relic when the story is live', () => {
    const s = peeker(withStory(story()))
    const { state, events } = stepVillage(s, 16, { ...ENV, rules: rules({ onPeek: 1 }), relics: TABLE }, mulberry32(1))
    const relic = pickRelic(s.home.seed, s.story!, TABLE)
    expect(events).toContainEqual({ kind: 'relic', id: s.residents[0].id, relic })
    expect(state.story!.relics).toEqual([relic])
  })
  it('no env.relics or no story: no relic event, story untouched', () => {
    const s = peeker(withStory(story()))
    const r1 = stepVillage(s, 16, { ...ENV, rules: rules({ onPeek: 1 }) }, mulberry32(1))
    expect(r1.events.some((e) => e.kind === 'relic')).toBe(false)
    expect(r1.state.story).toBe(s.story)
    const r2 = stepVillage(peeker(createHomeVillage(4, JOIN_INPUT, R)), 16, { ...ENV, rules: rules({ onPeek: 1 }), relics: TABLE }, mulberry32(1))
    expect(r2.events.some((e) => e.kind === 'relic')).toBe(false)
  })
  it('a forage that ends finds a relic with onForage 1', () => {
    const s = forager(withStory(story()))
    const { events } = stepVillage(s, 16, { ...ENV, rules: rules({ onForage: 1 }), relics: TABLE }, mulberry32(1))
    expect(events.filter((e) => e.kind === 'relic')).toHaveLength(1)
  })
  it('the sim rng is never drawn for relics', () => {
    const run = (relics?: readonly RelicDef[]) => {
      const rng = mulberry32(9)
      let s = withStory(story())
      const env = { ...ENV, rules: rules({ onPeek: 1, onForage: 1 }), ...(relics ? { relics } : {}) }
      const trace: string[] = []
      for (let k = 0; k < 600; k++) {
        s = stepVillage(s, 250, env, rng).state
        trace.push(s.residents.map((r) => `${r.x.toFixed(6)}:${r.state}`).join(','))
      }
      return { trace, next: rng() }
    }
    expect(run(TABLE)).toEqual(run())
  })
})
```
`Rules.test.ts` 에:

```ts
it('relics must be there and in 0..1', () => {
  const noRelics = eco()
  delete noRelics.relics
  expect(() => validateRules(noRelics, art())).toThrow('economy: relics must be an object')
  expect(() => validateRules({ ...eco(), relics: { onBuild: 1.5, onPeek: 0, onForage: 0 } }, art()))
    .toThrow('economy: relics.onBuild must be in 0..1')
})
```
(`eco()`·`art()` 는 그 파일 위쪽의 `structuredClone` 도우미다. 음수는 기존 `checkNumbers` 가 먼저 `economy: rules.relics.onBuild must be a finite number >= 0` 으로 막으므로, 새 검사는 1 초과만 본다.)

- [ ] **Step 2: 실패 확인** — `npx vitest run tests/unit/story/Relics.test.ts tests/unit/economy/Rules.test.ts` → FAIL.
- [ ] **Step 3: 구현** — Interfaces 대로.
- [ ] **Step 4: 확인** — `npm test`(Pacing·Golden 그대로), 관문 넷.
- [ ] **Step 5: 커밋** — `feat(story): 짓기·올리기·들여다보기·냄새 맡기로 유물 찾기(시뮬 난수와 따로)`

### Task 6: 경제 시뮬 — 이야기를 실은 하네스와 날짜 목표

**Files:**
- Modify: `tests/unit/economy/harness.ts`, `tests/unit/economy/harness.test.ts`, `data/economy.json`(`relics` 세 값만)
- Create: `tests/unit/economy/StoryPacing.test.ts`

**Interfaces:**
- Consumes: `ensureStory`, `advanceChapter`, `growth`(Task 2), `rollBuildRelic`, `SimEnv.relics`(Task 5), `RELICS`, `story` 를 나르는 저장 왕복(Task 3, harness 의 `reopen`·`catalogFor`), 다듬기의 `runPlayer` 방문 순서·`GAP_MS`·`ACT_EVERY_MS`·`fullVillage`.
- Produces (`harness.ts`):
  - `const STORY_SEASON: Season = 'winter'`
  - `wallMs(day: number, visit: number, t: number): number` = `(day - 1) * 86_400_000 + visit * 43_200_000 + t` — 이야기 시계(실제 하루 = 24시간. 기존 `now` 는 8시간 비움만 더해 하루가 24시간이 아니다).
  - `interface StoryDayLog extends DayLog { chapter: Chapter; relics: number }`
  - `runStory(seed: number, days: number, rules: EconomyRules, opts?: { start?: VillageState; buy?: boolean }): { days: StoryDayLog[]; heartWaits: number[] }` — `runPlayer` 와 같은 방문(1일차 20분, 그 뒤 하루 10분 두 번)과 **같은 다시 열기**: 첫 방문 뒤 모든 방문 전에 `s = applyOffline(reopen(s, rules), GAP_MS, rules, rng).state`(저장 왕복이라 `story` 는 저장을 거쳐 살아남고 `hush` 는 없어진다). 방문 루프는 `runPlayer` 와 하나로 묶지 말고 따로 둔다(기존 `runPlayer` 의 동작·난수 순서가 한 걸음도 바뀌지 않게). 시작 상태는 `ensureStory(opts.start ?? createHomeVillage(seed, JOIN, rules), { now: 0, season: STORY_SEASON })`, env 는 `{ ...envFor(rules), relics: RELICS }`. `ACT_EVERY_MS` 마다: 기존 `act(state, nowMs, rules, heartWaits)` 에 **다섯째** 인자 `after?: (s: VillageState) => VillageState` 를 더하고(초대 한 번, 구매 한 번마다 부름. `runPlayer` 는 넘기지 않아 그대로) `after = (s) => tick(rollBuildRelic(s, rules, RELICS).state)`, 그 뒤 `tick(s)`. `tick(s) = s.story ? { ...s, story: advanceChapter(s.story, s.home, { now: wallMs(day, visit, t), season: STORY_SEASON }) } : s`. `buy === false` 면 `act` 대신 쓰다듬기만(초대·구매·스킨 없음). 멈춤(Task 7)은 하네스에 없다(4초, 숫자에 영향 없음).
  - `completeVillage(seed: number, rules: EconomyRules): VillageState` — `fullVillage` 에 벤치 `{1,1}`·`{1,3}`, 랜턴 `{2,0}`·`{2,2}`, 터널 `{0,4}` 을 더하고(`spent: 0`) `ensureStory(…, { now: 0, season: STORY_SEASON })`. 결과는 챕터 2, 유물 `['rusty-spoon']`.
- 맞출 값: `data/economy.json` 의 `relics.onBuild`·`onPeek`·`onForage` 셋만. 시작값 0.3·0.05·0.01.

- [ ] **Step 1: 실패하는 시험** — `harness.test.ts` 에

```ts
it('story clock: a real day is 24 hours', () => {
  expect(wallMs(1, 0, 0)).toBe(0)
  expect(wallMs(8, 0, 5)).toBe(7 * 86_400_000 + 5)
  expect(wallMs(2, 1, 0)).toBe(86_400_000 + 43_200_000)
})
it('completeVillage: every kind, twelve residents, chapter 2 with the spoon', () => {
  const v = completeVillage(1, TEST_RULES)
  expect(new Set(v.home.artifacts.map((a) => a.kind)).size).toBe(6)
  expect(v.residents).toHaveLength(12)
  expect(v.story).toMatchObject({ chapter: 2, relics: ['rusty-spoon'] })
})
```
`tests/unit/economy/StoryPacing.test.ts`:

```ts
const SEEDS = [1, 2, 3, 4, 5]
const SLOW = 240_000
const firstDay = (days: StoryDayLog[], ok: (d: StoryDayLog) => boolean) => days.find(ok)?.day

describe.each(SEEDS)('a new village with its story, seed %i (M3a 7)', (seed) => {
  let cached: ReturnType<typeof runStory> | undefined
  const run = () => (cached ??= runStory(seed, 21, ECONOMY))
  it('chapters 1 and 2 on day 1', () => expect(run().days[0].chapter).toBeGreaterThanOrEqual(2), SLOW)
  it('chapter 3 on day 8-9; chapters and relics survive every reopen and never go back', () => {
    const { days } = run()
    const ch3 = firstDay(days, (d) => d.chapter >= 3)!
    expect(ch3).toBeGreaterThanOrEqual(8)
    expect(ch3).toBeLessThanOrEqual(9)
    for (let i = 1; i < days.length; i++) {
      expect(days[i].chapter).toBeGreaterThanOrEqual(days[i - 1].chapter)
      expect(days[i].relics).toBeGreaterThanOrEqual(days[i - 1].relics)
    }
  }, SLOW)
  it('ten relics between day 7 and day 21', () => {
    const d = firstDay(run().days, (x) => x.relics >= 10)!
    expect(d).toBeGreaterThanOrEqual(7)
    expect(d).toBeLessThanOrEqual(21)
  }, SLOW)
  it('chapter 4 on day 8-21', () => {
    const d = firstDay(run().days, (x) => x.chapter === 4)!
    expect(d).toBeGreaterThanOrEqual(8)
    expect(d).toBeLessThanOrEqual(21)
  }, SLOW)
  it('still complete for the first time on day 13-15, invites still wait on hearts (Pacing.test.ts targets)', () => {
    const d = firstDay(run().days, (x) => x.complete)!
    expect(d).toBeGreaterThanOrEqual(13)
    expect(d).toBeLessThanOrEqual(15)
    expect(run().heartWaits.length).toBeGreaterThanOrEqual(3)
  }, SLOW)
})

describe.each(SEEDS)('a finished M2c village, seed %i', (seed) => {
  it('reaches ten relics within 30 days by peeking and foraging alone', () => {
    const { days } = runStory(seed, 30, ECONOMY, { start: completeVillage(seed, ECONOMY), buy: false })
    expect(firstDay(days, (x) => x.relics >= 10)).toBeLessThanOrEqual(30)
  }, SLOW)
})
```

- [ ] **Step 2: 실패 확인** — `npx vitest run tests/unit/economy/harness.test.ts tests/unit/economy/StoryPacing.test.ts` → FAIL(함수 없음), 구현 뒤 시작값으로 한 번 돌려 시드별 "유물 10개 날·챕터 3·4 날·다 지은 마을의 10개 날" 표를 적어 둔다.
- [ ] **Step 3: 값 맞추기** — `relics` 세 값만 움직여 전부 통과시킨다. 다른 경제 값(마음 값 포함)·다른 시험 목표는 건드리지 않는다. 두 목표를 함께 만족하는 값이 없으면 시험 목표를 고치지 않는다: 새 마을 목표(7~21일)를 지키는 값 가운데 다 지은 마을이 가장 빨리 10개에 닿는 값을 남기고, 커밋하지 않고 멈춰 시도한 값과 결과 표를 보고한다(사장님 결정 사항). `complete`·`heartWaits` 시험은 유물 값으로 움직이지 않는다(챕터가 초대 종족을 거르는 것만 영향): 이것이 실패하면 값을 만지지 말고 멈춰 시드별 다 채운 날·`heartWaits` 를 보고한다.
- [ ] **Step 4: 확인** — `npm test`(기존 `Pacing.test.ts` 고치지 않고 통과. `StoryPacing.test.ts` 가 더해져 전체 시간이 늘면 그 시간을 보고에 적는다), 관문 넷.
- [ ] **Step 5: 커밋** — `feat(economy): 유물 확률을 시뮬로 맞춤(새 마을 10개 7~21일, 다 지은 마을 30일 안)` — 본문에 최종 세 값과 시드별 표.

### Task 7: 새 종족이 들어오는 순간과 이야기 동작

**Files:**
- Create: `src/domain/story/Hush.ts`, `src/domain/story/StoryActions.ts`, `tests/unit/story/Hush.test.ts`, `tests/unit/story/StoryActions.test.ts`
- Modify: `src/domain/village/Simulation.ts`(`VillageState.hush?`, `cloneState`, `stepVillage`), `src/domain/save/Snapshot.ts`(`followSnapshot` 결과에 `hush` 를 두지 않음)
- Test: `tests/unit/save/Snapshot.test.ts`(따라가기 묶음에 한 시험)

**Interfaces:**
- Consumes: Task 2·5 의 함수, `HomeAction`·`ActionCtx`(DecorMenu), `slotX`.
- Produces:
  - `VillageState.hush?: { id: string; until: number }` (`until` 은 `realMs`). `cloneState` 는 `...(s.hush ? { hush: s.hush } : {})`. `toSnapshot` 은 쓰지 않는다. `followSnapshot` 의 제자리 결과에는 `hush` 키가 없다(`...cur` 로 따라오는 것을 지운다. 저장이 기준이고 멈춤은 저장되지 않으므로).
  - `const HUSH_MS = 4000`
  - `welcome(state: VillageState, joinedId: string): { state: VillageState; event?: { kind: 'join'; id: string } }` — `story` 가 없거나, 그 주민이 산짐승도 사람도 아니거나, 그 종류의 `firsts` 가 이미 true 면 `{ state }`(같은 객체). 아니면 `firsts` 를 true 로, `hush = { id: joinedId, until: state.realMs + HUSH_MS }`, 이벤트.
  - `isHushed(state: VillageState, r: Resident): boolean` — `hush` 가 있고 `realMs < until` 이고 `r.id !== hush.id` 이고 `r.state` 가 `sleep`·`duet` 이 아니고 `!r.hidden`.
  - `stepVillage`: 단계 (3) 에서 `isHushed` 인 주민은 걷기·행동·결정 없이 그대로(`x`·`state`·`stateT`·`errand` 유지), `facing` 만 새 주민 쪽으로. 멈춘 동안은 `beginDuet` 를 부르지 않는다(그 접근은 `toIdle`). 단계 (1) 뒤 `realMs >= until` 이면 `hush` 키를 지운다. `join` 이벤트는 내지 않는다.
  - `type StoryEvent = { kind: 'chapter'; to: Chapter } | { kind: 'relic'; relic: string; by?: string } | { kind: 'join'; id: string }`
  - `settleAction(prev: VillageState, next: VillageState, action: HomeAction, clock: StoryClock, ctx: { rules: EconomyRules; relics: readonly RelicDef[]; slotX?: (i: number) => number }): { state: VillageState; events: StoryEvent[] }` — `next.story` 가 없거나 `next === prev` 면 `{ state: next, events: [] }`. 순서: 초대면 새로 생긴 마지막 주민으로 `welcome` → `join`; 짓기·올리기면 `rollBuildRelic` → `relic`(by = `slotX(at.i)` 에 x 가 가장 가까운, `hidden` 아닌 주민); 그다음 `advanceChapter` 한 번 → `chapter`, 그 칸이 유물을 줬으면 `relic`(by 는 위와 같은 주민, 짓기가 아니면 아래 규칙).
  - `tickStory(state: VillageState, clock: StoryClock): { state: VillageState; events: StoryEvent[] }` — `advanceChapter` 한 번. 준 유물의 `by` 는 `hidden` 아닌 첫 주민.

- [ ] **Step 1: 실패하는 시험** — `tests/unit/story/Hush.test.ts`

```ts
const BEAST = Object.keys(SPECIES).find((id) => id !== 'raccoon' && id !== 'human')!
const CLOCK = { now: 0, season: 'winter' as const }
// A village with story chapter 3: raccoon-1 walking (x 0.2 -> 0.9, stateT 5000), raccoon-2 asleep
// (stateT 9000), a duet pair raccoon-3/raccoon-4, and the joiner `${BEAST}-j5` walking in at x 0.95.
const scene = (): VillageState => buildHushScene(BEAST) // helper in the test file, createResident + createVillageState

describe('welcome', () => {
  it('no story: nothing', () => {
    const s = { ...scene(), story: undefined }
    expect(welcome(s, `${BEAST}-j5`).state).toBe(s)
  })
  it('the first beast hushes the village for 4 s', () => {
    const s = scene()
    const r = welcome(s, `${BEAST}-j5`)
    expect(r.event).toEqual({ kind: 'join', id: `${BEAST}-j5` })
    expect(r.state.hush).toEqual({ id: `${BEAST}-j5`, until: s.realMs + 4000 })
    expect(r.state.story!.firsts).toEqual({ beast: true, human: false })
    expect(welcome(r.state, `${BEAST}-j5`).state).toBe(r.state) // only once
  })
  it('a raccoon joiner: nothing', () => {
    const s = scene()
    expect(welcome(s, 'raccoon-1').state).toBe(s)
  })
  it('the first human after a beast', () => {
    const s = { ...scene(), story: { ...scene().story!, firsts: { beast: true, human: false } } }
    const withHuman = addResident(s, createResident('human-j6', 0.95, { species: 'human' }))
    expect(welcome(withHuman, 'human-j6').state.story!.firsts).toEqual({ beast: true, human: true })
  })
})

describe('the hush in stepVillage', () => {
  it('freezes the awake, lets the joiner, sleepers and duets go on, then lets go', () => {
    const h = welcome(scene(), `${BEAST}-j5`).state
    const before = byId(h)
    const one = stepVillage(h, 1000, ENV, mulberry32(1)).state
    const after = byId(one)
    expect(after['raccoon-1']).toMatchObject({ x: before['raccoon-1'].x, state: 'walk', stateT: 5000, facing: 'right' })
    expect(isHushed(one, after['raccoon-1'])).toBe(true)
    expect(after[`${BEAST}-j5`].x).toBeLessThan(before[`${BEAST}-j5`].x)
    expect(after['raccoon-2'].stateT).toBe(8000)
    expect(one.duets[0].t).toBeGreaterThan(h.duets[0].t)
    let s = one
    for (let k = 0; k < 3; k++) s = stepVillage(s, 1000, ENV, mulberry32(1)).state
    expect('hush' in s).toBe(false)
    const moved = stepVillage(s, 1000, ENV, mulberry32(1)).state
    expect(byId(moved)['raccoon-1'].x).not.toBe(before['raccoon-1'].x)
  })
  it('a village saved mid-hush opens without a hush and never hushes again (Review Focus 1)', () => {
    const h = welcome(scene(), `${BEAST}-j5`).state
    const snap = toSnapshot(h, RANGE, 1)
    expect(JSON.stringify(snap)).not.toContain('hush')
    const back = fromSnapshot(snap, RANGE)
    expect(back.hush).toBeUndefined()
    expect(back.story!.firsts.beast).toBe(true)
    expect(welcome(back, `${BEAST}-j5`).event).toBeUndefined()
    expect(back.residents.some((r) => isHushed(back, r))).toBe(false)
  })
})
```
`tests/unit/story/StoryActions.test.ts`:

```ts
const CLOCK: StoryClock = { now: 1_780_000_000_000, season: 'winter' }
const CTX = { rules: { ...R, relics: { onBuild: 0, onPeek: 0, onForage: 0 } }, relics: RELICS, slotX: (i: number) => slotX(i, RANGE) }
const CTX1 = { ...CTX, rules: { ...R, relics: { onBuild: 1, onPeek: 0, onForage: 0 } } }
const fresh = (): VillageState => ensureStory(richHome(5), CLOCK) // createHomeVillage(5) with acorn 999, heart 999
const act = (v: VillageState, a: HomeAction): VillageState => applyAction(v, a, ACTION_CTX)

it('no story or a refused action: nothing', () => {
  const bare = richHome(5)
  const next = act(bare, { a: 'build', kind: 'den', at: { lane: 0, i: 0 } })
  expect(settleAction(bare, next, { a: 'build', kind: 'den', at: { lane: 0, i: 0 } }, CLOCK, CTX)).toEqual({ state: next, events: [] })
  const v = fresh()
  expect(settleAction(v, v, { a: 'invite' }, CLOCK, CTX).events).toEqual([])
})
it('the first den: chapter 1 and the spoon over the nearest resident', () => {
  const v = fresh()
  const a: HomeAction = { a: 'build', kind: 'den', at: { lane: 0, i: 0 } }
  const r = settleAction(v, act(v, a), a, CLOCK, CTX)
  expect(r.events).toEqual([
    { kind: 'chapter', to: 1 },
    { kind: 'relic', relic: 'rusty-spoon', by: v.residents[0].id },
  ])
  expect(r.state.story).toMatchObject({ chapter: 1, peak: 1 })
})
it('a tree with onBuild 1 finds the picked dig relic; moving finds nothing; rebuilding a removed tree finds nothing', () => {
  let v = settleAll(fresh(), [{ a: 'build', kind: 'den', at: { lane: 0, i: 0 } }], CTX)
  const a: HomeAction = { a: 'build', kind: 'tree', at: { lane: 1, i: 2 } }
  const want = pickRelic(v.home.seed, { ...v.story!, peak: 2 }, RELICS)
  const r = settleAction(v, act(v, a), a, CLOCK, CTX1)
  expect(r.events).toEqual([{ kind: 'relic', relic: want, by: expect.any(String) }])
  v = r.state
  const mv: HomeAction = { a: 'move', from: { lane: 1, i: 2 }, to: { lane: 1, i: 3 } }
  expect(settleAction(v, act(v, mv), mv, CLOCK, CTX1).events).toEqual([])
  const rm: HomeAction = { a: 'remove', at: { lane: 1, i: 2 } }
  v = settleAction(v, act(v, rm), rm, CLOCK, CTX1).state
  const again = settleAction(v, act(v, a), a, CLOCK, CTX1)
  expect(again.events).toEqual([])
})
it('by: the awake resident nearest the slot', () => {
  // residents at x 0.1, 0.8 and a hidden one at 0.86; slot i 4 is at x 0.86
  const v = threeResidents(fresh(), [0.1, 0.8, 0.86], { hidden: 2 })
  const a: HomeAction = { a: 'build', kind: 'den', at: { lane: 0, i: 4 } }
  const relic = settleAction(v, act(v, a), a, CLOCK, CTX).events.find((e) => e.kind === 'relic')
  expect(relic).toMatchObject({ by: v.residents[1].id })
})
it('the well on chapter 1: chapter 2 from now', () => {
  const v = settleAll(fresh(), [{ a: 'build', kind: 'den', at: { lane: 0, i: 0 } }], CTX)
  const a: HomeAction = { a: 'build', kind: 'well', at: { lane: 2, i: 3 } }
  const r = settleAction(v, act(v, a), a, CLOCK, CTX)
  expect(r.events).toEqual([{ kind: 'chapter', to: 2 }])
  expect(r.state.story).toMatchObject({ chapter: 2, ch2At: CLOCK.now, ch2Season: 'winter' })
})
it('an invite of the first beast hushes and says join', () => {
  const v = chapter2WithTwoRaccoonJoins() // seed 7, dens [3,3], heart 999, story chapter 2, joins 2
  const r = settleAction(v, act(v, { a: 'invite' }), { a: 'invite' }, CLOCK, CTX)
  const id = r.state.residents.at(-1)!.id
  expect(r.events).toEqual([{ kind: 'join', id }])
  expect(r.state.hush).toEqual({ id, until: v.realMs + HUSH_MS })
})
it('two chapters in one tick come one per tick (Review Focus 4)', () => {
  const dig = RELICS.filter((r) => r.from === 'dig').map((r) => r.id)
  const v = { ...fresh(), story: { chapter: 2 as const, relics: ['rusty-spoon', ...dig.slice(0, 9)], ch2At: CLOCK.now, ch2Season: 'winter' as const, peak: 2, firsts: { beast: false, human: false }, unseen: 0 } }
  const later = { now: CLOCK.now + CH3_AFTER_MS, season: 'winter' as const }
  const t1 = tickStory(v, later)
  expect(t1.events.filter((e) => e.kind === 'chapter')).toEqual([{ kind: 'chapter', to: 3 }])
  expect(t1.events).toContainEqual({ kind: 'relic', relic: 'calendar', by: v.residents[0].id })
  const t2 = tickStory(t1.state, later)
  expect(t2.events.filter((e) => e.kind === 'chapter')).toEqual([{ kind: 'chapter', to: 4 }])
  expect(tickStory(t2.state, later).events).toEqual([])
})
```
(`richHome`·`settleAll`·`threeResidents`·`chapter2WithTwoRaccoonJoins`·`buildHushScene`·`addResident`·`byId` 는 각 시험 파일 안의 작은 도우미다. `ACTION_CTX` 는 `{ rules: R, join: JOIN_INPUT, env: ENV, skins: SKINS }`.)

`Snapshot.test.ts` 의 `following a save keeps the save as the truth` 묶음(Task 3)에:

```ts
it('a follow does not carry the hush', () => {
  const cur = { ...village(), hush: { id: 'raccoon-1', until: 99_999 } }
  const next = followSnapshot(cur, toSnapshot(cur, RANGE, SAVED_AT), RANGE)!
  expect(Object.hasOwn(next, 'hush')).toBe(false)
})
```

- [ ] **Step 2: 실패 확인** — `npx vitest run tests/unit/story/Hush.test.ts tests/unit/story/StoryActions.test.ts tests/unit/save/Snapshot.test.ts` → FAIL.
- [ ] **Step 3: 구현** — Interfaces 대로.
- [ ] **Step 4: 확인** — `npm test`(Golden·Pacing·StoryPacing 그대로), 관문 넷.
- [ ] **Step 5: 커밋** — `feat(story): 첫 산짐승·첫 사람이 들어오면 4초 멈춤, 꾸미기 동작 뒤 챕터·유물 정리, 따라가면 멈춤 없음`

### Task 8: 장면 연결 — 챕터 이름, ✨ 풍선, 저장

**Files:**
- Create: `src/domain/story/Caption.ts`, `src/render/ui/ChapterCaption.ts`, `tests/unit/story/Caption.test.ts`, `tests/e2e/helpers.ts`, `tests/e2e/story.spec.ts`
- Modify: `src/render/scenes/VillageScene.ts`, `src/app/global.d.ts`, `tests/e2e/homestead.spec.ts`(도우미를 `helpers.ts` 에서 import 하도록만)

**Interfaces:**
- Consumes: `settleAction`, `tickStory`, `isHushed`, `StoryEvent`(Task 7), `storyClock`(Task 3), `RELICS`·`STORY_TEXT`(Task 1), `SimEnv.relics`·`SimEvent` relic(Task 5).
- Produces:
  - `const CAPTION_MS = 4000`, `const CAPTION_FADE_MS = 400`, `const CAPTION_Y = 0.12`, `captionAlpha(ms: number): number` — `ms < 0` 또는 `ms >= 4000` 이면 0, 0~400 은 0→1 직선, 400~3600 은 1, 3600~4000 은 1→0 직선.
  - `class ChapterCaption { constructor(scene: Phaser.Scene); show(text: string, now: number): void; sync(now: number): string | undefined; destroy(): void }` — 화면 가운데 x, 화면 높이의 `CAPTION_Y`, 풍선과 같은 글꼴의 Phaser `Text`, `DecorLayer` 처럼 카메라 줌을 보정해 화면 좌표에 둔다. 깊이 2_500_000(풍선 2_000_000 위, 꾸미기 UI 3_000_000 아래), 밤 어둡게 없음, 탭 받지 않음. `sync` 는 보이는 글(알파 > 0)을 돌려준다. `show` 가 다시 오면 글을 바꾸고 시간을 새로 센다.
  - `window.__rv` 에 `story?: { chapter: number; relics: string[]; unseen: number }`, `caption?: string`, `hush?: string`(멈춤의 새 주민 id).
  - 씬: `private get storyLive(): boolean`(Global Constraints 정의), `create()` 에서 `storyLive` 면 `env.relics = RELICS` 와 `ChapterCaption` 생성. `decorTap` 은 `applyAction` 뒤 `storyLive` 면 `settleAction(prev, next, action, storyClock(deps.clock), { rules, relics: RELICS, slotX: env.slotX })` 결과로 `setSim` 하고 `handleStory(events)`. `stepSim` 은 SimEvent `relic` 마다(`handleEvent` 의 새 `case`) 그 주민 위에 ✨ 아이콘 풍선(`UI.icons.sparkle`, `BUBBLE_TTL.icon`, 쓰다듬기 하트와 같은 `bubbles.push` — 어둡게 없음)을 넣고, 한 번이라도 있었으면 프레임 끝에 `tickStory` → `handleStory` → `homeChanged`. `refreshContext` 는 `storyLive` 면 `tickStory` 하고 이벤트가 있으면 `handleStory` 와 `homeChanged`. `handleStory`: `chapter` → `caption.show(STORY_TEXT.chapters[to])`, `relic` 에 `by` 가 있으면 ✨ 풍선, `join` → 그림 없음. `pose(i)` 는 `isHushed(sim, r)` 면 `idle` 애니메이션(방향은 도메인의 `facing`).

- [ ] **Step 1: 실패하는 시험** — `tests/unit/story/Caption.test.ts`

```ts
it.each([
  [-1, 0], [0, 0], [200, 0.5], [400, 1], [2000, 1], [3600, 1], [3800, 0.5], [4000, 0], [5000, 0],
])('captionAlpha(%i) = %f', (ms, a) => expect(captionAlpha(ms)).toBeCloseTo(a, 6))
```
`tests/e2e/story.spec.ts`(두 프로젝트. `ROOT`·`AT`·`open`·`openAt`·`putSave`·`demoSave`·`richVillage`·`mode`·`hitKeys`·`tap`·`tapWorld`·`tapSlot`·`stored` 를 `homestead.spec.ts` 에서 `tests/e2e/helpers.ts` 로 옮겨 export 하고 둘 다 import. 동작은 그대로. `mode(page)` 는 이미 `window.__rv.mode` 를 읽는다. 저장된 마을은 언제나 `openAt`/`richVillage` 로 연다 — 주소의 `?at=` 는 구경 마을을 만든다):

```ts
import story from '../../data/dialogue/story.json' with { type: 'json' }
import ui from '../../data/ui.json' with { type: 'json' }

test('a first den: chapter 1, its name for 4 s, the spoon, a sparkle, kept after reload', async ({ page }) => {
  await richVillage(page, { acorn: 999 })
  expect(await page.evaluate(() => window.__rv!.story)).toMatchObject({ chapter: 0, relics: [] })
  await tap(page, 'button')
  await tapSlot(page, 'slot:1:2') // the slot mark takes the tap even with the raccoon on it
  await tap(page, 'item:den')
  await page.waitForFunction(() => window.__rv!.story?.chapter === 1)
  expect(await page.evaluate(() => window.__rv!.story!.relics)).toEqual(['rusty-spoon'])
  await page.waitForFunction((name) => window.__rv!.caption === name, story.chapters[1], { timeout: 2000 })
  await page.waitForFunction((s) => window.__rv!.bubbles.some((b) => b.text === s), ui.icons.sparkle, { timeout: 2000 })
  await page.waitForFunction(() => window.__rv!.caption === undefined, undefined, { timeout: 6000 })
  expect(JSON.parse((await stored(page))!).story).toMatchObject({ chapter: 1, relics: ['rusty-spoon'] })
  await page.reload()
  await page.waitForFunction(() => window.__rv?.ready)
  expect(await page.evaluate(() => window.__rv!.story)).toEqual({ chapter: 1, relics: ['rusty-spoon'], unseen: 1 })
})

test('spectator village: no story, no caption', async ({ page }) => {
  await open(page, '/raccoon-village/?seed=1&n=4')
  expect(await page.evaluate(() => [window.__rv!.story, window.__rv!.caption])).toEqual([undefined, undefined])
})
```

- [ ] **Step 2: 실패 확인** — `npx vitest run tests/unit/story/Caption.test.ts` → FAIL.
- [ ] **Step 3: 구현** — Interfaces 대로. 구경·데모·월페이퍼에서는 `ChapterCaption` 을 만들지 않고 `env.relics` 를 두지 않는다.
- [ ] **Step 4: 확인** — `npm test`, 관문 넷, 빌드 뒤 scratch 설정 e2e 전체 PASS(새 두 시험 포함), `git status --short tests/capture/baseline` 비어 있음.
- [ ] **Step 5: 커밋** — `feat(render): 챕터가 넘어가면 이름 한 단어 4초, 유물을 찾으면 반짝 풍선, 바로 저장`

### Task 9: 유물 아이콘 17개와 책 아이콘

**Files:**
- Create: `data/sprites/ui/relic-<id>.json` 17개, `data/sprites/ui/book.json`, `tests/unit/story/relicIcons.test.ts`

**Interfaces:**
- Consumes: `UI_ICONS`(catalog 가 `data/sprites/ui/*.json` 을 basename 으로 읽음), `RELICS`.
- Produces: 아이콘 키 `relic-<id>`(파일 basename, `id` 필드도 같은 값), `book`.
- 그리는 규칙(기존 `heart`·`acorn`·`glint` 와 같게): 12×12, 테두리 `D: #1e1a17`, 글자 하나짜리 색 역할, 색 6개 이하(테두리 포함), 빛은 왼쪽 위(밝은 역할 하나), 투명은 `.`. 실제 물건을 알아볼 만큼만, 글자·숫자 모양 없음. 구현자가 그린다.

| 파일 | 그림 |
|---|---|
| `relic-rusty-spoon` | 대각선 숟가락, 머리는 녹 갈색, 끝이 한쪽으로 닳음 |
| `relic-calendar` | 네모 종이, 위에 고리 두 개, 칸 점 3×3 중 마지막 줄이 비어 있음 |
| `relic-translator` | 작은 상자, 앞에 격자 구멍, 둥근 단추 하나, 짧은 안테나 |
| `relic-wristwatch` | 둥근 시계판에 바늘 하나, 위아래 줄 |
| `relic-ticket` | 옅은 직사각형 표, 귀퉁이 홈, 화살표 하나 |
| `relic-poster` | 찢긴 종이, 빨간 대각선 줄, 문 모양과 손바닥 점 |
| `relic-keys` | 고리에 열쇠 두 개 |
| `relic-phone` | 검고 둥근 판, 비스듬한 반사 한 줄 |
| `relic-coin` | 둥근 원판, 옆얼굴 볼록 |
| `relic-remote` | 긴 막대, 단추 점 셋 |
| `relic-umbrella` | 접힌 우산, 갈고리 손잡이, 휜 살 하나 |
| `relic-bulb` | 유리 전구, 속 필라멘트, 나사 받침 |
| `relic-speaker` | 네모 상자, 둥근 구멍 무늬 |
| `relic-signal-lens` | 검은 갓 안의 빨간 둥근 유리 |
| `relic-id-card` | 목줄 고리 달린 카드, 색 띠 하나 |
| `relic-fence-wire` | 가시 달린 철사 한 바퀴, 초록 덩굴 잎 |
| `relic-clock-hand` | 끝이 뾰족한 긴 바늘, 대각선 |
| `book` | 덮인 책, 표지에 잎 하나 |

- [ ] **Step 1: 실패하는 시험** — `tests/unit/story/relicIcons.test.ts`

```ts
const ICON_IDS = [...RELICS.map((r) => `relic-${r.id}`), 'book']
it.each(ICON_IDS)('%s: 12x12, outlined, at most 6 colours, at least 20 pixels', (id) => {
  const icon = UI_ICONS[id]
  expect(icon, id).toBeDefined()
  expect(icon.id).toBe(id)
  expect(icon.size).toEqual([12, 12])
  expect(icon.colors.D).toBe('#1e1a17')
  expect(Object.keys(icon.colors).length).toBeLessThanOrEqual(6)
  expect(icon.rows.join('').replace(/\./g, '').length).toBeGreaterThanOrEqual(20)
})
it('no two relic icons are the same picture', () =>
  expect(new Set(RELICS.map((r) => UI_ICONS[`relic-${r.id}`].rows.join('\n'))).size).toBe(17))
```

- [ ] **Step 2: 실패 확인** — `npx vitest run tests/unit/story/relicIcons.test.ts` → FAIL.
- [ ] **Step 3: 그리기** — 18개 파일(위 표, `validateIcon` 이 catalog 로딩 때 검사한다).
- [ ] **Step 4: 확인** — `npm test`, 관문 넷.
- [ ] **Step 5: 커밋** — `feat(art): 유물 아이콘 17개와 도감 책 아이콘`

### Task 10: 도감

**Files:**
- Create: `src/domain/story/BookLayout.ts`, `src/render/ui/RelicBook.ts`, `tests/unit/story/BookLayout.test.ts`
- Modify: `src/domain/homestead/DecorMenu.ts`, `src/domain/story/Story.ts`(`markSeen`), `src/render/ui/DecorLayer.ts`, `src/render/scenes/VillageScene.ts`, `src/app/global.d.ts`
- Test: `tests/unit/homestead/DecorMenu.test.ts`, `tests/unit/homestead/DecorLayout.test.ts`, `tests/unit/story/Story.test.ts`, `tests/e2e/story.spec.ts`

**Interfaces:**
- Consumes: `Box`·`hitAt`·`buttonBox`·`layoutRow`·`counterBoxes`·`slotBox`·`clearOf`·`MIN_TOUCH`(`src/domain/homestead/DecorMenu.ts`), `isPortrait`(`src/domain/village/Lanes.ts`), `RELICS`·`RELIC_TEXT`·`STORY_TEXT`, `UI_ICONS`, `addRelic`. `BookLayout.ts` 의 `View` 는 `{ width: number; height: number }`(DecorMenu 의 `View` 는 export 되지 않는다).
- 배치 근거(다듬기 뒤 실제 상자): 잎 버튼 가로 `(w-60, h-60)`, 세로 `(w-60, 60)`, 48×48. 메뉴 줄은 `x ≤ w - 72`(가로는 아래쪽 `y = h - 76` 부터 위로, 세로는 `y = 60` 부터 아래로). 자원 수는 위 오른쪽 `y 12..48`. 그래서 책 버튼 가로 `(w-60, h-120)`·세로 `(w-60, 120)` 은 잎 버튼·메뉴 줄·자원 수와 겹치지 않는다. 15칸의 땅 점(가로 1920×1080 의 2:4 는 x≈1651, y≈886, 세로 390×844 의 0:4 는 x≈351, y≈456)과도 멀다. 건물 그림이 책 버튼에 닿는 경우를 위해 `DecorLayer.worldBoxes` 는 잎 버튼처럼 책 버튼에서도 `clearOf` 한다.
- Produces:
  - `DecorState` 에 `| { mode: 'book'; pick?: string }`. `DecorTap` 에 `| { t: 'book' } | { t: 'relic'; id: string } | { t: 'panel' }`. `HomeAction` 에 `| { a: 'read' }`.
  - `decorReduce`: `off` 에서 `book` → 그대로. `off` 가 아닌 모드에서 `book` → `book` 모드면 `{ mode: 'on' }`, 아니면 `{ state: { mode: 'book' }, action: { a: 'read' } }`. `book` 모드: `esc`·`outside` → `on`, `button` → `off`(기존 규칙), `relic` → `{ mode: 'book', pick: id }`, 그 밖(`panel`·`slot`·`artifact`·`resident`·`item`) → 그대로.
  - `applyAction(v, { a: 'read' })`: `story.unseen > 0` 이면 `unseen: 0`, 아니면(이야기 없음 포함) `v` 그대로.
  - `tapOf`: `'book'` → `{ t: 'book' }`, `'relic:<id>'` → `{ t: 'relic', id }`, `'panel'`·`'empty:<id>'` → `{ t: 'panel' }`.
  - `markSeen(state: VillageState): VillageState` (Story.ts) — `story.unseen > 0` 이면 0, 아니면 같은 객체. 씬은 `decor.mode === 'book'` 인 동안 매 프레임 부르고 바뀌면 `homeChanged`.
  - `BookLayout.ts`: `BOOK_MAX_W = 520`, `BOOK_PAD = 16`, `BOOK_CELL = 56`, `BOOK_GAP = 8`, `BOOK_TITLE_H = 40`, `BOOK_DETAIL_H = 84`, `BOOK_LINE_CHARS = 22`.
    - `bookBox(view: View): Box` — 키 `'book'`, 48×48. 가로 `{ x: w - 60, y: h - 120 }`, 세로(`isPortrait`) `{ x: w - 60, y: 120 }`.
    - `interface BookLayout { panel: Box; title: Box; cells: Box[]; detail: Box; fontPx: number }`
    - `bookLayout(view: View, ids: readonly string[], found: ReadonlySet<string>): BookLayout` — 설계서 8절 식. `panel.key = 'panel'`, 칸 키는 찾았으면 `relic:<id>`, 아니면 `empty:<id>`, `ids` 순서. `title`·`detail` 키는 `'title'`·`'detail'`.
    - `bookHits(view: View, ids: readonly string[], found: ReadonlySet<string>): Box[]` = `[bookBox(view), buttonBox(view), ...cells, panel]`(앞에서 뒤로).
  - `DecorView` 에 `book?: { unseen: boolean; open?: { layout: BookLayout; chapter: string; text?: RelicText; found: ReadonlySet<string> } }`. `DecorLayer`: `book` 이 있고 모드가 `off` 가 아니면 책 버튼(아이콘 `book`)과, `unseen` 이면 버튼 오른쪽 위 반지름 5 의 `#e0505a` 점. 책 버튼은 컨트롤이다: `boxes` 는 `[button, book, ...row, ...marks, ...buildings]`, `controls` 에 1 을 더하고, `worldBoxes` 는 각 상자를 `clearOf(clearOf(b, button), book)` 한다. 모드가 `book` 이면 줄·칸 표시·자원 수를 숨기고 `RelicBook` 을 그리며 hit 는 `bookHits`, `controlAt` 은 어디서나 true(판 바깥 탭 = `outside`, 주민 탭도 막힘). 책 버튼은 판보다 위 깊이. `book` 이 없으면(이야기 없는 마을) 지금과 같은 상자·그림.
  - `class RelicBook { constructor(scene: Phaser.Scene, icons: Record<string, IconDef>); sync(v: { layout: BookLayout; chapter: string; text?: RelicText; found: ReadonlySet<string>; pick?: string } | undefined): void; destroy(): void }` — 화면 전체 검정 50%, 판, 제목(챕터 이름), 칸(찾은 것은 `relic-<id>` 아이콘을 칸에 맞춰 정수 배율, 못 찾은 것은 30% 빈 네모, 고른 칸은 테두리), 글 칸 세 줄(`fontPx`). 숫자 없음.
  - `window.__rv.book?: { pick?: string }`(모드가 `book` 일 때만).

- [ ] **Step 1: 실패하는 시험** — `tests/unit/story/BookLayout.test.ts`

```ts
const WIDE = { width: 1920, height: 1080 }
const PHONE = { width: 390, height: 844 }
const SMALL = { width: 320, height: 568 }
const IDS = RELICS.map((r) => r.id)
const NONE = new Set<string>()
const inside = (b: Box, v: View) => b.x >= 0 && b.y >= 0 && b.x + b.w <= v.width && b.y + b.h <= v.height
const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

it('bookBox: above the leaf on landscape, below it on portrait', () => {
  expect(bookBox(WIDE)).toEqual({ key: 'book', x: 1860, y: 960, w: 48, h: 48 })
  expect(bookBox(PHONE)).toEqual({ key: 'book', x: 330, y: 120, w: 48, h: 48 })
  for (const v of [WIDE, PHONE, SMALL]) expect(overlap(bookBox(v), buttonBox(v))).toBe(false)
})
it('landscape numbers', () => {
  const L = bookLayout(WIDE, IDS, NONE)
  expect(L.panel).toEqual({ key: 'panel', x: 700, y: 362, w: 520, h: 356 })
  expect(L.cells[0]).toMatchObject({ x: 740, y: 426, w: 56, h: 56 })
  expect(L.cells[16]).toMatchObject({ x: 868, y: 554 })
  expect(L.detail).toMatchObject({ y: 618, h: 84 })
  expect(L.fontPx).toBe(20)
})
it('portrait numbers', () => {
  const L = bookLayout(PHONE, IDS, NONE)
  expect(L.panel).toEqual({ key: 'panel', x: 12, y: 212, w: 366, h: 420 })
  expect(L.cells[0]).toMatchObject({ x: 39, y: 276 })
  expect(L.cells[16]).toMatchObject({ x: 103, y: 468 })
  expect(L.detail).toMatchObject({ y: 532 })
  expect(L.fontPx).toBe(15)
})
it.each([WIDE, PHONE, SMALL])('fits, touch sized, no overlaps, a line of 22 fits (%o) (Review Focus 5)', (v) => {
  const L = bookLayout(v, IDS, NONE)
  expect(L.cells).toHaveLength(17)
  for (const b of [L.panel, ...L.cells]) expect(inside(b, v)).toBe(true)
  for (const c of L.cells) {
    expect(c.w).toBeGreaterThanOrEqual(MIN_TOUCH)
    expect(c.h).toBeGreaterThanOrEqual(MIN_TOUCH)
    expect(overlap(c, L.title) || overlap(c, L.detail)).toBe(false)
  }
  for (let i = 0; i < 17; i++) for (let j = i + 1; j < 17; j++) expect(overlap(L.cells[i], L.cells[j])).toBe(false)
  expect(L.fontPx * BOOK_LINE_CHARS).toBeLessThanOrEqual(L.panel.w - 2 * BOOK_PAD)
  const hits = bookHits(v, IDS, NONE)
  const b = bookBox(v)
  expect(hitAt(hits, b.x + 1, b.y + 1)?.key).toBe('book')
})
it('found cells are relic:, the others empty:', () => {
  const L = bookLayout(WIDE, IDS, new Set(['coin']))
  expect(L.cells.filter((c) => c.key.startsWith('relic:')).map((c) => c.key)).toEqual(['relic:coin'])
  expect(L.cells.filter((c) => c.key.startsWith('empty:'))).toHaveLength(16)
})
```
`DecorLayout.test.ts` 의 `describe('clearOf')` 안에(`grounds(v)` 가 거기 있다. `inside`·`overlap`·`keys`·`PHONE`·`WIDE` 는 파일 위쪽):

```ts
it.each([PHONE, WIDE])('the book button clears every slot, the menu row and the counters (%o)', (v) => {
  const book = bookBox(v)
  const slots = grounds(v).map((g) => slotBox(g.key, g.x, g.y))
  expect(slots).toHaveLength(15)
  for (const s of slots) expect(overlap(book, s)).toBe(false)
  for (const n of [2, 6, 8]) for (const r of layoutRow(keys(n), v, buttonBox(v))) expect(overlap(book, r)).toBe(false)
  for (const c of counterBoxes(v)) expect(overlap(book, c)).toBe(false)
  expect(overlap(book, buttonBox(v))).toBe(false)
  expect(inside(book, v)).toBe(true)
})
```
`DecorMenu.test.ts` 에:

```ts
describe('the book', () => {
  const at12 = at(1, 2) // `at(lane, i)` is the file's SlotRef helper
  it.each<[DecorState, DecorTap, ReturnType<typeof decorReduce>]>([
    [{ mode: 'off' }, { t: 'book' }, { state: { mode: 'off' } }],
    [{ mode: 'on' }, { t: 'book' }, { state: { mode: 'book' }, action: { a: 'read' } }],
    [{ mode: 'build', at: at12 }, { t: 'book' }, { state: { mode: 'book' }, action: { a: 'read' } }],
    [{ mode: 'book' }, { t: 'book' }, { state: { mode: 'on' } }],
    [{ mode: 'book' }, { t: 'esc' }, { state: { mode: 'on' } }],
    [{ mode: 'book' }, { t: 'outside' }, { state: { mode: 'on' } }],
    [{ mode: 'book' }, { t: 'button' }, { state: { mode: 'off' } }],
    [{ mode: 'book' }, { t: 'relic', id: 'coin' }, { state: { mode: 'book', pick: 'coin' } }],
    [{ mode: 'book', pick: 'coin' }, { t: 'panel' }, { state: { mode: 'book', pick: 'coin' } }],
    [{ mode: 'book' }, { t: 'slot', at: at12 }, { state: { mode: 'book' } }],
  ])('%o + %o', (s, tap, want) => expect(decorReduce(s, tap, [])).toEqual(want))
  it('tapOf', () => {
    expect(tapOf('book')).toEqual({ t: 'book' })
    expect(tapOf('relic:coin')).toEqual({ t: 'relic', id: 'coin' })
    expect(tapOf('panel')).toEqual({ t: 'panel' })
    expect(tapOf('empty:coin')).toEqual({ t: 'panel' })
  })
  it('read clears unseen once', () => {
    const v0 = village({ artifacts: [den(0)] })
    const v = { ...v0, story: { ...deriveStory(v0.home, v0.residents, { now: 0, season: 'winter' }), unseen: 2 } }
    expect(applyAction(v, { a: 'read' }, ctx).story!.unseen).toBe(0)
    const seen = { ...v, story: { ...v.story, unseen: 0 } }
    expect(applyAction(seen, { a: 'read' }, ctx)).toBe(seen)
    const bare = village()
    expect(applyAction(bare, { a: 'read' }, ctx)).toBe(bare)
  })
})
```
`Story.test.ts` 에:

```ts
it('a relic found while the book is open is shown and stays seen (Review Focus 3)', () => {
  const v0 = ensureStory(createHomeVillage(3, JOIN_INPUT, R), W)
  const open = { ...v0, story: { ...v0.story!, unseen: 0 } }
  const found = { ...open, story: addRelic(open.story!, 'coin') }
  expect(found.story!.unseen).toBe(1)
  const seen = markSeen(found)
  expect(seen.story!.unseen).toBe(0)
  expect(markSeen(seen)).toBe(seen)
  expect(markSeen(createHomeVillage(3, JOIN_INPUT, R))).toEqual(createHomeVillage(3, JOIN_INPUT, R))
  expect(bookLayout({ width: 1920, height: 1080 }, RELICS.map((r) => r.id), new Set(seen.story!.relics)).cells.map((c) => c.key)).toContain('relic:coin')
})
```
`story.spec.ts` 에(두 프로젝트):

```ts
test('the book opens from decor mode, shows the spoon, and closes three ways', async ({ page, viewport }) => {
  await richVillage(page, { acorn: 999 })
  await tap(page, 'button')
  await tapSlot(page, 'slot:1:2')
  await tap(page, 'item:den')
  await page.waitForFunction(() => window.__rv!.story?.relics.length === 1)
  // decor mode is still on after the build
  await tap(page, 'book')
  expect(await mode(page)).toBe('book')
  expect(await page.evaluate(() => window.__rv!.story!.unseen)).toBe(0)
  const boxes = await page.evaluate(() => window.__rv!.hit)
  const cells = boxes.filter((b) => /^(relic|empty):/.test(b.key))
  expect(cells).toHaveLength(17)
  expect(cells.filter((b) => b.key.startsWith('relic:')).map((b) => b.key)).toEqual(['relic:rusty-spoon'])
  for (const b of cells) {
    expect(Math.min(b.w, b.h)).toBeGreaterThanOrEqual(44)
    expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= viewport!.width && b.y + b.h <= viewport!.height).toBe(true)
  }
  await tap(page, 'relic:rusty-spoon')
  expect(await page.evaluate(() => window.__rv!.book?.pick)).toBe('rusty-spoon')
  await page.keyboard.press('Escape')
  expect(await mode(page)).toBe('on')
  await tap(page, 'book')
  await tap(page, 'book')
  expect(await mode(page)).toBe('on')
  await tap(page, 'book')
  await page.mouse.click(4, Math.round(viewport!.height / 2))
  expect(await mode(page)).toBe('on')
})
```

```ts
test('the book button never covers a slot, a building or the menu row', async ({ page }) => {
  await openAt(page, ROOT)
  await tap(page, 'button')
  await tapSlot(page, 'slot:2:2')
  await expect.poll(() => hitKeys(page)).toContain('item:den')
  const hit = await page.evaluate(() => window.__rv!.hit.map((h) => ({ ...h })))
  type B = (typeof hit)[number]
  const overlap = (a: B, b: B): boolean =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  const book = hit.find((h) => h.key === 'book')!
  const others = hit.filter((h) => /^(slot|artifact|item):/.test(h.key) || h.key === 'button')
  expect(others.filter((h) => /^(slot|artifact):/.test(h.key))).toHaveLength(15)
  for (const o of others) expect(overlap(book, o), o.key).toBe(false)
})
```
(`mode(page)` 는 `helpers.ts` 로 옮긴 기존 도우미, `window.__rv.mode` 를 읽는다. 위 시험은 `homestead.spec.ts` 의 `the menu row and the button never cover a slot or a building` 과 같은 방법이다. 건물이 있는 칸은 Task 11 의 데모 저장 시험이 본다.)

- [ ] **Step 2: 실패 확인** — `npx vitest run tests/unit/story/BookLayout.test.ts tests/unit/homestead/DecorMenu.test.ts tests/unit/homestead/DecorLayout.test.ts tests/unit/story/Story.test.ts` → FAIL.
- [ ] **Step 3: 구현** — Interfaces 대로. 씬은 `storyLive` 이고 `story` 가 있을 때만 `DecorView.book` 을 채운다. 다른 탭이 저장을 쥐어 꾸미기가 꺼지면(`owner.decor === false`) 지금처럼 모드가 `off` 가 되어 판도 닫힌다. `Esc` 는 기존 키 처리가 `{ t: 'esc' }` 를 보낸다.
- [ ] **Step 4: 확인** — `npm test`, 관문 넷, 빌드 뒤 scratch 설정 e2e 전체 PASS, 기준 그림 그대로.
- [ ] **Step 5: 커밋** — `feat(ui): 꾸미기 모드의 도감 — 책 버튼, 유물 17칸, 이름·오해·흔적 세 줄`

### Task 11: e2e 마무리와 캡처

**Files:**
- Modify: `tests/e2e/story.spec.ts`, `scripts/capture-sheet.ts`

**Interfaces:**
- Consumes: 앞 작업 전부, `__rv.story`·`__rv.hush`·`__rv.hit`.
- Produces: `npm run capture:sheet -- --relics` → `captures/relics.png`(1920×1080, 17개를 다 찾은 도감, 고른 칸 없음). `--book` → `captures/book-desktop.png`, `captures/book-mobile.png`(5개 `rusty-spoon`·`calendar`·`coin`·`keys`·`umbrella` 를 찾고 `coin` 을 고름). 둘 다 `--decor` 처럼 데모 마을 스냅숏에 `story`(챕터 3)를 얹어 저장으로 넣고 `?at=` 없는 주소 + 시험 훅 시계로 연 뒤 잎 버튼 → 책 버튼을 누른다.

- [ ] **Step 1: e2e 더하기** — `story.spec.ts`(두 프로젝트):

```ts
test('an M2c save without a story opens as chapter 2 with the spoon unseen; the book clears its buildings', async ({ page }) => {
  const raw = await demoSave(page) // the demo village (spectator, `?demo=full&at=`) as a save
  expect(JSON.parse(raw).story).toBeUndefined()
  await putSave(page, raw)
  await openAt(page, ROOT)
  expect(await page.evaluate(() => window.__rv!.story)).toEqual({ chapter: 2, relics: ['rusty-spoon'], unseen: 1 })
  expect(await page.evaluate(() => window.__rv!.residents.length)).toBe(12)
  await tap(page, 'button')
  const hit = await page.evaluate(() => window.__rv!.hit.map((h) => ({ ...h })))
  const book = hit.find((h) => h.key === 'book')!
  for (const w of hit.filter((h) => /^(slot|artifact):/.test(h.key)))
    expect(book.x < w.x + w.w && w.x < book.x + book.w && book.y < w.y + w.h && w.y < book.y + book.h, w.key).toBe(false)
})

test('the first beast hushes the village for 4 s, then everyone goes on', async ({ page }) => {
  await openAt(page, ROOT)
  const snap = await page.evaluate(() => window.__rv!.snapshot())
  await putSave(page, JSON.stringify({
    ...snap,
    inventory: { acorn: 0, glint: 0, heart: 999 },
    artifacts: [
      { kind: 'den', lane: 0, i: 0, stage: 3, spent: 0 },
      { kind: 'den', lane: 0, i: 1, stage: 3, spent: 0 },
    ],
    story: { chapter: 2, relics: ['rusty-spoon'], ch2At: Date.now(), ch2Season: 'spring', peak: 6, firsts: { beast: false, human: false }, unseen: 0 },
  }))
  await openAt(page, ROOT)
  await tap(page, 'button')
  for (let n = 0; n < 3; n++) {
    await tapWorld(page, 'artifact:0:0', 'artifact') // a resident in front may take a tap first
    await tap(page, 'item:invite')
    await expect.poll(() => page.evaluate(() => window.__rv!.residents.length)).toBe(n + 2)
  }
  const id = await page.evaluate(() => window.__rv!.residents.at(-1)!.id)
  expect(id).toMatch(/-j3$/)
  expect(id.startsWith('raccoon-')).toBe(false)
  expect(await page.evaluate(() => window.__rv!.hush)).toBe(id)
  const x0 = await page.evaluate(() => window.__rv!.residents[0].x)
  await page.waitForTimeout(1000)
  expect(await page.evaluate(() => window.__rv!.residents[0].x)).toBe(x0)
  await page.waitForFunction(() => window.__rv!.hush === undefined, undefined, { timeout: 5000 })
})

test('spectator parameters: no book button even in a demo village', async ({ page }) => {
  await open(page, '/raccoon-village/?demo=full&seed=1')
  expect((await hitKeys(page)).includes('book')).toBe(false)
  expect(await page.evaluate(() => window.__rv!.story)).toBeUndefined()
})
```
(테스트 훅 시계 `AT = '2026-04-10T12:00'` 은 봄이라 `ch2Season: 'spring'` 이면 챕터 3 으로 넘어가지 않는다. 첫 초대 두 번은 1·2번째 합류라 너구리다.)

- [ ] **Step 2: 캡처 플래그** — `scripts/capture-sheet.ts` 에 `--relics`·`--book`(Produces 대로), 맨 위 사용법 주석에 두 줄.
- [ ] **Step 3: 확인** — 빌드 뒤 scratch 설정 e2e 전체 PASS, `git status --short tests/capture/baseline` 비어 있음, `npm run capture:sheet -- --relics`, `-- --book` 을 돌려 세 파일을 열어 본다: 아이콘 17개가 알아볼 만하고 서로 다르다, 세로 판이 화면 안이고 글 세 줄이 잘리지 않는다, 숫자가 어디에도 없다.
- [ ] **Step 4: 커밋** — `test(e2e): 옛 저장 챕터 2, 첫 산짐승 멈춤, 구경 마을 책 버튼 없음; 캡처 --relics --book`

### Task 12: 문서

**Files:**
- Modify: `docs/decisions.md`, `docs/03-gameplay-design.md`(입력 목록에 "도감 보기", 챕터·유물 문단), `docs/09-roadmap.md`(M3 줄: M3a 끝, 남은 M3b~M3e·M3n), `docs/10-open-questions.md`(14번 "M3a 에서 Claude 가 정한 것 11개 — 사장님 확인 대기", 설계서 11절 목록을 그대로), `README.md`(M3a 한 줄), `CLAUDE.md`(명령의 `capture:sheet` 줄에 `--relics|--book`, "모드와 저장" 에 `story` 필드와 "이야기가 도는 마을" 한 줄)
- Create: `docs/metrics/M3a.md`

- [ ] **Step 1: 결정 기록** — `decisions.md` 에 행을 더한다: 챕터 조건(7일 규칙 포함), 유물 = `relic`(건물 `artifact` 와 구분), 유물 굴림이 시뮬 난수와 따로인 이유, 이야기는 플레이 모드 저장 마을에서만, 저장 `v: 1` + 선택 `story`·옛 저장은 불러올 때 채움, 멈춤은 저장하지 않음, 책 버튼 위치(가로 위·세로 아래), `relics` 세 값. 모두 "Claude 가 정함, 사장님 확인 대기".
- [ ] **Step 2: 측정 기록** — `docs/metrics/M3a.md`: 최종 `relics` 세 값, Task 6 의 시드별 표(유물 10개 날·챕터 3·4 날·다 채운 날, 다 지은 마을의 10개 날), 시도한 값 표.
- [ ] **Step 3: 확인, 커밋** — 린트. `docs: M3a 챕터와 발굴 결정·값·사용법`

## 남겨 둔 것

번역 자막(M3b), 절기·기념일(M3c), 소리(M3d), 세계관 속마음 줄(M3e), 주민 이름(M3n), 챕터 5 이후, 유물 기능·장착, 방치 보상의 유물, 환승역 전광판.
