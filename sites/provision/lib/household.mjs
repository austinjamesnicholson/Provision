/** Authorize all records using Sites' server-verified user ID. */
export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function validateData(data) {
  const id = value => typeof value === 'string' && /^[a-z0-9]+$/i.test(value);
  const text = value => typeof value === 'string' && value.length <= 1000;
  const unique = rows => rows.every(row=>row && typeof row==='object') && new Set(rows.map(row => row.id)).size === rows.length;
  const number = value => value === '' || value === null ||
    ((typeof value === 'number' || typeof value === 'string') && Number.isFinite(Number(value)) && Number(value) >= 0);
  if (!data || data.version !== 1 || !['grocery', 'hardware'].includes(data.store) ||
      !Array.isArray(data.sections) || !Array.isArray(data.items) || !Array.isArray(data.categories) || !Array.isArray(data.history) ||
      !data.categories.every(text) || !unique(data.sections) || !unique(data.items) || !unique(data.history) ||
      !data.sections.every(s => id(s.id) && text(s.name) && text(s.emoji) && ['grocery','hardware'].includes(s.store)) ||
      !data.items.every(i => id(i.id) && text(i.name) && data.sections.some(s => s.id === i.section) &&
        ['idle','needed','cart'].includes(i.status) && text(i.category) && number(i.qty) && number(i.price) && number(i.life)) ||
      !data.history.every(t => id(t.id) && /^\d{4}-\d{2}-\d{2}$/.test(t.date) &&
        ['grocery','hardware'].includes(t.store) && Array.isArray(t.lines) && unique(t.lines) &&
        t.lines.every(l => id(l.id) && text(l.name) && text(l.category) && number(l.qty) && number(l.price) && number(l.life)))) {
    throw new ApiError(400, 'This list has invalid data. Restore a valid Provision backup.');
  }
  if (new TextEncoder().encode(JSON.stringify(data)).byteLength > 2_000_000)
    throw new ApiError(413, 'This household is too large to sync. Export a backup.');
  return JSON.stringify(data);
}

const view = row => row && ({ id:row.id, data:JSON.parse(row.data), revision:row.revision });
const membership = (db, userId) => db.prepare(
  'SELECT h.* FROM households h JOIN members m ON m.household_id=h.id WHERE m.user_id=?'
).bind(userId).first();

export async function readHousehold(db, userId) {
  return view(await membership(db, userId));
}

async function hashToken(token) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))),
    byte => byte.toString(16).padStart(2,'0')).join('');
}

export async function householdCommand(db, userId, command, now=Date.now()) {
  if (!userId) throw new ApiError(401, 'Sign in with ChatGPT first.');
  const existing = await membership(db, userId);
  if (command.action === 'create') {
    if (existing) throw new ApiError(409, 'You already have a shared household. Open it instead.');
    const data = validateData(command.data), id = crypto.randomUUID();
    await db.batch([
      db.prepare('INSERT INTO households(id,owner_id,data) VALUES(?,?,?)').bind(id,userId,data),
      db.prepare('INSERT INTO members(user_id,household_id) VALUES(?,?)').bind(userId,id),
    ]);
    return view(await membership(db,userId));
  }
  if (command.action === 'join') {
    if (existing) throw new ApiError(409, 'You already belong to a household.');
    if (typeof command.code !== 'string' || !/^[a-f0-9-]{36}$/i.test(command.code))
      throw new ApiError(400, 'Paste the complete invitation code.');
    const token = await hashToken(command.code);
    // D1 batches are transactional: invitation and membership commit together.
    await db.batch([
      db.prepare(`UPDATE invites SET consumed_by=? WHERE token_hash=? AND consumed_by IS NULL AND expires>?
        AND (SELECT count(*) FROM members WHERE household_id=invites.household_id)<2
        AND NOT EXISTS(SELECT 1 FROM members WHERE user_id=?)`).bind(userId,token,now,userId),
      db.prepare(`INSERT INTO members(user_id,household_id)
        SELECT ?,household_id FROM invites WHERE token_hash=? AND consumed_by=?
        AND NOT EXISTS(SELECT 1 FROM members WHERE user_id=?)`).bind(userId,token,userId,userId),
    ]);
    const joined = await membership(db,userId);
    if (!joined) throw new ApiError(409, 'Invitation is used, expired, or the household already has two people.');
    return view(joined);
  }
  if (!existing || existing.id !== command.household)
    throw new ApiError(403, 'You do not have access to this household.');
  if (command.action === 'save') {
    if (!Number.isSafeInteger(command.revision) || command.revision < 1)
      throw new ApiError(400, 'Invalid list revision.');
    const data = validateData(command.data);
    const row = await db.prepare(`UPDATE households SET data=?,revision=revision+1
      WHERE id=? AND revision=? AND EXISTS(SELECT 1 FROM members WHERE user_id=? AND household_id=households.id)
      RETURNING id,revision`).bind(data,existing.id,command.revision,userId).first();
    if (!row) throw new ApiError(409, 'Another device changed this list.');
    return row;
  }
  if (command.action === 'invite') {
    if (existing.owner_id !== userId) throw new ApiError(403, 'Only the household owner can invite someone.');
    const count = await db.prepare('SELECT count(*) AS count FROM members WHERE household_id=?').bind(existing.id).first();
    if (count.count >= 2) throw new ApiError(409, 'Both household places are already filled.');
    const code = crypto.randomUUID(), token = await hashToken(code), expires = now + 7*86400_000;
    await db.batch([
      db.prepare('DELETE FROM invites WHERE household_id=?').bind(existing.id),
      db.prepare('INSERT INTO invites(token_hash,household_id,expires) VALUES(?,?,?)').bind(token,existing.id,expires),
    ]);
    return {code,expires};
  }
  throw new ApiError(400, 'Unknown household action.');
}
