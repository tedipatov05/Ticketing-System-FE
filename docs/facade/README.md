# Entrance crest and glazing review

The official crest now illuminates in night mode, including its three stars. The same alpha-cut artwork supplies its colour and emission, so the surrounding panel stays dark. Day mode restores the unlit material. Cladding support rails terminate at the entrance opening instead of crossing the badge and glazing.

The windows use a neutral transparent material with cached day/night reflections, slimmer mullions and horizontal divisions at the model's existing hospitality floor levels. A recessed wall and slab shell provides depth behind the glass and closes the former view through to the bowl.

Evidence: [the existing exterior night photograph](../reconstruction/references/main-exterior.jpg). The illuminated crest and glazed entrance are visible in that photograph. Frame widths, glazing properties and the undecorated interior shell remain visual estimates; this does not establish an exact room layout or measured exterior elevation.

| View | Before | After |
| --- | --- | --- |
| Front, day | [Before](before/front-day.jpg) | [After](after/front-day.jpg) |
| Entrance, day | [Before](before/entrance-day.jpg) | [After](after/entrance-day.jpg) |
| Oblique, day | [Before](before/oblique-day.jpg) | [After](after/oblique-day.jpg) |
| Front, night | [Before](before/front-night.jpg) | [After](after/front-night.jpg) |
| Entrance, night | [Before](before/entrance-night.jpg) | [After](after/entrance-night.jpg) |
| Oblique, night | [Before](before/oblique-night.jpg) | [After](after/oblique-night.jpg) |

All captures use the fixed cameras in tools/facade-views.mjs at 1920 × 1080. Run node tools/capture-reconstruction.mjs --facade to refresh the final views. The before images were captured from da86318. The adjacent metrics.json files record rendering timings, draw calls and browser errors for each run. No additional textures, lights or per-frame reflection captures are required.

Validation passed: all six views loaded without browser errors or missing assets; module revisions and drawing/seat constraints pass; the lighting regression covers the loader, both switching directions, repeat-click prevention, failure recovery, cached resource stability, initial night mode, mobile layout and disposal. The facade adds two draw calls; texture and shader-program counts are unchanged in the captured views.
