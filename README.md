# Provision

Provision is a grocery and household shopping tracker with a shared family list backed by AtHomeDB (Supabase).

## Set up your family

1. Open Provision at https://austinjamesnicholson.github.io/Provision/.
2. Create an account with a unique username and a password of at least eight characters, or sign in with an existing AtHomeDB email and password.
3. Ask the Provision administrator to approve your account. Your account ID appears on the approval screen.
4. Once approved, create a family by entering its name. You can choose to import the old grocery list stored on this device when creating the family.
5. Any approved family member can open Settings, generate an invitation code and share it with an approved account. The recipient chooses Join family and enters the code. Each code can be used once and expires after seven days. Generate a new code after the previous recipient joins because each new code replaces the previous unused family code.
6. Everyone can edit the same list, catalog and shopping history. Settings lists the members. The family administrator can remove members, and other members can leave.

Username-only accounts use an internal, non-deliverable login identifier.

## Passwords and recovery

- In Settings under Account security, select **Change password** to change your password while signed in.
- Select **Generate recovery code** and keep it privately. Each code can be used once. Generating a new one replaces the previous code.
- If you forget your password, select **Forgot password?** on the sign-in screen and enter your username or email, recovery code and new password.
- If a user loses their code, the Supabase project administrator can verify their identity and issue a replacement valid for 24 hours. Copy their user ID from the provision_accounts table, open the Supabase SQL Editor, replace the example ID below, and run the query. Share the resulting code privately with that user.

```sql
select provision_private.issue_password_recovery(
  'REPLACE_WITH_USER_ID'::uuid,
  now() + interval '24 hours'
);
```

Changing or resetting an existing AtHomeDB email account's password also changes its password in other apps using that account.

## Approve or deny accounts

Open the [provision_accounts table](https://supabase.com/dashboard/project/fkkwjpbpfkeqkjkuwigp/editor) in AtHomeDB's Table Editor. Open the **provision_accounts** table, locate the requested username or user ID, and change its status to:

- **approved** — can create or join a family and access its list.
- **pending** — waiting for approval (the default).
- **denied** — access blocked, including existing sessions.

The status is checked by database access policies. Only the Supabase project administrator can change it. An approved account can belong to one family at a time.

## Sync and backups

Provision checks for updates every 15 seconds and when returning to the app. Independent edits to shopping items and purchase records are merged automatically; conflicts affecting the same values require a choice in Settings. Export a JSON backup before choosing which version to keep. Provision requires a network connection to verify access. Pending changes are retained on the device under the signed-in account and family.

Settings also offers backup export, purchases CSV export and JSON restore. Restoring a backup replaces the shared list.

## Database and hosting

The database schema is in database/provision_families.sql. Supabase's registration Edge Function is in supabase/functions/provision-register/index.ts. The frontend uses a public publishable key only. The earlier personal Provision cloud table is retained for migration, but access through its old API is disabled. Existing AtHomeDB email sign-ins remain supported.

The GitHub Pages version is separate from the earlier ChatGPT Sites deployment.
