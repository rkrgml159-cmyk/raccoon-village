# 너구리 마을 (Raccoon Village)

무너진 문명 위에서 너구리·곰·사람이 종족 구분 없이 모여 사는 마을을 키우는 힐링 방치형 시뮬레이션. 주인공은 너구리.
핸드폰(iOS/Android) + 컴퓨터(브라우저 URL, 월페이퍼 모드).

- 기획 문서: [docs/00-README.md](docs/00-README.md)
- 확정 결정 로그: [docs/decisions.md](docs/decisions.md)
- 스택: Phaser 4 · TypeScript · Vite · Capacitor · Supabase (예정)

현재 단계: **M3b 번역 자막 배포 완료**(2026-12-17, GitHub Pages, main 63bb9f4, PR #13. M3a 는 2026-12-05, main c15935d). 너구리 1마리와 빈 터에서 시작해 건물 6종을 놓고, 마음으로 주민을 초대하고, 스킨 8종을 입히고, 껐다 켜도 마을이 남으며, 돌아오면 주민이 모아 둔 것을 들고 나온다. 유물 열 개를 모아 챕터 4 에 닿으면 주민들의 말 절반쯤에 한국어 자막이 붙는다. 월페이퍼 전력은 M3b 에서 쟀다(n=30 활성 14.462 cpu_s/30s, M2b 의 0.70배, PASS). 다음: M3 나머지(M3c 절기·기념일, M3d 소리, M3e 세계관 속마음 줄, M3n 주민 이름).

**M3b 번역 자막**은 2026-12-17 에 main 에 병합·배포했다(PR #13, CI 초록 → 기존 지시대로 병합, run 49985351893 verify+deploy 녹색. superpowers 플러그인이 실리지 않은 세션이라 설계서 → 계획 → 서브에이전트 작업·리뷰 → 기록을 손으로 따랐다. 설계서·계획·자막 글은 Claude 가 썼고 사장님 확인·검수 대기). 말 줍는 상자(`translator`)가 있는 마을에서 인사·수다·털 고르기·화해의 말풍선 절반쯤에 작은 한국어 한 줄이 괄호 안에 붙고(`"뀨뀨르뀨? (밥 먹었어?)"`), 그 풍선은 1초 더 머문다. 자막 글은 `data/dialogue/subtitles.json`(종류별 주고받기 8쌍), 확률은 `data/economy.json` 의 `subtitles.chance`. 구경 마을·저장 없는 월페이퍼·시뮬 난수·기준 그림은 그대로다. 측정은 `docs/metrics/M3b.md`. 캡처: `npm run capture:sheet -- --subtitles`(`captures/subtitles-desktop.png`·`subtitles-mobile.png`).

**M3a 챕터와 발굴**은 2026-12-05 에 main 에 병합·배포했다(PR #10, 병합은 사장님 결정). 설계서·계획·유물과 챕터 글은 Claude 가 썼고 사장님 확인·검수 대기다. 새 마을이 챕터 0~4 를 따라 조용히 넘어가고(챕터 이름 한 단어가 4초), 초대 종족이 챕터를 따르고, 첫 산짐승·첫 사람이 들어오면 마을이 4초 멈추고, 건물을 짓거나 우물·땅 냄새로 "오래된 물건" 17종을 찾아 꾸미기 모드의 책(도감)에서 본다. 시뮬은 `docs/metrics/M3a.md`. 캡처: `npm run capture:sheet -- --relics`(`captures/relics.png`), `-- --book`(`captures/book-desktop.png`·`book-mobile.png`).

**M2c 다듬기**도 2026-12-05 에 main 에 병합·배포했다(PR #9, main 013c159). Claude 가 정한 것은 사장님 확인 대기다. 링크로 저장을 건드리지 못하게 막고, 세로 화면 배치와 밤 색조를 고치고, 마음이 남지 않게 수입을 줄이고, 월페이퍼가 다른 탭의 저장을 따라갈 때 주민이 제자리에 있게 했다.

## 로컬 실행
```
git clone https://github.com/rkrgml159-cmyk/raccoon-village.git
cd raccoon-village
npm ci
npm run dev        # /play
npm run dev:wall   # /w/ (월페이퍼 모드)
npm run capture:sheet -- --sheet=<종족 id>   # 시트 캡처 (--species=all, --bg=1 16조합, --portrait=1 1080×2400)
npm run capture:sheet -- --demo              # ?demo=full 16장 (--skins, --artifacts 시트, --decor 꾸미기 3장도 같은 방식)
npm run capture:sheet -- --subtitles         # 번역기 마을의 자막 말풍선 2장 (--relics, --book 은 M3a 도감)
```

## 공개 URL
- 플레이: https://rkrgml159-cmyk.github.io/raccoon-village/
- 월페이퍼: https://rkrgml159-cmyk.github.io/raccoon-village/w/

## 쿼리 파라미터
| 파라미터 | 의미 |
|---|---|
| `at` | 기기 시계 대신 지정한 날짜/시각으로 시작 (예: `at=2026-10-10T05:00`). 읽을 수 있는 값이 붙으면 구경 마을(저장을 읽지도 쓰지도 않음) |
| `speed` | 시간 배속, 1~3600 (`speed=600`이면 하루 2.4분). 1보다 크면 구경 마을 |
| `seed` | 너구리 행동 난수 시드 고정 |
| `still` | `1`이면 애니메이션·하늘 보간 없이 정지 화면 (스크린샷용). 구경 마을 |
| `debug` | `1`이면 디버그 텍스트 표시(주민별 욕구·특성, 진행 중 듀엣) |
| `n` | 주민 수, 1~40 (기본 12) |
| `species` | `all`이면 25종 쇼케이스 |
| `sheet` | 실제 종족 id를 주면 그 종족의 26프레임 시트 (예: `sheet=fox`, 없는 id 는 무시). `skins`는 25종 × 스킨 8종, `artifacts`는 건물 그림 × 4계절 |
| `demo` | `full`이면 주민 12명 + 건물 6종(숨숨집 1·2·3단계) + 스킨 8종을 나눠 입은 구경 마을(스크린샷·전력 측정·홍보용) |
| `duet` | 듀엣 종류(`greet`·`chat`·`sitTogether`·`chase`·`share`·`groom`·`quarrel`·`makeUp`) 또는 `all`. 너구리 두 마리가 그 듀엣의 첫 장면으로 정지(스크린샷용) |

## 조작
- 플레이(`/`): 구경 매개변수(`n`·`seed`·`species`·`sheet`·`duet`·`demo`)가 없으면 **저장된 마을**(없으면 너구리 1마리 + 빈 터). 주민을 탭하면 속마음 한 줄(관계에 따라 끝에 ❤/💧)이 뜨고, 마음은 주민마다 실제 20시간에 한 번 얻는다. 잎 버튼이 꾸미기 모드(가로 화면은 오른쪽 아래, 세로 화면은 오른쪽 위; 세로에서는 메뉴 줄도 위쪽): 빈 칸 탭 → 짓기, 건물 탭 → 옮기기·치우기·올리기·초대, 주민 탭 → 스킨. 자원 숫자는 이 모드 안에서만 보인다. 저장 키 `rv.village`.
- 구경 매개변수(`n`·`seed`·`species`·`sheet`·`duet`·`demo`)나 시계·배속·정지 링크(`at`·`1보다 큰 speed`·`still`)가 붙은 `/`: 구경 마을(탭하면 속마음만, 저장을 읽지도 쓰지도 않음). 시험은 주소 대신 `window.__rvTest = {at, speed}` 를 먼저 넣어 시계를 정한다.
- 월페이퍼(`/w/`): 입력 없음. 저장된 마을이 있으면 읽기 전용으로 보여 주고(다른 탭이 저장하면 주민은 제자리에서 걷던 채로 새 건물·새 주민만 나타남), 없으면 구경 마을. 10분마다 랜덤 주민의 속마음이 저절로 뜬다.

## M1 완료 기준
- [x] 공개 URL `/w/`에서 현재 시간대·계절의 하늘과 너구리가 보이고 멍·걷기·앉기를 반복한다 — Pages 배포 성공(main 950e889, run 41633620005 verify+deploy 녹색). 같은 빌드에 대해 CI e2e가 `/w/` 상태 변화(멍→걷기/앉기)를 확인
- [x] 탭 숨김 CPU가 활성 대비 10% 미만 — `docs/metrics/M1.md`: 활성 평균 9.684 cpu_s/30s, 숨김 평균 0.017, 비율 0.2%, PASS (10분 측정)
- [x] `src/domain` 커버리지 90% 이상, CI 녹색 — statements 98.84% · branches 99.03% · functions 100% (임계 90%), 단위 테스트 95 · e2e 8, CI verify 통과
- [x] `?speed=600` 타임랩스 캡처 — `captures/timelapse-2026-10-10T05-00.webm` (857 KB, 20초 테스트 실행, `captures/`는 gitignore라 로컬 산출물. 150초 본 실행은 데브로그 산출물이라 커밋하지 않음)
- [x] 스크린샷 베이스라인 4장 (M2a에서 showcase 1장 추가, 총 5장) — `tests/capture/baseline/`: `play-desktop.png`, `play-mobile.png`, `wallpaper-desktop.png`, `wallpaper-mobile.png`

## M2a 완료 기준
- [x] `?species=all`에서 25종이 서로 다른 실루엣·색으로 보인다 — 쇼케이스 베이스라인 `tests/capture/baseline/showcase-desktop.png`
- [x] 기본 마을(`n=12`) 1시간 방치 시 모든 주민이 멍·걷기·앉기·자기를 하며 화면 이탈이 없고 스폰 시 겹치지 않는다(지나칠 때의 겹침은 M2b 회피 전까지 허용; 세로 화면에서 주민이 많으면 겹칠 수 있음(M2b 회피 전)) — 데스크톱 `play-desktop.png`에서 스폰 겹침 없음 확인
- [x] 이끼 숲·폐허 배경이 4계절×4시간대에서 어색하지 않다 — `npm run capture:sheet -- --bg=1` 16장을 리뷰에서 판정(로컬 산출물)
- [x] 도메인 커버리지 90%+, 데이터 검증 테스트, e2e 녹색 — statements 98.35% · branches 96.65% · functions 100% · lines 99.16%, 단위 253(19파일), e2e 9 통과 + 1 건너뜀(쇼케이스는 desktop 전용)
- [x] 30마리 월페이퍼 전력 PASS — `docs/metrics/M2a.md`: 활성 21.94 cpu_s/30s(M1의 2.27배, 기준 2.5배로 수정 — 메모 참조), 숨김 0.024, 비율 0.1%
- [x] 문서 갱신(02·03·05·09·decisions·CLAUDE.md·README) + Pages 배포 — main 2849529, run 41679182501 verify+deploy 녹색, deployment 7525160071 success

## M2b 완료 기준
- [x] `n=12` 10분 타임랩스에서 8종 듀엣이 전부 1회 이상 — `docs/metrics/M2b.md` 2차: greet 36 · chat 25 · chase 7 · sitTogether 4 · share 3 · quarrel 3 · makeUp 2 · groom 1 (speed 600, seed 1, `captures/duet-log.json`)
- [x] 인사·수다·같이 앉기 연출 — `npm run capture:sheet -- --duet=all` + `--duet=<type>` 8장으로 마주 보기·교대 말풍선·나란히 앉기·등 돌리기 확인(로컬 산출물; 스펙의 `?duet=chat` 베이스라인 추가는 하지 않았다 — 베이스라인은 still 5장 그대로)
- [x] 플레이 모드 탭 → 속마음 1줄, 월페이퍼 10분마다 1회 자동, 화면에 숫자 없음 — e2e `tap shows a thought bubble in play mode`, `wallpaper ignores taps`
- [ ] `thoughts.json` ≥ 240줄(560줄), 금지어 0 — 테스트 통과. **사람 검수 표시는 `docs/dialogue-review.md`에서 대기 중**
- [x] 도메인 커버리지 90%+, 실제 데이터 테스트, e2e 녹색, 72프레임 연결성 — statements 98.56% · branches 96.81% · functions 100% · lines 99.26%, vitest 423(34파일), e2e 14 통과 + 2 건너뜀
- [x] 전력 PASS + 문서 갱신 + Pages 배포 — 전력 PASS(활성 20.646 cpu_s/30s, M2a 대비 0.94배, 숨김 0.1%), 문서 갱신 완료, main 2b09d2d(PR #5), run 42973747356 verify+deploy 녹색, deployment 7703610121 success

## M2c 완료 기준
- [x] 새 마을에서 숨숨집·나무를 짓고 두 번째 너구리를 초대할 수 있다 — e2e `homestead.spec.ts`, 경제 시뮬 첫 10분(`docs/metrics/M2c.md`)
- [x] 껐다 켜도 주민·관계·건물·스킨·자원이 그대로, 저장이 깨져도 게임이 뜬다(`rv.village.bad`) — 단위(스냅샷 왕복·파싱) + e2e
- [x] 2시간 비운 뒤 돌아오면 주민이 들고 나오고 창고가 늘어난다 — e2e(`savedAt` 을 과거로)
- [ ] `?demo=full` 스크린샷에서 6종 건물·8종 스킨이 구분되고 스킨 시트 25종이 어색하지 않다 — 캡처는 `captures/` 에 만들었고 **사람 확인 대기**
- [x] 경제 시뮬 시험 통과(다 채우는 날 14일차), `npm test` · `npm run build` · lint · e2e 통과, 도메인 커버리지 90%+ — vitest 1057(57파일), e2e 50 통과 + 2 건너뜀, statements 98.81% · branches 97.04% · functions 99.75% · lines 99.42%
- [ ] 월페이퍼 전력 기준 — **미측정**(클라우드 세션 필요). 구경 모드·월페이퍼의 기존 동작과 기존 기준 그림 5장은 그대로(`demo-desktop`·`demo-mobile` 2장 추가)
- [x] 검토 — 브랜치 전체 검토(Important 3건 수정·재검토 통과) 뒤 PR #7 병합, Pages 배포(main 26f9213, run 47274812573). 보안 검토는 병합 뒤(2026-12-04)에 했고 막는 문제는 없다. 고칠 것 3건(`?speed`·`?at`·`?still` 링크가 저장 마을을 빨리 돌림, `?sheet=constructor` 가 오류, 저장의 `scale`·`stock` 상한 없음)은 다듬기 브랜치에서 고쳤다(아래)

## M3b 완료 기준 (PR #13, 2026-12-17 병합·배포)
- [x] 번역기 유물이 있는 저장 마을에서 말풍선에 자막이 붙는다, 번역기 없는 챕터 3 마을·구경 마을에는 붙지 않는다 — e2e `subtitles.spec.ts`(데스크톱·모바일), 단위 `Subtitles.test.ts`
- [x] 자막 고르기는 시뮬 난수를 쓰지 않는다(듀엣 id·짝·걸음의 해시), `SpectatorGolden` 과 기준 그림은 손대지 않고 통과
- [x] 자막 글 32쌍이 규칙(14자, 숫자·이모지·금지어 없음, 중복 없음)을 지킨다 — `subtitlesData.test.ts`; 글 자체는 **사장님 검수 대기**
- [x] `npm test` 1340(71파일) · `npm run build` · lint · e2e 76 통과 + 2 건너뜀 통과, 도메인 커버리지 statements 98.74% · branches 96.82% · functions 99.79% · lines 99.46%
- [ ] 캡처(`captures/subtitles-desktop.png`·`subtitles-mobile.png`) **사람 확인 대기** — 세로 화면에서 듀엣 짝 둘의 풍선이 겹칠 수 있다(풍선끼리 비키지 않는 기존 동작, 자막으로 더 눈에 띔. 열린 질문 15)
- [x] 월페이퍼 전력 — PASS. `/w/?n=30` 10분 활성 평균 14.462 cpu_s/30s(M2b 20.646 의 0.70배, 한계 1.1배), 숨김 0.0%(한계 10%), 첫 로드 541 ms; 데모 마을 12.654(0.61배). Chromium 158 vs M2b 153 이라 절대값은 참고용(`docs/metrics/M3b.md`)
- [ ] 검토 — Opus 최종 검토 완료(verdict: ship, Important 0, Minor 6 — 셋 반영: 자막 글 스타일 한 번만·e2e 말풍선 빠짐없이 모으기·캡처는 새 풍선만; 나머지는 기록). 병합은 CI 초록이면 기존 지시대로

## M2c 다듬기 완료 기준 (PR #9, 2026-12-05 병합·배포)
- [x] 시계·배속·정지 링크가 저장을 건드리지 못한다 — `at`·`speed` 1 초과·`still` 은 구경 마을, `?sheet=` 는 실제 종족 id 만, 저장의 `scale` 은 0.25~4·`stock` 은 99 로 자름
- [x] 밤에 건물·창고 더미·주민·나르는 아이콘이 하늘 밝기를 따라 어두워진다(낮은 흰색, 노을·새벽은 조금) — 기준 그림 6장 새로 찍음
- [x] 세로 화면(폭÷높이가 1.2 미만, 정사각형에 가까운 창 포함)에서 메뉴 줄·잎 버튼이 위쪽, 건물은 주민과 같은 배율(겹쳐도 됨, 깊이로 정렬)이고 그림이 화면 밖으로 나가지 않게 가로 위치만 안쪽으로 옮김, 앞 풀밭이 앞 줄 아래 — 세로 기준 그림 새로 찍음
- [x] 넷째부터 합류하는 주민은 화면 방향과 상관없이 가장 덜 붐비는 줄로 간다
- [x] 마음이 다시 모자란다 — 시드 1~5, 접속마다 껐다 켜는 플레이어: 다 채우는 날 14일차, 마음 7일차 7·14일차 15~20(전: 약 3,800·약 13,500), 초대가 마음을 기다린 횟수 4~6번(`docs/metrics/M2c.md`)
- [x] 플레이 탭은 시작할 때 저장을 한 번 읽고 그 뒤로는 다시 보일 때만 다시 읽는다, 재시작 가드는 시험된 `RebuildGate`, 월페이퍼·다시 보인 플레이 탭은 다른 탭의 저장을 제자리에서 따라가고(짝 마음 제한은 저장 값), 다른 마을이거나 주민이 줄었으면 장면을 다시 만든다(e2e)
- [x] vitest 1117(59파일) — 마지막 보정 뒤 `npm test`, tsc·eslint·prettier·빌드 통과, 도메인 커버리지 statements 98.85% · branches 97.04% · functions 99.77% · lines 99.44%(`npm run test:cov`). e2e 56 통과 + 2 건너뜀(전체 실행)
- [ ] 월페이퍼 전력 — **미측정**(클라우드 세션 필요)
- [ ] 다듬기 캡처(`captures/demo-*-night-*.png`·`demo-*-mobile.png`·`decor-*-mobile.png`) **사람 확인 대기** — 열린 질문 12·13
- [ ] M2b 속마음 사람 검수(`docs/dialogue-review.md`) 대기
