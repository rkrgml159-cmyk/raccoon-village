# M3b-power-demo 월페이퍼 전력 측정

- 실행 시각: 2026-12-17T05:09:16.752Z
- Chromium: 158.0.8127.88
- 환경: headless Chromium, software GL likely. WebGL renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver); UA: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.8127.88 Safari/537.36
- hidden 구간은 `document.hidden`/`visibilityState`를 덮어써 에뮬레이트한 것이며 실제 브라우저 스로틀링이 아니다.
- 파라미터: minutes=10, interval=30s, samples=20, hidden samples=4 (index 8..11), viewport=1280x720, url=/raccoon-village/w/?demo=full&speed=1&seed=1
- 주민 수: n=default 12

| time(s) | segment | cpu_s_per_30s | heap_mb |
| ---: | --- | ---: | ---: |
| 30 | active | 13.621 | 13.8 |
| 60 | active | 12.894 | 12.3 |
| 90 | active | 12.774 | 12.5 |
| 120 | active | 12.307 | 12.1 |
| 150 | active | 12.457 | 14.7 |
| 180 | active | 13.255 | 15.1 |
| 210 | active | 12.996 | 13.1 |
| 240 | active | 13.685 | 10.5 |
| 270 | hidden | 0.034 | 8.4 |
| 300 | hidden | 0.001 | 8.4 |
| 330 | hidden | 0.000 | 8.4 |
| 360 | hidden | 0.001 | 8.4 |
| 390 | active | 12.863 | 9.3 |
| 420 | active | 12.093 | 10.4 |
| 450 | active | 12.196 | 9.2 |
| 480 | active | 11.877 | 9.3 |
| 510 | active | 12.010 | 9.6 |
| 540 | active | 12.121 | 10.0 |
| 570 | active | 12.594 | 8.5 |
| 600 | active | 12.727 | 8.6 |

## 요약

- active mean: 12.654 cpu_s/30s
- hidden mean: 0.009 cpu_s/30s
- ratio hidden/active: 0.1%
- first load (goto to __rv.ready): 553 ms
- observed fps over first 10 s (rAF callbacks / 10): 59.7
- threshold (hidden < 10% of active): PASS
- active vs M2b 20.646 cpu_s/30s: ratio 0.61 (threshold 1.1) PASS
