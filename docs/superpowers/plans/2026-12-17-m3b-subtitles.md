# M3b 번역 자막 Implementation Plan

> **For agentic workers:** superpowers 플러그인이 실리지 않은 세션에서는 이 계획을 손으로 따른다(작업마다 서브에이전트 구현 → 리뷰 → 기록). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 번역기 유물(`translator`)을 가진 마을에서 말을 하는 듀엣의 말풍선 절반쯤에 한국어 자막 한 줄이 붙는다. 구경 마을·저장 없는 `/w/`·기준 그림·시뮬 난수 소비는 하나도 바뀌지 않는다.

**Architecture:** 자막 고르기는 도메인 순수 함수(`src/domain/speech/Subtitles.ts`)로, 듀엣 id·걸음 수의 해시로 정한다(시뮬 `rng` 를 쓰지 않는다). 씬은 `speak` 이벤트를 받아 종족어를 지금처럼 만든 뒤, 번역기 마을이면 `subtitle` 을 풍선에 얹는다. 그리기는 `BubbleLayer` 슬롯에 자막용 `Text` 하나를 더해 같은 풍선 안에 두 줄로 그린다. 글은 `data/dialogue/subtitles.json`, 확률은 `data/economy.json`.

**Tech Stack:** Phaser 4.2.1, TypeScript strict, Vite, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-17-m3b-subtitles-design.md`

**브랜치:** `feat/m3b-subtitles` 를 main `4d17b18` 에서 딴다. PR 은 CI 가 초록이면 main 에 합친다(사장님의 기존 지시 "CI 통과하면 바로 main 에 머지"). 이 계획이 이미 있는 코드로 쓰는 것:
- `src/domain/village/Simulation.ts`: `SimEvent` 의 `{ kind: 'speak'; id: string; duet: Duet }`. `SPEAKING = ['greet', 'chat', 'groom', 'makeUp']`. 듀엣 시작 때 a(`step 0`), 그 뒤 `stepDuet` 가 `duet.step % 2 === 0 ? duet.a : duet.b` 로 낸다. 듀엣 id 는 `duet-<n>`.
- `src/domain/speech/Voice.ts` `speak(voice, mood, rng)`; `src/domain/speech/Bubbles.ts` `Bubble`·`BUBBLE_TTL`(speech 2500)·`BubbleQueue`; `src/render/ui/BubbleLayer.ts` 슬롯 풀 6(`g`·`t`·`textId`·`shape`), `FONT`, `TEXT_PX 14`, `WRAP_PX 150`, `PAD_X 8`, `PAD_Y 5`.
- `src/render/scenes/VillageScene.ts`: `handleEvent` 의 `speak` 가지(`MOOD_OF[ev.duet.type]`, `speak(SPECIES[...].voice, mood, this.deps.rng)`, `this.bubbles.push({ residentId, kind: 'speech', text, ttlMs: BUBBLE_TTL.speech }, now)`), `private rules?: EconomyRules`(저장·읽기 전용·데모 마을에만 있고 구경 마을에는 없다), `this.sim.story?.relics`.
- `src/domain/story/RelicData.ts` `lineProblem(line, forbidden)`(22자, 숫자·이모지·금지어), `src/domain/speech/Thoughts.ts` `MAX_CHARS`·`isEmoji`. `src/domain/sprites/catalog.ts` 가 데이터 JSON 을 import 해 검증기로 싣는다(`RELIC_TEXT`, `STORY_TEXT`, `FORBIDDEN`).
- `src/domain/economy/Rules.ts` `EconomyRules`·`validateRules`(`relics` 0~1 검사가 본보기), `tests/unit/economy/fixtures.ts` `TEST_RULES`, `tests/unit/economy/Rules.test.ts`(`eco()`·`art()` 사본으로 깨뜨려 던짐 확인).
- `src/domain/rng.ts` `mulberry32(seed)`.
- `tests/e2e/helpers.ts`: `ROOT`, `AT`, `KEY`, `open`, `openAt`(`window.__rvTest = { at }`), `putSave`, `demoSave`, `stored`. `tests/e2e/story.spec.ts` 가 `__rv.story`·`__rv.bubbles` 를 읽는 본보기. `scripts/capture-sheet.ts` `openDemoSave(browser, base, view, edit)`·`shootBook`(`story` 를 `ch2At: Date.parse(AT)`, `ch2Season: 'spring'`, `firsts: { beast: true, human: true }`, `unseen: 0`, `peak` 계산식으로 채운다), `--relics`·`--book` 플래그, `VIEWS`.
- `src/app/global.d.ts` `__rv.bubbles: Bubble[]`(필드가 늘면 그대로 보인다).

## Global Constraints

- `src/domain/**` 는 Phaser·DOM·localStorage 를 import 하지 않고 `Date.now()` 를 부르지 않는다. 순수 TS, TDD(RED→GREEN→REFACTOR), 도메인 커버리지 90%+ (`npm run test:cov`).
- 한국어 문자열은 `data/dialogue/*.json` 에만. 코드와 시험 코드에 한국어 글자를 쓰지 않는다 — 시험은 JSON 을 읽거나 `'\uac00'` 같은 이스케이프를 쓴다. 자막에 숫자·이모지·금지어 없음.
- 시뮬 난수(`deps.rng`) 소비 순서 불변: 자막은 해시로만. `tests/unit/village/SpectatorGolden.test.ts` 는 고치지 않고 통과한다. 기준 그림은 하나도 바뀌지 않는다: 매 작업 끝에 `git status --short tests/capture/baseline` 이 비어 있어야 한다.
- 저장 형식 변경 없음. 경제 값은 `data/economy.json` 에만(`subtitles.chance`). 단위 시험은 살아 있는 경제 값에 기대지 않는다(`TEST_RULES`).
- 자막은 `kind: 'speech'` 풍선에만. 속마음·아이콘 풍선, `BubbleQueue` 의 우선순위·축출 규칙은 그대로.
- 관문(작업마다, 완료 보고 전에 실제 출력 확인): `npm test`, `npx tsc --noEmit`, `npm run build`, `npm run lint`. e2e 는 이 클라우드 컨테이너에서 `npm run build && npm run e2e` 로 그대로 돌린다(포트 4173, `webServer` 가 preview 를 띄운다). `--update-snapshots`(`npm run capture`)는 쓰지 않는다.
- 커밋: 작업 하나에 커밋 하나(수정 라운드는 추가 커밋), 한국어, conventional prefix(`feat:`·`test:`·`docs:`). 메시지 끝에 하네스가 주는 `Co-Authored-By:`·`Claude-Session:` 줄. 파일은 이름으로 스테이징(`git add -A` 금지). 서브에이전트는 push 하지 않는다(컨트롤러가 한다).
- 모델 배분: 구현 Sonnet, 작업 리뷰 Sonnet, 최종 리뷰 Opus.

## Review Focus

1. 번역기 없는 마을(챕터 0~3 저장, 구경 마을, 저장 없는 `/w/`)에서 `subtitle` 이 하나도 붙지 않고, `BubbleLayer` 가 그리는 풍선이 지금과 같은 크기·위치다(자막 `Text` 는 숨김, 풍선 높이 계산에 0 으로 들어간다). → Task 3 단위·e2e 2·3.
2. 같은 듀엣 안에서 a 의 말(짝수 걸음)과 b 의 답(홀수 걸음)이 같은 주고받기 쌍의 a·b 줄이다. → Task 2 시험 `same exchange`.
3. `speak` 가지의 `this.deps.rng` 호출 수가 자막 유무와 상관없이 같다. → Task 3 에서 `subtitleFor` 는 `speak` 뒤에, rng 를 받지 않는다(시그니처로 보장).
4. 자막 있는 풍선의 `ttlMs` 만 3500 이고 `BubbleQueue.alphaOf` 가 그 값으로 페이드한다. → Task 2 `Bubbles.test.ts`.
5. 모바일(390×844)에서 자막 때문에 넓어진 풍선이 화면 가장자리 안에 들어온다(기존 `Clamp` 가 `w` 를 쓴다). → Task 4 캡처 `subtitles-mobile.png` 사람 확인.

---

### Task 1: 자막 데이터·검증기·확률 값

**Files:**
- Create: `data/dialogue/subtitles.json`, `src/domain/speech/Subtitles.ts`(검증기 부분), `tests/unit/speech/Subtitles.test.ts`(검증기 부분), `tests/unit/speech/subtitlesData.test.ts`
- Modify: `src/domain/story/RelicData.ts`(`lineProblem` 셋째 인자 `max = MAX_CHARS`), `src/domain/sprites/catalog.ts`(`SUBTITLES`), `src/domain/economy/Rules.ts`(`subtitles: { chance: number }` + 0~1 검사), `data/economy.json`(`"subtitles": { "chance": 0.5 }`), `tests/unit/economy/fixtures.ts`(`subtitles: { chance: 0.5 }`), `tests/unit/economy/Rules.test.ts`(없음·범위 밖 던짐)

**Interfaces:**
- `export const SUBTITLE_TYPES = ['greet', 'chat', 'groom', 'makeUp'] as const; export type SubtitleType = (typeof SUBTITLE_TYPES)[number]`
- `export type Exchange = readonly [a: string, b: string]`
- `export interface SubtitlesData { readonly [K in SubtitleType]: readonly Exchange[] }` (mapped type 이 interface 로 안 되면 `type`)
- `export const SUBTITLE_MAX_CHARS = 14; export const MIN_EXCHANGES = 8`
- `export function validateSubtitles(data: unknown, forbidden: readonly string[]): SubtitlesData` — 객체가 아니면, 네 종류 가운데 빠지면(`subtitles: missing <type>`), 쌍이 8개 미만이면(`subtitles: <type> needs >= 8 exchanges`), 쌍이 문자열 둘이 아니면, 줄이 `lineProblem(line, forbidden, SUBTITLE_MAX_CHARS)` 에 걸리면(`subtitles: <type>[i].<a|b> <problem>`), 파일 전체에 같은 줄이 둘이면(`subtitles: duplicate line`) 던진다. 여분의 키는 무시하고 네 종류만 돌려준다.
- `lineProblem(line, forbidden, max = MAX_CHARS)`: `[...line].length > max` 이면 `'long'`. 기존 호출 둘은 인자 둘 그대로.
- catalog: `import subtitlesJson from '../../../data/dialogue/subtitles.json'`, `export const SUBTITLES = validateSubtitles(subtitlesJson, FORBIDDEN)`.
- `EconomyRules.subtitles: { chance: number }`; `validateRules` 는 `relics` 검사 바로 뒤에 `if (!isObj(rest.subtitles)) return bad('subtitles must be an object')`, `chance` 가 숫자 아니거나 0~1 밖이면 `bad('subtitles.chance must be in 0..1')`.
- 데이터는 설계서 5절 표 그대로(한 글자도 바꾸지 않는다). 순서도 표 순서.

- [ ] **Step 1: 실패하는 시험** — `tests/unit/speech/Subtitles.test.ts`(검증기: 좋은 데이터 통과, 종류 빠짐, 7쌍, 셋짜리 쌍, 빈 줄, 15자, 숫자, 이모지(`'\u{1F600}'`), 금지어(`FORBIDDEN[0]` 을 넣어 만든 줄), 중복 줄 각각 던짐·메시지), `tests/unit/speech/subtitlesData.test.ts`(실제 파일: `validateSubtitles(SUBTITLES, FORBIDDEN)` 통과, 네 종류 각 `>= 8`, 줄마다 `[...line].length <= 14`), `Rules.test.ts` 두 case. 시험 데이터의 좋은 줄은 `'\uac00'` 반복 같은 이스케이프로만 만든다.
- [ ] **Step 2: GREEN** — 데이터·검증기·catalog·Rules·fixtures.
- [ ] **Step 3: 관문** — `npm test`, `npx tsc --noEmit`, `npm run lint`. `Pacing.test.ts`·`StoryPacing.test.ts` 가 그대로 통과(확률 값 추가는 시뮬에 영향 없음).
- [ ] **Step 4: 커밋** — `feat(m3b): 자막 데이터·검증기·subtitles.chance`

### Task 2: 자막 고르기와 풍선 필드

**Files:**
- Modify: `src/domain/speech/Subtitles.ts`(`subtitleFor`), `src/domain/speech/Bubbles.ts`(`Bubble.subtitle?: string`, `BUBBLE_TTL_SUBTITLED`), `tests/unit/speech/Subtitles.test.ts`, `tests/unit/speech/Bubbles.test.ts`

**Interfaces:**
- `export function subtitleFor(data: SubtitlesData, duet: { id: string; type: string; step: number }, chance: number): string | undefined`
  - `type` 이 `SUBTITLE_TYPES` 에 없으면 `undefined`.
  - `const seedOf = (id: string, salt: number) => (fnv1a(id) ^ Math.imul(salt, 0x9e3779b1)) >>> 0`; `fnv1a` 는 32비트 FNV-1a(`h = 0x811c9dc5; for each UTF-16 code unit: h ^= c; h = Math.imul(h, 0x01000193)`; `>>> 0`).
  - 붙일지: `mulberry32(seedOf(id, step))() < chance` 아니면 `undefined`. `chance 1` 이면 항상(값은 `< 1`), `chance 0` 이면 절대.
  - 쌍: `const list = data[type]; const k = Math.floor(mulberry32(seedOf(id, 1000 + Math.floor(step / 2)))() * list.length)`; 돌려주는 줄은 `list[k][step % 2]`.
- `Bubbles.ts`: `subtitle?: string` 필드(주석: speech 에만), `export const BUBBLE_TTL_SUBTITLED = BUBBLE_TTL.speech + 1000`.

- [ ] **Step 1: 실패하는 시험** — `subtitleFor`: 종류 밖(`'quarrel'`) → undefined; `chance 0` → 20걸음 모두 undefined; `chance 1` → 20걸음 모두 문자열이고 데이터 안의 줄; 같은 입력 두 번 → 같은 값; `chance 1` 에서 걸음 0·1 은 같은 쌍의 `[0]`·`[1]`, 걸음 2·3 도 같은 쌍끼리(쌍 번호는 달라도 됨); `chance 0.5` 로 `duet-0`~`duet-399` 걸음 0 에 붙은 수가 120~280; 다른 id 끼리 걸음 0 의 쌍 번호가 전부 같지는 않다. 시험용 데이터는 이스케이프 줄로 종류마다 8쌍(`'\uac00'` 뒤에 라틴 번호를 붙여 구분해도 된다 — 숫자는 검증기만 막고 `subtitleFor` 는 검증하지 않는다).
  `Bubbles.test.ts`: `subtitle` 과 `ttlMs: BUBBLE_TTL_SUBTITLED` 로 넣은 풍선이 `tick` 결과에 필드 그대로 남고, `alphaOf` 가 3500 기준으로 3300ms 에 0.8 쯤(`(3500-3300)/250 = 0.8`)이다; `BUBBLE_TTL_SUBTITLED` 는 3500.
- [ ] **Step 2: GREEN**
- [ ] **Step 3: 관문** — `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run test:cov` 로 `src/domain` 90%+ 확인.
- [ ] **Step 4: 커밋** — `feat(m3b): subtitleFor 해시 선택·풍선 subtitle 필드`

### Task 3: 그리기와 씬 연결

**Files:**
- Modify: `src/render/ui/BubbleLayer.ts`, `src/render/scenes/VillageScene.ts`

**Interfaces:**
- `BubbleLayer` 슬롯에 `sub: Phaser.GameObjects.Text`(생성 때 `fontFamily: FONT, fontSize: '11px', color: SUB_COLOR`, origin 0.5, depth `DEPTH + 1`, 숨김). 상수 `SUB_PX = 11`, `SUB_COLOR = '#6b665e'`, `SUB_GAP = 2`.
- `draw`: `s.textId !== b.id` 일 때 `sub` 도 갈아 끼운다 — `b.subtitle` 이 있으면 `setText(`(${b.subtitle})`)`·`setWordWrapWidth(WRAP_PX, true)`·`setAlign('center')`·보임, 없으면 `setText('')`·숨김. `const subH = b.subtitle ? s.sub.height + SUB_GAP : 0`, `const w = Math.max(s.t.width, b.subtitle ? s.sub.width : 0) + (icon ? 0 : PAD_X * 2)`, `const h = s.t.height + subH + (icon ? 0 : PAD_Y * 2)`. 종족어 `t` 는 `cy - subH / 2`, 자막 `sub` 는 `cy + s.t.height / 2 + SUB_GAP / 2 + s.sub.height / 2`... (가운데 맞춤: 두 글을 합친 블록이 풍선 가운데에 오게. 자막 없으면 `t` 는 정확히 `cy` 라 지금과 같다). `sub` 의 alpha·visible 은 `t` 와 같이, 단 `b.subtitle` 없으면 숨김. `sync` 의 빈 슬롯 숨김과 `destroy` 에 `sub` 추가.
- `VillageScene.handleEvent` `speak`: 종족어 `text` 를 만든 **뒤**,
  ```ts
  const subtitle =
    this.rules && this.sim.story?.relics.includes('translator')
      ? subtitleFor(SUBTITLES, ev.duet, this.rules.subtitles.chance)
      : undefined
  this.bubbles.push(
    { residentId: ev.id, kind: 'speech', text, ttlMs: subtitle ? BUBBLE_TTL_SUBTITLED : BUBBLE_TTL.speech, ...(subtitle ? { subtitle } : {}) },
    now,
  )
  ```
  `subtitle` 키는 있을 때만 넣는다(`__rv.bubbles` 의 모양과 기존 e2e `toEqual` 보호).

- [ ] **Step 1: 구현** (렌더는 단위 시험 대상이 아니다. 도메인은 Task 2 가 덮는다.)
- [ ] **Step 2: 관문** — `npm test`, `npm run build`, `npm run lint`, `npm run e2e`(기존 72개 그대로 통과, 기준 그림 비교 포함), `git status --short tests/capture/baseline` 비어 있음.
- [ ] **Step 3: 눈으로** — `npm run preview` 를 띄우고 Playwright 로 데모 저장에 챕터 4 `story` 를 넣은 마을(`__rvTest = { at, speed: 8 }`)을 열어 자막 있는 풍선 스크린샷 1장을 scratch 에 찍어 본다(컨트롤러 확인용. 저장소에 넣지 않는다).
- [ ] **Step 4: 커밋** — `feat(m3b): 번역기 마을의 말풍선에 자막 그리기`

### Task 4: e2e 와 캡처

**Files:**
- Create: `tests/e2e/subtitles.spec.ts`
- Modify: `tests/e2e/helpers.ts`(`openAt(page, url, speed?)` — `speed` 가 있으면 `window.__rvTest = { at, speed }`; 새 helper `storySave(page, story)`: `demoSave` 에 `shootBook` 식으로 채운 `story` 를 얹은 문자열), `scripts/capture-sheet.ts`(`--subtitles`; `openDemoSave(..., speed?)`; 데스크톱 1920×1080·모바일 390×844 로 자막 있는 풍선이 뜰 때까지 `waitForFunction`(60초) 뒤 `captures/subtitles-desktop.png`·`subtitles-mobile.png`), 헤더 주석·`CLAUDE.md`·`README.md` 의 캡처 명령 줄은 Task 5 에서.

**Interfaces:**
- `storySave(page, story: { chapter: number; relics: string[] }): Promise<string>` — `demoSave` 결과에 `story: { ...story, ch2At: Date.parse(AT), ch2Season: 'spring', firsts: { beast: true, human: true }, unseen: 0, peak }` (`peak` 는 `artifacts.reduce((n, a) => n + (a.stage ?? 1), 0)`). 챕터 4 + 유물 3개는 불러올 때 넘어가지 않는다(챕터 4 가 끝). 챕터 3 + 유물 2개도 넘어가지 않는다(10개 미만).
- 시험(설계서 8절): (1) 번역기 마을 `speed 8`: 60초 안에 `bubbles.some(b => b.kind === 'speech' && typeof b.subtitle === 'string')`, 그 자막이 `subtitles.json` 의 줄 집합에 있음(JSON 을 `with { type: 'json' }` 로 import), `ttlMs` 3500. (2) 챕터 3 마을 `speed 8`: 말풍선을 세 번 보는 동안(`waitForFunction` 으로 speech 풍선이 뜰 때까지, 그 뒤 사라질 때까지, 세 번) `subtitle` 없음. (3) 구경 `?seed=1&n=6&speed=8`: speech 풍선이 뜰 때 `subtitle` 없음·`story` undefined.
- 한국어 글자를 시험 코드에 쓰지 않는다(JSON 에서 읽는다).

- [ ] **Step 1: 시험·캡처 작성**
- [ ] **Step 2: 관문** — `npm run build && npm run e2e`(새 시험 포함 전부 통과, 데스크톱·모바일), `npm run capture:sheet -- --subtitles` 로 두 장 생성(`captures/` 는 git 무시 — 확인: `git check-ignore captures`), `npm run lint`, 기준 그림 변경 없음.
- [ ] **Step 3: 커밋** — `test(m3b): 자막 e2e·--subtitles 캡처`

### Task 5: 문서·측정·기록 (컨트롤러)

**Files:**
- Modify: `docs/03-gameplay-design.md`, `docs/02-story-worldbuilding.md`, `docs/09-roadmap.md`, `docs/decisions.md`, `docs/10-open-questions.md`, `README.md`, `CLAUDE.md`, `scripts/capture-sheet.ts` 헤더 주석
- Create: `docs/metrics/M3b.md`, `docs/metrics/M3b-power.md`(측정 스크립트가 쓴다), `docs/superpowers/ledgers/2026-12-17-m3b-subtitles.md`(작업마다 갱신)

- [ ] **Step 1: 전력 측정** — `npm run measure:wall -- --n=30 --base-active=20.646 --active-threshold=1.1 --base-label=M2b --out=docs/metrics/M3b-power.md`(약 12분). 참고로 `--demo ... --out=docs/metrics/M3b-power-demo.md`.
- [ ] **Step 2: 문서** — 설계서 9절 목록대로.
- [ ] **Step 3: 최종 리뷰(Opus)** — 전체 diff 를 Review Focus 1~5 와 설계서로 검토, 수정 라운드 1회.
- [ ] **Step 4: 관문·PR** — `npm test && npm run build`, `npm run lint`, `npm run e2e`. PR 본문은 템플릿(변경 요약 / 테스트 명령 / 스크린샷 / docs 갱신 여부). CI 초록이면 main 에 합친다.
