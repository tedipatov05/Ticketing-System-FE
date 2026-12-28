# Drawing alignment — 28 December 2026

The inner bowl now follows the supplied site plan, and sector А’s lower rows and staircase axes follow the floor plan. The same parameters drive the concrete, seats, entrances, fences, hospitality transitions, cameras and analytic seat picking.

[Open the comparison viewer](index.html). It includes fixed before/after views, registered drawings and an outline overlay. Baseline: commit `5471d0d`; branch: `stadium-plan-alignment`.

## Sources and calibration

- [Site plan, page 1](sources/BULGARIAN-ARMY-STADIUM-SITE-PLAN.pdf).
- [Main-stand floor plan, page 1](sources/BULGARIAN-ARMY-STADIUM-FLOOR-PLAN.pdf).
- [Extracted coordinates, transforms and source SHA-256 hashes](measurements.json).

Both PDFs contain vector drawings without usable dimension text, a revision/date label or an identified floor level. They were supplied by the user; as-built status and authoring revision have not been established. The site’s dense enclosed long side is aligned with sector А. The sheets do not independently establish Б/Г labels or north orientation.

Scale uses the existing 105 m pitch-length assumption. The site touchline gives 2.175340 PDF points/m. The independent goal-line check gives **68.033858 m**, consistent with the model’s 68 m width. The floor touchline is 1486.656250 points, giving 14.158631 points/m. This is pitch-based calibration, not a dimension annotation or survey.

Both drawings place the front of the main stand at approximately 41.2 m from the pitch centre. The site corner vertices fit an arc centred near (52.55, 33.81) m, with radius about 7.46 m. The registered review uses 6 pixels/m and the same pitch centre as the orthographic model capture.

## Changes

| Feature | Previous model | Current model | Evidence / qualification |
| --- | --- | --- | --- |
| Inner front-wall envelope | 125.20 × 84.20 m | 120.02 × 82.54 m | Common datum before local podium and vehicle-access cut-outs |
| Front-wall corner radius | 4.10 m | 7.46 m | Fit to supplied vertices; config radii exclude the initial 0.60 m tier offset |
| Corner centres | ±58.50, ±38.00 m | ±52.55, ±33.81 m | Shorter straight stands and broader curved returns |
| Sector А row depth | 0.80 m | 0.90 m | Repeated floor-plan spacing measures 0.900833 m |
| Sector А stair centres, X | Photo-estimated fractions | −42.038, −30.077, −23.321, −8.518, 8.518, 30.077, 42.038 m | Traced from seven stair flights |
| Sector А stair treads | Two per seating row | Three per seating row | Approximately 0.30 m in plan; rises remain photo-derived |

Sector А has separate tier data shared by placement, geometry, press desks, entrance cut-outs, camera framing and picking. Its 14 row elevations remain unchanged: neither PDF supplies a section to replace them. Hospitality front edges and the player-tunnel back edge move with the corrected lower tier. Roof/facade coordinates inherit the revised common footprint; their separate dimensions are not measured from a roof plan.

Г and away seats remain folded rectangular seats by default. Corner podiums, entrance signs, low dividing fences and upper vehicle-corner seating remain based on photographs. The site drawing’s radial room partitions were **not reinterpreted as spectator stair aisles**.

## Inventory change

Shorter straight runs at the retained 0.50 m seat pitch regenerate **18,148 spectator positions**, previously 19,640. Away inventory is **1,316**, previously 1,421. There are still **30 booking blocks and 20 skyboxes**; the shorter main-stand frontage generates **404 hospitality chairs**, previously 464.

These are model counts, not official capacities. Block identities, prices, section roles and the booking workflow are preserved. Individual generated indices and demo availability change when seat runs change. No reservation backend or authoritative seat-ID register is connected; live ticket IDs would require reconciliation with the club’s inventory.

## Validation

- Maximum inner-outline residual at sampled PDF vertices: **0.0414 m**, previously **3.7437 m**. This measures agreement with the vector trace only; it does not establish centimetre accuracy to the stadium, podium faces or outer building.
- All **18,148** seats map back to their own analytic selection. Vertical ray checks cover **712 occupied block rows**, including main-stand and wrapped-corner rows.
- All 30 block identities, prices and roles remain unchanged. Non-А entrances and stair arrangements are compared with the previous baseline.
- Five fixed review cameras: roof-hidden plan, main stand, Г–В corner, В–Б corner and roof-on aerial. No browser errors or failed local assets; see [render measurements](after/metrics.json).
- Browser checks cover Г3, Г6 and А2: selection, cart, ticket image, seat POV, look-around and return. Mesh topology, finite vertices, LOD identity, day/night resource stability and portrait layout pass. See [interaction results](qa/checks.json).
- The refreshed 17-image README gallery also exercises adjacent seats, both away blocks, VIP upgrade and a confirmed demo order.
- ES-module parsing and the shared content-versioned import map pass. There is no bundler/build step.

On the review machine (Apple M5 Pro, Chrome/ANGLE Metal, 1920×1080), fixed-view synchronized frame medians are recorded in the metrics file. They are GPU-readback samples, not an end-user FPS guarantee. Geometry decreases with the shorter seat runs; no runtime dependency was introduced.

## Remaining discrepancies

1. **Outer concourse and main-stand enclosure:** the PDFs show an asymmetric main-stand footprint, radial room partitions, circulation space and stair/lift cores. The simplified interior and generic outer offsets have not been replaced room by room. The site trace reaches about ±82.57 m at the ends and +63.84 m opposite А; the external model extends farther. The main-stand rear reaches about −76.71 m in the drawing. These known differences are visible in the overlay.
2. **Floors and heights:** no usable vertical datum, floor designation, roof section or structural schedule was supplied. Retained rake, rises, roof and hospitality elevations are photo estimates. Two hospitality levels cannot be uniquely reconstructed from one unlabelled floor cut.
3. **Corners:** the common radius is plan-derived; raised podium chamfers, seat omissions and vehicle-corner wrap limits still need sections or measured photographs. No verified seat inventory is provided.
4. **Site:** PDF paths and landscaping differ from the procedural park. No topographic reconstruction was made in this correction.
5. **As-built reconciliation:** the plans and late-2026 photographs may represent different revisions. Club verification is needed before treating either as a final construction record.

## Reproduction

Editable geometry remains in `src/config.js`, `src/layout.js` and `src/geometry.js`. Drawings and measurements are local review assets; the app does not load the PDFs at runtime.

```sh
# Optional evidence regeneration requires Poppler and Pillow.
python3 tools/extract-plan-evidence.py
node tools/build-plan-review.mjs
node tools/update-module-map.mjs
node tools/check-reconstruction.mjs
node tools/capture-reconstruction.mjs --plans
node tools/check-interaction.mjs --plans
node tools/capture-screenshots.mjs
```

`--before` is reserved for the baseline checkout; running it against corrected source overwrites the historical comparison. Photo/material review galleries remain records of earlier passes.
