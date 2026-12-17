# M3b 측정

`feat/m3b-subtitles`, 2026-12-17. PR #13, 같은 날 main 병합·배포(main 63bb9f4, run 49985351893). 값과 결정은 모두 Claude 가 정했고 사장님 확인 대기다(`docs/decisions.md`, 열린 질문 15). 자막 글(`data/dialogue/subtitles.json` 32쌍)은 사장님 검수 대기.

## 값 (`data/economy.json`)

| 항목 | 값 |
|---|---|
| `subtitles.chance` (걸음마다 자막이 붙을 확률) | 0.5 |
| 자막 있는 말풍선 수명 `BUBBLE_TTL_SUBTITLED` | 3500 ms (말풍선 2500 + 1000) |
| 자막 글자 `SUB_PX` / 색 `SUB_COLOR` | 11 px / `#6b665e` |
| 자막 한 줄 최대 `SUBTITLE_MAX_CHARS` / 종류별 최소 쌍 `MIN_EXCHANGES` | 14자 / 8쌍 |

## 실제로 붙는 비율 (시드 1 데모 저장, 챕터 4, 속도 1, 150초, 50 ms 표본)

해시 키가 듀엣 id 뿐이던 첫 구현: 말풍선 26개 가운데 자막 8개(31%), 그중 다시 연 뒤 첫 네 듀엣(`duet-0`~`duet-3`)은 여덟 걸음 모두 자막 없음 — 듀엣 id 는 불러올 때마다 0 부터 다시 세므로(`Snapshot.fromSnapshot` 의 `nextDuetId: 0`) 모든 마을이 다시 열 때마다 같은 무늬를 밟았다. 키에 두 주민 id 를 넣은 뒤(`id|a|b`) 무늬는 만남마다 달라진다. 걸음 하나하나의 확률은 둘 다 0.5 다(`duet-0`~`duet-199`, 걸음 0~3: 101·96·104·83 / 200).

속도를 올려도 말풍선은 분당 13개쯤으로 거의 그대로다(속도 1·3·8·24 에서 60초에 13·6·8·14개). 듀엣의 걸음은 실제 시간으로 가고 풍선 수명도 실제 시간이라, e2e 와 캡처의 속도 24 는 듀엣이 더 자주 *시작*하게 할 뿐이다.

## 시험

- vitest 1340 (71파일). 커버리지 `src/domain` 98.74% statements · 96.82% branches · 99.79% functions · 99.46% lines (`npm run test:cov`).
- e2e 76 통과 + 2 건너뜀(데스크톱·모바일). 새 시험 `tests/e2e/subtitles.spec.ts` 3개 × 2: 번역기 마을은 자막이 14.5초(데스크톱)·31.7초(모바일) 안에 보였고, 챕터 3 마을은 말풍선 세 번 동안 자막 없음, 구경 마을은 `story` 없음·자막 없음.
- `SpectatorGolden.test.ts` 와 기준 그림 11장은 손대지 않고 통과. `npm run build`, `npm run lint` 통과.
- 캡처(사람 확인 대기): `npm run capture:sheet -- --subtitles` → `captures/subtitles-desktop.png`(인사 한 쌍 "으으아? (아직. 같이 갈래?)" / "뀨뀨르뀨? (밥 먹었어?)"), `subtitles-mobile.png`. 세로 화면에서는 듀엣 짝 둘의 풍선이 겹칠 수 있다(풍선끼리 비키지 않는 기존 동작, 자막이 풍선을 키워 더 눈에 띔).

## 월페이퍼 전력 (이 클라우드 세션, M2c·M3a 에서 미뤄 둔 측정 포함)

M2b 와 같은 방식(headless Chromium + SwiftShader, 10분, 30초 간격, 숨김 4표본). Chromium 은 158(M2b 는 153)이라 절대값 비교는 참고용이다.

| 마을 | 활성 평균 (cpu_s/30s) | M2b 20.646 대비 | 숨김 ÷ 활성 | 첫 로드 | fps | 판정 |
|---|---|---|---|---|---|---|
| `/w/?n=30&seed=1&speed=1` (`docs/metrics/M3b-power.md`) | 14.462 | 0.70배 (한계 1.1) | 0.0% (한계 10%) | 541 ms | 59.8 | PASS |
| `/w/?demo=full&seed=1&speed=1` 12명 + 건물 6종 + 스킨 8종 (`docs/metrics/M3b-power-demo.md`) | 12.654 | 0.61배 | 0.1% | 553 ms | 59.7 | PASS(참고) |

두 마을 모두 `story` 가 없어 자막은 그리지 않는다. 자막이 더한 것은 슬롯 6개의 숨긴 `Text` 하나씩뿐이라(프레임마다 할당 없음) 번역기 마을의 추가 비용은 자막이 보이는 동안의 글 한 줄 그리기다.
