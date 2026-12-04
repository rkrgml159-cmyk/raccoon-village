# 05. 아트 & 오디오 디렉션

## 비주얼 스타일
- **2.5D 사이드뷰 디오라마**, 깊이 레인 3개(앞/중/뒤) + 패럴랙스 하늘·배경 2층.
- **배경 = 이끼 낀 숲 (2026-11-03 확정).** 도시 스카이라인이 아니라 숲이다. 나무줄기와 바위에 이끼가 덮여 있고, 그 사이에 **폐허가 된 집**(지붕 무너진 오두막, 덩굴에 덮인 벽돌집, 깨진 창문)이 드문드문 서 있다. 집은 숲에 먹혀 가는 중이라 지붕 위에 풀이 자라고 문틀에서 나무가 자란다. 뒤 레이어는 안개 낀 숲 실루엣, 앞 레이어는 이끼 바위·양치식물·쓰러진 나무. 계절은 잎 색과 이끼 채도로 표현한다(겨울엔 눈 덮인 이끼). M1의 사각형 스카이라인 플레이스홀더는 M2a에서 이 레이어로 교체했다(스카이라인 삭제).
- 스타일 후보: (A) 부드러운 픽셀아트 32~48px 캐릭터 (거지 키우기 계열, 제작 가장 빠름) / (B) 손그림 벡터·수채 느낌 (인스타 썸네일에 유리). **권장: A(픽셀) + 배경만 B(수채 그라디언트)** (보류 — M2a는 픽셀 데이터로 통일) — 캐릭터는 양산이 쉽고 배경은 월페이퍼로 아름답다.
- 팔레트: 폐허의 회색·녹청(이끼)·녹슨 주황 + 따뜻한 조명(랜턴 노랑). 계절별 액센트(봄 연분홍, 여름 청록, 가을 주황, 겨울 남색).
- 금지: 네온, 강한 대비, 빠른 깜빡임(월페이퍼 피로도).

## 캐릭터: 리그 · 조각 · 팔레트 (M2a 확정)
모든 아트는 **텍스트 픽셀맵 JSON**이다(이미지 파일 없음). 한 글자가 한 픽셀이고, 글자는 색이 아니라 **역할**이다. 색은 종족 팔레트가 정한다.
- 역할 글자(스프라이트): `. B b W L l D E P N M m H X` (`.` 투명).
- **리그** 6종 × 프레임 14(idle 4 · walk 6 · sit 2 · sleep 2, M2b에서 26으로 확장 — 아래): `raccoon` 32×32 · `quad-s` 32×32 · `quad-l` 48×40 · `quad-deer` 48×40 · `bird` 24×24 · `biped` 24×40. 데이터는 `data/sprites/rigs/*.json`.
- **조각**(오버레이: 귀·꼬리·마스크·부리·뿔·머리 등)은 `data/sprites/parts/*.json`. 리그의 앵커(머리·귀·꼬리·등·앞)에 붙는다.
- **팔레트**는 종족마다 `data/sprites/species.json`에 1~3개(현실 털색만).
- **변형**은 축 조합: 너구리 6 팔레트 × 종 3 × 마스크 4 × 꼬리 4 × 체형 4 = 1152, 사람 피부 4 × 나이 3 × 머리 4 × 체형 3 = 144.
- 합성은 `src/domain/sprites`(순수 TS), 캔버스 텍스처 업로드는 `src/render/sprites/SpriteBank.ts`.
- 확인: `npm run capture:sheet -- --sheet=<종족 id>`(14프레임 시트), `--species=all`(25종 쇼케이스). 스크린샷으로만 판단한다.
- 공유 리그를 쓰는 종족끼리도 실루엣이 달라야 한다. 곰과 사슴류가 비슷해 보여 `quad-l`에서 `quad-deer`를 분리했다.

**M2b 추가 프레임(72장)**: 리그마다 shake 4 · interact_a 4 · interact_b 4 · happy 2 · sulk 2 = 12장을 더해 **리그당 26프레임, 상태 9개**가 됐다. 앵커 5개는 그대로이고, 조각 연결성 테스트가 전 상태·전 프레임을 검사한다.
- 프레임레이트(fps): idle 2 · walk 8 · sit 2 · sleep 1 · interact_a/b 6 · happy 4 · sulk 2 · shake 8.
- interact_a = 상대 쪽으로 기울여 앞발/손 내밀기, interact_b = 받는 쪽 끄덕임, happy = 1~2 px 작은 점프, sulk = 머리 숙이고 낮추기(등 돌리기는 렌더 flip), shake = M2c 에서 `gather`(나무 흔들기)가 쓴다.
- 확인: `npm run capture:sheet -- --duet=all`(8종 듀엣 정지 컷), `--duet=<type>`.

스킨 8종은 M2c에서 슬롯별 오버레이 + 앵커로 들어왔다(아래 "M2c 추가 그림").

## M2c 추가 그림 (전부 픽셀맵 JSON)
- **건물·창고** `data/sprites/artifacts/*.json`: `den-1`·`den-2`·`den-3`(숨숨집 3단계), `tree`, `well`, `bench`, `lantern`(+ 불빛 `lantern-glow`), `tunnel`, 창고 그루터기 `stash-0`~`stash-3`(도토리 더미 4단계, 0 이 빈 그루터기)와 `stash-glint`(반짝이가 있을 때). 기존 타일 꼴(`TileDef`)에 계절 팔레트(숲과 같은 역할 문자 — 잎 색이 계절을 따름)와 고정 색(`fixed`)을 더했다. 목록·최대 개수·단계·그림 id 는 `data/artifacts.json`.
- **스킨** `data/sprites/skins/<id>.json` 8종: 꽃·리본·목도리·썬글라스·안전모·솜사탕·손 랜턴·배낭. 한 파일에 슬롯(`slot` head/hand/neck/back)·앵커(`head`·`front`·`back`)·그리는 층(`layer`)·픽셀(`rows`)·자기 색(`colors`, 종족 팔레트와 무관)과 **리그 6종 각각의 위치**(`rigs.<리그>.offset`)를 둔다. 상태별로 숨길 때는 `hide` 목록을 쓴다. 지팡이(`data/sprites/parts/cane.json`)는 `slot: "hand"` 가 붙어, 손 스킨을 입은 노인은 지팡이를 숨긴다.
- **UI 아이콘** `data/sprites/ui/*.json`: `acorn`·`glint`·`heart`(자원), `button-leaf`(꾸미기 버튼), `slot`(빈 칸 표시), `move`·`remove`·`upgrade`·`invite`(건물 메뉴), `digits`(숫자 글리프). 건물·스킨 아이콘은 본 그림을 줄여 쓴다. 글자는 숫자뿐이라 번역할 문자열이 없다.
- 확인: `npm run capture:sheet -- --skins`(`captures/sheet-skins.png`: 25종 × 8스킨), `--artifacts`(`sheet-artifacts.png`: 그림 14장 × 4계절), `--demo`(`?demo=full` 계절 4 × 낮·밤 × 가로·세로 16장 `demo-*.png`), `--decor`(꾸미기 모드 3장 `decor-*.png`). 산출물은 `captures/`(git 무시). 화면에서는 `?sheet=skins`·`?sheet=artifacts`.

## 배경 타일 (M2a)
역할 글자(타일): `. T t G g F f R r K k V S D A`. 데이터는 `data/sprites/tiles/*.json`, 배치는 `data/scenes/forest.json`. `src/domain/background/ForestPlan.ts`가 레이어마다 한 장의 정적 이미지로 합성하고(계절·뷰 변경 때만 재생성), `src/render/background/ForestLayer.ts`가 그린다.
| 레이어 | 타일 |
|---|---|
| back (안개 숲, 밝은 틴트) | fog-trees-a, fog-trees-b |
| mid (줄기·폐허) | trunk-moss-a/b/c, trunk-snag, ruin-cabin, ruin-brick, window-broken |
| front (바위·풀) | rock-moss-a/b, fern, log-fallen, grass-a/b |
`canopy-a`는 데이터만 있고 장면에서 쓰지 않는다(미사용).

## 아티팩트/배경 에셋 목록 (MVP)
숨숨집(3단계), 나무(M2c는 성장 단계 1개, 잎 색이 계절을 따름. 4계절 × 3성장은 이후), 우물, 벤치, 랜턴, 터널 입구, 숲 타일 레이어 3장(back·mid·front, 아래 배경 타일 참조), 하늘 그라디언트(시간대 4 × 계절 4 = 16, 코드로 보간해 실제 파일은 색상표), 파티클(낙엽·눈·비·반딧불·벚꽃), UI 아이콘(M2c에서 10종: 자원 3·꾸미기 버튼·빈 칸·메뉴 4·숫자 글리프, 나머지는 이후), 스킨 초기 8종(썬글라스, 솜사탕, 목도리, 꽃, 안전모, 랜턴, 리본, 배낭).

## 제작 도구 파이프라인
| 단계 | 도구 | 비고 |
|---|---|---|
| 컨셉/무드보드 | Adobe Firefly Boards (이 환경의 Adobe MCP) 또는 Pinterest | 세션 밖에서 해도 됨 |
| 픽셀아트(M2a 실제 경로) | 픽셀맵 JSON → `npm run capture:sheet` → 스크린샷 확인 → 반복 | 이미지 파일 없음. 데이터를 읽고 고친다 |
| 캐릭터 픽셀아트(선택) | Aseprite 또는 LibreSprite | 필요해지면 픽셀맵 JSON으로 내보내는 스크립트를 쓴다. M2a에서는 쓰지 않음 |
| AI 초안(선택) | SpriteCook 플러그인 | M2a에서는 이 환경에서 쓸 수 없어 쓰지 않음 |
| 배경/수채 (보류 — M2a는 픽셀 데이터로 통일) | Procreate / Krita / Firefly 이미지 생성 → 후처리 | 월페이퍼용 고해상도 2배 |
| 마케팅 이미지 | Adobe Express MCP(`create_visual_design_express_skill`) | 인스타 1080×1350 템플릿 |
| 스크린샷/GIF | Playwright 스크립트(`tests/capture/*.ts`) | 데브로그 자동 캡처 |

저작권: AI 생성물은 초안/참고로만, 최종 에셋은 수정·재작업해 스타일 일관성 확보. 특정 작가 스타일 모방 프롬프트 금지.

## 오디오 (ASMR BGM)
### 사운드 철학
"들리는지 모를 정도"가 정답. 음악은 기본 OFF, 앰비언스가 주인공.

### 레이어 설계
| 레이어 | 소스 | 변화 조건 |
|---|---|---|
| 바람 | 2분 루프 × 3(봄/가을 잔잔, 여름 잎 소리, 겨울 휘파람) | 계절 |
| 벌레/새 | 귀뚜라미(가을 밤), 매미(여름 낮), 참새(봄 아침), 올빼미(밤) | 계절 × 시간대 |
| 물 | 우물 물방울, 빗소리(약/강) | 우물 건설, 날씨 |
| 생활음 | 발걸음(흙/낙엽/눈 3종 × 종족별 무게 2종), 나무 흔들림, 숨숨집 삐걱, 종족어 보이스(너구리 "뀨/뀨르" 3~5종, 곰 낮은 "흠" 2종, 사람 허밍 2종, 피치 랜덤) | 행동 |
| 음악(선택) | 로파이 피아노 2~3곡, 템포 60~70 BPM | 사용자 ON 시, 밤에는 더 느린 곡 |
| 기념일 | 풍경(설), 방울(크리스마스) 등 1~2개 | 날짜 |

### 소스/제작
- 직접 녹음(가장 좋음: 폰 + 바람막이, 공원/우물/낙엽) → 인스타 비하인드 콘텐츠로도 활용.
- freesound.org CC0만 사용(CC-BY는 크레딧 관리 필요).
- 음악은 작곡 의뢰 또는 Suno/Udio 생성 후 상업 라이선스 확인(Social Media Skills 플러그인에 `suno`, `ai-music-and-sound` 스킬 있음).
- 마스터링: 모든 파일 -18 LUFS, 페이드 인/아웃 200ms 이상, OGG + M4A(iOS 호환) 이중 포맷.

### 접근성
- 소리 없이도 모든 정보 전달(아이콘 풍선). 청각 민감 사용자를 위해 레이어별 볼륨 슬라이더.
