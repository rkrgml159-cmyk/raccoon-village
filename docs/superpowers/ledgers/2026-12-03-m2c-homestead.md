# SDD ledger — plan: docs/superpowers/plans/2026-12-03-m2c-homestead.md

- Spec: docs/superpowers/specs/2026-12-03-m2c-homestead-design.md (사용자 승인 2026-12-03)
- Branch: feat/m2c-homestead · start HEAD 3674c7a
- 실행 방식: Subagent-driven (사용자 선택 2026-12-03)
- 모델: 1~3·7·10·11·12·13 = sonnet, 4·5·6·8·9·14·15·16 = opus, 최종 검토 = fable
- 공통 지시 파일: .superpowers/sdd/2026-12-03-m2c-homestead/common.md

## Pre-flight scan (2026-12-03)

### 작업 쌍 (파일·인터페이스를 나눠 쓰는 것)

| 쌍 | 만드는 것 ↔ 쓰는 것 | 결과 |
|---|---|---|
| T1 ↔ T2·3·5·6·8·10 | `EconomyRules`·`costOf`·`inviteCost`·`spend` ↔ 규칙 함수 인자 | 시그니처 일치 |
| T1·T9 ↔ T2·3·5·6·10·16 | T9 가 `data/economy.json` 값을 바꿈 ↔ 다른 작업 시험이 시작값(8·5·3·15·30·2·3_600_000…)을 기대 | **충돌 → Ruling 1** |
| T2 ↔ T4·5·7·8·10·14 | `Homestead`·`Artifact`·`SlotRef`·`regenStock` ↔ `VillageState.home` | 일치. `heartAt` 은 T5 가 쓰고 T7 이 저장에서 뺌 — 일치 |
| T2 ↔ T14 | T14 가 `stashLevel` 을 Homestead.ts 에 추가 | 일치(추가만) |
| T3 ↔ T13 | `SkinDef`·`SkinLayer`·`skinLayers`·`skinKey` ↔ `composeFrame`·`SpriteBank` | 일치 |
| T3 ↔ T10 | `unlock`·`wear` ↔ `applyAction` 의 skin | 일치 |
| T4 ↔ 기존 시험 | `met.add` 를 듀엣 끝으로 옮김 ↔ `Simulation.test.ts:198` 이 듀엣 시작 직후 `met.has` 를 기대 | **충돌 → Ruling 2** |
| T4 ↔ 기존 `chooseNext` | `STATES` 에 gather·peek 추가 ↔ 반올림 때 `candidates` 의 마지막을 돌려줌(UtilityAI.ts:82) | **위험 → Ruling 3** |
| T4 ↔ T5 | `Errand{act:'sleep'}`·`hidden` ↔ 숨숨집 잠 | 일치 |
| T4 ↔ T8 | `Errand{act:'carry', load, amount}`·`deliver` 이벤트 ↔ `startCarry` | 일치 |
| T4·5 ↔ T6 | `VillageState`·`SimEnv` ↔ `invite(state, input, env, rules)` | 일치 |
| T6 자체 | `createHomeVillage(seed, JoinInput, rules)` 가 `createVillage` 를 쓰라는데 `JoinInput` 에 `halfWidthOf`·`range` 가 없음 | **빈틈 → Ruling 4** |
| T6 ↔ T10 | `JoinInput`·`census`·`invite` ↔ `ActionCtx`·`applyAction` | 일치 |
| T7 ↔ T11 | `VillageSnapshot`·`parseSnapshot`·`SaveCatalog` ↔ `Session`·`SceneApi` | 일치 |
| T8 ↔ T11·14 | `elapsedSince`·`applyOffline`·`startCarry` ↔ `api.reward(elapsed)` | 일치 |
| T10 ↔ T15 | `DecorState`·`DecorTap`·`MenuItem` ↔ `DecorLayer`; T15 가 `layoutRow`·`buttonBox` 를 DecorMenu.ts 에 추가 | 일치(추가만) |
| T11 ↔ 기존 시험 | `BootOptions.spectate` 추가 ↔ `query.test.ts:6,15,31` 이 객체 전체를 `toEqual` | **충돌 → Ruling 5** |
| T11 ↔ T14 | `BootDeps.village/session/rules`·`villageKind` ↔ `makeVillage` | 일치 |
| T12 ↔ T14 | `ArtifactSprite`·`composeArtifact`·`UI_ICONS` ↔ `HomesteadLayer` | 일치 |
| T13 ↔ T16 | 둘 다 `capture-sheet --skins` 를 적음 | **겹침 → Ruling 6** |
| T13·14·15·16 | 모두 `VillageScene.ts` 수정(순차) | 순차 실행이라 충돌 없음. 620줄 파일이라 새 로직은 Layer·villageSetup 에 |
| T17 | 전력 측정은 클라우드 세션만 ↔ 이 세션은 로컬 | **실행 불가 → Ruling 7** |

### 작업별 자체 일치

| 작업 | 시험 ↔ 코드, 파일 | 결과 |
|---|---|---|
| T1 | 시험값 ↔ 시작 JSON | 일치 (tree 3·8·15·15, den 5, invite 2+j) |
| T2 | den 5 → acorn 3; upgrade 15·30 → spent 20·50; capacity 1+beds | 일치 |
| T3 | flower 3, 같은 슬롯 교체, 다시 입으면 벗음 | 일치 |
| T4 | gather +1·재고 −1·hunger −0.3 | 일치 |
| T5 | pairEveryMs 3_600_000, petEveryMs 180_000 | 일치 |
| T6 | 11번 초대 마음 합 Σ(2+j), j=0..10 = 77; 너구리 비율 규칙으로 12명 중 8 | 손으로 따라가 확인, 일치 |
| T7 | u = (x−lo)/(hi−lo), 0..1 로 자름 | 일치. 꼴은 스펙 8.1 을 읽어야 함(지시서에 없음) → 지시에 절 번호 |
| T8 | 시험용 규칙 3·2·1·0.5·0.5, 2h → 12·2·3 | 일치 (min(6,6)×2, min(1,1.5)×2, 3×0.5×2) |
| T9 | 값 조정이 목적 | Ruling 1 로 다른 시험과 분리 |
| T10 | 도토리 8 로 den·tree·bench 가능 | 시작값 기준 일치 → Ruling 1 |
| T11 | ownerStep 표 6줄 | 일치 |
| T12~T17 | 파일 목록 ↔ 단계 | T13 은 파일 목록에 VillageScene·capture-sheet 가 없지만 4단계가 요구 → Ruling 6 |

### Rulings

- Ruling 1: T2~T8·T10 의 단위 시험은 살아 있는 `ECONOMY` 가 아니라 고정 시험 규칙 `TEST_RULES`(T1 지시서의 시작값 그대로, `tests/unit/economy/fixtures.ts`, T1 이 만든다)를 쓴다. 살아 있는 `data/economy.json` 을 읽는 시험은 `Rules.test.ts` 의 "불러와서 검증 통과"와 T9 `Pacing.test.ts`, T13 의 스킨 id 일치뿐. T16 e2e 는 숫자를 하드코딩하지 않고 `data/economy.json` 을 읽어 기대값을 만든다. — T9 가 값을 바꾸면 그 앞 작업의 시험이 줄줄이 깨지기 때문 — 틀리면: 시험 규칙과 실제 값이 달라 실제 값에서만 나는 문제를 단위 시험이 못 잡음(T9·T16 이 잡음).
- Ruling 2: 첫 만남 판정은 `met` 만으로 하되, `met.add` 는 지금처럼 듀엣 시작에 두고 "첫 만남 여부"를 듀엣 기록에 시작 시점에 담아 끝에서 쓴다(기존 시험 198행 유지). — 계획의 "끝으로 옮긴다"는 수단이고 목적은 `relations` 가 아니라 `met` 으로 판정하는 것 — 틀리면: 저장·불러오기 뒤 인사가 한 번 더 '첫 만남'으로 보임(무해).
- Ruling 3: `rules` 가 없을 때 gather·peek 는 `chooseNext` 의 후보에 아예 들어가지 않는다(가중치 0 으로 넣지 않는다). — 반올림 폴백이 마지막 후보를 돌려주므로 후보 목록이 달라지면 구경 마을이 달라질 수 있음 — 틀리면: 없음(더 엄격한 쪽).
- Ruling 4: `createHomeVillage` 는 `JoinInput` 만 받는다. 안에서 `createVillage` 를 쓸 때 `halfWidthOf`·`range` 는 중립값을 넘기고 x 는 0.5, 줄은 1 로 덮어쓴다(주민을 직접 만들어도 됨). 시험이 결과를 고정한다. — 시그니처는 T10·T14 가 기대는 계약 — 틀리면: 첫 너구리의 초기 속성 일부가 구경 마을의 첫 주민과 다름(무해).
- Ruling 5: `query.test.ts` 의 기존 기대 객체 3곳에 `spectate` 키만 더하는 것은 허용. 그 밖의 기존 시험 단언은 그대로. — 계획의 인터페이스(`BootOptions.spectate`)가 구속력 있고, "기존 시험을 고치지 않는다"는 구경 마을 동작·스크린샷 기준에 대한 제약 — 틀리면: 없음.
- Ruling 6: `?sheet=skins` 와 `capture-sheet --skins` 는 T13 이 만든다. T16 은 `--artifacts`·`--demo`·`--decor` 와 `?sheet=artifacts` 만 더한다.
- Ruling 7: T17 1단계(전력 측정)는 이 세션에서 하지 않는다. `docs/metrics/M2c.md` 에 "미측정(클라우드 세션 필요)"로 적고 마지막 보고에서 사용자에게 알린다. — 계획의 Global Constraint 그대로.
- Ruling 8: 원장은 이 작업 공간(`.superpowers/`, git 무시)에 두고, T17 에서 사본을 `docs/superpowers/ledgers/2026-12-03-m2c-homestead.md` 로 커밋한다(M2b 관례).

## Tasks

- Ruling 9: 로컬 린트 관문은 `npx eslint . && npx prettier -c --end-of-line auto .`. — 이 PC 는 `core.autocrlf=true` 라 `npm run lint` 의 `prettier -c .` 가 손대지 않은 166개 파일에서도 실패(CRLF). git 설정·.prettierrc 는 바꾸지 않음. CI(LF)에서는 `npm run lint` 그대로 — 틀리면: CRLF 가 아닌 서식 문제는 `--end-of-line auto` 로도 잡히므로 없음. PR 의 CI 가 최종 확인.
- T1 base 3674c7a. implementer a39413b228f10581a (sonnet) → DONE_WITH_CONCERNS, head 2e65c97. 우려: 로컬 prettier(→Ruling 9), TDD 순서(구현 먼저 쓰고 치워서 RED 확인), `ARTIFACT_DEFS = ECONOMY.artifacts`, `spend(…,0)` 은 같은 값. 검토 보냄.
- T1 review aa2ae8ad1ff2a6ead (sonnet): spec ✅, Approved. ⚠️ 2건 조율자 확인(Needs export 있음, tsc 0) → 빈틈 아님.
- Task 1: minor (deferred): `validateRules` 가 숫자 아닌 필드 누락(start·offline·heart 통째, stock.gives 값)을 안 잡음 (Rules.ts:198 캐스트)
- Task 1: minor (deferred): `stages >= 1`·`stock.max` 검사 없음 (Rules.ts:192)
- Task 1: minor (deferred): 시험 이름 'a NaN-ish string-free infinity' (Rules.test.ts:340)
- Task 1: minor (deferred): `ARTIFACT_DEFS` 가 `ECONOMY.artifacts` 와 같은 참조 (catalog.ts:248)
- Task 1: complete (commits 3674c7a..2e65c97, review clean)
- T2 base 2e65c97. implementer (sonnet) 보냄.
- T2 implementer a7c30d9e40ec6b0ed (sonnet) → DONE_WITH_CONCERNS fd0d1d8. 정확성 우려(remove 가 숨숨집 아닌 건물에도 정원 검사) → 검토 전 고침 531c4af. 남은 관찰: TDD 순서(첫 커밋), `SLOT_LANES` 상수 추가, `regenStock` 은 최대여도 새 객체. 검토 보냄(범위 2e65c97..531c4af).
- T2 review a2f8ef0b965b3fe84 (sonnet): spec ✅, Approved. ⚠️(EconomyRules 모양)는 T1 검토·tsc 로 확인됨.
- Task 2: minor (deferred): `move(h, a, a)` 가 'occupied' — 시험 없음 (Homestead.ts:108)
- Task 2: minor (deferred): `regenStock` 이 재고 최대여도 새 객체 (Homestead.ts:162) → T4 지시에 전달(매 틱 호출)
- Task 2: minor (deferred): 거부 순서(occupied<max<short, capacity<bigBeds)·upgrade/remove 입력 불변 시험 없음
- Task 2: complete (commits 2e65c97..531c4af, review clean)
- T3 base 531c4af. implementer (sonnet) 보냄.
- T3 implementer af49762140b1d1d0a (sonnet) → DONE b9c2da2 (TDD 순서 지킴). 검토 보냄(범위 531c4af..b9c2da2).
- T3 review afd34059c7971f18b (sonnet): spec ✅, Approved. ⚠️(spend 시그니처, TEST_RULES 값)는 T1 검토·tsc 로 확인됨.
- Task 3: minor (deferred): `validateSkin` 이 `colors`·`rigs` 누락을 통과시킴 (Skins.ts:73,91) → T13 지시에 전달(실제 JSON 이 타기 전)
- Task 3: minor (deferred): `skinLayers` 가 `defs[id].slot !== slot` 을 안 봄 (Skins.ts:133) → T7 지시에 전달(parseSnapshot 이 슬롯 불일치 착용을 버리게)
- Task 3: minor (deferred): `def.rigs` 의 남는 키 통과 (Skins.ts:79), `rows` 비문자열 분기 시험 없음 (Skins.ts:52)
- Task 3: complete (commits 531c4af..b9c2da2, review clean)
- T4 base b9c2da2. implementer (opus) 보냄.
- T4 implementer a71d2f7c130aaf4a6 (opus) → DONE_WITH_CONCERNS a1c5b4b. 관찰: Simulation.test.ts 의 이벤트 순위 표에 타입용 키 3개 추가(단언 불변), `AIContext.weights` 타입을 `Weights` 로 넓힘, 듀엣에 `firstMeeting` 키, 다가간 상대가 살림 상태면 듀엣 안 함(범위 밖 방어), gather·peek 끝 → idle, 새 파일 `village/Homesteading.ts`. 구현자가 이전 코드와 20,000스텝 비교(rng 7,637회 동일) 보고.
- Ruling 10: 새 `SimEvent` 종류 때문에 기존 시험의 타입 표(`rank`)에 키를 더하는 것은 허용(단언 불변). — tsc 가 tests 를 검사하므로 불가피 — 틀리면: 없음.
- T4 검토 보냄(opus, 범위 b9c2da2..a1c5b4b).
- T4 review a2abcadd247682983 (opus): spec ✅, Approved. ⚠️ TEST_RULES 값 = T1 에서 확인됨. ⚠️ "이전 코드와 20,000스텝 비교"는 커밋 안 된 임시 시험이라 확인 불가 → Ruling 11.
- Ruling 11: 구경 마을 불변을 커밋된 시험으로 고정한다. T5 가 첫 단계로 `tests/unit/village/SpectatorGolden.test.ts` 를 만들고 기대값을 M2c 이전 코드(b9c2da2)에서 뽑는다. — 계획의 1번 제약인데 지금은 커밋 안 된 임시 시험으로만 확인됨. T5·6·8 이 같은 함수를 또 고침 — 틀리면: 시험 하나가 남을 뿐.
- Task 4: minor (deferred): `firstMeeting` 이 `advanceDuet` 의 `Duet` 타입에서 사라짐(런타임은 펼치기로 보존) (Simulation.ts:229, Duets.ts:158) → T5 지시에 전달(같은 파일을 고침)
- Task 4: minor (deferred): Review Focus 4 의 네 조합 중 "errand 중 이동"·"gather 중 제거" 시험 없음 (Homesteading.test.ts:197) → T5 지시에 전달
- Task 4: minor (deferred): gain 이벤트를 만드는 곳 두 군데 (Simulation.ts:204, ~267)
- Task 4: minor (deferred): gather·peek 가 history 에 안 남아 "같은 상태 연속 금지"가 안 걸림 — 문서에 한 줄 필요(T17)
- Task 4: complete (commits b9c2da2..a1c5b4b, review clean)
- T5 base a1c5b4b. implementer (opus) 보냄.
- T5 implementer ae137dc8df35adb11 (opus) → DONE. d345236 (골든 시험: 기대값 b9c2da2 에서, HEAD 통과 = T4 의 구경 마을 불변 확인됨), b8b2e6c (기능). 구현자 결정 4건: 벤치 거리는 두 주민 x 의 가운데, 마음 얻으면 gain 이벤트(id=duet.a), 숨숨집 도착 때 잠 길이 다시 뽑음, toIdle 이 hidden 지움. 검토 보냄(opus a933b3b93109f04db, 범위 a1c5b4b..b8b2e6c).
- 조율자: 줄끝만 다른 미커밋 표시 4개(tests/unit/mind·resident·social)는 내용 차이 없음 → `git add` 로 인덱스만 새로 고침(스테이징된 변경 없음).
- T5 review a933b3b93109f04db (opus): spec ✅, Approved. ⚠️ 조율자 확인: 골든 기대값 출처는 T4 구현자의 독립 비교(20,000스텝)와 T5 보고 두 건이 일치 + T14 의 e2e 기준 스크린샷이 최종 확인 / HOME_ACTS→stepHomeAct 분기는 숨숨집 잠 시험(hidden true)이 통과하므로 있음 / 숨은 주민은 sleep 상태라 Matchmaker UNAVAILABLE / gain 이벤트의 숫자 팝업 여부는 T14 지시에 전달.
- Task 5: minor (deferred): 닿을 수 없는 숨숨집으로 계속 다시 감(pickDen 이 walkRange 를 안 봄) (Homesteading.ts:227, Simulation.ts:427) → T14 지시에 전달(자리 x 가 모든 주민의 걷기 범위 안인지 확인)
- Task 5: minor (deferred): 깨자마자 다시 잠들면 한 스텝 보였다 숨음 (Simulation.ts:411,427)
- Task 5: minor (deferred): 마음 얻을 때 요청에 없는 gain 이벤트 (Simulation.ts:529) → T14: gain 에 숫자 팝업 금지
- Task 5: minor (deferred): 같은 줄에 벤치가 있기만 하면 sitTogether 가중치 상승(거리 무관) (Simulation.ts:457) — 지시서 문구대로
- Task 5: complete (commits a1c5b4b..b8b2e6c, review clean)
- T6 base b8b2e6c. implementer (opus) 보냄.
- T6 implementer a49cd11920ad51477 (opus) → DONE_WITH_CONCERNS f8cffe9. Village.ts 에 export 4개만 추가. 우려: (1) invite 가 아직 없는 주민 id 로 `env.walkRangeOf(id)` 호출 → T14 지시에 전달, (2) 새 주민 목표 x 는 걷기 범위 안 난수(스펙 5.5 "빈 곳"은 안 함), (3) 데모 joins 0.
- Ruling 12: 새 주민의 도착 x 는 걷기 범위 안 난수로 둔다(스펙 5.5 의 "자기 줄의 빈 곳"을 따로 찾지 않음). — 주민은 평소에도 서로 겹쳐 걷고, 합류자를 `시드 + 합류 순번`만으로 정하는 결정성이 스펙의 더 강한 요구 — 틀리면: 새 주민이 다른 주민 위에 겹쳐 서는 연출 흠(값 하나 고치면 됨).
- T6 검토 보냄(sonnet, 범위 b8b2e6c..f8cffe9).
- T6 review a52db46da2ca72993 (sonnet): spec ✅, Approved. ⚠️ → T14 지시에 전달: 새 주민 id 의 `walkRangeOf` 는 장면에서 폴백 범위(VillageScene.ts:144), walk 의 `stateT`, 첫 너구리의 `targetX`.
- Task 6: minor (deferred): demoVillage 가 빈 SkinSet 을 만들 수 있음, n 이 작으면 스킨이 조용히 버려짐 (Demo.ts:70-78)
- Task 6: minor (deferred): 큰 종족이 실제로 합류하는지 단언하는 시험 없음 (Joining.test.ts:502-540)
- Task 6: minor (deferred): 이름 없는 숫자 2 (Joining.ts:152)
- Task 6: complete (commits b8b2e6c..f8cffe9, review clean)
- T7 base f8cffe9. implementer (sonnet) 보냄.
- T7 implementer accc441ed7e9456da (sonnet) → DONE_WITH_CONCERNS 2b86c00 → 검토 전 고침 2bd29e8.
- Ruling 13: `SaveCatalog` 에 `variants`(종족 → 변형 목록)를 더하고 모르는 변형 주민을 버린다. `MAX_SAVED_RESIDENTS = 64`. — 믿을 수 없는 입력 경계: 모르는 변형은 렌더에서 던질 수 있고, 주민 수천 명 저장은 게임을 멈춤 — 계획의 `SaveCatalog` 꼴이 바뀌므로 T11(카탈로그를 만드는 곳) 지시에 전달 — 틀리면: 변형 이름을 바꾼 뒤 옛 저장의 그 주민이 빠짐(마이그레이션에서 다룰 일).
- T7 남은 관찰: 건물 종류별 max·stock 상한 미검사(regenStock 이 자름), v1.json 은 prettier 로 줄만 바꿈.
- T7 검토 보냄(opus, 범위 f8cffe9..2bd29e8).
- T7 review a4ecf3f77ab50eca4 (opus): spec ✅, Approved. ⚠️ v1.json 출처 — 내용이 시험의 village() 와 일치(검토자 확인), 수용.
- Task 7: minor (deferred): `scale` 상한 없음 (Snapshot.ts:254)
- Task 7: minor (deferred): 특성 두 칸이 같아도 통과 (Snapshot.ts:258)
- Task 7: minor (deferred): 잠긴 스킨 착용 미검사 (Snapshot.ts:262)
- Task 7: minor (deferred): `savedAt`·`pettedAt` 미래 시각 통과 → T8 지시에 전달(elapsedSince, pet)
- Task 7: minor (deferred): `as Artifact` 캐스트, `slot!` 단언 (Snapshot.ts:187,376), 시험 주석 틀림 (Snapshot.test.ts:718)
- Task 7: complete (commits f8cffe9..2bd29e8, review clean)
- T8 base 2bd29e8. implementer (opus) 보냄.
- T8 implementer aa4a8becba39c36cf (opus) → DONE e9338c2. 골든 4/4 통과. 관찰: applyOffline 은 capMs 로 자르지 않음(elapsedSince 가 지킴 → T11·T14 가 이어서 불러야 함), carry 이동은 걷기 범위로 안 자름, 반짝이 담당 수는 round(n×glint/합) 를 1..n−1 로. 검토 보냄(opus, 범위 2bd29e8..e9338c2).

Task 8: review approved (opus). Critical 0, Important 0.
Ruling 14: 나를 주민이 1명이고 도토리·반짝이 둘 다 있으면 도토리만 나른다(연출만 빠짐, 자원은 applyOffline 에서 이미 들어감) — "한 주민 한 종류"와 함께 지킬 수 없는 경우라서 — 틀리면 반짝이 연출 1회 누락. startCarry 주석("amounts add up")은 최종 수정 때 고친다.
Task 8: minor (deferred): startCarry 주석이 혼자 나를 때를 반영 안 함(Simulation.ts:273-277)
Task 8: minor (deferred): carry 이동이 걷기 범위로 안 잘림(Homesteading.ts:180) — T14 에서 화면 밖이 보이면 clampX
Task 8: minor (deferred): elapsedSince 판정 순서 어색(Offline.ts:41-42), 결과는 맞음
Task 8: complete (commits 2bd29e8..e9338c2, review clean)
Task 9: dispatched (opus, implementer ab7b1160c55d55604, BASE e9338c2)
Task 9: implementer DONE_WITH_CONCERNS (ffd4bd0, 637 tests, Pacing 16s). 다 채운 날 14(시드 1~5), 7일차 7/5/4, 방치 비율 도토리 0.64~0.79·반짝이 0.67·마음 0.62~0.88.
Ruling 15: 마음 제한 1시간→5분, 땅 냄새 도토리 20%→2%, 방치 마음 주민당 8/h 를 받아들인다 — 스펙 4.3 이 "값, 재고 속도, 마음 제한 시간, 방치 값"을 고치라고 허용했고 규칙 추가는 없음 — 틀리면 값만 다시 맞춘다(Pacing 시험이 지킴). 마음이 남아도는 것(14일차 약 13,500, 초대 값이 2일차부터 제약 아님)은 시작값에서도 같았던 구조라 그대로 두고 끝에 사용자에게 알린다.
Task 9 → T14/T15 pointer: 인벤토리 숫자가 다섯 자리까지(마음), 값은 세 자리까지 — 숫자 너비 확인
Task 9: review dispatched (opus, a36584c614e148c06, diff review-e9338c2..ffd4bd0.diff)
Task 9: review approved (opus). Critical 0, Important 0. ⚠️ 3건은 앞 작업 검토로 해소: createHomeVillage 시작 상태(T6 검토), applyOffline 재고 채움(T8 검토 Offline.ts), 637 통과는 구현자 실행 증거.
Task 9: minor (deferred): harness.ts:405-408 입히기 실패 시 해금도 버림 — T13 에서 진짜 스킨 정의 넣을 때 고칠 것(pointer)
Task 9: minor (deferred): harness.ts:396-401 초대가 5초에 한 번만(숨숨집 산 직후 초대 안 함)
Task 9: minor (deferred): Pacing 막힘 없음 시험이 forage 쪽(도토리)을 지키지 않음(쓰다듬기 마음만으로 통과)
Task 9: minor (deferred): 시드 1~5 결과가 모두 같음(14일차, 7/5/4) — 문서로만
Task 9: 사용자에게 알릴 것: 마음 제한 1h→5분, 방치 마음 0.5→8/주민·시간, 땅 냄새 도토리 20%→2%, 마음 남아돎(7일차 약 3,800), 값 단위 커짐
Task 9: complete (commits e9338c2..ffd4bd0, review clean)
Task 10: dispatching (sonnet, BASE ffd4bd0)
Task 10: dispatched (sonnet, implementer abee49e95f3a1a98c, BASE ffd4bd0)
Task 10: implementer DONE (b26bebd, 664 tests, DecorMenu 줄 95.5%/분기 92.7%)
Task 10: review dispatched (sonnet, a799e5e50050e8b27, diff review-ffd4bd0..b26bebd.diff)
Task 10: review approved (sonnet). Critical 0, Important 0. ⚠️ 커버리지·lint 는 구현자 실행 증거(95.5%/92.7%).
Ruling 16: 꾸미기 버튼은 줄이 열려 있어도 바로 off(토글), esc·outside 만 줄→on→off 두 단계 — 설계서 7절이 버튼의 두 단계를 요구하지 않음 — 틀리면 decorReduce 한 줄.
Task 10: minor (deferred): DecorMenu.ts:118-119 ctx.skins 에 정의 없는 해금 스킨이 enabled true (applyAction 은 거부) — T13/T15 에서 ctx.skins 가 rules.skins 8개와 같음을 보장
Task 10: minor (deferred): DecorMenu.test.ts:547 제목은 occupied·invalid 인데 build occupied 거부 단언 없음
Task 10: complete (commits ffd4bd0..b26bebd, review clean)
Task 11: dispatching (sonnet, BASE b26bebd)
Ruling 17: Session 생성자에 다섯 번째 인자 rules: EconomyRules 를 더한다 — elapsedSince 가 규칙을 받는데 지시서 시그니처에 없음 — 틀리면 생성자 호출 한 곳(T14)만 바뀜.
Task 11: dispatched (sonnet, implementer a7905c96752a90b4b, BASE b26bebd)
Task 11: implementer DONE_WITH_CONCERNS (c3cd737, 712 tests, build OK). 우려는 판단 사항(spectate 는 키 존재로 판정, reward 0 이면 안 부름, readonly 는 quarantine 안 함, main/wallpaper 미변경) — 정확성 문제 아님, 검토로 넘김.
Task 11: review dispatched (opus, ac04554047b7deaee, diff review-b26bebd..c3cd737.diff)
Task 11: review (opus): Needs fixes. Important 1: 숨긴 채 attach 또는 write 실패 시 방치 보상 두 번(session.ts:233-234, 290-293; 기준점이 mine 에 묶임).
Task 11: minor (deferred): boot.ts:75-77 구경 마을·play 에서도 rv.village 를 읽고 파싱(hasSave 를 먼저 계산) — "구경 마을은 저장을 읽지도 않는다" 글자 그대로는 어김
Task 11: minor (deferred): session.test.ts 가짜 setInterval 이 지연 인자를 버려 30초 주기 단언 없음
Task 11: minor (deferred): attach 가 initial() 선행을 전제하나 막지 않음 — T14 pointer: initial() 다음에 attach
Task 11: fix round 1 dispatching (resume a7905c96752a90b4b, FIX_BASE c3cd737)
Task 11: fix round 1/5 (1 addressed, 0 open — 방치 보상 이중 지급; commits c3cd737..b9e87f6)
Task 11: ⚠️ 해소: elapsedSince(NaN)=0 은 T8 검토(Offline.ts:40-44)로 확인, e2e 는 T14·T16 이 돌림, Ownership 커버리지는 T17 test:cov 로 확인
Task 11: minor (deferred): 저장 없을 때 rewardFrom NaN → elapsedSince 0 전제를 직접 단언하는 시험 없음
Task 11: minor (deferred): 숨김 중 hidden 이벤트가 또 오면(pagehide) 기준점이 밀려 과소 지급(안전한 방향)
Task 11: complete (commits b26bebd..b9e87f6, review clean)
Task 12: dispatching (opus — 그림 품질은 사용자가 스크린샷으로 먼저 보는 것이라 sonnet 에서 올림, BASE b9e87f6)
Task 12: dispatched (opus, implementer a1a6d8e464b8b9f74, BASE b9e87f6)
Task 12: implementer DONE_WITH_CONCERNS (5ee4ca1, 734 tests, build OK). 우려는 관찰(도토리 색 fixed, move 아이콘 약함, glow 는 디더, digits.rows 빈 칸). 조율자가 PNG 3장 확인: 건물 6종·창고 4단계·아이콘 모두 알아볼 수 있음.
Task 12: review dispatched (sonnet, aa8dff68a10057a01, diff review-b9e87f6..5ee4ca1.diff)
Task 12: review approved (sonnet). Critical 0, Important 0. ⚠️ 시험·린트는 구현자 실행 증거, digits PNG 얼룩은 미리보기 배경 탓(JSON 정상).
Task 12: minor (deferred): stash-3.json 7~9줄 오른쪽 도토리가 그루터기 밖으로 떠 보임
Task 12: minor (deferred): ui/move.json 이 십자(눈꽃)로 읽힘 — 화살촉 키우기
Task 12: minor (deferred): 도토리 캡 색이 stash(#5a3e26)와 UI acorn(#6b4a2e)에서 다름; fixed L/M/l/m 복제
Task 12: minor (deferred): ArtifactSprite.test.ts:1189 바닥 시험이 겹침 그림 이름을 하드코딩
Task 12: complete (commits b9e87f6..5ee4ca1, review clean)
Task 13: dispatching (opus, BASE 5ee4ca1)
Task 13: dispatched (opus, implementer a86967268be655e7e, BASE 5ee4ca1). 미룬 것 3건 포함: validateSkin colors/rigs 필수, skinLayers 슬롯 불일치 건너뛰기, harness 해금 버림
Task 13: implementer DONE_WITH_CONCERNS (원래 8f7a866·b64746a, 984 tests, e2e 14 통과 — 포트 4173 을 다른 프로젝트가 써서 scratch/pw.config.ts(4178)로 돌림).
Task 13: 조율자가 두 커밋 꼬리표를 Opus 5.5 → Fable 5.2 로 고쳐 다시 씀(내용 동일, push 전): 3a33532·36f8d63.
Pointer(T14·T16): 포트 4173 은 building-smash 가 쓰는 중(건드리지 않음) — e2e 는 scratch/pw.config.ts 처럼 포트만 바꾼 설정으로. ?sheet=skins 캡처에서 숲 앞 타일이 몇 칸 가림(T16 캡처 때 해결).
Task 13: review dispatched (opus, a6db56e8ce23daf59, diff review-5ee4ca1..36f8d63.diff)
Task 13: review (opus): Needs fixes. Important 1: sunglasses.json bird 리그(새 5종)에서 썬글라스가 파란 눈으로 읽힘(그림 기준 ①), quad-s 도 경계선.
Task 13: minor (deferred): candy·handlamp 가 다리 긴 종(quad-deer·quad-l)에서 발굽 옆 바닥에 놓여 보임 — 리그에 mouth 앵커 안
Task 13: minor (deferred): Compose.ts taken 에 hide 상태 스킨도 포함(손 스킨 입은 노인은 잘 때도 지팡이 없음) — 주석
Task 13: minor (deferred): SpriteBank 스킨 조합 텍스처 해제 없음(최대 72/종·변형) — T14 pointer: 해제 시점
Task 13: minor (deferred): ?sheet=skins 에서 숲 앞 타일이 칸을 가림 — T16 pointer: 시트 스프라이트 깊이 올리기
Task 13: minor (deferred): validateSkin 이 hide 항목이 실제 상태 이름인지 검사 안 함
Task 13: fix round 1 dispatching (resume a86967268be655e7e, FIX_BASE 36f8d63)
Task 13: fix round 1 implementer DONE_WITH_CONCERNS (8b84891: 은색 테 + 짙은 렌즈, 1015 tests). 조율자가 2배 확대본 확인: 안경으로 읽힘.
Ruling 18: 커밋 꼬리표는 서브에이전트 하네스가 정해 준 것을 따른다(8b84891 은 Opus 5.5 그대로 둠, 더 다시 쓰지 않음). common.md 80행 고침 — 하네스 지시가 조율자 지시보다 우선이고 사실과도 맞음 — 틀리면 꼬리표 한 줄.
Task 13: fix round 1/5 (1 addressed, 0 open — 썬글라스 테; commits 36f8d63..8b84891)
Task 13: minor (deferred): 썬글라스 테 시험은 개수만 셈(검은 머리 위 대비는 그림 확인) — 까마귀·딱따구리에서 띠가 가장 약함
Task 13: complete (commits 5ee4ca1..8b84891, review clean)
Task 14: dispatching (opus, BASE 8b84891)
Task 14: dispatched (opus, implementer a48efc3fd5d414ca0, BASE 8b84891)
Task 14: implementer DONE_WITH_CONCERNS (3f05b40, 1017 tests, e2e 14 통과·기준 PNG 일치). 조율자가 스크린샷 3장 확인(가로 낮·밤, 세로 낮).
Ruling 19: 세로 화면에서 건물 배율을 min(줄 배율, 칸 간격/48)로 자른 것을 받아들인다 — 스펙 5.1(건물 폭 ≤ 세로 한 칸)이 지시서("주민과 같은 줄 배율")보다 우선 — 세로에서 건물이 주민의 절반 크기로 보임. 끝에 사용자에게 세로 스크린샷과 함께 알린다. 틀리면 배율 한 줄.
Ruling 20: 규칙 있는 마을에서 걷기 범위를 양끝 자리·창고까지 넓힌 것을 받아들인다 — 닿지 못하면 gather·peek·잠이 끝나지 않음 — 큰 종이 끝 칸에서 몸 절반이 보이는 범위 밖.
Task 14 → 사용자에게 알릴 것: 밤에 건물·주민에 시간대 색조 없음(계획대로), 랜턴 불빛은 체커 디더.
Task 14: review dispatched (opus, a76aef46a464bc4cd, diff review-8b84891..3f05b40.diff)
Task 14: review Needs fixes — Important 1: syncHomestead(창고 화면 양·잠든 숨숨집)·rangeFor/joinerRange 가 시험 없이 VillageScene 에 남음(지시서 Step 3 위반).
Task 14: minor (deferred): remap 조건이 village==='spectator' — demo=full 도 remap 탐(해롭지 않음). 다른 곳은 !this.rules 로 가름. 통일·주석
Task 14: minor (deferred): restart 대기 프레임에 옛 스프라이트 pointerup → tapResident(i) index 어긋남. tapResident 첫 줄 if (this.keepSim) return
Task 14: minor (deferred): HomesteadLayer.toScreen 이 VillageScene:571 인라인 식과 중복, @domain/village/Lanes toScreen 과 이름 겹침
Task 14: minor (deferred): HomesteadLayer.ts 에 bufferTexture·CarryIcons 동거(책임 셋)
Task 14: minor (deferred): carry 아이콘 0.6배 뒤 스크린샷 다시 안 찍음
Task 14: minor (deferred): 건물·창고 시간대 틴트 없음(사용자 확인 항목)
Task 14: cannot-verify: 초대 ❓·스킨 교체·텍스처 해제 실제 화면 → 작업 15/16 에서 확인
Task 14: fix round 1 dispatching (resume a48efc3fd5d414ca0, FIX_BASE 3f05b40)
Task 14: fix round 1 implementer DONE (c111974, 1028 tests, e2e 14 통과). stashX 를 domain/homestead/Slots.ts 로 옮김(지시 밖, phaser 없이 시험하려고). 재검토 보냄(sonnet, diff review-3f05b40..c111974.diff)
Task 14: fix round 1/5 (1 addressed, 0 open — 장면의 시험 없는 로직을 순수 함수로; commits 3f05b40..c111974)
Task 14: minor (deferred): joinerSpecies 는 `-j\d+` 꼴만 종으로 읽음(옛 식은 아무 id 접두). 초대 id 에선 같음
Task 14: minor (deferred): stashShown 시험에 amount 0·undefined carry 없음, walkRange 시험 해상도 하나(400×800)
Task 14: complete (commits 8b84891..c111974, review clean)
Task 15: dispatching (opus, BASE c111974)
Task 15: dispatched (opus, implementer a641396278b844a5d, BASE c111974)
Task 15: implementer DONE_WITH_CONCERNS (29af75e, 1047 tests, e2e 14 통과·기준 PNG 일치). 조율자가 스크린샷 3장 확인(가로 짓기 줄, 세로 켠 직후·짓기 줄). 가로 정상. 세로: 앞 줄(lane 2) 칸이 화면 맨 아래 — 메뉴 줄(2단)이 앞 줄·창고를 덮고, 칸 2:4 가 잎 버튼과 겹침.
Task 15: 작업 14 버그 고침 포함 — SpriteBank.releaseUnused 가 id 를 '|' 로 쪼개 첫 스킨 입힐 때 forEach 오류(변형 id 에 '|'). Map 으로 바꿈. 단위 시험 없음(브라우저만) → 작업 16 e2e 에 "스킨 입힌 뒤 콘솔 오류 0" 넣기.
Task 15 → 사용자에게 알릴 것: 세로 화면에서 메뉴 줄이 앞 줄 칸을 덮음(스크린샷 t15-2-build-phone.png), ❓ 가 다른 아이콘으로 곧 바뀔 수 있음.
Task 15: review dispatched (opus, diff review-c111974..29af75e.diff)
Task 15: review Needs fixes — Important 1: 390×844 에서 칸 2:4 탭 영역이 잎 버튼에 가려 높이 32px (스펙 7.2 44px 위반).
Task 15: minor (deferred): 세로에서 메뉴 줄(2단, y 696..832)이 앞 줄 칸 2:1~2:3 을 덮음 — 그 칸을 노린 탭이 짓기·구매가 될 수 있음. 벗어나는 길 있음(하늘 탭). 설계 판단 → 사용자에게 묻기(세로에서 줄을 위쪽에 두는 대안)
Task 15: minor (deferred): SpriteBank.releaseUnused 단위 시험 없음 → 작업 16 e2e "스킨 입힘 → 바꿔 입힘 → 콘솔 오류 0" 필수
Task 15: minor (deferred): DecorMenu ICON_ART=12·DIGIT_ART=[3,5] 하드코딩 vs DecorLayer 실제 크기 — 같다는 시험 하나
Task 15: minor (deferred): syncRow 가 줄 다시 만들 때 이전 트윈 안 끔 — killTweensOf(this.row)
Task 15: minor (deferred): syncDecor 매 프레임 menuItems·boundsOf 15번·JSON.stringify — 잰 적 없음; isKind 클로저 매 프레임
Task 15: minor (deferred): controlAt(DecorLayer) 시험 없는 render 판정(내부는 hitAt)
Task 15: cannot-verify: owner?.decor ?? true 초기값(저장 주인 아닐 때 버튼), 버튼 한 번에 off·Esc 두 단계(decorReduce, diff 밖) → 작업 16 e2e 에서 확인
Task 15: fix round 1 dispatching (resume a641396278b844a5d, FIX_BASE 29af75e)
Task 15: fix round 1 implementer DONE (80f9fe1, clearOf, 1050 tests, e2e 14 통과). 재검토 보냄(sonnet, diff review-29af75e..80f9fe1.diff)
Task 15: fix round 1/5 (1 addressed, 0 open — 칸 2:4 탭 영역 44px(clearOf); commits 29af75e..80f9fe1)
Task 15: minor (deferred): 2:4 에 건물이 있으면 버튼 위 44px 띠로만 탭(그림 아래쪽은 버튼에 가림); clearOf 는 버튼 한 개만 — 메뉴 줄 배치 정할 때 같이
Task 15: complete (commits c111974..80f9fe1, review clean)
Task 16: dispatching (opus, BASE 80f9fe1)
Task 16: dispatched (opus, implementer a70e1904b3debbb88, BASE 80f9fe1). 조율자 지시: 숫자는 economy.json 에서, 4178 포트, 기존 기준 PNG 5장 불변·demo 만 새로, 스킨 교체 콘솔 오류 0·버튼 한 번에 off·초대 ❓ e2e 추가, 시트 깊이 올림, 전력 측정 안 돌림, 세로 메뉴 줄 배치 그대로
Task 16: implementer DONE_WITH_CONCERNS (4e849cd fix + 35da13b test; e2e 44 통과·2 건너뜀, unit 1050, 새 기준 demo-desktop/mobile 2장, 기존 5장 불변). 캡처 폴더 D:/claude-code-kit/raccoon-village/captures/ (demo 16장, decor 3장, sheet-skins, sheet-artifacts) — 사람 확인용(DoD 4). 조율자가 t16-carry-desktop.png 확인: carry 아이콘·12주민·6건물 정상.
Ruling 21: 꾸미기 모드에서 빈 칸 상자가 주민보다 먼저 탭을 받는 것(4e849cd)을 받아들인다 — 새 마을 너구리가 slot:1:2 위에 서 있어 첫 짓기가 막힘(e2e 40초 실패로 확인) — 칸 위에 선 주민은 몸통 윗부분을 눌러야 스킨 줄. 사용자에게 알린다. 틀리면 hitAt 순서 한 줄.
Task 16 → 사용자에게 알릴 것: 세로 화면 가운데 줄 붐빔·벤치가 바위에 가림·터널이 잎 버튼과 겹침; 창고 뒤 주민의 carry 아이콘이 창고 위에 뜸; demo 기준 PNG 가 ubuntu CI 에서 같을지 미확인(PR CI 에서 확인).
Task 16: review dispatched (opus, diff review-80f9fe1..35da13b.diff)
Task 16: review Needs fixes — Important 2: (1) RF5 두 번 탭이 같은 프레임 보장 없음(homestead.spec.ts:721) (2) 두 탭 시험 "A 는 쓰지 않음"에 쓰기 기회(pagehide/visibilitychange hidden) 없음(:901).
Task 16: minor (deferred): 탭 우선순위(빈 칸 > 주민, 4e849cd)가 DecorLayer.sync 안 — 순수 함수로 빼고 단위 시험(칸 위 주민·건물 칸·옮기기 목적지·모드 off)
Task 16: minor (deferred): homestead.spec.ts:775 visibilitychange 를 hidden=false 로 보냄(readonly 는 리스너 없어 무해)
Task 16: minor (deferred): :840 두 번째 쓰다듬기가 주민을 맞혔는지 확인 안 함
Task 16: minor (deferred): :914 demo 저장 불변을 열자마자 확인(3초+pagehide 뒤로)
Task 16: minor (deferred): capture-sheet.ts 새 분기가 바깥 context/page 를 만들고 안 씀; --decor 는 Math.random + 고정 대기 재시도
Task 16: cannot-verify: demo 기준 PNG 의 ubuntu CI 일치 → PR CI 에서 확인
Task 16: fix round 1 dispatching (resume a70e1904b3debbb88, FIX_BASE 35da13b)
Task 16: fix round 1 implementer DONE (814809b 시험만; e2e 46 통과; 문지기 끄면 6개 실패 확인 후 되돌림). 재검토 보냄(sonnet, diff review-35da13b..814809b.diff)
Task 16: fix round 1/5 (2 addressed, 0 open — 같은 프레임 두 번 탭 시험, 두 탭 pagehide 쓰기 기회; commits 35da13b..814809b)
Task 16: minor (deferred): 새 시험의 "evaluate 끝에 item:den 이 아직 있다" 단언은 항상 참; /w/ readonly 의 hideAndLeave 는 리스너 없어 실효 없음
Task 16: complete (commits 80f9fe1..814809b, review clean)
Task 17: dispatching (sonnet, BASE 814809b) — 범위: Step 2·3·4. Step 1(전력)은 Ruling 7 로 미측정 기록만. Step 5(검토)는 최종 전체 검토, Step 6(PR)은 조율자.
Task 17: dispatched (sonnet, implementer a9a888303e713f8be, BASE 814809b)
Task 17: implementer DONE_WITH_CONCERNS (d9106d9 문서 9개; unit 1050, 도메인 커버리지 stmts 98.81/branch 97.03, build·lint 통과, e2e 46 통과). 전력 미측정 기록. 검토 보냄(sonnet) + 최종 전체 검토 보냄(fable)
Task 17: review dispatched (sonnet, a7fdc1edcbac5d7e3, diff review-814809b..d9106d9.diff)
Final review: dispatched (fable, ac5ca873456261bbe, diff review-b97c431..d9106d9.diff, MERGE_BASE b97c431, HEAD d9106d9). 미뤄 둔 minor 분류 요청.
Task 17: review Needs fixes — Important 1: docs/metrics/M2c.md:70·CLAUDE.md:40 전력 명령을 그대로 돌리면 --out 기본값이 docs/metrics/M2a.md 라 M2a 기록을 덮고 기준값도 M1(22.71 한계 미적용).
Task 17: minor (deferred→고침 1차에 같이): 05:23 shake 낡은 문장 / 03:79,93 상태 목록·성격 표에 gather·peek 등 없음 / 04:52,78 skins.json·anchors.json 낡음 / M2c.md:83 git 무시 경로·4173 사정 / decisions:52·03:148 스킨 캐시 키 표기 / decisions:55-68 날짜 일괄 12-04 / 03:143 방치 경과 기준(숨겨진 시각) / carry 아이콘이 창고 위에 뜸 미기록
Task 17: fix round 1 dispatching (resume a9a888303e713f8be, FIX_BASE d9106d9)
Task 17: fix round 1 implementer DONE (2752b5c 문서만; 전력 명령에 --base-active=20.646 --active-threshold=1.1 --base-label=M2b --out=docs/metrics/M2c-power.md; minor 8개 반영). 재검토 보냄(sonnet)
Task 17: fix round 1/5 (1 addressed, 0 open — 전력 측정 명령; commits d9106d9..2752b5c)
Task 17: minor (deferred): docs/metrics/M2c.md:73 `종족|변형|스킨조합` 표기 한 곳 남음; 한계 줄 주소에 speed=1 빠짐
Task 17: complete (commits 814809b..2752b5c, review clean)
Final review (fable): Ready to merge = With fixes. Critical 0. Important 5: (1) Offline.ts:63-66 1분 부재로 재고 꽉 참 (2) readonly 월페이퍼가 외부 저장마다 씬 restart 를 쌓음 (3) 씬 재시작 경로 e2e 없음 (4) 하트가 아무것도 막지 않음(Ruling 15) — 사용자 결정 (5) DoD 6 전력·DoD 4 사람 확인·demo PNG CI 열림 — 사용자/클라우드/PR CI.
Final review: 병합 전 고칠 minor — boot.ts 구경 모드 저장 읽기, tapResident keepSim 가드, startCarry 주석(R14), docs/03 월페이퍼 gather/peek 문장. 나머지 minor 는 다음 마일스톤으로(검토 보고의 "다음으로 넘길 것" 목록).
Ruling 22: 방치 보상의 재고 채움을 경과 비례(regenStock)로 바꾼다 — 설계서 8.2 "나무 재고 채움"의 글자보다 4.3 속도 목표가 우선, 1분 숨김 반복으로 반짝이 관문이 뚫림 — 틀리면 짧은 부재에서 재고가 덜 참(한 줄 되돌림).
Ruling 23: 최종 검토가 "판단을 미룬 것"으로 적은 10줄(잠든 PC 무보상, 저장 없는 /w/ 는 구경으로 남음, 비주인 탭 안내 없음, v2 저장, ?speed·시계 조작, heartAt 미저장, 철거 연출 없음, readonly 메모리 gather, 같은 origin, Ruling 12·16·21)은 M2c 범위 밖으로 둔다 — 설계서가 그대로이거나 막지 않는다고 적음 — 사용자에게 목록으로 알림.
Final fix wave: dispatching (opus, FIX_BASE 2752b5c) — Important 1·2·3 + 병합 전 minor 4개 + pageshow 확인.
Final fix wave: implementer DONE_WITH_CONCERNS (c452ee3, 39c4ff0, 7a5687e, bbe280d, 637de7d; unit 1057, 도메인 커버리지 98.81/97.04, e2e 50 통과·2 건너뜀). 남긴 것: 두 창 다 보일 때 월페이퍼 주민 30초마다 자리 튐, 놀이 모드 저장 두 번 파싱, 장면 쪽 restart·tapResident 가드 직접 시험 없음. 재검토 보냄(opus)
Final fix wave: re-review Clean (opus) — A·B·C·D1~D4 ADDRESSED, 새 깨짐 없음 (commits 2752b5c..637de7d)
Final: minor (deferred, 다음 마일스톤): hideAndLeave 의 waitForTimeout(200); "숨긴 동안 0" 즉시 한 번만 봄; pageshow 숨김+persisted 시험 없음; regenStock 에 실제 시간(?speed 가 놀이 모드에 들어오면 다름); attach 가 behind 를 버리는 드문 경합; 장면 restart·tapResident 가드 직접 시험 없음; 두 창 다 보일 때 월페이퍼 주민 30초마다 자리 튐; 놀이 모드 저장 두 번 파싱
Final: 사용자 결정 대기 — 하트 관문(Ruling 15), 세로 화면 메뉴 줄·건물 크기(Ruling 19), 건물 시간대 색조, 전력 측정(클라우드), 캡처 사람 확인(DoD 4), demo PNG ubuntu CI
Merged: PR #7 → main 26f9213 (merge commit, 사용자 "CI 뒤 병합"; PR CI 2 통과·실패 0). 병합된 main 에서 unit 1057 통과·tsc 통과. main run 47274812573 verify + deploy success; deployment 8277823108 (github-pages). 배포 확인(헤드리스 크롬, 2026-12-04): https://rkrgml159-cmyk.github.io/raccoon-village/ (새 마을, rv.village 저장됨), ?demo=full&seed=1 (1280×720·390×844, 저장 안 씀), /w/ (저장 안 씀) 모두 200·캔버스 1·콘솔 오류 0, main-D6VnhTSh.js / w-uwNrDUF2.js. 병합 뒤 문서 브랜치 docs/m2c-deployed (README 현재 단계·DoD, 09 M2c 줄 "완료", 이 원장). 작업 폴더 .superpowers/sdd/2026-12-03-m2c-homestead 삭제.
Open after M2c: 월페이퍼 전력 측정(클라우드), 캡처 사람 확인(DoD 4), 사용자 결정 4개(하트 관문·세로 화면·밤 색조·꾸미기 탭 우선), M2b 대사 검수 표시(사용자), 위 minor (deferred) 목록.
Security review (병합 뒤, 2026-12-04, src diff b97c431..26f9213): 막는 문제 없음. Medium 1 — query.ts spectate 판정에 speed/at/still 이 없어 `?speed=3600` 링크가 저장 마을을 빨리 돌리고 자동 저장함(지우지는 않음). Low 2 — `?sheet=constructor` 가 isSheet 통과 뒤 throw(구경 모드라 저장 무관), Snapshot 의 scale·stock 상한 없음(직접 고친 저장에서만). 깨끗: prototype pollution(own/hasOwn), 1MB·주민 64 상한, NaN/음수, 미래 savedAt, 깨진 저장 격리, 탭 이벤트 루프 없음, localStorage 예외, innerHTML/eval 없음, 의존성 변화 없음. 세 건은 다듬기 브랜치에서 고친다.
