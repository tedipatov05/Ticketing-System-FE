# Reconstruction audit — 28 December 2026

> Historical photo-reconstruction pass. The later [drawing-alignment report](../plans/REPORT.md) supersedes its no-drawings assumption and generated inventory totals.

Baseline: `83ec75e`. This is a photograph-based interactive reconstruction. No measured drawings, survey, calibrated camera data or official seat inventory were supplied. Photographs support visible arrangements, not millimetre accuracy.

## Existing implementation

The application is a static HTML/ES-module app using Three.js r128, with no application build step. `config.js` defines metre-based parameters; `layout.js` generates seats and analytic picking from an eight-segment rounded rectangle. `geometry.js` sweeps the terraces and builds portals, stairs, fences and glazing. `stadium.js` builds the roof, facade, pitch and hospitality. `seats.js` instances two seat types and maintains selection colours. `interaction.js`/`ticket.js` implement the camera state machine, cart, seat POV and VIP picking. `park.js` is a procedural context model.

The model has 19,640 spectator positions in 30 blocks, including press places; 1,421 positions belong to the away enclosure. There are 20 modeled skyboxes and 464 hospitality chairs. These are generated model totals, not verified capacities. The club page at https://cska.bg/club/stadium currently displays 16,021 seated and 17,376 standing figures in its redevelopment section. That page also retains construction-era copy. The old 18,540 source-code claim has no established provenance. Do not force a capacity reconciliation by silently deleting seats.

## Evidence and priority

| Element | Evidence | Baseline discrepancy / decision | Confidence |
| --- | --- | --- | --- |
| Single bowl, rectangular pitch and curved corners | Interior corner photos and official aerial | Preserve footprint and previously revised corner fans. Exact radii, rake and row count remain estimates. | High arrangement; low dimensions |
| Roof | Both corner photos, hospitality oblique photo, official aerial | Roof edge too deep, rear gap too tall; two overlapping transparent panel skins; generic heavy radial lattice. Refine silhouette and panel grid together, using common roof datums. | Medium visual proportions |
| Roof materials | Same independent views | Grey edge fascia, clear/milky inner panels, corrugated opaque outer panels, silver supports and red secondary members. Avoid invented extra trim. | Medium/high appearance |
| Main stand | Frontal and oblique user photographs | Preserve two hospitality balconies, lower paired rows, upper single row and central enclosure. | High arrangement; dimensions estimated |
| Folded seats / fences | User away and corner photos, previous explicit requests | Preserve closed rectangular Г/away seats, low fences and clear stair centres. | High intent; dimensions estimated |
| Club identity | Official local crest and exterior photo | Replace handmade 3D crests. Remove fictional opponents/league badge/score and unrelated wording. Idle display is a demo state, not a recorded match. | High crest; display playlist unverified |
| Pitch | Regulatory dimensions and field photos | Preserve 105 × 68 m assumption; correct marking geometry, add missing corner arcs; mark stadium dimensions unverified. | High regulatory geometry; site dimensions unverified |
| Park/facade/rooftop equipment | Limited night aerial/exterior photos | Existing roads, planting, interiors and plant placements are procedural estimates. Retain as context, identify explicitly; do not describe as surveyed. | Low site accuracy |

## Rendering / runtime audit

Day/night already use a shared sun direction, ACES tone mapping, sRGB output and cached environment maps. Static 4096px sun shadows update on demand. Existing concrete grain and turf bump are retained. The scene has many individual static box meshes (hospitality mullions, tunnel hoops, dugout trims); these can be batched without changing their shapes. Seat geometry has no camera-dependent LOD. Every instanced mesh disables frustum culling to work around r128 bounds behaviour. Preserve picking IDs and instance colours when adding LOD. Roof opacity must preserve the translucency of individual materials. Snapshot/reflection renders also need the correct LOD.

Memory concerns: temporary merged geometries are retained unnecessarily; environment targets lack an explicit lifetime; a full-scene teardown should dispose shared GPU resources once. No external asset loading should happen after the first review capture.

## Validation plan

Capture fixed baseline and final cameras for aerial/exterior, main/opposite stand, both corners, away, pitch and seat panorama. Match composition approximately; unknown original lens and position prevent calibrated error claims. Record draw calls, triangles, resources and synchronized frame samples separately from browser UI tests. Exercise cart, adjacent seats, VIP upgrade, order confirmation, Г and both away blocks; check console, shader and asset errors, lighting restoration and mobile viewport. Report all remaining differences.

See `references.json` for source provenance. User screenshots are real photographs; earlier files named `final-reference` or `before-reference` in temporary folders are renders and are excluded as photographic evidence. Historical photographs, team portraits, tinted promotional images and construction images are excluded from finished-bowl measurements. Official video page https://cska.bg/videos/2026103016102574252 identifies a YouTube video; no video frames were measured in this pass. No current georeferenced satellite image was obtained.
