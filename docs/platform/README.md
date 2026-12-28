# Angular ticketing platform

This branch adds a Bulgarian ticketing experience around the current stadium. It is a working front-end demonstration for review by CSKA, with a clear boundary for a future backend. It does not connect to the club's systems, sell tickets or take payments.

## Public reference

Reviewed [CSKA's website](https://cska.bg) and its linked [official ticketing platform](https://tickets.cska.bg/bg/) on 28 December 2026. The ticketing site showed a white header, official crest, red navigation and actions, a season-card promotion and a match listing. No upcoming matches were listed at the time of review. This implementation follows that visual language, adds the existing stadium as the main interactive experience and uses an explicitly unnamed demo fixture. The club links open the official services.

The [official subscription campaign](https://tickets.cska.bg/bg/season-cards/) was also reviewed on 28 December 2026. It shows the 2026/27 cards featuring Димитър Пенев and Георги Велинов, an introduction and a static sector selector. This implementation follows that campaign layout and replaces the diagram-based choice with the existing live stadium. The sector purchase link redirects to club login; official seasonal tariffs could not be verified. No authenticated pages were accessed.

Stadium artwork comes from the project's own renders. The official crest reuses the existing local asset; the subscription page uses a local copy of the club's campaign artwork, credited in [platform/assets/README.md](../../platform/assets/README.md). Club artwork is not CC0. No remote fonts, analytics, payment SDKs or image services are loaded.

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

### Vercel

The root `vercel.json` explicitly builds the platform instead of publishing the original root `index.html`. In Vercel, keep **Root Directory** at the repository root (`.`) and select **Node.js 24.x**. The asset preparation step requires the shared stadium files outside `platform/`.

The versioned configuration sets these build options:

| Setting | Value |
| --- | --- |
| Framework | Other (`framework: null`) |
| Install command | `npm ci --prefix platform` |
| Build command | `npm run build --prefix platform` |
| Output directory | `platform/dist/platform/browser` |

Push the commit containing `vercel.json` to the branch Vercel deploys, then deploy that commit. A preview deployment uses the feature branch; the production domain follows the project's configured production branch. Redeploying an older commit will not include the fix.

After deployment, `/` opens the Angular platform, `/#/season-cards` opens subscriptions, and `/stadium/index.html` opens the standalone stadium. Hash routing needs no catch-all rewrite: missing model assets must remain 404s instead of returning the Angular HTML. HTML entry points use cache revalidation.

If the site still opens only the stadium, check the deployed commit, Root Directory and build log. The log should show asset preparation and `ng build`, with `platform/dist/platform/browser` published as output. This repository does not control the project's domain or production-branch settings.

## Architecture

```mermaid
flowchart LR
    Events[Angular event page] --> Booking[Selection and order review]
    Season[Subscription campaign] --> Booking
    Booking <--> Bridge[Versioned same-origin messages]
    Bridge <--> Stadium[Existing Three.js stadium]
    Booking --> Gateway[TicketingGateway]
    Gateway --> Demo[Demo implementation]
    Gateway -. optional provider .-> HTTP[HTTP adapter]
    Demo --> History[Session-only demo history]
```

- `platform/src/main.ts`: application shell and lazy routes. Uses Angular's default zoneless change detection and signals.
- `platform/src/app/home.ts`: local artwork and event catalogue. Does not instantiate the viewer.
- `platform/src/app/season-cards.ts` and its HTML template: subscription campaign at `/#/season-cards`. Instantiates the shared booking component only after the visitor starts seat selection.
- `platform/src/app/stadium-viewer.ts`: iframe lifecycle, loading state, block navigation and message validation.
- `platform/src/app/booking.ts`: selection → review → confirmation, form validation and error recovery. The iframe stays mounted during review so returning preserves the model and camera. Completion/navigation removes it.
- `platform/src/app/ticketing.ts`: DTOs, injectable gateway, demo implementation, optional HTTP implementation, session history. Prices use integer minor units. Confirmation requires a fan card for every ticket.
- `platform/src/app/fan-cards.ts`: shared normalization and validation for per-ticket card/fan IDs, exact seat mapping and one-ticket-per-fan checks.
- `src/platform-bridge.js`: embed-only renderer integration. Standalone behavior is unchanged when `embed=platform` is absent.

The parent accepts messages only from its own iframe, on the same origin, with the matching random channel and protocol version. The child similarly verifies origin, parent window, version and channel. Payloads have runtime checks. Public snapshots contain plain data; the Angular UI does not access mutable model objects or scrape the stadium's DOM.

Protocol version 1 uses `source: cska-platform` for parent commands and `source: cska-stadium` for child events. Commands: `hello`, `pricing`, `block`, `together`, `inspect`, `remove`, `clear`, `unavailable`, `dispose`. Events: `ready`, `selection`, `checkout`. A seat is `seat:<model index>` and a hospitality chair is `vip:<chair index>`. These are **model IDs**, not an official club seat registry. An upgraded ticket retains `modelSeatId` alongside its VIP ID, matching the original demo's regular-seat-plus-upgrade behavior. Direct skybox selection can also produce a single VIP order without a regular seat.

The optional `pricing` command takes `{ sectorMinor: { А, Б, В, Г }, vipMinor }` in integer BGN minor units. The child validates it and accepts it once, before selection. The parent waits for `ready.pricingConfigured` before enabling the seasonal viewer. This updates block/stand prices, hover labels, the regular and VIP tickets, upgrade differences and the model cart. Each new viewer starts with the original match defaults. Seasonal quotes independently calculate prices from the product catalogue rather than accepting viewer totals.

The intro remains automatic and skippable. The original English viewer UI is preserved inside the Bulgarian shell; help text explains its controls. Full viewer localization is a separate follow-up.

## Subscription campaign

The campaign uses product `season-2026-27`. Visitors can select up to six seats in one stand, inspect the view, choose or upgrade to a VIP chair, and assign a different fan card to each subscription. Review, confirmation and history identify the product as **Абонаментна карта · Сезон 2026/27**. Returning from review preserves the camera, selected seats and fan assignments. The heavy viewer is not loaded just to read the campaign.

Example season prices: Г 250 лв., Б 300 лв., В 350 лв., А 600 лв., VIP 2,500 лв. These are demo BGN values, not official tariffs or a claim about the club's current sale currency. The public official map uses G17–G22, B8–B11, V12–V16 and A1–A5 category labels; the current model has different block numbering. No exact seat-registry mapping is claimed.

Quotes and orders retain a product snapshot with `kind`, `season` and pricing. Legacy orders without a snapshot use the demo catalogue when possible. Within this demo, a subscription overlaps any demo match with the same `season`: completed seats and fan/card IDs are unavailable in both directions. Separate match products remain independent. This avoids issuing both a season card and a covered match ticket to the same fan. Actual competitions, included fixtures, exchanges, renewals, concessions, categories and prices must come from the club's backend; a matching season label alone is not a production entitlement model.

## Fan cards: one fan, one ticket per match

Every regular ticket, upgraded ticket, direct VIP ticket and subscription requires **ID на карта** (card ID) and **ID на фен** (fan ID) during review. One buyer may purchase up to six places for six different fans. A repeated fan ID is rejected even if a different card ID is supplied; a repeated card ID is also rejected if paired with a different fan ID. Checks cover the current order and completed orders for the same event or overlapping subscription. The same fan can attend different matches when there is no covering subscription.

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

Ten service tests exercise confirmation without the form: missing/invalid/extraneous/reordered assignments, normalized duplicates, previous regular/VIP orders, persistence beyond 50 orders, different-match eligibility, legacy history, concurrency and idempotency. Seasonal tests check catalogue prices despite forged viewer amounts, regular/VIP tariffs, product snapshots, bidirectional match/subscription conflicts and concurrent overlapping confirmations. The browser check additionally verifies campaign lazy loading, automatic intro, synchronized seasonal block/ticket/upgrade prices, fan-card fields, assignment preservation, season confirmation/history, returning match prices and availability, and mobile campaign/model/checkout layout.

The production build reports approximately **325 kB of initial JavaScript/CSS** (87 kB estimated compressed), with booking and campaign loaded as separate chunks. Three.js and stadium assets are fetched on the booking route or after starting the subscription picker. These are bundle measurements, not a device-independent loading-time claim.

![Seat selection with synchronized Angular order summary](02-platform-seat-selection.jpg)

| Order review | Demo confirmation |
| --- | --- |
| ![Review](03-platform-review.jpg) | ![Confirmation](04-platform-confirmation.jpg) |

| Mobile landing | Mobile stadium |
| --- | --- |
| ![Mobile landing](05-platform-mobile.jpg) | ![Mobile stadium](06-platform-mobile-stadium.jpg) |

![Per-ticket fan cards on mobile](07-platform-mobile-fan-cards.jpg)

![Subscription campaign](08-season-cards.jpg)

![Seasonal prices and VIP choice in the live stadium](09-season-selection.jpg)

| Subscription review | Subscription confirmation |
| --- | --- |
| ![Season review](10-season-review.jpg) | ![Season confirmation](11-season-confirmation.jpg) |

| Mobile campaign | Mobile subscription picker |
| --- | --- |
| ![Mobile campaign](12-season-mobile.jpg) | ![Mobile picker](13-season-mobile-stadium.jpg) |
