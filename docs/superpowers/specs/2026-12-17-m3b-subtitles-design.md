# M3b 번역 자막 — 설계서

2026-12-17. M3 "서사"의 둘째 조각. 사장님이 자리에 없는 긴 작업 중에 Claude 가 정한 설계다. 마지막 절 "Claude 가 정한 것"은 사장님 확인 대기다. 브랜치 `feat/m3b-subtitles` 는 main(`4d17b18`, M3a 배포 뒤 문서 기록)에서 딴다. superpowers 플러그인이 이 세션에 실리지 않아 brainstorming·writing-plans·subagent-driven-development 의 절차를 손으로 따른다(설계서 → 계획 → 서브에이전트 작업·리뷰 → 기록).

## 1. 왜

M3a 의 챕터 4 "번역기"는 유물 `translator`(말 줍는 상자)를 주고 끝난다. 02 문서는 "번역기 아티팩트를 발굴하면 모든 종족의 말이 조금씩 해석된다"고 하고, 03 문서의 언어 표는 넷째 줄 **번역 자막(해금 후)** — `"너굴너굴? (밥 먹었어?)"` — 을 "번역기 아티팩트 챕터 이후, 모든 종족에 동일 적용"이라 적었다. 이 조각이 그 줄을 채운다. 30분 놀던 플레이어가 유물 열 개를 모아 챕터 4 에 닿으면, 그때부터 주민들의 종족어 말풍선 밑에 작은 한국어가 **반쯤** 보이기 시작한다(유물 글 "아직 반쯤만 알아듣는다.").

## 2. 목표 / 하지 않는 것

목표
- 번역기 유물을 가진 마을에서, 말을 하는 듀엣(인사·수다·털 고르기·화해)의 말풍선 가운데 절반쯤에 한국어 자막 한 줄이 붙는다. 자막은 같은 말풍선 안, 종족어 아래, 작고 연한 글씨, 괄호 안.
- 자막이 붙은 말풍선은 1초 더 머문다(읽을 시간).
- 자막 글은 `data/dialogue/subtitles.json` 한 곳. 듀엣 종류별 "한 번 주고받기" 쌍으로 써서, 같은 듀엣 안에서 a 의 말과 b 의 답이 이어진다.
- M3a 저장은 그대로 읽힌다(저장 형식 변경 없음).

하지 않는 것(다음 조각)
- 절기·기념일(M3c), 소리(M3d), 세계관 속마음 줄(M3e), 주민 이름(M3n), 챕터 5 이후.
- 속마음(생각 풍선)·아이콘 풍선은 바뀌지 않는다. 자막은 **말풍선**(`kind: 'speech'`)에만.
- 번역 정도가 자라는 것(챕터가 더 가면 더 많이 알아듣기). 지금은 한 값(절반)이다.
- 탭해서 자막을 보는 입력. 입력 종류는 늘지 않는다.

절대 안 되는 것
- 구경 마을(`n`·`seed`·`species`·`sheet`·`duet`·`demo`, 맞는 `at`, 1 보다 큰 `speed`, `still`)과 저장 없는 `/w/` 의 동작·그림이 바뀌는 것. 이 마을들에는 `story` 가 없으므로 자막도 없다. `tests/unit/village/SpectatorGolden.test.ts` 와 기준 그림(`tests/capture/baseline/*.png`)은 고치지 않고 그대로 통과한다.
- 시뮬 난수(`deps.rng`) 소비가 달라지는 것. 자막이 붙을지, 어느 줄일지는 듀엣 id 와 걸음 수로 정해지는 따로 떨어진 해시다. 번역기가 있는 마을과 없는 마을의 주민 움직임·종족어 글자는 한 걸음도 다르지 않다.
- 팝업·숫자·"해금!" 문구. 자막에 숫자·이모지·금지어(`data/dialogue/forbidden.json`) 없음. 한국어는 `data/dialogue/*.json` 에만. 코드와 시험 코드에 한국어 글자 없음.
- 갑작스러운 소리(소리 자체가 없다).

## 3. 용어

- **종족어**: `speak(voice, mood, rng)` 가 만드는 "너굴너굴?" 같은 글. 바뀌지 않는다.
- **자막**(`subtitle`): 종족어 밑에 붙는 한국어 한 줄. `Bubble.subtitle?: string`.
- **번역기 마을**: `rules` 가 있고 `state.story?.relics` 에 `translator` 가 들어 있는 마을. 플레이 모드의 저장된 마을과, 저장이 있는 읽기 전용 `/w/`(저장의 `story` 를 들고 있다) 둘 다다. 구경 마을·데모·저장 없는 `/w/` 에는 `story` 가 없다.
- **말을 하는 듀엣**: `Simulation.ts` 의 `SPEAKING = ['greet', 'chat', 'groom', 'makeUp']`. `speak` 이벤트는 듀엣 시작 때 a, 그 뒤 걸음(`step`)마다 짝수 걸음 a·홀수 걸음 b 가 낸다.
- **주고받기**(`exchange`): 자막 데이터의 단위. `[a 의 말, b 의 답]` 한 쌍.

## 4. 자막을 고르는 규칙 (도메인 `src/domain/speech/Subtitles.ts`)

입력: 자막 데이터, 듀엣(`id`·`type`·`step`), 확률 `chance`. 출력: 자막 한 줄 또는 없음.

- 듀엣 종류가 `SUBTITLE_TYPES = ['greet', 'chat', 'groom', 'makeUp']`(= `SPEAKING`) 에 없으면 없음.
- 걸음 `step` 의 화자는 `step % 2 === 0 ? a : b`(시뮬과 같다). 주고받기 번호는 `floor(step / 2)`.
- 난수는 `mulberry32(hash(key) ^ Math.imul(salt, 0x9e3779b1))` 의 첫 값들. `key = "<duet.id>|<a>|<b>"`(듀엣 id 와 두 주민 id), `hash` 는 FNV-1a 32비트. 시뮬 난수를 쓰지 않는다. (실행 중 고침: 듀엣 id 는 불러올 때마다 `duet-0` 부터 다시 세므로 id 만으로 해시하면 다시 연 뒤 첫 대화 몇 개의 붙고 안 붙음이 모든 마을에서 똑같다 — 시드 1 데모 마을에서는 첫 네 대화가 늘 자막 없음. 짝을 키에 넣어 마을마다·만남마다 달라지게 했다.)
  - **붙일지**: `salt = step`, 첫 값 `< chance` 이면 붙인다. 걸음마다 따로 굴리므로 a 의 말에 자막이 있고 b 의 답에는 없을 수 있다(반쯤 알아듣는 느낌).
  - **어느 쌍인지**: `salt = 1000 + floor(step / 2)`, 첫 값으로 그 종류의 주고받기 목록에서 하나. 같은 주고받기 번호의 a 와 b 는 같은 쌍을 쓰므로 둘 다 자막이 붙으면 말과 답이 이어진다. 다음 주고받기(걸음 2·3)는 다른 쌍일 수 있다.
- 같은 듀엣 id·짝·걸음이면 언제 어디서든 같은 결과(시험이 고정값으로 확인한다).
- `chance` 는 `data/economy.json` 의 `subtitles: { chance }`(0~1). 값은 전부 economy.json 규칙. 시작값 **0.5**. `EconomyRules` 에 `subtitles: { chance: number }` 가 더해지고 `validateRules` 가 0~1 을 확인한다. `tests/unit/economy/fixtures.ts` 의 `TEST_RULES` 에도 더한다.

## 5. 데이터 `data/dialogue/subtitles.json`

```json
{
  "greet": [["밥 먹었어?", "아직. 같이 갈래?"], ...],
  "chat": [...],
  "groom": [...],
  "makeUp": [...]
}
```

- 네 종류 모두 있고 각 **8쌍 이상**(최소 `MIN_EXCHANGES = 8`). 각 쌍은 문자열 둘.
- 줄 규칙(`validateSubtitles(data, forbidden)` 가 `lineProblem` 으로 검사): 비지 않음, **14자 이하**(`SUBTITLE_MAX_CHARS = 14`, `[...line].length`), 숫자(0~9)·이모지·금지어 없음. 파일 안에 같은 줄이 둘 없음. 괄호는 데이터에 쓰지 않는다(그리기가 붙인다).
- `lineProblem(line, forbidden, max = MAX_CHARS)` 에 셋째 인자(최대 글자 수)가 생긴다. 기존 호출은 그대로 22.
- `src/domain/sprites/catalog.ts` 가 `SUBTITLES = validateSubtitles(subtitlesJson, FORBIDDEN)` 로 싣는다(유물 글과 같은 방식).

글 — **Claude 가 씀, 사장님 검수 대기**. 톤: 설명하지 않는다, 일상, 종족 우열·옛 세계 그리움 없음, 날씨·냄새·몸·물건.

| 종류 | a | b |
|---|---|---|
| greet | 밥 먹었어? | 아직. 같이 갈래? |
| greet | 잘 잤어? | 꿈을 꿨어. |
| greet | 어디 가? | 그냥 걷는 중. |
| greet | 오늘 바람 좋다. | 응, 냄새도 좋아. |
| greet | 오랜만이다. | 어제 봤잖아. |
| greet | 털이 부스스해. | 방금 일어났어. |
| greet | 뭐 들고 있어? | 비밀이야. |
| greet | 같이 앉을래? | 잠깐만. |
| chat | 우물 물이 차. | 겨울이 오나 봐. |
| chat | 저 돌 봤어? | 번쩍이더라. |
| chat | 언덕 너머에 뭐 있을까. | 가 본 적 없어. |
| chat | 도토리가 많이 떨어졌어. | 다람쥐가 바쁘겠다. |
| chat | 어젯밤에 소리 들었어? | 바람이었을걸. |
| chat | 나뭇잎 색이 변했어. | 벌써? |
| chat | 저 집 지붕 예쁘다. | 누가 지었을까. |
| chat | 비 올 것 같아. | 코가 그래? |
| groom | 가만히 있어 봐. | 간지러워. |
| groom | 여기 풀씨 붙었어. | 떼 줘. |
| groom | 털이 부드럽네. | 어제 물에 들어갔거든. |
| groom | 눈 감아. | 응. |
| groom | 거의 다 했어. | 고마워. |
| groom | 등 좀 돌려 봐. | 이렇게? |
| groom | 햇볕이 따뜻하다. | 졸려. |
| groom | 귀 뒤도 해 줄까. | 살살. |
| makeUp | 아까는 미안. | 나도. |
| makeUp | 아직 화났어? | 조금. 아니, 아니야. |
| makeUp | 이거 줄게. | 뭔데? |
| makeUp | 같이 걸을래? | 천천히 가자. |
| makeUp | 내가 심했어. | 괜찮아. |
| makeUp | 손 좀. | 응, 여기. |
| makeUp | 아까 그 말 잊어 줘. | 벌써 잊었어. |
| makeUp | 다시 친구지? | 처음부터 친구였어. |

## 6. 말풍선

- `Bubble` 에 선택 필드 `subtitle?: string`. `BubbleQueue` 의 우선순위·수명 계산은 그대로(`ttlMs` 는 넣는 쪽이 정한다).
- 수명: `Bubbles.ts` 에 `BUBBLE_TTL_SUBTITLED = BUBBLE_TTL.speech + 1000`(3500). 자막 있는 말풍선만 이 값.
- 씬(`VillageScene.handleEvent` 의 `speak`): 종족어를 지금처럼 만든 뒤(`speak(voice, mood, this.deps.rng)` — 난수 소비 순서 불변), 번역기 마을이면 `subtitleFor(SUBTITLES, ev.duet, this.rules.subtitles.chance)` 를 붙인다. 번역기 마을 판정은 `this.rules !== undefined && this.sim.story?.relics.includes('translator')`. `storyLive` 가 아니어도(저장 있는 `/w/`) 저장의 `story` 에 번역기가 있으면 보인다 — 자막은 그림이지 이야기 진행이 아니다.
- 그리기(`BubbleLayer`): 슬롯마다 자막용 `Text` 하나가 더 생긴다(풀 6개, 처음 한 번만 만들고 안 쓰면 숨김. 프레임마다 할당 없음). 글자 `SUB_PX = 11`, 색 `SUB_COLOR = '#6b665e'`, 글꼴은 같은 `FONT`, 줄바꿈 너비 `WRAP_PX`, 가운데 정렬, 글은 `(${subtitle})`. 종족어 글은 위, 자막은 그 아래 `SUB_GAP = 2` 띄워서. 풍선 너비는 두 글 가운데 넓은 쪽 + 좌우 여백, 높이는 두 글 높이 + 틈 + 상하 여백. 꼬리·둥근 모서리·바탕·깊이는 그대로. 자막이 없는 풍선은 지금과 픽셀 하나 다르지 않다(기준 그림 그대로).
- 슬롯 캐시(`textId`)는 풍선 id 로 글·자막을 함께 갈아 끼운다. 모양 키(`shape`)는 너비·높이가 들어 있어 자막 때문에 달라지면 다시 그린다.
- `__rv.bubbles` 는 `Bubble[]` 그대로라 `subtitle` 이 같이 보인다(e2e 가 쓴다).

## 7. 저장·모드

- 저장 형식 변경 없음(`v: 1`, `story` 그대로). 번역기가 있는지는 저장된 `story.relics` 로 안다.
- 플레이 모드 저장 마을: 챕터 4 에 닿는 순간부터(같은 세션에서 `translator` 가 `relics` 에 붙는 즉시) 다음 말풍선부터 자막이 붙을 수 있다. 연출 없음(챕터 이름 "번역기"가 이미 4초 뜬다).
- 저장 있는 `/w/`: 저장의 `story` 를 따라간다. 플레이 탭이 챕터 4 가 되어 저장하면 월페이퍼도 다음 따라가기부터 자막이 붙는다.
- 꾸미기 모드·도감이 열린 동안에도 풍선은 지금처럼 뜨므로 자막도 같다.

## 8. 시험

- 도메인 단위 시험(`tests/unit/speech/Subtitles.test.ts`): 종류가 아니면 없음; `chance 0` 이면 늘 없음, `chance 1` 이면 늘 있음; 같은 입력 → 같은 출력(고정값 표); 같은 주고받기 번호의 a·b 가 같은 쌍의 a·b 줄을 쓴다(`chance 1`); 다른 듀엣 id 는 다른 결과를 낼 수 있다(여러 id 에 대해 붙은 비율이 0.3~0.7 사이, `chance 0.5`, 400번); 검증기: 종류 빠짐·쌍 수 부족·줄 셋·빈 줄·14자 초과·숫자·이모지·금지어·중복 줄 각각 던짐(메시지에 종류 이름 포함).
- 데이터 시험: 실제 `subtitles.json` 이 검증을 통과하고 네 종류 각 8쌍 이상.
- 경제 규칙 시험(`Rules.test.ts` 가 있으면 거기에): `subtitles.chance` 가 없거나 0~1 밖이면 던짐.
- 풍선 시험(`Bubbles.test.ts`): `subtitle` 이 든 풍선을 넣으면 `tick` 결과에 그대로 남는다(필드 보존).
- `SpectatorGolden.test.ts` 고치지 않고 통과. 기준 그림 변경 없음(`git status --short tests/capture/baseline` 비어 있음).
- e2e(`tests/e2e/subtitles.spec.ts`, 데스크톱·모바일 둘 다):
  1. 번역기 마을: 데모 저장(`demoSave`, 12명)에 `story` 를 챕터 4·유물 `rusty-spoon, calendar, translator` 로 넣고(`ch2At`·`ch2Season`·`firsts`·`peak`·`unseen 0` 은 `scripts/capture-sheet.ts` 의 `shootBook` 과 같은 방식) `window.__rvTest = { at: AT, speed: 8 }` 로 연다. 60초 안에 `__rv.bubbles` 에 `kind === 'speech'` 이고 `subtitle` 이 있는 풍선이 보인다. 자막은 `subtitles.json` 의 어느 줄과 같다.
  2. 번역기 없는 마을: 같은 저장을 챕터 3·유물 `rusty-spoon, calendar` 로. 말풍선이 세 번 보일 동안 `subtitle` 이 하나도 없다.
  3. 구경 마을(`?seed=1&n=6&speed=8`): 말풍선이 보여도 `subtitle` 없음, `story` 없음.
  `openAt` 에 `speed` 를 넣을 수 있게 `tests/e2e/helpers.ts` 를 넓힌다(기본값 없음 → 기존 동작 그대로).
- 캡처(사람 확인): `npm run capture:sheet -- --subtitles` → `captures/subtitles-desktop.png`·`subtitles-mobile.png`. 번역기 마을을 속도 8 로 열고 자막 있는 말풍선이 뜬 순간을 찍는다(`openDemoSave` 에 `speed` 선택 인자).
- 월페이퍼 전력: 이 클라우드 세션에서 `npm run measure:wall -- --n=30 --base-active=20.646 --active-threshold=1.1 --base-label=M2b --out=docs/metrics/M3b-power.md` 를 돌려 M2c·M3a 에서 미뤄 둔 측정도 함께 한다(`/w/?n=30` 은 구경 마을이라 자막이 없다. 자막이 전력에 미치는 영향은 데모 마을 명령 `--demo` 로도 재서 참고로 적는다). 한계는 M2c 문서의 것(활성 평균 22.71 cpu_s/30s 이하, 숨김 ÷ 활성 < 10%).

## 9. 문서

- `docs/03-gameplay-design.md` 언어 표 넷째 줄에 구현 위치·"반쯤" 규칙 한 줄, M3b 절 추가(수치는 코드·데이터가 기준).
- `docs/02-story-worldbuilding.md` 번역기 문장은 그대로 두고 "(M3b 자막)" 표시.
- `docs/09-roadmap.md` M3 줄의 남은 것에서 M3b 를 지우고 완료 기록.
- `docs/decisions.md` 에 11절의 결정을 "Claude 가 정함, 사장님 확인 대기"로.
- `docs/10-open-questions.md` 에 자막 글 검수·확률 값 질문 추가.
- `README.md` 현재 단계·캡처 명령, `CLAUDE.md` 캡처 명령에 `--subtitles`.
- `docs/metrics/M3b.md`: 시험 수·커버리지·e2e·전력 측정 결과.

## 10. Claude 가 정한 것 (사장님 확인 대기)

1. 번역은 **절반**(`subtitles.chance 0.5`)이고 자라지 않는다. 유물 글 "아직 반쯤만 알아듣는다"에 맞췄다. 값 하나.
2. 자막 단위는 **주고받기 쌍**이다. 같은 듀엣의 a 말과 b 답이 이어지게 하려고. 줄 하나씩 뽑는 쪽이 데이터는 쉽지만 "밥 먹었어?" 뒤에 "졸려."가 오면 어색하다.
3. 자막은 **같은 말풍선 안**, 종족어 아래 작은 글(11px, 연한 색, 괄호). 03 문서 예 `"너굴너굴? (밥 먹었어?)"` 를 두 줄로 편 것. 따로 떠다니는 자막 풍선은 만들지 않는다(풍선 수 제한 3 과 우선순위를 건드리지 않으려고).
4. 자막 있는 말풍선은 **1초 더**(3.5초) 머문다. 읽을 시간. 상수 하나.
5. 자막은 **저장 있는 `/w/` 에도** 보인다(저장의 `story` 에 번역기가 있으면). 월페이퍼에서 글이 늘어나는 것이 싫으면 `storyLive` 조건으로 좁히면 된다(한 줄).
6. 자막 줄은 14자 이하. 유물 글(22자)보다 짧게 잡아 풍선이 종족어 폭을 크게 넘지 않게.
7. 자막 32쌍(64줄)은 Claude 가 썼다. 톤 검수 필요.
8. 붙일지는 걸음마다 따로 굴린다(답만 알아듣거나 말만 알아듣는 일이 생긴다). 쌍 단위로 붙이는 쪽이 더 자연스럽다고 보면 `salt` 를 `floor(step / 2)` 로 바꾸면 된다.
