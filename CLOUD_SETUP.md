# Shared Provision on ChatGPT Sites

Live site: https://provision-household.vivaciouscockatoo.chatgpt.site

The private site currently allows the owner and Liz as a visitor.

## First use

1. Open the deployed Provision site and sign in with ChatGPT.
2. Open Settings. Choose **Share this device?s current list** to create your household.
3. If your personal data is still in the old GitHub Pages installation, export a JSON backup there, then restore it in the new site. Browser storage does not transfer between web addresses automatically.
4. Give the second person access to the private site through its Share controls using their ChatGPT email. They need visitor access, not permission to edit the application source.
5. In Provision Settings, choose **Invite the other person** and send them the code. They sign in to the site and choose **Join with invitation code**.

The code works once and expires after seven days. Creating a new code cancels the previous one. Each household has two places. Each ChatGPT identity can belong to one household. Only the household owner can create codes.

A returning account automatically opens its household, including on a new device. Device-only data stays saved separately. Signing out returns to the device-only list. Cached shared data remains on trusted devices for offline recovery.

## Offline and conflicting changes

The installed app caches its interface. Shared edits are saved locally first, then synced after a short delay. It also checks every 15 seconds while open and when returning to the foreground or reconnecting.

If both devices edit the same saved version, the second upload stops. The status banner directs you to Settings: export your edits, load the shared version, and reapply needed changes. This first version does not automatically combine conflicting edits. Keep one Provision tab open per browser.

The API never accepts account identity from the browser request body. Sites supplies the signed-in identity; the server checks membership on every operation. Invitations are stored as hashes. Writes require a matching Origin and use revision checks. Authentication and API responses are never stored in the service-worker cache.

Member removal, receipt scanning, and budget integration are not implemented yet. Perishable estimates are shown in the app; background push notifications are not implemented.

## Hosting and source

Site ID: `appgprj_6b16cec955b48191a58283e09b988f4f`.

The tracked hosting manifest is `sites/provision/.openai/hosting.json`. Sites provisions the `DB` binding and applies schema migrations in `drizzle/` on publication. No API key or external database account is required.

Sites hosting allowances and costs are shared with your other Sites. Check the current Sites usage page for your plan. Future AI receipt processing would require its own configuration and usage budget.

## Verification

Run `npm test` from `sites/provision` for server membership, invitations, capacity, stale writes, input validation, offline queue, in-flight edits, and sign-out isolation checks. The database tests execute the generated SQL against an in-memory SQLite database.

Local API checks verify signed-out and simulated signed-in behavior, household creation, invitation creation, and rejection of cross-site writes. The local test database is separate from production.

Actual two-person ChatGPT sign-in, phone installation, and offline behavior on real devices still need user verification. Browser visual inspection was unavailable in the implementation session.
