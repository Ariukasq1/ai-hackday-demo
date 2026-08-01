# AGENTS.md — RentLens

Rules for AI agents working on this repo. Follow these so we catch real bugs, not cosmetic diffs.

## Product

RentLens filters Brisbane rentals and ranks “today’s best deals” with a **0–100 deal score** (value vs median `$/bed`, freshness, amenities, availability). The UI shows **weekly rent only** (no `$/bed` in the card price line).

## Hard rules (fail the change if violated)

1. **Listing URLs must be detail pages**, never suburb search pages.
   - Good: `https://www.domain.com.au/u72-260-vulture-street-south-brisbane-qld-4101-17628198`
   - Bad: `https://www.domain.com.au/rent/south-brisbane-qld-4101/`
   - Use `isListingDetailUrl()` / `isSuburbSearchUrl()` in `src/listings/listingUrls.ts`.

2. **Seed prices must match the live listing page** we link to (or a verified Homely/REA page).
   - Bug we already hit: showing $550 while realestate/Homely showed $600 for `1/227 Vulture Street`.
   - If price disagrees across portals, prefer the price on the URL we open.

3. **Do not add fake stock photos** (Unsplash/Lorem) to seed data or UI.
   - No `imageUrl` pointing at placeholder CDNs in `data/listings.json`.
   - Cards stay text-first; real images only if a live refresh provides a real listing image.

4. **`maxRent` filter is inclusive upper bound** — listings with `rentWeekly > maxRent` must not appear.

5. **Refresh must soft-fail** — Domain/REA 403/429 must keep `data/listings.json` cache and return a clear message. Never wipe seed data on failed refresh.

6. **UI price line** = `$rentWeekly` + `per week` only. Do not show `$/bed` next to the price (ranking may still use it internally).

7. **Studio beds** — `bedrooms: 0` counts as 1 bed for `$/bed` ranking (`bedCount`).

## Before claiming “done”

Run:

```bash
npm test
npm run build
```

Both must be green. Then open the app the way a user would:

- Filter max ~$850, pick 2–3 suburbs, confirm cards load
- Open one listing URL — it must be the property detail, not a suburb results page
- Confirm no Unsplash/fake images on cards

Describe what you saw. Do not say done from code alone.

## Preferred commands

- `npm run dev` — local server
- `npm test` — unit + seed integrity suite
- `npm run build` — TypeScript compile
- Azure redeploy steps live in `DEMO.md`

## Out of scope unless asked

- Auth, maps, paid scrapers as the only data path
- “Perfect” Domain/REA scraping past bot walls
