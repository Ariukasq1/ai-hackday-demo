# RentLens (ai-hackday-demo)

Brisbane rental deal finder: filter by max rent, bedrooms, suburb, and property type, then rank **today’s best-value** listings.

Built with Express + TypeScript. Deployable on an Azure VM (EC2-style).

## Local

```bash
npm install
cp .env.example .env   # optional
npm test               # must be green
npm run build
npm run dev
```

Open http://localhost:3000

Agent rules / bug-catching checklist: [AGENTS.md](AGENTS.md)

### API

| Method | Path | Notes |
|--------|------|--------|
| GET | `/health` | Health check |
| GET | `/api/meta` | Suburbs + counts |
| GET | `/api/listings` | Filtered listings (`maxRent`, `minBeds`, `suburbs`, `propertyType`, `minParking`, `visitorParking`, `furnished`) |
| GET | `/api/deals/today` | Same filters + `page` / `pageSize` (default 5), ranked deals |
| POST | `/api/refresh` | Best-effort **Domain + realestate.com.au** refresh; keeps cache on failure |

### Data sources

- **Seed cache** in `data/listings.json` — reliable for demos offline
- **Refresh** tries Domain.com.au and realestate.com.au in parallel
- Both sites may return **403** (bot protection). On failure the UI keeps the cache and shows why
- Optional env: `DOMAIN_SEARCH_URL`, `REA_SEARCH_URL`

## Cloudflare Workers deploy

`/api/*` must be handled by a Worker (static Pages alone returns **404** for meta/deals).

```bash
npm install
npm run deploy:cf
```

This syncs `data/*.json` → `public/data/` and deploys [`src/worker.ts`](src/worker.ts) + [`public/`](public/) via Wrangler. Local CF preview: `npm run dev:cf`.

If API is still missing, the UI falls back to `/data/listings.json` + client ranking.

## Azure VM deploy

### Ports (NSG)

| Port | Why |
|------|-----|
| 22 | SSH |
| 80 | HTTP via nginx → app `:3000` |

Do not expose `3000` publicly.

### First-time setup

```bash
ssh -i <key.pem> azureuser@<VM_PUBLIC_IP>
git clone https://github.com/Ariukasq1/ai-hackday-demo.git ~/ai-hackday-demo
cd ~/ai-hackday-demo
bash deploy/setup-azure-vm.sh
```

### Redeploy

```bash
cd ~/ai-hackday-demo
bash deploy/deploy.sh
```

### Verify

```bash
curl http://<VM_PUBLIC_IP>/health
# open http://<VM_PUBLIC_IP>/ in a browser
```

## Layout

```
data/listings.json          # listing cache (seeded)
public/                     # RentLens UI
src/listings/               # store, rank, Domain + REA refresh
deploy/                     # Azure VM scripts + nginx
ecosystem.config.cjs        # PM2
```

## Demo tip

See [DEMO.md](DEMO.md) for the live URL, pitch script, and Azure redeploy commands.

Set max ~$850, min 1–2 bed, pick West End / South Brisbane / Fortitude Valley — top cards show the best deals. Tap a card to open the external listing.
