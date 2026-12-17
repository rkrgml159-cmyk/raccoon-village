# M3b-power 월페이퍼 전력 측정

- 실행 시각: 2026-12-17T04:59:04.320Z
- Chromium: 158.0.8127.88
- 환경: headless Chromium, software GL likely. WebGL renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver); UA: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.8127.88 Safari/537.36
- hidden 구간은 `document.hidden`/`visibilityState`를 덮어써 에뮬레이트한 것이며 실제 브라우저 스로틀링이 아니다.
- 파라미터: minutes=10, interval=30s, samples=20, hidden samples=4 (index 8..11), viewport=1280x720, url=/raccoon-village/w/?speed=1&seed=1&n=30
- 주민 수: n=30

| time(s) | segment | cpu_s_per_30s | heap_mb |
| ---: | --- | ---: | ---: |
| 30 | active | 14.201 | 10.3 |
| 60 | active | 13.419 | 10.4 |
| 90 | active | 14.549 | 11.9 |
| 120 | active | 14.390 | 11.1 |
| 150 | active | 13.497 | 9.9 |
| 180 | active | 14.177 | 9.8 |
| 210 | active | 13.987 | 12.8 |
| 240 | active | 13.810 | 11.4 |
| 270 | hidden | 0.016 | 8.5 |
| 300 | hidden | 0.001 | 8.5 |
| 330 | hidden | 0.000 | 8.5 |
| 360 | hidden | 0.000 | 8.5 |
| 390 | active | 14.419 | 9.2 |
| 420 | active | 14.166 | 9.9 |
| 450 | active | 14.398 | 9.4 |
| 480 | active | 14.802 | 10.5 |
| 510 | active | 14.608 | 9.5 |
| 540 | active | 15.747 | 10.4 |
| 570 | active | 15.707 | 11.1 |
| 600 | active | 15.514 | 11.2 |

## 요약

- active mean: 14.462 cpu_s/30s
- hidden mean: 0.005 cpu_s/30s
- ratio hidden/active: 0.0%
- first load (goto to __rv.ready): 541 ms
- observed fps over first 10 s (rAF callbacks / 10): 59.8
- threshold (hidden < 10% of active): PASS
- active vs M2b 20.646 cpu_s/30s: ratio 0.70 (threshold 1.1) PASS
