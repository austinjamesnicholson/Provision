# Provision
A static, local-first grocery tracker with optional authenticated sync to AtHomeDB.

## Install or update
Open the GitHub Pages URL in Safari and use Share → Add to Home Screen. For an existing installation, open it while online and reload to receive the new service worker.

## Connect to AtHomeDB
1. On the device containing your real grocery list, open Settings and export a JSON backup first.
2. Under Cloud sync, sign in with your existing AtHomeDB Supabase Auth email/password. Provision does not create accounts; add family accounts using the Supabase Authentication dashboard if needed.
3. If this account has no cloud document yet, confirm the prompt to upload the current device list. Cancel starts that account with the generic demo list instead. If the account already has a cloud list, that list loads; your previous guest/device list remains saved separately.
4. On other devices, use the same account to access the same list. Different authentication accounts have independent lists. No cross-account household sharing is implemented.
5. The app saves changes locally and syncs automatically when online. It checks for remote changes every 15 seconds while open and on return to the app; Settings also offers Sync now. Conflicting edits are never merged automatically: export a backup and explicitly select a copy. Signing out retains unsynced account data on that device for the next sign-in.

## Database
AtHomeDB (fkkwjpbpfkeqkjkuwigp), public.provision_documents. One JSON document per auth user; optimistic revision checks prevent silent overwrites across devices. RLS restricts select, insert, and update to the owning authenticated user; anonymous access is revoked. The SQL is preserved in database/provision_documents.sql and was applied to AtHomeDB. Other apps' tables and Auth configuration remain unchanged.

The frontend uses only a publishable key and a vendored Supabase JS 2.119.2 bundle (same pinned bundle as Waypoint). See vendor/LICENSE.

## Backups
Settings → Export JSON backup or Export purchases CSV. To restore, select Restore JSON backup, choose your private file and confirm. This replaces the active account/device data; when signed in, the restored document also syncs. Never upload private backups to GitHub.

