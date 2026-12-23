# Ticketing System FE: Pick Your Seat

An interactive 3D seat picker for the **Стадион „Българска армия"** (CSKA Sofia). You fly over the stadium, drop into a stand, choose a block, click your seats and see the view from them before you buy. It also lets you upgrade to a VIP skybox armchair, and you can book several seats in one order.

It runs entirely in the browser with [three.js](https://threejs.org/). There is no build step and no backend yet.

![Overview](docs/screenshots/01-overview.jpg)

## Features

- **Full 3D stadium:** about 18,200 individually placed seats in 30 blocks across sectors А, Б, В and Г. It includes the roof, the louvre facade, the ЦСКА lettering in the seats and the park around the stadium.
- **Step-by-step choice:** stadium → stand → block → seat, with one smooth camera move per step. Hovering shows a small ticket with availability and price.
- **Whole block in view:** the block camera backs off until every seat of the block is on screen. The hanging video boards are hidden while you choose, so they never cover the seats.
- **Several seats in one order:** pick up to 6.
  - Click seats to add or remove them. Shift-click selects a stretch of a row.
  - "Find N together" picks the best free run of side-by-side seats.
  - A live "Your seats" panel shows each seat, its price and the total.
- **View from your seat:** every ticket shows a rendered photo of what you will see, and you can sit down and look around.
- **VIP skybox upgrade:** upgrade any seat to a leather armchair in one of 20 skyboxes on two hospitality floors, and mix regular and VIP seats in one order.
- **Order summary:** one sheet with a card per ticket and the total. After you confirm, the seats become taken.
- **Day / night mode:** the louvre facade glows ЦСКА red at night.
- **✨ Photoreal mode (optional):** one click turns the current 3D view into a photograph with [Higgsfield](https://higgsfield.ai) AI, with a before/after slider. See [Photoreal mode](#photoreal-mode-higgsfield-ai).

## Screenshots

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

## Getting started

The app uses ES modules and an import map, so it has to be served over HTTP (opening `index.html` from disk won't work). It needs a browser with WebGL and an internet connection, because three.js is loaded from the jsDelivr CDN.

```bash
git clone https://github.com/tedipatov05/Ticketing-System-FE.git
cd Ticketing-System-FE
npm start                        # needs Node 18+, no dependencies to install
```

Then open <http://127.0.0.1:8000>.

Any other static server (`python3 -m http.server`, `npx serve`) also runs the app, just without the ✨ photoreal button, which needs `npm start`.

### URL options

| Parameter | Effect |
| --- | --- |
| `?intro=0` | Skip the opening flight over the park |
| `?night=1` | Start in night mode |
| `?auto=1` | Play a scripted demo tour of the whole booking flow |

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

## Photoreal mode (Higgsfield AI)

The 3D scene is real-time, so it can only look so real. The **✨ Realistic** button in the top bar sends a picture of your current 3D view to [Higgsfield](https://docs.higgsfield.ai) and shows an AI-made photograph of it next to the 3D render, with a before/after slider and a download button. It works at every step (overview, stand, block, seat, VIP).

1. Create an API key in the [Higgsfield console](https://console.higgsfield.ai).
2. Copy `.env.example` to `.env` (not into `.env.example`, which is committed) and fill in the two values. The console may show them as one `id:secret` string. The part before the colon is the ID, the part after it is the secret:
   ```
   HF_API_KEY_ID=...
   HF_API_KEY_SECRET=...
   ```
3. Start the app with `npm start` and open <http://127.0.0.1:8000>. The terminal says whether photoreal mode is on.

The ✨ button is always in the top bar. If it is dashed, clicking it tells you what is missing: either you are not running through `npm start` (an IDE preview or `python3 -m http.server` has no `/api`), or the key is not in `.env`.

How it works: the browser never sees your key. The method follows the Omnya Lab stadium guide: the 3D frame is the **only** reference and the prompt says what is in it.
1. The browser renders a **clean** frame (no orange picks, hovers or lit armchairs), centre-crops it to **16:9** and scales it to at most 1920 px wide.
2. `server.mjs` uploads it to Higgsfield storage and starts an image edit, one prompt per view (overview from above, from outside, stand, block, seat, view from the seat, VIP row, skybox). Every prompt names what the frame shows, then says "same camera, same framing and same geometry, change only materials, light and realism, add nothing", and ends with "no people, no added text, no orange or highlighted seats".
3. It polls until the picture is ready and streams it back, and the before and after share the same 16:9 frame, so the slider lines up exactly.

**Which model:** set `HF_MODEL` in `.env`.

| `HF_MODEL` | Model | Notes |
| --- | --- | --- |
| `qwen` (default) | Qwen Image 3 edit | takes a negative prompt too |
| `muse` | Muse Image 2.0 edit | $0.01 per image according to the docs |

The guide itself uses **Seedream 5.5** (about 3.5 credits a photo at 2K), but Higgsfield's public API docs don't list Seedream. If your console shows a Seedream endpoint, put its path in `.env` as `HF_MODEL_PATH=/path/from/console` (and `HF_MODEL_LABEL=Seedream 5.5`). A custom path gets the plain body `prompt`, `image_urls`, `resolution`, `aspect_ratio`, which most Higgsfield edit endpoints accept.

Good to know:
- **Each click costs Higgsfield credits.** At most two pictures are generated at once.
- **Keep the server on your own machine.** It listens on `127.0.0.1` on purpose. Anyone who can reach the ✨ endpoint can spend your credits, so don't expose it publicly without adding authentication. `.env` is git-ignored and the server refuses to serve it.
- **Day looks best.** The guide tried a night version with floodlights and threw it away, because the bright, saturated day sold better. Night mode still works, so judge it yourself.
- The result is an AI interpretation. Fine details such as seat counts, lettering and signs can drift, so it's for atmosphere, not for accuracy.
- The integration was written from Higgsfield's public docs and tested against a local stand-in for their API. Their model names and request fields may change, so check [docs.higgsfield.ai](https://docs.higgsfield.ai/docs/models/qwen-image-3/edit.md) if a request is rejected. The models are listed at the top of `server.mjs` (`MODELS`).

## Project structure

```
index.html          page shell, styles, cart panel and order sheet markup
server.mjs          local server: serves the app and proxies Higgsfield (keeps the API key off the browser)
.env.example        template for the Higgsfield key (copy to .env)
src/
  main.js           renderer, scene, day/night, render loop, wiring
  config.js         dimensions, stands, prices, colours, VIP floors (the one place to tweak)
  layout.js         pure maths (no three.js): oval coordinates, stands → blocks → rows → seats,
                    ray picking and the guide cameras (camStand, camBlock, camSeat, ...)
  geometry.js       builds the bowl: stairs, aisles, entrances, fences
  seats.js          instanced seat mesh, colour layers, ЦСКА lettering
  stadium.js        pitch, facade, roof, skyboxes, video boards, signs
  park.js           Borisova Gradina: trees, roads, plaza
  lighting.js       sky, sun, floodlights
  materials.js      shared material helpers
  interaction.js    the state machine: stand → block → seat → VIP, cart and booking
  ticket.js         UI: tooltip, breadcrumb, ticket, cart panel, order sheet
  realistic.js      the ✨ photoreal button and before/after viewer
docs/screenshots/   images used in this README
```

`layout.js` imports nothing from three.js, so the seat layout and the picking maths can run in plain Node for tests.

## Configuration

Most things you would want to change are in [`src/config.js`](src/config.js):

- `CURRENCY`, `VIP_PRICE` and the per-block price table
- the stands, their gates, entrances and block counts
- which stands and blocks are sold out, and the share of randomly taken seats
- the seat colours and the highlight colour

The order limit (`MAX_SEATS`) is at the top of [`src/interaction.js`](src/interaction.js).

## Notes and limitations

- **No ticketing backend yet:** availability is generated when the page loads, and booking is client-side only. Nothing is persisted and there is no payment. `server.mjs` only serves the files and proxies Higgsfield.
- **Unofficial model:** the stadium is modelled from public photos and press renders. It is an approximation, not an official plan.
- **Performance:** the scene is heavy (roughly 18k instanced seats plus the park). A machine with a real GPU is recommended.

## Tech

JavaScript (ES modules) · [three.js](https://threejs.org/) r128 · plain HTML and CSS · no bundler · a dependency-free Node server for the optional [Higgsfield](https://higgsfield.ai) photoreal mode
