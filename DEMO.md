# RentLens — 2pm demo path

## Live URL

- Public: http://57.158.24.92/
- Health: http://57.158.24.92/health
- Private window check: open the public URL in a private/incognito window (no login)

## 45-second pitch

1. **Problem:** Rent search across Domain/REA is noisy; hard to spot value fast.
2. **Demo:** Open live URL → set max ~$850, 1–2 beds, West End / South Brisbane / Fortitude Valley.
3. **Show:** Ranked “Today’s best deals” → tap a card → real listing opens.
4. **Notes:** Seed cache keeps the demo reliable; Refresh tries Domain + REA (may 403/429).

## Filters that look good

| Control | Value |
|---------|--------|
| Max $/week | 850 |
| Min bedrooms | 1+ or 2+ |
| Suburbs | West End, South Brisbane, Fortitude Valley |
| Type | Apartment (or Any) |

## Redeploy to Azure

```bash
rsync -avz --exclude node_modules --exclude dist --exclude .git \
  -e "ssh -i ~/Downloads/ai-hackday-demo_key.pem" \
  /Users/ariuka/Documents/dev/ai-hackday-demo/ \
  azureuser@57.158.24.92:~/ai-hackday-demo/

ssh -i ~/Downloads/ai-hackday-demo_key.pem azureuser@57.158.24.92 \
  'cd ~/ai-hackday-demo && npm ci && npm run build && (pm2 reload ecosystem.config.cjs --update-env || pm2 start ecosystem.config.cjs) && pm2 save'
```

Then verify:

```bash
curl http://57.158.24.92/api/meta
curl http://57.158.24.92/health
```
