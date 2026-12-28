# Stadium reconstruction review — 28 December 2026

> Historical photo-reconstruction pass. The later [drawing-alignment report](../plans/REPORT.md) supersedes its no-drawings assumption and generated inventory totals.

This report records the architecture pass at commit 9551d66. The subsequent [material pass and PDF analysis](../materials/STRATEGY.md) has its own [before/after captures](../materials/index.html) and current measurements.

This branch improves the existing interactive model of Стадион „Българска армия“ using supplied photographs and current club/stadium sources. It is a **photo-based reconstruction for review**, not a certified digital twin. No survey, CAD/BIM model, official seat inventory or camera calibration was available to certify dimensions or views.

Open [the comparison viewer](index.html) for reference photographs and 11 fixed inspection cameras, with a before/after slider. It works directly from the local folder and needs no CDN. [The audit](AUDIT.md) records the starting implementation and evidence; [references.json](references.json) records provenance. Final renders are 1920 × 1080 JPEGs in the after folder. Editable geometry remains in the existing ES-module Three.js project.

## Changes and visual comparison

| Area | Result | Evidence / limits |
| --- | --- | --- |
| Roof profile | Lowered the canopy by 2.4 m in the model; reduced the inner fascia from approximately 1.9 m to 0.78 m; reduced the opaque deck shell from 0.50 m to 0.16 m. | Both corner photographs and the hospitality oblique view support a thinner, less elevated canopy. These are fitted parameters, not measured stadium dimensions. |
| Roof construction | Replaced overlapping transparent skins with one translucent inner surface, radial glazing bars and cross-purlins; added red secondary members beneath the outer deck. Reduced the heavy radial truss depth and shared its formula with scoreboard hangers. | Panel grid, grey edge, silver structure and red secondary steel are visible in multiple photos. Precise sections, spacing and panel count remain approximate. |
| Materials and lighting | Corrugation uses a linear bump texture; neutral roof metal replaces painted stripes. Added floodlight housings and LED lens arrays. Smooth roof-opening visibility attenuates indirect sky light beneath the canopy. | Approximate ambient occlusion, not a measured bake. Existing ACES/sRGB, aligned sun/shadows, cached reflections and day/night controls remain. Lighting is not tied to surveyed north, date or measured illuminance. |
| Identity and facade | Official crest replaces handmade crests on screens, seats, tunnel and entrance. Corrected photographed “FAN SHOP &#124; MUSEUM” and “SILVER &#124; GOLD &#124; PLATINUM” signs; opened the stepped entrance glazing and added its central crest panel. Neutralized the speculative gold cladding palette. | Exterior night photo and official hospitality staff photo support identity and general entrance arrangement. Exact opening, mullion layout, material specifications and interior fit-out are unverified. |
| Displays | Removed fictional score/opponent/league badge, star logos and unrelated “ЦСКА 1948” wording. Ribbon uses the photographed club-name motif. Scoreboards and pitch boards show neutral club identity slides. | Identity slides are demo content; no claim is made that this is the current advertising or scoreboard playlist. |
| Pitch | Corrected penalty-arc intersection, reduced oversized spots to a 0.11 m radius, and added missing 1 m corner arcs. Retained textured grass and woven goal nets. | Regulation marking geometry; 105 × 68 m remains a model assumption, not a survey result. |
| Seating and main stand | Preserved seat positions, lettering, portals, stairs, corner fans, lower fences and hospitality arrangements. Г and away seats remain rectangular and folded closed. Removed unsupported permanent laptop/desk-lamp props from press desks. | Layout remains unchanged pending an official seating plan. Close-up shell geometry and VIP picking remain intact. |
| Park context | Replaced rounded broadleaf blobs with instanced leaf clusters, refined shrubs and removed the central bed obstructing the photographed entrance axis. Fixed lost triangle indices causing torn conifers. Added nearer atmospheric fade. | Individual trees, species, roads, track, fan zone, furniture and planting positions remain procedural context, not a surveyed site. |
| Runtime | Batched static construction while retaining triangles and materials. Added a 65–75 m hysteresis band for spectator-seat LOD, preserving matrices/colours/IDs. Added GPU-resource teardown and reflection-target disposal. | Full seat detail is retained near a seating block. Interiors and distant vegetation still contribute substantial geometry. |

## Selected comparisons

Photographs and renders have approximately related views, not calibrated lenses. The viewer exposes the exact model camera coordinates. Different lighting, crop, perspective and image dates prevent a defensible pixel-error or “percentage accurate” score.

| Photograph | Refined model |
| --- | --- |
| ![Real В–Б corner](references/corner-v-b.jpg) | ![Reconstructed В–Б corner](after/corner-v-b.jpg) |
| ![Real central А stand](references/main-stand.jpg) | ![Reconstructed central А stand](after/main-stand.jpg) |
| ![Real hospitality](references/hospitality.jpg) | ![Reconstructed hospitality](after/hospitality.jpg) |

Comparison passes corrected the roof edge, transparency overlap, truss clearance, covered-row shading, exterior labels and foliage artifacts. Final cameras cover aerial, exterior, main/opposite stands, both closed corners, away enclosure, hospitality, pitch level, Г panorama and night lighting. The aerial reference is a night promotional image; the daytime aerial render supports structural inspection, not colour matching.

## Validation results

- All ES modules pass syntax checks. This static project has **no application build step**; browser loading and module execution are checked directly.
- All **19,640** generated spectator positions/IDs, **30** blocks, prices, initial demo availability, stairs and entrances match baseline commit 83ec75e. Away inventory remains **1,421**, hospitality inventory **464**.
- Regular selection, three adjacent seats, VIP selection/upgrade, order summary and confirmed demo booking pass. Confirmation updates three regular positions and one VIP chair, preserving existing booking behaviour.
- Б6/Б7 and Г3/Г6/А2 selection pass. Ticket snapshots, “Sit here”, camera location, look-around and return pass.
- Roof/scoreboard clearances pass the model's checks. All inspected vertices are finite and triangle topology is valid.
- LOD reduces the rounded seat from 798 to 306 vertices without changing colours or transforms. Closed Г/away models remain unchanged.
- Six additional day/night switches after warming both environments leave resources unchanged: **786 geometries / 92 textures**. Day lighting restores correctly.
- No browser/shader errors or missing local assets in review captures. Portrait viewport **390 × 844** has no overflow; this is desktop Chrome viewport testing, not physical-phone performance testing.
- All 17 README screenshots and both recorded intro orientations were regenerated from the refined scene.

Reproduce from the repository root:

    node tools/check-reconstruction.mjs
    node tools/check-interaction.mjs
    node tools/capture-screenshots.mjs
    node tools/capture-reconstruction.mjs
    node tools/build-review.mjs
    node tools/record-intro.mjs

Install dependencies with npm ci --prefix tools; Chrome is required. The live app still downloads Three.js r128 from its existing CDN. The regression check requires baseline commit 83ec75e in the checkout. The capture tool's --before option is for an actual earlier checkout, not for relabeling the current model as a baseline.

## Rendering measurements

Native Chrome / ANGLE Metal, Apple M5 Pro, 1920 × 1080, pixel ratio 1. These are single-machine measurements, not a cross-device guarantee.

| View | Before draw calls | After draw calls | Before submitted triangles | After submitted triangles |
| --- | ---: | ---: | ---: | ---: |
| Aerial | 1,323 | 798 | ~7.45 M | 5.35 M |
| Main stand | 760 | 251 | ~7.42 M | 7.75 M |
| Hospitality | 845 | 390 | ~7.42 M | 7.75 M |
| Г panorama | 1,079 | 572 | ~7.42 M | 7.75 M |

Aerial draw calls decrease **40%**, submitted triangles **28%**. Main-stand draw calls decrease **67%**. Near views retain detailed seats and add foliage plus repaired tree topology, so their triangle counts increase slightly. Daytime GPU geometry allocations decrease from 1,301 to 785.

Final warm-frame medians range from **6.7–9.8 ms** using a one-pixel synchronous GPU readback; maximum samples reach **11.6 ms**. This includes readback overhead and excludes interaction, loading, shader compilation and shadow rebuilds. It is not an FPS claim. Baseline timing used gl.finish() and is not directly comparable; only draw-call/resource/triangle comparisons are used. Full results: [before](before/metrics.json), [after](after/metrics.json), [interaction/resource checks](qa/checks.json).

## Remaining inaccuracies and club verification needed

1. **Seat inventory/capacity:** generated totals are not official. The club redevelopment page currently lists 16,021 seated / 17,376 standing figures and contains construction-era text. The former 18,540 code comment lacked confirmed provenance and was removed. An approved seat/row/block plan is needed before mapping real tickets.
2. **Bowl dimensions:** corner radii, rake, row pitch/count, tunnels and fences are photo-derived parameters. General arrangements are recognizable; exact dimensions and sightlines are unverified.
3. **Roof:** load-bearing system, sections, nodes, drainage and panel schedule need as-built drawings. Visible grid/profile improved; this is not a structural model.
4. **Exterior/site:** facade proportions, service-gate numbering, rooftop plant and paths remain approximate. Park context is unsurveyed. No georeferenced survey/satellite model was acquired.
5. **Hospitality/interiors:** skybox layout, glazing, seat inventory, rooms and catering fit-out need confirmation. Reflections use one cached probe, not spatially correct ray tracing.
6. **Lighting/materials:** colours depend on exposure/weather. Procedural grain, foliage, atmosphere and ambient occlusion are approximations. Shadow maps do not reproduce real floodlight photometry; sun direction is not geolocated.
7. **Ticketing:** availability, prices and bookings remain local demo data. There is no backend, payment, persistence or official seat mapping. Club integration is separate work.

The package lets club representatives identify corrections and provide authoritative data. It should not be presented as an already approved, dimensionally exact or fully photorealistic digital twin.
