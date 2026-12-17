# 너구리 마을 (Raccoon Village)

힐링 방치형 생활 시뮬레이션. 무너진 문명 위, 너구리·곰·사람이 종족 구분 없이 사는 마을. 주인공은 너구리(현실 종·현실 색만). 모바일(Capacitor) + 웹(/play) + PC 월페이퍼(/w/:id).

## 먼저 읽을 것
- `docs/decisions.md` (확정 결정) → `docs/09-roadmap.md` (현재 마일스톤) → 작업 중인 `docs/superpowers/plans/*.md`
- 성능 기록: `docs/metrics/` (마일스톤별 측정)
- 설계 상세: `docs/03-gameplay-design.md`, `docs/04-tech-architecture.md`. 톤/금지 목록: `docs/02-story-worldbuilding.md`

## 스택
Phaser 4 · TypeScript · Vite · Vitest · Playwright · Capacitor · Supabase · Cloudflare Pages

## 절대 규칙
- `src/domain/**`은 Phaser를 import하지 않는다. 순수 TS, TDD(RED→GREEN→REFACTOR), 커버리지 90%+.
- 렌더 변경은 `tests/capture` 스크린샷 비교로 검증한다. 에셋 파일(이미지/오디오)은 읽지 않는다. 메타 JSON만 다룬다. 픽셀맵 JSON(`data/sprites/**`, `data/scenes/**`)은 에셋이 아니라 데이터다 — 읽고 고친다.
- 대사/텍스트는 `data/dialogue/*.json`에만. 코드에 한국어 문자열 하드코딩 금지.
- 소리: 갑작스러운 효과음·알림음 금지. 모든 오디오 -18 LUFS, 페이드 200ms+.
- 자유 텍스트 입력은 닉네임(8자, 금칙어 필터) 하나뿐. 방명록은 선택식 문구. 마을 이름은 "<닉네임>의 디스토피아". 비밀값은 `.env`만, 커밋 금지.
- 완료 선언 전 `npm test && npm run build` 실제 실행 결과를 보고한다.

## 워크플로
- 새 기능: superpowers `brainstorming` → `writing-plans` → `subagent-driven-development`. 산출물은 `docs/superpowers/{specs,plans}/`.
- 버그: `systematic-debugging`. 마일스톤 종료: `/code-review high`, `/security-review`.
- Workflow 도구는 병렬 리뷰·대사 배치 생성에만(`docs/06-dev-workflow.md`).
- 모델 배분: 설계/리뷰 Opus, 보일러플레이트/테스트 Sonnet 서브에이전트.

## 명령
```
npm run dev              # /play
npm run dev:wall         # /w/ (월페이퍼 모드)
npm run build            # tsc --noEmit && vite build
npm run preview          # 빌드 결과 미리보기
npm test                 # vitest
npm run test:cov         # 커버리지 (src/domain 90%+)
npm run lint             # eslint + prettier -c (Windows autocrlf PC: npx eslint . && npx prettier -c --end-of-line auto .)
npm run e2e              # playwright smoke (mobile-portrait, desktop, wallpaper)
npm run capture          # 스크린샷 베이스라인 갱신 (tests/capture/baseline)
npm run capture:timelapse # 데브로그용 타임랩스 -> captures/
npm run capture:sheet -- --demo|--decor|--skins|--artifacts|--relics|--book|--subtitles   # M2c·M3a·M3b 캡처 -> captures/
npm run measure:wall     # 월페이퍼 CPU 측정 -> docs/metrics/ (클라우드 세션에서만. 옵션 없이 돌리면 M2a.md 를 덮어쓴다 — 명령 전문은 docs/metrics/M2c.md)
npm run cap:ios / cap:android   # (M5)
```

## 모드와 저장 (M2c)
- `/` 에 구경 매개변수(`n`·`seed`·`species`·`sheet`·`duet`·`demo`)와 시계·배속·정지 링크(읽을 수 있는 `at`·1보다 큰 `speed`·`still`)가 없으면 **저장된 마을**(꾸미기 모드·쓰다듬기), 있으면 저장을 읽지도 쓰지도 않는 구경 마을. `/w/` 는 저장이 있으면 읽기 전용(다른 탭의 저장은 제자리에서 따라감), 없으면 구경 마을. 시험이 저장된 마을의 시계를 정할 때는 주소가 아니라 `window.__rvTest = {at, speed}`(`page.addInitScript`).
- 저장은 localStorage 키 `rv.village`(읽지 못한 원문은 `rv.village.bad`). 저장소 접근은 `src/app/store.ts` 한 곳. 값은 전부 `data/economy.json`.
- 저장에는 선택 필드 `story`(M3a: 챕터·찾은 유물 id·`peak`·`firsts`·`unseen`, `v: 1` 그대로, 없는 옛 저장은 불러올 때 채움)가 있다. **이야기가 도는 마을** = 규칙이 있는 저장된 마을 + 플레이 모드 + 정지·시트·쇼케이스·듀엣 화면이 아닌 마을. 챕터 점검·유물 굴림(시뮬 난수와 따로, `relics` 확률은 `data/economy.json`)·4초 멈춤·챕터 이름·도감은 여기서만, 구경 마을과 저장 없는 `/w/` 는 `story` 가 없어 그대로(`SpectatorGolden` 이 지킨다). 코드의 `artifact` 는 건물이고 02 문서의 발굴 유물은 `relic`.
- `src/domain/**` 의 시각은 인자로 받는다(`Date.now()` 금지). 화면 숫자는 꾸미기 모드 안에서만(`?debug=1` 제외).

## 톤
설명하지 않고 보여준다. 종족 간 우열·지배 없음(사람은 이웃이지 주인이 아니다). 비현실 생물·변이 없음. 숫자 팝업 대신 연출. 랭킹 없음.
