# Startup loading

The first view now has the complete stadium with 128 × 128 surface previews. The 12-second opening flight plays automatically while detail loads. It can be skipped with ?intro=0; ?intro=live and ?intro=video force live or recorded playback.

The original full-resolution maps download after the first render. Each replaces the image on its existing Texture object, with one upload per paint boundary. After all maps are ready, the two local reflection captures run between paint boundaries and remain cached per lighting mode. The small detail status provides progress and retry without hiding the stadium. Night mode can switch while detail downloads are still pending.

The initial surface files total **100,884 bytes**, compared with **5.37 MiB** for the full set. Full-resolution image contents, geometry and generated seat IDs are unchanged. Total eventual downloads increase by the small preview set; this optimization reduces the work required before interaction.

## Measurements

Three runs per scenario and revision, with alternating order. Baseline: cecc0fe. Chrome/ANGLE Metal on Apple M5 Pro, 1280 × 800, empty HTTP cache, real local HTTP responses without compression. The slower scenario simulates 10 Mbps, 80 ms latency and 4× CPU throttling; it does not emulate a phone GPU.

| Median | Before | After |
| --- | ---: | ---: |
| Local first rendered view | 1.138 s | 0.772 s |
| Slower scenario first rendered view | 8.574 s | 3.489 s |
| Local full detail | 1.138 s | 1.359 s |
| Slower scenario full detail | 8.574 s | 8.908 s |
| Transferred resource bytes before first view | 7,172,149 | 1,646,294 |

With the intro skipped, the slower scenario becomes interactive about **59% earlier**. Full detail takes slightly longer because its downloads and captures are deferred. Both measurements use ?intro=0 to isolate loading; the automatic opening flight is additional presentation time. The initial overlay fades for another 0.2 seconds.

[Raw measurements](startup-benchmark.json) include each run. These are local benchmark results, not a promise for every browser, host or device.

## Verification and reproduction

    python3 tools/build-texture-previews.py
    node tools/update-module-map.mjs
    node tools/check-reconstruction.mjs
    node tools/check-progressive-startup.mjs
    node tools/check-lighting-transition.mjs
    node tools/check-startup.mjs --offline
    node tools/profile-startup.mjs --baseline=cecc0fe --runs=3

The progressive test holds all full maps until a seat has been selected through the UI. It verifies texture-object reuse, unchanged selection, early night switching, full-detail completion, partial failure/retry, missing-preview fallback, disposal, mobile status placement and the explicit intro. Capture/recording tools await window.__stadium.startup.ready to avoid recording temporary preview materials.

The six completed facade captures matched the previous day/night JPEGs pixel for pixel. Browser interaction checks cover Г3, Г6 and А2 selection, cart entries, ticket snapshots, seat POV, look-around and return. Module/startup checks, both WebGL versions, missing assets, lighting recovery and stable resources across repeated lighting switches pass. Reflection captures temporarily restore physical seat colours and the full roof, then restore the user's view before yielding to input.
