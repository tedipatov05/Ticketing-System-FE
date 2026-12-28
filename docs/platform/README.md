# Angular ticketing platform

This branch adds a Bulgarian ticketing experience around the current stadium. It is a working front-end demonstration for review by CSKA, with a clear boundary for a future backend. It does not connect to the club's systems, sell tickets or take payments.

## Public reference

Reviewed [CSKA's website](https://cska.bg) and its linked [official ticketing platform](https://tickets.cska.bg/bg/) on 28 December 2026. The ticketing site showed a white header, official crest, red navigation and actions, a season-card promotion and a match listing. No upcoming matches were listed at the time of review. This implementation follows that visual language, adds the existing stadium as the main interactive experience and uses an explicitly unnamed demo fixture. The club links open the official services.

Platform artwork comes from the project's own stadium renders. The official crest reuses the existing local asset. No remote fonts, analytics, payment SDKs or image services are loaded.

## Run and deploy

```sh
npm ci --prefix platform
npm start --prefix platform
# http://127.0.0.1:4200

npm run build --prefix platform
python3 -m http.server 4300 --directory platform/dist/platform/browser
# http://localhost:4300
```

Angular 22.3 uses Node ^22.22.3, ^24.15.0 or >=26. Build output contains everything needed for the platform and the standalone stadium. A prebuild/prestart script validates the stadium import-map revision and stages `index.html`, `src/` and `assets/` into ignored `platform/public/stadium/`. The geometry is not forked. After editing a stadium module, run `node tools/update-module-map.mjs`, then restart the Angular dev server or rebuild to refresh the staged copy. `platform/public/` is generated; never edit it directly.

For a deployment under `/club/`, use `npm run build --prefix platform -- --base-href /club/` and serve the output under that prefix. Routes use the URL hash, so no SPA rewrite rule is required. The viewer URL is resolved against `document.baseURI`. Serve all HTML with revalidation; hashed Angular assets can be immutable. Keep the platform and its iframe on the same origin. Do not apply an `X-Frame-Options: DENY` policy to the embedded stadium; `SAMEORIGIN` or CSP `frame-ancestors 'self'` supports the integration.

## Architecture

```mermaid
flowchart LR
    Events[Angular event page] --> Booking[Selection and order review]
    Booking <--> Bridge[Versioned same-origin messages]
    Bridge <--> Stadium[Existing Three.js stadium]
    Booking --> Gateway[TicketingGateway]
    Gateway --> Demo[Demo implementation]
    Gateway -. optional provider .-> HTTP[HTTP adapter]
    Demo --> History[Session-only demo history]
```

- `platform/src/main.ts`: application shell and lazy routes. Uses Angular's default zoneless change detection and signals.
- `platform/src/app/home.ts`: local artwork and event catalogue. Does not instantiate the viewer.
- `platform/src/app/stadium-viewer.ts`: iframe lifecycle, loading state, block navigation and message validation.
- `platform/src/app/booking.ts`: selection → review → confirmation, form validation and error recovery. The iframe stays mounted during review so returning preserves the model and camera. Completion/navigation removes it.
- `platform/src/app/ticketing.ts`: DTOs, injectable gateway, demo implementation, optional HTTP implementation, session history. Prices use integer minor units. Confirmation requires a fan card for every ticket.
- `platform/src/app/fan-cards.ts`: shared normalization and validation for per-ticket card/fan IDs, exact seat mapping and one-ticket-per-fan checks.
- `src/platform-bridge.js`: embed-only renderer integration. Standalone behavior is unchanged when `embed=platform` is absent.

The parent accepts messages only from its own iframe, on the same origin, with the matching random channel and protocol version. The child similarly verifies origin, parent window, version and channel. Payloads have runtime checks. Public snapshots contain plain data; the Angular UI does not access mutable model objects or scrape the stadium's DOM.

Protocol version 1 uses `source: cska-platform` for parent commands and `source: cska-stadium` for child events. Commands: `hello`, `block`, `together`, `inspect`, `remove`, `clear`, `unavailable`, `dispose`. Events: `ready`, `selection`, `checkout`. A seat is `seat:<model index>` and a hospitality chair is `vip:<chair index>`. These are **model IDs**, not an official club seat registry. An upgraded ticket retains `modelSeatId` alongside its VIP ID, matching the original demo's regular-seat-plus-upgrade behavior. Direct skybox selection can also produce a single VIP order without a regular seat.

The intro remains automatic and skippable. The original English viewer UI is preserved inside the Bulgarian shell; help text explains its controls. Full viewer localization is a separate follow-up.

## Fan cards: one fan, one ticket per match

Every regular ticket, upgraded ticket and direct VIP ticket requires **ID на карта** (card ID) and **ID на фен** (fan ID) during review. One buyer may purchase up to six tickets for six different fans. A repeated fan ID is rejected even if a different card ID is supplied; a repeated card ID is also rejected if paired with a different fan ID. Checks cover both the current order and completed orders for the same event. The same fan can attend a different event.

The form keeps assignments by seat ID when returning to the stadium. Removing/replacing a seat discards its assignment rather than transferring it to another ticket. Both the form and the confirmation service validate the rule; direct calls to the demo gateway cannot bypass it. Confirmation checks and writes occur in one synchronous turn, so two concurrent demo submissions for one fan cannot both succeed. Retries with the same idempotency key return the original order.

IDs stay strings, preserving leading zeroes. The demo normalizes Unicode compatibility forms, letter case and whitespace for comparisons and stored values. Empty, control-character and over-64-character values are rejected. These are generic demo input rules, not an assertion about the club’s official ID format. No registry lookup or card-ownership verification is performed.

Each stored order item now contains `fanCard: { cardId, fanId }`; these IDs appear in confirmation and history and persist in session storage. Buyer name/email still are not stored. All current-tab orders are retained: truncating history after 50 orders would allow an older fan to buy again. Legacy orders keep their seat availability and appear with `fanCard: null` and a legacy label. Their missing identities cannot be inferred, so fan checks apply only to orders with recorded cards. Clearing session storage or using another tab/device bypasses demo-only history, as with demo seat availability.

## Backend integration boundary

Angular is suitable for the routed front end, typed forms and injectable services. It does not require a particular backend language. NestJS, ASP.NET, Java/Spring or another HTTP backend can implement the contract. No server has been added in this change.

The default provider is `DemoTicketingGateway`. `HttpTicketingGateway` is an optional, unconnected adapter for a future **demo API**. It uses Angular HttpClient and the configurable `API_BASE` token (`/api` by default):

| Request | Payload / response |
| --- | --- |
| `GET /api/events` | Returns `ClubEvent[]` |
| `POST /api/quotes` | Receives `{ eventId, seatIds }`; returns a `Quote` with validated items, server prices, total, currency and expiry |
| `POST /api/demo-orders` | Receives `{ quoteId, buyer, ticketHolders: [{ seatId, cardId, fanId }] }` and `Idempotency-Key`; returns a `DemoOrder` whose items include `fanCard` |

Switch the `TICKETING` provider to `HttpTicketingGateway` only after implementing and testing these endpoints. Client totals are intentionally not sent to the quote endpoint. The production implementation must calculate prices and validate seat IDs on the server. The current HTTP adapter returns demo orders; it does not silently turn a demo confirmation into a live purchase.

Before selling real tickets, the next backend work is:

1. Import the club's authoritative seat inventory, stable seat identifiers, event schedule, currency, prices and access rules. Map those IDs to the model and reconcile VIP upgrade behavior.
2. Load event availability from the server before enabling selection. Replace generated sold-seat flags and session-only demo history; the existing `unavailable` message can only add unavailable flags. A live inventory feed also needs release/update handling.
3. Verify every card against the club registry: it must be active, owned by the supplied fan and eligible for that event. Resolve official fan identity server-side; client strings are not proof of identity. Enforce one active ticket per `(event_id, fan_id)` and `(event_id, card_id)` with database constraints/transactions across every sales channel. Reject missing/duplicate/mismatched assignments and return a conflict for an already-ticketed fan.
4. Create atomic, expiring seat holds, conflict responses and authoritative quotes. Browser storage and iframe messages cannot reserve real seats.
5. Add authenticated order history or guest access, a payment provider's hosted checkout and verified, idempotent payment webhooks. The server issues tickets only after confirmed payment.
6. Add transactional ticket delivery, cancellation/refund handling and the club-approved admission format. Validate accessible seating rules and official gate/block labels.

The demo's ten-minute quote validity is only a stale-review check. It is not an inventory hold. Confirming updates availability only in the current tab's demo history. Fan/card IDs are saved with demo tickets in this tab; buyer name/email are not persisted or sent. This is intentionally unsuitable for concurrent real buyers until server-side inventory and payment handling exist.

## Validation and screenshots

```sh
npm run build --prefix platform
npm run check --prefix platform
npm test --prefix platform
node tools/check-platform.mjs
node tools/check-reconstruction.mjs
node tools/check-interaction.mjs --output=/tmp/cska-platform-standalone-qa
```

The browser check serves the production build over real HTTP, exercises the real embedded renderer and captures the screenshots below. It checks lazy loading, the automatic intro, adjacent seats in Г3, seat POV, VIP upgrades, direct skybox orders, removal synchronization, review/back, required fields, stale quote recovery, duplicate-submit protection, confirmation, history refresh, returning availability, unknown events, mobile layout and browser/resource errors. It also rejects a forged selection message from the wrong window. Camera time is advanced deterministically in the test to avoid tying its runtime to GPU speed.

Validated on 28 December 2026: production build, strict TypeScript check, the full platform browser flow, reconstruction constraints, and standalone Г3/Г6/А2 selection and POV checks all passed. Desktop and mobile captures reported no missing resources or browser errors.

Six service tests exercise confirmation without the form: missing/invalid/extraneous/reordered assignments, normalized duplicates, previous regular/VIP orders, persistence beyond 50 orders, different-match eligibility, legacy history, concurrency and idempotency. The browser check additionally verifies required fan-card fields, duplicate card/fan errors, assignment preservation by seat, fan IDs in confirmation/history, same-match rejection after refresh (including VIP), and mobile fan-card layout.

The production build reports approximately **319 kB of initial JavaScript/CSS** (86 kB estimated compressed), with booking loaded as a separate chunk. Three.js and the stadium assets are fetched only on the booking route. These are bundle measurements, not a device-independent loading-time claim.

![Seat selection with synchronized Angular order summary](02-platform-seat-selection.jpg)

| Order review | Demo confirmation |
| --- | --- |
| ![Review](03-platform-review.jpg) | ![Confirmation](04-platform-confirmation.jpg) |

| Mobile landing | Mobile stadium |
| --- | --- |
| ![Mobile landing](05-platform-mobile.jpg) | ![Mobile stadium](06-platform-mobile-stadium.jpg) |

![Per-ticket fan cards on mobile](07-platform-mobile-fan-cards.jpg)
