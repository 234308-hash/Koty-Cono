# KOTY CONO Scoop Quest

- Game and campaign landing page: /play/
- Owner dashboard: /play/admin.html
- API: /api/scoop-quest?action=status
- Preview branch: scoop-quest-staging

Install with npm install. Run npm run check, npm test and npm run build. Use Vercel for the local function entry point. The build copies the storefront and arcade public assets to public-site. The shared engine runs fixed 30 Hz ticks on both the client and server.

## Campaign storage

The Vercel project uses a private Blob store. Campaign state updates compare the current ETag and retry conflicts. Production and test data use separate keys. The owner dashboard requires the SCOOP_ADMIN_KEY available to project owners in Vercel environment settings. SCOOP_SESSION_SECRET signs game authorization and rate-limit keys. BLOB_READ_WRITE_TOKEN comes from the linked private store.

## Coupon checkout

The staging branch can enable SCOOP_REWARD_SANDBOX=1. A replay-verified tier can then issue a random, expiring, single-use code. The existing demo bag and checkout use the API to quote and redeem that code against server-side catalog prices. Production always blocks issuance and redemption. Paid revenue and orders require a live merchant checkout and a verified payment or commerce webhook, followed by merchant activation. An order in the demo creates no payment or delivery.

The dashboard reports anonymous opt-in funnel activity and verified replay scores. Pass utm_source, utm_medium, utm_campaign, utm_content or utm_term as short URL values. Source and campaign appear in analytics. The leaderboard uses generated aliases. Persistent storage is suitable for a limited campaign, with a compare-and-swap write and finite campaign state. Review plan usage and storage throughput before large-scale traffic.
