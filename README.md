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
python3 -m http.server 8000      # or any static server: npx serve, etc.
```

Then open <http://localhost:8000>.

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

## Project structure

```
index.html          page shell, styles, cart panel and order sheet markup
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

- **No backend yet:** availability is generated when the page loads, and booking is client-side only. Nothing is persisted and there is no payment. This is a front end waiting for an API.
- **Unofficial model:** the stadium is modelled from public photos and press renders. It is an approximation, not an official plan.
- **Performance:** the scene is heavy (roughly 18k instanced seats plus the park). A machine with a real GPU is recommended.

## Tech

JavaScript (ES modules) · [three.js](https://threejs.org/) r128 · plain HTML and CSS · no bundler
