# 04. 기술 아키텍처

## 엔진 결정: Phaser 4 + TypeScript (권장)
메모에 적힌 후보(Unity / Unreal / Tripo / Blender / Godot)를 이 게임의 요구사항으로 평가했다.

| 요구사항 | Phaser 4 + TS | Godot 4 | Unity | Unreal | Tripo / Blender |
|---|---|---|---|---|---|
| PC에서 **URL로 띄우는 월페이퍼** | ◎ 웹이 본진. 수백 KB~수 MB | △ 웹 내보내기 가능하나 30MB+, iOS Safari 불안정 보고 | △ WebGL 빌드 무겁고 모바일 브라우저 약함 | ✕ | 해당 없음(에셋 도구) |
| 모바일 앱 | ◎ Capacitor 래핑(iOS/Android 동일 코드) | ◎ 네이티브 내보내기 | ◎ | ○ (2D 캐주얼엔 과함) | — |
| 2D 사이드뷰·팔레트 스왑·레이어 스킨 | ◎ | ◎ | ○ | △ | — |
| Claude Code와의 궁합(테스트·리뷰·자동화) | ◎ TypeScript·Vitest·Playwright 전부 텍스트 기반, 이 환경에 Playwright가 이미 있음 | ○ GDScript는 OK, 씬(.tscn) 파일 diff 리뷰가 번거로움 | ○ 공식 Unity 플러그인 존재. 단 에디터 의존 | △ | — |
| 배터리/저전력 월페이퍼 제어 | ◎ requestAnimationFrame 직접 제어 | ○ | △ | ✕ | — |
| 라이선스/비용 | MIT | MIT | 런타임 수수료 정책 리스크 | 로열티 | Tripo 유료, Blender 무료 |
| 3D 필요성 | 이 게임은 2D | — | — | — | **3D 전용 → MVP 불필요**. 2.5D 프리렌더 스프라이트를 원할 때만 Blender 검토 |

**결론**: 월페이퍼 URL 요구사항이 결정적이다. 웹이 1급 시민이어야 하므로 **웹 네이티브 스택**을 택하고, 모바일은 Capacitor로 감싼다.
Godot은 차선책(에디터 UI를 선호하고, 웹 월페이퍼를 "나중에"로 미룰 수 있다면). Unity/Unreal은 제외. Tripo/Blender는 아트 파이프라인 도구이지 엔진이 아니며, 2D 방향이므로 MVP에서 제외.

## 스택
| 계층 | 선택 | 이유 |
|---|---|---|
| 렌더/게임 루프 | **Phaser 4** (v4.2.x, WebGL 재작성, ESM) | 2D 스프라이트·타일·파티클·오디오 내장, 큰 커뮤니티 |
| 언어/빌드 | **TypeScript + Vite** (`npm create @phaserjs/game`) | 공식 템플릿 |
| 상태 관리 | 순수 TS 도메인 모델 + 이벤트 버스 (렌더와 분리) | 게임 로직을 Phaser 없이 Vitest로 테스트하기 위함 (TDD 필수 조건) |
| UI(메뉴/도감/상점) | **HTML/CSS 오버레이** (Phaser 캔버스 위 DOM) | 텍스트·스크롤·접근성은 DOM이 압도적, 한국어 폰트 렌더 깔끔 |
| 모바일 | **Capacitor** (+ 플러그인: App, Preferences, LocalNotifications, Haptics) | 웹 코드 그대로, 스토어 배포 |
| 백엔드 | **Supabase** (Postgres, Auth, Realtime, Storage, Edge Functions) | 무료 티어로 MVP 충분, RLS로 권한 처리 |
| 호스팅 | Cloudflare Pages 또는 Vercel (정적 + 엣지) | 월페이퍼 URL 전 세계 캐시 |
| 테스트 | **Vitest**(도메인), **Playwright**(스크린샷 회귀·월페이퍼 모드 smoke) | 이 세션 환경에도 Playwright 사전 설치 |
| 린트/포맷 | ESLint + Prettier, husky pre-commit | 슈퍼파워스 TDD/리뷰 루프와 결합 |

## 모듈 구조 (레포 초안)
```
raccoon-village/
├── CLAUDE.md                 # templates/CLAUDE.md 복사
├── docs/                     # 이 문서들 + superpowers 산출물(specs/plans)
├── src/
│   ├── domain/               # 엔진 독립. 순수 TS. 100% 단위테스트 대상
│   │   ├── raccoon/          # Raccoon, Traits, Needs, UtilityAI, Relationship
│   │   ├── village/          # Slots(lanes), Artifacts, Economy(idle 계산)
│   │   ├── time/             # DateContext(계절/시간대/절기/기념일/월령), OfflineProgress
│   │   ├── dialogue/         # 너굴어 생성기, 속마음 선택기, 번역 단계
│   │   └── story/            # Chapter 조건, Artifact 도감
│   ├── render/               # Phaser Scenes: Boot, Village, Station(환승역), Wallpaper
│   │   ├── sprites/          # 팔레트 스왑 파이프, 스킨 오버레이, 앵커
│   │   ├── sky/              # 시간대·계절·날씨 레이어
│   │   └── audio/            # ASMR 믹서(레이어별 볼륨, 크로스페이드)
│   ├── ui/                   # DOM 오버레이 (Preact 또는 vanilla)
│   ├── platform/             # Capacitor 어댑터, 웹 어댑터 (알림/저장/햅틱 추상화)
│   ├── net/                  # Supabase 클라이언트, 스냅샷 동기화, 방문
│   └── app/                  # 엔트리: /play, /w/:id
├── data/                     # dialogue/*.json, artifacts.json, economy.json, holidays.json, sprites/skins/<id>.json
├── assets/                   # sprites/, audio/, (원본은 Git LFS 또는 별도 저장소)
└── tests/                    # vitest(unit), playwright(e2e)
```
> M2c 실제 구성: `src/domain/` 은 `economy/`(자원·규칙·방치 계산), `homestead/`(건물·자리·꾸미기 상태 기계), `skins/`, `save/`(스냅샷·탭 주인), `village/`(`Joining`·`Homesteading` 등 시뮬), `social/`·`mind/`·`speech/`·`sprites/` 등. `src/app/` 에 `store.ts`(저장소 접근 한 곳)·`session.ts`(불러오기·자동 저장·탭 따라가기)·`query.ts`·`boot.ts`, `src/render/` 에 `homestead/`(건물·창고 그림)·`ui/`(꾸미기 화면). 값은 `data/economy.json`·`data/artifacts.json`.

핵심 원칙: **`src/domain`은 Phaser를 import하지 않는다.** 이 경계 덕분에 Claude가 TDD로 로직 대부분을 브라우저 없이 작성·검증할 수 있고, 토큰이 가장 많이 드는 "눈으로 확인" 작업이 줄어든다.

## 핵심 시스템 설계 메모
### 시간/날짜 (DateContext)
- 입력: `Date.now()`, 타임존, (선택) 위도경도.
- 출력: `{ hour, phase: dawn|day|dusk|night, season, solarTerm?, holiday?, moonPhase, weather? }`
- 월령: 간단한 synodic month 계산(29.53일) — 정확도 1일 이내면 충분.
- 음력 기념일(설/추석): `korean-lunar-calendar` 류 라이브러리 사용 또는 2026~2036 테이블 하드코딩(의존성 0, 추천).
- 날씨: Open-Meteo (`https://api.open-meteo.com/v1/forecast?latitude=..&longitude=..&current=weather_code`). 1시간 캐시. 실패 시 무시.
- 테스트: 고정 Date 주입으로 계절·시간대 경계값 전부 단위테스트.

### 방치(오프라인) 진행 (M2c 구현)
- 마지막 저장 시각(`savedAt`, 실제 시각)과 지금의 차를 **계산식으로** 처리한다(틱을 돌리지 않음). `src/domain/economy/Offline.ts`: `elapsedSince`(0 ~ 상한 8시간, 1분 미만·시계가 뒤로 감·NaN 이면 0), `offlineReward`(도토리·반짝이·마음, 값은 `data/economy.json` 의 `offline`), `applyOffline`(인벤토리에 넣고 나무·우물 재고를 경과만큼 `regenStock` 으로 회복, 30분 이상이면 욕구를 새로 뽑고 관계를 경과만큼 복귀, 짝 마음 제한도 경과만큼 지난 것으로 침).
- 계산하는 때는 플레이 모드로 불러올 때와 숨겨졌던 탭이 다시 보일 때(폰에서 다른 앱에 갔다 온 경우). 계산된 보상은 불러오는 순간 인벤토리에 넣고 바로 저장한다(연출 도중에 꺼도 잃지 않는다). 월페이퍼는 계산하지 않는다.
- 복귀 연출: 주민 최대 5명이 숨숨집(없으면 화면 가장자리)에서 `carry` 로 나와 창고로 걸어가고, 창고 더미 그림이 실제 인벤토리를 따라 커진다. 숫자 팝업 금지(기둥 1).
- 시간 축: 재고 회복은 시뮬 시간(`dtMs × speed`), 걷기·행동·듀엣·`carry` 는 실제 시간이다. `savedAt`·`pettedAt` 은 `?at` 과 무관한 `Date.now()` 이고 앱 층(`src/app/`)이 도메인에 넣어 준다.

### 스프라이트 파이프
- 베이스 너구리: 1벌(idle, walk, sit, sleep, shake, interact ×2) 좌우 플립.
- 팔레트 스왑: 셰이더(WebGL) 1개로 원본 팔레트 → 타깃 팔레트 매핑. 무늬 변형은 별도 오버레이 레이어.
- 스킨(M2c): 앵커 이름(`head`·`front`·`back`)과 리그별 위치를 스킨 파일(`data/sprites/skins/<id>.json`)에 둔다. Aseprite 내보내기 스크립트는 쓰지 않음.
- 렌더 비용: 너구리 30마리 + 파티클에서도 모바일 60fps, 월페이퍼 30fps 캡.

### 오디오 (ASMR 믹서)
- 레이어: `ambience`(계절·시간·날씨), `interaction`(발걸음, 잎사귀, 물), `music`(선택, 기본 OFF, 로파이 피아노)
- 모든 SFX는 -18 LUFS 이하 정규화, 어택 완만. 갑작스러운 소리 금지(기둥 4).
- 브라우저 자동재생 정책: 첫 사용자 제스처 후 `AudioContext.resume()`. 월페이퍼 모드는 "🔈 소리 켜기" 버튼 하나만 보여주고 클릭 후 사라짐.
- 모바일 백그라운드: 앱이 백그라운드면 오디오 정지(배터리).

### 저장/동기화
- **로컬(M2c 구현)**: 웹은 **localStorage**(키 `rv.village`)에 `VillageSnapshot` JSON 한 덩어리. 설계 단계에서 적었던 IndexedDB 는 쓰지 않는다(스냅샷이 수 KB 이고 동기 API 라 코드가 짧다). 모바일(Capacitor Preferences)로 옮기는 것은 M5 이고, 그때를 위해 스냅샷에 버전(`v: 1`)을 넣었다.
- 순수 도메인(`src/domain/save/`): `toSnapshot`·`fromSnapshot`·`parseSnapshot`(모양·범위 검사, 알 수 없는 종족·스킨·건물·변형 id 는 그 항목만 버림, 원문 100만 자·주민 64명 상한)·`migrate`. 저장하지 않는 것: 진행 중인 듀엣, 주민의 현재 상태(불러오면 전부 `idle`), 다툼 뒤 피하기, 듀엣 기록, 말풍선. 같은 짝 마음 제한은 짝마다 마지막 마음 뒤 흐른 시간(`heartAge`, 선택 필드, `v: 1` 그대로)으로 저장하고 비운 시간도 더해 흐른 것으로 친다(`heartAge` 가 없는 저장은 예전처럼 빈 채로 읽힘). 주민 `scale` 은 0.25~4, 건물 `stock` 은 99 로 자른다. 주민 위치는 보이는 범위 안의 비율 `u`(0..1)로 저장해 화면 방향이 바뀌어도 불러올 수 있다.
- 저장소 접근은 `src/app/store.ts` 한 곳(읽기·쓰기·`rv.village.bad` 보관·`storage` 이벤트). 쓰기 실패(용량·사생활 보호 모드·저장소 없음)는 콘솔 경고 1번 뒤 저장 없이 계속 돈다. 불러오지 못하면 원문을 `rv.village.bad` 에 마지막 1개만 옮겨 두고 새 마을로 시작한다. 조용히 지우지 않는다.
- **탭 주인**(`src/domain/save/Ownership.ts`, `src/app/session.ts`): 보이는 플레이 탭이 저장의 주인이다. 숨겨지는 순간 한 번 저장하고 그 뒤로는 쓰지 않는다. 다시 보이면 저장소의 스냅샷이 자기 것보다 새것인지 보고 새것이면 다시 읽어 이어 가고(이때 방치 보상 계산), 저장을 다시 시작한다. 두 탭이 동시에 보이면 다른 탭의 저장을 `storage` 이벤트로 받은 탭이 저장을 멈추고 꾸미기 버튼을 숨긴다. 월페이퍼는 읽기 전용으로 `storage` 이벤트 때 저장을 따라간다: 같은 마을이고 주민이 줄지 않았으며 있던 주민의 id·종족·변형·줄이 저장과 같으면(`followSnapshot`) 장면을 다시 만들지 않고 새 건물·새 주민만 더하며 주민은 그 자리에서 걷던 대로 두고(없어진 건물로 가던 주민만 `idle`), 다른 마을이거나 주민이 줄었거나 있던 주민이 저장과 다를 때만 장면을 다시 만든다(`RebuildGate`). 다시 보인 플레이 탭도 같다. 따라갈 때 짝 마음 제한은 저장 값을 그대로 쓰고(따라가는 탭의 값은 버린다. 쓰는 탭은 언제나 가장 새 저장을 읽은 뒤에 쓰므로 저장에 지금까지의 마음이 다 있고, 얼어 있던 뒷 탭의 값은 낡았다), 남는 주민은 욕구·크기를 저장 값으로 받는다. 플레이 모드는 시작할 때 저장을 한 번 읽고, 그 뒤로는 탭이 다시 보일 때(`visibilitychange`)만 더 새 저장이 있는지 다시 읽는다(`Session.reload`). 다른 탭의 저장(`storage` 이벤트)은 저장을 멈추게 할 뿐 읽지 않는다.
- 저장 시점: 플레이어 조작(짓기·옮기기·치우기·올리기·초대·스킨·쓰다듬기) 직후, 30초마다, 탭이 숨겨질 때(`visibilitychange`·`pagehide`).
- 모드: 구경 매개변수(`n`·`seed`·`species`·`sheet`·`duet`·`demo`)나 시계·배속·정지 링크(`at`·1보다 큰 `speed`·`still`)가 주소에 있으면 구경 마을로 저장을 읽지도 쓰지도 않는다. `?sheet=` 는 실제 종족 id 와 `skins`·`artifacts` 만 받는다. 시험은 주소 대신 `window.__rvTest = {at, speed}`(`page.addInitScript`)로 저장된 마을의 시계를 정한다. 주소로는 정할 수 없다. `window.__rv` 에 `village`(saved·readonly·spectator)·`inventory`·`artifacts`·`mode`(꾸미기)·`owner`·`hit`·`snapshot()` 이 있다(e2e·스크립트용).
- 클라우드(M4): 로그인(익명 → 이메일/Apple/Google 연결) 후 Supabase `villages` 테이블에 스냅샷 upsert. 마지막 수정 시각 기준 충돌 해결(LWW), 충돌 시 더 많은 "마음"을 가진 쪽 우선.
- 월페이퍼 `/w/:publicId`(M4): RLS로 공개 읽기 허용 컬럼만 노출(이름·스냅샷). 이메일 등 개인정보는 컬럼 분리.

### 방문/환승역 (Supabase)
- `visits(from_village, to_village, raccoon_params, gift, created_at)`: 비동기 방문 기록.
- 실시간 환승역: `realtime.presence` 채널 `station:<region>` 에 너구리 파라미터만 브로드캐스트. 위치는 클라이언트 보간.
- 방명록: `guestbook(village_id, phrase_id)` — 자유 텍스트 없음.

### 성능/저전력 목표
| 모드 | 목표 |
|---|---|
| 모바일 플레이 | 60fps, 첫 로드 3초(4G), 번들 < 5MB(오디오 제외, 오디오는 지연 로드) |
| PC 월페이퍼 | 30fps 캡, 탭 비활성 시 0fps, CPU < 5% (M1 기준 체감), 메모리 < 200MB |

## 보안/개인정보
- 위치 권한은 날씨 기능 켤 때만 요청, 좌표는 소수점 1자리로 반올림해 서버에 저장하지 않음(클라이언트에서만 사용).
- 미성년 사용자 고려: 자유 채팅 없음, 방명록 선택식.
- 앱스토어 개인정보 라벨 작성 항목을 09 로드맵 M5에 포함.

## 대안 경로 (결정이 바뀔 경우)
- **Godot 선택 시**: GDScript, 도메인 로직은 `Resource` + 순수 클래스로 분리해 GUT로 테스트. 월페이퍼는 Godot 웹 내보내기 대신 "정적 스냅샷 + 가벼운 Canvas 뷰어"를 별도 제작(이중 구현 비용 발생). SpriteCook 플러그인에 Godot 전용 스킬이 있어 에셋 반입은 편하다.
- **Unity 선택 시**: 공식 Unity Claude Code 플러그인(`2d-pixel-perfect`, `sprite-editor`, `optimize-web` 등)을 쓴다. 단 월페이퍼는 WebGL 빌드 크기 때문에 품질 타협 필요.
