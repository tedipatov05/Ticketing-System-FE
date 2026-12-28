# Material realism strategy and implementation review

Material pass following commit `9551d66`, 28 December 2026. Open the [interactive before/after viewer](index.html) for seven fixed 1920 × 1080 cameras. These are actual WebGL captures with unchanged exposure, not retouched illustrations. The [architectural audit](../reconstruction/AUDIT.md) and [stadium photographs](../reconstruction/references.json) remain the evidence for the building.

## What the two PDFs actually teach

I read [Full Stadium Blueprint](../../full-stadium-blueprint.pdf), chapters 00–09, and the [free Omnya Lab blueprint](../../omnya-lab-stadium-blueprint.pdf), steps 01–05. I also inspected the full guide's visual comparison page (PDF page 17).

The guides build the geometry, camera paths and seat IDs in Three.js. Their photographic finish comes from **Seedream image edits**, followed by **Kling video edits**, with selection masks composited over fixed images. Chapter 08 describes a page that picks from those images; it is not a description of photorealistic, freely navigable WebGL shading. The PDFs do not supply calibrated PBR maps, light measurements or as-built CSKA geometry. Their example is a different, three-tier stadium.

The parts applied here are a shared metric coordinate system, instanced seats, fixed cameras, preserved seat identity, isolated material changes and comparisons at both overview and seat scale. The prescribed red/blue palette, membrane roof, palms, black VIP seats and cinematic orange grade do not describe this stadium. Chapter 06 even records an AI-generated selected seat moving one position left. That workflow can produce presentation imagery, but it cannot establish the accuracy of a ticket's actual view.

For this project, the interactive scene itself must carry its surface detail and lighting. Any future AI-finished marketing images should be identified separately and checked against the live geometry. They should not silently replace live seat-view evidence.

## Audit of the starting materials

- Concrete used colour noise with no surface relief or roughness variation. Many portal walls and corner surfaces were completely flat.
- The pitch used one 2048 × 1365 image for colour, mowing and all markings. A 12 cm line occupied only about two texels, so close views blurred it. A separate random-noise bump lacked grass-blade structure.
- Seats used one roughness value. Upholstery mapped a small roughness image through stretched extrusion UVs.
- Glass frequently had metalness values of 0.7–0.85 and a painted blue gradient. That is not dielectric glass. Exterior panes reflected the generic sky, not their surroundings.
- Park roads and paving were Lambert materials with simple colour maps. Their grain varied with primitive UVs.
- Shaded rows lacked short-range seat contact shading. The existing roof visibility estimate only addressed broad canopy occlusion.

## What this pass implements

| Surface | Detail and scale | Reflection / relief treatment | Accuracy limit |
| --- | --- | --- | --- |
| Concrete terraces, stairs and portal walls | Poly Haven Concrete Wall 006 scan, 2 m tile; capture tint removed and contrast restrained | Fine scanned height relief, nominal 1.2 mm amplitude, varying roughness around 0.91 | A plausible clean precast finish, not a scan of these actual terraces |
| Asphalt | Poly Haven Clean Asphalt scan, 2 m tile | 2 mm nominal height scale, roughness around 0.9 | Surface family is plausible; road layout remains approximate |
| Moulded seats | Generated 18 cm stipple tile | 0.12 mm nominal relief, satin roughness, cached bowl reflection | No invented scratches, seat labels or shell changes |
| VIP / reserve upholstery | Generated 24 cm fine-grain tile | 0.3 mm nominal relief, broader highlights, cached bowl reflection | Exact upholstery product and grain are unconfirmed |
| Roof / facade coating | Generated 30 cm finish detail; existing roof corrugation retained | Restrained roughness variation and microscopic relief | Coating specification and exact metal finish need confirmation |
| Turf | Generated 1 m tile containing fine short blades, layered under mowing and markings | 3 mm nominal relief, diffuse rough surface, no geometric displacement | Procedural close-cut grass; no exact grass species or fibre-height claim |
| Paving | Generated 2 m tile with 0.5 × 0.25 m paver motif and narrow joints | Fine aggregate variation and joint relief | Module size is an appearance assumption, not a surveyed paving schedule |
| Glass | Non-metallic physical materials with grazing-angle opacity | Separate cached interior/exterior reflection probes; clear and dark panes differ | Thin-sheet alpha approximation; no refractive transmission, parallax correction or ray tracing |

Nominal relief values are shader parameters, not measured material thicknesses. Fine bump detail fades when it becomes smaller than a pixel; mipmaps and up to 8× anisotropic filtering reduce shimmer at shallow viewing angles.

The pitch now evaluates boundaries, boxes, circles, penalty arcs, spots and corner arcs directly in metres. Derivative-based anti-aliasing responds to the projected line width. It keeps the original 105 × 68 m model assumption and 12 cm paint width. This removes the large colour atlas; it does not change the field geometry. Mowing contrast changes slightly with viewing direction.

Soft instanced contact patches follow the existing spectator and hospitality seat matrices. They add approximately 40,208 submitted triangles and three draws in close views; spectator patches hide with distant seat detail. They are an occlusion approximation, not a traced ambient-occlusion bake.

The existing interior probe is reused by seats and upholstery. One additional 256 px cubemap captures the park for exterior glazing. Each is prefiltered and cached once per day/night mode. Navigation does not trigger additional reflection scene renders. Upper exterior glazing uses an opaque dark backing because the interior behind it is incomplete; increasing transparency exposed the simplified construction during the first visual pass.

## Texture pipeline and budgets

The editable shader implementation is [surfaces.js](../../src/surfaces.js). Shared scans and generated details are built by [build-material-textures.py](../../tools/build-material-textures.py); all source URLs, checksums, authors and CC0 provenance are in [sources.json](../../assets/textures/sources.json).

Seven local lossless WebP maps total **5,632,018 bytes (5.37 MiB)**. Concrete, asphalt, turf and paving are 1024²; plastic, upholstery and coating are 512². Their estimated RGBA8 GPU allocation including mipmaps is **25.3 MiB**, excluding existing maps and reflection targets. The large old pitch atlas and several redundant canvas maps were removed. Textures load before scene construction; there is no runtime dependency on Poly Haven.

Each map packs **R: normalized albedo luminance, G: roughness, B: relative height**. These are linear data textures, not ordinary sRGB photographs. Reference-based base colours remain on the materials/instances; packing luminance preserves the established red/white seat pattern. No captured illumination is intentionally baked into these maps. Normal perturbation is derived from the height channel in the fragment shader. This is a PBR surface-detail workflow, not photogrammetry of the actual stadium.

Vertical/curved surfaces use world-space triplanar projection. Horizontal turf, asphalt and paving use a single planar sample. Scale remains consistent across long swept terraces, small boxes and instanced seats without duplicating UV atlases. Material variants have distinct shader cache keys and compose with the existing roof-occlusion hook. Shared maps and reflection render targets have explicit disposal.

## Visual validation and performance

The baseline is the scene at `9551d66`; only the capture-tool additions preceded the baseline images. Removing old canvas textures initially changed the shared park random sequence; this was corrected by preserving its state. A browser-side geometry signature now compares every park mesh position/index buffer, object transform and instance matrix against that commit. Both sets use the same seven cameras, 1920 × 1080 resolution, DPR 1 and lighting presets. The lighting exposure was not increased to make the new surfaces look brighter.

First comparisons led to corrections: opaque backing for upper facade glass, stronger narrow paving joints, line-specific anti-aliasing rather than whole-plane derivative blur, clearer hospitality reflections and restrained contact shading. All seven final views were inspected, including close concrete, roof underside, VIP glass, exterior glass and night turf.

| Camera | Before calls | After calls | Before median ms | After median ms |
| --- | ---: | ---: | ---: | ---: |
| Seats / concrete | 188 | 191 | 6.8 | 7 |
| Turf close-up | 284 | 287 | 9.1 | 9.6 |
| Roof underside | 320 | 323 | 8.2 | 9.4 |
| Hospitality | 206 | 209 | 7.8 | 8.6 |
| Entrance | 630 | 633 | 9 | 9.5 |
| Wide interior | 389 | 392 | 8.6 | 9.3 |
| Night interior | 389 | 392 | 7.4 | 8 |

Native Chrome / ANGLE Metal on Apple M5 Pro. Medians are warm render-plus-synchronous-readback samples; they exclude loading, shader compilation, interaction and shadow rebuilds. They are not an FPS guarantee or a mobile benchmark. Raw data: [before](before/metrics.json), [after](after/metrics.json).

The capture validates all seven surface families and dielectric glass, records console/shader/network errors and reads the actual pitch pixels at 15 test locations. Tests cover white markings and points that must remain grass, including the excluded portion of a penalty arc and the space outside corner arcs. Results: [material checks](after/material-checks.json).

Interaction QA also passes for Г3, Г6 and А2, seat snapshots, entering/exiting the seat view, mouse look, LOD identity and a 390 × 844 portrait viewport. Six additional day/night switches after warming both modes retain **789 geometries / 93 textures** with no errors. Results: [interaction checks](qa/checks.json). The gallery run also passes adjacent-seat selection, both away blocks, VIP upgrades and confirmed demo booking; all 17 screenshots and both intro recordings were refreshed. All 19,640 existing seat positions, IDs, prices, initial availability, stairs and entrances remain unchanged.

## Strategy for the next fidelity levels

1. **Calibrate to the real finishes.** Photograph concrete, seats, upholstery, metal, turf and glass with a grey/colour card and a ruler, in overcast light. Obtain the manufacturer's material schedule. Replace appearance assumptions with measured albedo, physical tile size and roughness. Cross-polarized surface captures help separate reflections from base colour. Do not add dirt simply to make the render busier.
2. **Resolve geometry that textures cannot fix.** Seat-edge radii, concrete nosings, roof-panel joints and glazing thickness determine silhouettes and highlights. Match actual close-up dimensions before adding near-camera bevels, fixings or decals; retain simpler distant models. The folded Г/away shapes and existing booking coordinates remain requirements.
3. **Improve local light transport.** Replace approximate contact patches with a validated static AO bake or a measured-cost screen-space solution. Bake diffuse indirect lighting only after the geometry is stable; never bake sunlight into albedo. Calibrate sky/exposure from a reference time, orientation and weather. For night, obtain fixture positions and IES photometry.
4. **Improve reflections where they matter.** A single probe per area cannot reproduce every balcony or facade bay. Test box-projected local probes or selected planar reflections for prominent glazing, with a strict render budget. Refraction/transmission should be enabled only where its visual benefit justifies the extra scene pass and sorting complexity.
5. **Refine ground-level vegetation and grass silhouettes.** Texture detail cannot replace tree branching or the edge silhouette of grass at knee height. Use licensed, reference-matched tree assets and small near-camera grass patches with stable LOD/culling; confirm the park/site layout first. Do not distribute dense grass meshes across the whole field.
6. **Validate across devices and views.** Keep the fixed-camera comparisons, add matched photographic lenses when metadata is available, and test real mid-range phones. Measure cold load, texture memory, shader warm-up, p95 frame cost and interaction latency separately. Consider KTX2/Basis for delivery and a controlled Three.js upgrade if mobile measurements justify it; this pass retains r128.

No texture pack alone makes the current model a verified photorealistic digital twin. The next largest gains depend on calibrated references, more accurate small-scale geometry and local lighting—not simply higher texture resolution.

## Reproduction

From the repository root (Node dependencies in tools; Chrome required):

    python3 tools/build-material-textures.py --source-dir /tmp
    node tools/check-reconstruction.mjs
    node tools/capture-reconstruction.mjs --materials
    node tools/build-material-review.mjs
    node tools/check-interaction.mjs --materials
    node tools/capture-screenshots.mjs

The Python tool requires Pillow, verifies source checksums, and downloads missing originals from the recorded URLs. It does not modify reference photographs. The material geometry comparison requires commit 9551d66 in the checkout. Capture with --before only from the actual earlier checkout; do not relabel the final scene as a baseline.
