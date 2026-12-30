# Provision

A shared grocery-list PWA that follows your usual store route and tracks purchase history and estimated perishable shelf life.

Provision now uses **ChatGPT Sites**, ChatGPT sign-in, and a Sites-managed D1 database. It does not require Supabase.

The application lives in [`sites/provision`](sites/provision). Its interface is in `public/app.html`, `public/css/styles.css`, and `public/js/app.js`. Shared sync is in `public/js/cloud.js`; the API is in `app/api/household/route.ts` and database access is in `lib/household.mjs`.

See [CLOUD_SETUP.md](CLOUD_SETUP.md) for sharing, backups, and verification limits.

## Development

```powershell
cd sites/provision
npm ci
npm test
npm run build
```

See the starter's [runtime guide](sites/provision/README.md) for local ChatGPT test sign-in and local D1 migrations. `npm run dev` serves the app locally. This source uses the Sites build and publishing workflow, rather than direct GitHub Pages hosting.

Do not commit private grocery backups, runtime state, or credentials.
