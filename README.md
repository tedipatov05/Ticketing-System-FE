# Ticketing System FE: Pick Your Seat

An interactive 3D seat picker for **Стадион „Българска армия"** (CSKA Sofia). Fly over the stadium, choose a stand and block, select seats and preview the view from them. You can also upgrade a seat to a VIP skybox armchair and combine several seats in a demo order.

The standalone stadium runs entirely in the browser with [three.js](https://threejs.org/) and needs no build step. An additional **Angular ticketing platform** now wraps the same model with event browsing, integrated seat selection, order review and demo order history. No live backend or payments are connected.

## CSKA ticketing platform

The Bulgarian platform follows the club's public ticketing site's visual language and integrates the actual 3D seat picker. Its demo event has no real fixture date or opponent. The original stadium remains available independently.

```bash
npm ci --prefix platform
npm start --prefix platform
# Open http://127.0.0.1:4200
```

Requires Node **22.22.3+ or 24.15+** within the supported major versions (see platform/package.json). Angular 22 uses a separate build under `platform/`. The landing page loads local images; Three.js, geometry and textures load only when opening the ticket selection page. The automatic stadium intro, seat POV, VIP upgrades and day/night controls are preserved.

![CSKA ticketing platform with the existing stadium](docs/platform/01-platform-home.jpg)

Production build: `npm run build --prefix platform`. Serve `platform/dist/platform/browser/` over HTTP. Hash-based application routes work on a static host without rewrite rules; the embedded stadium is at `stadium/index.html`. See the [platform architecture, backend contract and validation report](docs/platform/README.md) for deployment, integration details and remaining work.

**Vercel:** the root [vercel.json](vercel.json) installs and builds the Angular platform and publishes its output, so `/` opens the ticketing site. Keep the Vercel project's Root Directory at the repository root (`.`) and select Node.js 24.x. Deploy a commit containing this configuration; older deployments that publish the repository root show only the standalone stadium. See the [Vercel deployment settings](docs/platform/README.md#vercel).

The demo supports up to six seats in one stand, each assigned to a different fan using a **card ID and fan ID**. Both IDs are required for every regular or VIP ticket. Repeated fans or cards are rejected within the order and against completed orders for the same match in the current tab. Seat selection, fan assignments and the camera are preserved when returning from review. Confirmation and order history show each ticket’s fan card; completed seats stay unavailable for that event. Buyer name/email are neither sent nor stored; session history contains ticket, card and fan IDs. Real card ownership and cross-device enforcement require the club’s backend. Prices remain the existing model's **example BGN values**, not current club tariffs.

`node tools/check-platform.mjs` checks the production build in Chrome and regenerates the platform screenshots. Install `tools/` dependencies first as described below; use `--software` if hardware WebGL is unavailable.

**Абонаментни карти:** open `/#/season-cards` from the navigation for the 2026/27 campaign, styled after the official ticketing page. Start the same 3D stadium, choose a seat or VIP chair, preview the view and complete a demo seasonal order. Every subscription requires a separate card ID and fan ID. Prices are explicitly labelled examples; both seats and fans are checked for overlap with the covered demo match. The model's block numbering still needs alignment with the club's official seat registry.

![Subscription campaign with the integrated 3D seat picker](docs/platform/08-season-cards.jpg)

**Architectural plans:** [drawing/model comparison](docs/plans/index.html) · [measurement report and remaining differences](docs/plans/REPORT.md). The supplied site and floor PDFs now calibrate the inner bowl, rounder corners and sector А’s lower rows and staircase positions. Exterior room layouts, levels and official seat inventory still need reconciliation.

**Material realism:** [before/after viewer](docs/materials/index.html) · [detailed strategy and PDF analysis](docs/materials/STRATEGY.md). Seven matching cameras show the live material changes, including scanned concrete/asphalt, fine seat and turf detail, analytic pitch markings and dielectric glass.

![Overview](docs/screenshots/01-overview.jpg)

## Features

- **Full 3D stadium:** the current layout generates **18,148 spectator seats in 30 blocks** across sectors А, Б, В and Г, plus the hospitality armchairs. This is the model's seat count, not an official stadium capacity.
- **Seating and corners:** white ЦСКА seat lettering in В, revised entrances and raised corner terraces, and curved returns beside А. The away section has a narrow straight bay in Б6 and a broad corner fan in Б7, each with an entrance. Г and Б6–Б7 have the original rectangular seats folded closed by default, with standing rails. Other spectator seats use rounded shells.
- **Stairways and separation:** clear stair centres, a low mesh fence following the Г–В seating slope, and an away perimeter fence that follows the terraces at about 2.4 m above the local floor, with slimmer posts and a 1.8 m rear guard. Б6–Б7 contain 1,316 seats in this demo layout; this is not an official capacity.
- **Plan-aligned geometry:** the inner front-wall envelope is approximately 120.02 × 82.54 m, with a 7.46 m corner radius. Sector А has 0.90 m row depth, seven measured access axes and three stair treads per row. Dimensions are inferred from pitch-calibrated drawings.
- **Pitch and main stand:** recessed reserve-player benches keep the first row's view clear. Sector А includes a retractable player tunnel, press desks and recessed catering windows. Above them, the lower VIP balcony has two stepped seat rows and the upper balcony has one, with dark glazing, pale slab edges and a central enclosure.
- **Roof, displays and surroundings:** revised canopy profile, one translucent panel layer with glazing bars, corrugated outer panels and red secondary steel. Suspended displays and the ribbon use official club identity; no fictional match result is shown. The entrance uses photographed shop/hospitality labels. Sector А has plain balcony fascias. Instanced foliage surrounds the stadium; park layout remains approximate.
- **Step-by-step choice:** stadium → stand → block → seat, with smooth camera transitions between steps. Hovering shows a small ticket with availability and price.
- **Whole block in view:** the block camera backs off until every seat of the block is on screen. The hanging video boards are hidden while you choose, so they never cover the seats.
- **Several seats in one order:** pick up to 6.
  - Click seats to add or remove them. Shift-click selects a stretch of a row.
  - "Find N together" picks the best free run of side-by-side seats.
  - A live "Your seats" panel shows each seat, its price and the total.
- **View from your seat:** every sector, including Г, has seats available to explore in the demo. Select a seat, open it from "Your seats", then click "Sit here" on its ticket to look around from that position.
- **VIP skybox upgrade:** choose a padded red armchair with a crest headrest, lumbar cushion and upholstered armrests in one of 20 skyboxes on two hospitality floors. The balconies have clear glass with pale lower panels and lounge windows that reflect the stadium. Mix regular and VIP seats in one order.
- **Order summary:** one sheet with a card per ticket and the total. After you confirm, the seats become taken.
- **Surface materials:** local, metre-scaled albedo detail, roughness and height maps for concrete, asphalt, paving, plastic, upholstery, turf and coatings. Grass detail stays separate from the sharp field markings. The first view uses 99 KiB of preview maps; the original 5.37 MiB detail library upgrades them in place. Soft seat-contact shading and cached interior/exterior reflections improve shaded rows and glazing; finish specifications remain visual estimates.
- **Day / night mode:** a smooth hazy sky and a small sun aligned with the shadows, softer daylight, textured turf with subtle mowing stripes, satin red seats and mottled concrete. At night, four roof floodlight banks illuminate the bowl and the louvre facade glows ЦСКА red. A loading overlay appears before lighting/reflection updates and stays visible until the new view is rendered; repeated clicks are disabled during the switch. Goal nets use open woven mesh. Roof-opening occlusion reduces indirect sky light beneath the canopy; floodlight housings have LED lens arrays.

## Screenshots

The gallery is captured from the current app. Booking screenshots use generated demo availability.

| Daylight from sector Г | The same view under the floodlights |
| :---: | :---: |
| ![Textured pitch and softer daylight](docs/screenshots/16-daylight-pitch.jpg) | ![Night lighting from the roof banks](docs/screenshots/17-night-pitch.jpg) |

![Central sector А and the two skybox balconies](docs/screenshots/14-sector-a-skyboxes.jpg)

![Premium skybox chairs with crest headrests and padded cushions](docs/screenshots/15-premium-skybox-seats.jpg)

| Г–В corner and low dividing fence | В–Б corner and entrance 11 |
| :---: | :---: |
| ![Г–В corner with folded seats and a low mesh fence](docs/screenshots/10-corner-g-v.jpg) | ![В–Б seating around entrance 11](docs/screenshots/11-corner-v-b.jpg) |

| Recessed reserve-player benches | Away seating beside sector А |
| :---: | :---: |
| ![Reserve benches below the first spectator row](docs/screenshots/12-dugouts.jpg) | ![Away bays Б6–Б7 with a lower mesh boundary following the seating slope beside Б](docs/screenshots/13-away-corner.jpg) |

| Stand: pick a block | Block: the whole block fits on screen |
| :---: | :---: |
| ![Stand](docs/screenshots/04-stand.jpg) | ![Block](docs/screenshots/05-block.jpg) |

| Several seats in one order | Ticket with the view from the seat |
| :---: | :---: |
| ![Multi select](docs/screenshots/06-multi-select.jpg) | ![Ticket](docs/screenshots/07-seat-ticket.jpg) |

| VIP skybox armchair | Order summary |
| :---: | :---: |
| ![VIP skybox](docs/screenshots/08-vip-skybox.jpg) | ![Order](docs/screenshots/09-order.jpg) |

| Outside, roof on | Night mode |
| :---: | :---: |
| ![Exterior](docs/screenshots/02-exterior.jpg) | ![Night](docs/screenshots/03-night.jpg) |

### Refresh the gallery

The capture script uses Chrome and the real booking controls to regenerate all 17 images. It also checks day/night lighting restoration, shader errors, selecting three adjacent seats, upgrading one to VIP, confirming a demo order and selecting seats in both away blocks.

```bash
cd tools
npm ci
npm run screenshots
# If hardware WebGL is unavailable:
npm run screenshots -- --software
```

Chrome is detected in common install locations. Set `CHROME=/path/to/chrome` for a different location. The script serves local files through browser request interception; no separate HTTP server is needed. Three.js and its compatibility helper are included locally; startup makes no CDN requests.

### Reproduce the material review

    node tools/capture-reconstruction.mjs --materials
    node tools/build-material-review.mjs
    node tools/render-review.mjs --materials
    node tools/check-interaction.mjs --materials

The capture also checks rendered pitch markings and glass material types. Rebuild packed maps with python3 tools/build-material-textures.py (Pillow required; missing CC0 source scans are downloaded and checksummed). The [strategy](docs/materials/STRATEGY.md) explains texture scales, memory costs, PDF findings and further realism work.

## Getting started

The app uses ES modules and an import map, so it has to be served over HTTP (opening `index.html` from disk won't work). It needs a browser with WebGL. Three.js r128 and the import-map compatibility helper are served from `assets/vendor/`, alongside the local textures; no external download is required to start the stadium.

```bash
git clone https://github.com/tedipatov05/Ticketing-System-FE.git
cd Ticketing-System-FE
python3 -m http.server 8000      # or any static server: npx serve, etc.
```

Then open <http://localhost:8000>.

If startup fails, the loading screen shows the stage and the actual error under **Loading error details**, with a **Reload stadium** button. Missing files identify their URL; a WebGL context failure has hardware-acceleration guidance. Opening the HTML directly from disk shows local-server instructions.

Verify startup in Chrome over a real HTTP server, including a nested deployment path, with external requests blocked:

```bash
npm ci --prefix tools
node tools/check-startup.mjs --offline
```

The check also covers an older materials module in the browser's HTTP cache, WebGL context availability, local compatibility-helper loading, missing modules/textures/crest, reload recovery and the file-URL message. It does not emulate an older Safari version.

All application modules use one content-derived revision in the import map, preventing older cached files from being mixed with updated modules. After editing JavaScript in `src/`, run `node tools/update-module-map.mjs` and include the updated `index.html` with the source changes. The reconstruction check verifies that these URLs are current. Serve `index.html` with revalidation (`Cache-Control: no-cache`) when configuring a production host, so returning visitors receive the current revision.

### URL options

| Parameter | Effect |
| --- | --- |
| `?intro=0` | Skip the automatic opening flight and open directly at seat selection |
| `?night=1` | Start in night mode |
| `?auto=1` | Play a scripted demo tour of the whole booking flow |
| `?intro=video` / `?intro=live` | Force the recorded / live opening flight |
| `?intro=auto` | Use the default automatic flight, with a recording on weaker devices |

### The same stadium on every device

Every device uses the same layout, seats and final materials. Distant rounded seats use a lighter shell and omit tiny supports beyond approximately 70 m; close views restore full geometry. Seat IDs, colours and positions remain unchanged. Static construction is batched to reduce draw calls.

The stadium starts the opening flight with small texture previews and sky reflections. Once the flight ends or is skipped, seat selection works while any remaining detail maps load, followed by the local stadium reflections. A small status message shows progress and offers Retry if detail loading fails; the preview remains usable. Final maps reuse the same texture objects. Rendering stays on demand, and reflections are cached for each lighting mode.

For automated screenshots, await `window.__stadium.startup.ready` before capturing final materials. It resolves to false if detail loading fails or the scene is disposed. [Startup measurements](docs/performance/STARTUP.md) explain the initial-view and full-detail timings. Checks are available with `node tools/check-progressive-startup.mjs` and `node tools/profile-startup.mjs --baseline=cecc0fe --runs=3`.

The 12-second opening flight plays automatically. Devices reporting little memory or few cores (or data saver) use a **recorded opening flight**: `assets/intro-l.mp4` for landscape and `assets/intro-p.mp4` for portrait. The recording includes the title and letterbox bars and cross-fades into the live overview. Click or any key skips it. If the video cannot play, the live flight is used instead. Choosing a stand, block and seat always uses live 3D. `?intro=video` requests the recording; `?intro=live` requests the live flight; `?intro=0` skips it entirely.

The video files are snapshots and do not update with the model or the README screenshots. Regenerate them separately after changing the stadium or flight:

```bash
cd tools && npm install        # once: puppeteer-core and ffmpeg-static, it uses the Chrome you already have
node record-intro.mjs          # both; --variant p for the tall one only; set SOFTWARE_GL=1 on a machine without a usable GPU
```

## How to use it

| Step | What to do |
| --- | --- |
| Overview | Drag to turn and tilt, scroll to zoom, click a stand. The **★ VIP Skyboxes** button jumps straight to the skyboxes. |
| Stand | Click a block. Sold-out blocks show a message. |
| Block | Click free seats to add them to your order. Shift-click selects a stretch of a row, and "Find N together" does it for you. |
| Your seats | Click a seat in the panel to look at it: you get its ticket with the view, and you can sit down and look around. **Upgrade** turns it into a VIP armchair. |
| Book | **Book N seats** opens the order sheet. **Confirm order** books them all. |

Keyboard: `Esc` or `Backspace` goes one step back. In the VIP row, `←` and `→` move between boxes. The breadcrumb at the top is clickable too.

An order is limited to **6 seats in one stand**.

## Project structure

```
index.html          page shell, styles, cart panel and order sheet markup
src/
  main.js           renderer, scene, day/night, render loop, wiring
  config.js         dimensions, stands, prices, colours, VIP floors (the one place to tweak)
  layout.js         pure maths (no three.js): oval coordinates, stands → blocks → rows → seats,
                    ray picking and the guide cameras (camStand, camBlock, camSeat, ...)
  geometry.js       builds the bowl: stairs, aisles, entrances, fences
  seats.js          instanced rounded / folded seats, colour layers, ЦСКА lettering
  quality.js        decides whether a device plays the recorded opening flight
  introvideo.js     plays the recorded opening flight
  stadium.js        pitch, facade, roof, skyboxes, video boards, signs
  park.js           Borisova Gradina: trees, roads, plaza
  lighting.js       sky atmosphere, sun direction, day/night presets and roof floodlights
  materials.js      PBR helpers, concrete grain and roof-opening occlusion
  surfaces.js       shared detail maps, metre-based projection, field paint and dielectric glazing
  branding.js       official crest loading and shared display textures
  scene-utils.js    batching of static, non-pickable construction
  interaction.js    the state machine: stand → block → seat → VIP, cart and booking
  ticket.js         UI: tooltip, breadcrumb, ticket, cart panel, order sheet
assets/             official CSKA crest and recorded opening flight for weak devices
  textures/         local surface maps and their CC0 source manifest
  vendor/           pinned Three.js and import-map helper, licenses and checksums
tools/              captures, review generation, intro recording and regression checks
docs/screenshots/   images used in this README
docs/materials/     material before/after views, strategy and shader/interaction checks
```

`layout.js` imports nothing from three.js, so the seat layout and the picking maths can run in plain Node for tests.

The header and 3D stadium use the club crest from [CSKA Sofia’s official website](https://cska.bg/assets/9cb6bc8e-7a8b-4ce0-99c8-da799242eb8f/small), stored locally as `assets/cska-crest.webp`.

Lighting and material references include the [official stadium website](https://balgarskaarmiya.com/), its [UEFA category announcement photograph](https://balgarskaarmiya.com/news/posts/stadion-bulgarska-armiya-oficialno-poluchi-naj-visokata-kategoriya-na-uefa), and the [October 2026 stadium photographs on Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Balgarska_Armiya_Stadium), alongside the supplied seating references.

Scanned concrete and asphalt derive from [Poly Haven](https://polyhaven.com/) CC0 assets. [Source credits and map format](assets/textures/README.md) accompany the editable texture-generation tool.

## Configuration

Most things you would want to change are in [`src/config.js`](src/config.js):

- `CURRENCY`, `VIP_PRICE` and the per-block price table
- the stands, their gates, entrances and block counts
- which stands and blocks are sold out, and the share of randomly taken seats
- the seat colours and the highlight colour
- ROOF, roofHeight and roofBottomChord for the canopy and screen supports
- `HOME_FENCE` for the Г–В fence height and clearance, and `WRAPS` for the corners beside А
- `DUGOUT` and `PLAYER_TUNNEL` for the reserve benches and central player passage

The order limit (`MAX_SEATS`) is at the top of [`src/interaction.js`](src/interaction.js).

## Notes and limitations

- **No backend yet:** availability is generated when the page loads, and booking is client-side only. The Angular platform keeps demo orders in the current tab's session storage; the standalone model keeps no order history after reload. There is no payment or real reservation.
- **Unofficial model:** the model uses the supplied architectural plans and remains a demo for review. Dimensions, seating inventory, facade, roof engineering and site layout still need club verification. Sources and remaining differences are recorded in the [drawing-alignment report](docs/plans/REPORT.md).
- **Performance:** the scene contains roughly 20k instanced spectator seats plus the park and hospitality areas. Older phones can use the recorded intro, and distant seats use a lighter detail level. Near views retain full seat geometry. Real-device performance is not comprehensively tested, and pinch-to-zoom is not implemented. Browsers without import-map support use the locally hosted `es-module-shims` helper. WebGL is required.

## Tech

JavaScript (ES modules) · [three.js](https://threejs.org/) r128 · plain HTML and CSS · no bundler

Third-party JavaScript versions, upstream URLs and SHA256 checksums are recorded in [assets/vendor/sources.json](assets/vendor/sources.json), with the original MIT licenses alongside the unmodified distributions.
