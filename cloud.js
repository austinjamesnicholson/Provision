/* Provision family sync. A live approval and membership check precedes access. */
(() => {
  'use strict';
  const URL = 'https://fkkwjpbpfkeqkjkuwigp.supabase.co';
  const KEY_PUBLIC = 'sb_publishable_LLOwPAK9MTCfRFioZ_r-xQ_cQbGnUW1';
  const client = window.supabase?.createClient(URL, KEY_PUBLIC, {auth:{storageKey:'provision-athomedb-auth',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  const TABLE = 'provision_family_documents';
  const clone = value => JSON.parse(JSON.stringify(value));
  const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  let user = null, account = null, family = null, members = [], state = null;
  let ready = false, busy = false, conflict = false, register = false, recovery = false, invite = '', epoch = 0, timer;
  let status = 'Checking sign-in…';

  const cacheKey = () => 'provision-family:' + user.id + ':' + family.id;
  function persist() {
    if (!user || !family || !state) return false;
    try { localStorage.setItem(cacheKey(), JSON.stringify(state)); return true; }
    catch { toast('Device storage failed. Export a backup.'); return false; }
  }
  function loadCache() {
    try {
      const value = JSON.parse(localStorage.getItem(cacheKey()));
      return value?.data?.version === 1 && Number.isInteger(value.revision) ? value : null;
    } catch { return null; }
  }
  function setStatus(message) {
    status = message;
    for (const id of ['cloud-status','cloud-indicator']) {
      const element = $(id);
      if (element) element.textContent = message;
    }
  }
  function hasOpenEditor() {
    return $('modal').open || window.provisionHasListQuantityDraft?.();
  }
  function repaint(force=false) {
    if (!ready && $('modal').open) closeModal();
    if (!ready || force || !hasOpenEditor()) render();
    setStatus(status);
  }
  function lock(message) {
    persist();
    const changed = ready || family || status !== message;
    ready = false; state = null; family = null; members = []; conflict = false; invite = '';
    db = clone(SEED);
    setStatus(message);
    if (changed) repaint();
  }
  const schedule = (delay=450) => { clearTimeout(timer); timer=setTimeout(refresh,delay); };
  async function rpc(name,args) {
    const {data,error} = await client.rpc('provision_'+name,args);
    if (error) throw error;
    return data;
  }
  async function query(request) {
    const {data,error} = await request;
    if (error) throw error;
    return data;
  }
  async function getDocument(id) {
    return query(client.from(TABLE).select('revision,data').eq('family_id',id).maybeSingle());
  }
  // Merge independent edits while preserving conflicts for explicit resolution.
  function mergeDocuments(base, local, remote) {
    function mergeValue(before, mine, theirs) {
      if (equal(mine, theirs) || equal(before, theirs)) return mine;
      if (equal(before, mine)) return theirs;
      if (before && mine && theirs && [before,mine,theirs].every(v=>typeof v==='object' && !Array.isArray(v))) {
        const result = {};
        for (const key of new Set([...Object.keys(before),...Object.keys(mine),...Object.keys(theirs)])) {
          const merged = mergeValue(before[key],mine[key],theirs[key]);
          if (merged !== undefined) result[key] = merged;
        }
        return result;
      }
      throw Error('Conflicting changes');
    }
    function mergeItem(before,mine,theirs){
      if(!before||!mine||!theirs)return mergeValue(before,mine,theirs);
      const {listAddition:baseActivity,...baseItem}=before;
      const {listAddition:localActivity,...localItem}=mine;
      const {listAddition:remoteActivity,...remoteItem}=theirs;
      const result={...mergeValue(baseItem,localItem,remoteItem)};
      if(result.status==='idle')return result;
      let activity;
      if(equal(baseActivity,localActivity))activity=remoteActivity;
      else if(equal(baseActivity,remoteActivity))activity=localActivity;
      else {
        const localTime=localActivity?.updatedAt||localActivity?.date||'';
        const remoteTime=remoteActivity?.updatedAt||remoteActivity?.date||'';
        activity=localTime>remoteTime?localActivity:remoteActivity;
      }
      if(activity)result.listAddition=activity;
      return result;
    }
    function mergeRows(before, mine, theirs, mergeRow=mergeValue) {
      const map = rows => new Map(rows.map(row=>[row.id,row]));
      const [b,m,t] = [before,mine,theirs].map(map);
      const ids = new Set([...t.keys(),...m.keys(),...b.keys()]);
      const rows = [...ids].map(id=>mergeRow(b.get(id),m.get(id),t.get(id))).filter(Boolean);
      // Preserve route ordering changes through the normal conflict path.
      if (equal(before,mine)) return theirs;
      if (equal(before,theirs)) return mine;
      return rows;
    }
    try {
      const result = {};
      for (const key of Object.keys(base)) {
        if (key==='items') result[key]=mergeRows(base[key],local[key],remote[key],mergeItem);
        else if (key==='history') result[key]=mergeRows(base[key],local[key],remote[key]);
        else result[key]=mergeValue(base[key],local[key],remote[key]);
      }
      if(!result.items.every(item=>result.sections.some(section=>section.id===item.section)))return null;
      // A concurrent category rename must not leave new or edited rows pointing to a removed category.
      const removedCategories=base.categories.filter(category=>!result.categories.includes(category));
      if(result.items.some(item=>removedCategories.includes(item.category)) ||
         result.history.some(trip=>trip.lines.some(line=>removedCategories.includes(line.category))))return null;
      return result;
    } catch { return null; }
  }
  function install(row) {
    state = {revision:row.revision,data:clone(row.data),base:clone(row.data),dirty:false};
    db = clone(row.data); conflict = false; persist();
  }
  window.provisionCurrentMember = () => ready && user && account
    ? {userId:user.id,username:account.username}
    : null;
  window.provisionCloudSave = () => {
    if (!ready || !state) return false;
    state.data = clone(db); state.dirty = true;
    const ok = persist();
    setStatus(conflict ? 'Sync conflict · open Settings' : 'Changes saved on device · syncing');
    schedule(); return ok;
  };

  async function applySession(session) {
    const next = session?.user || null;
    if (user?.id === next?.id && (busy || ready || account)) return;
    epoch++; clearTimeout(timer); busy = false;
    lock(next ? 'Checking account approval…' : 'Sign in to Provision');
    user = next; account = null; register = false; recovery = false;
    repaint();
    if (user) await refresh();
  }
  async function refresh() {
    if (!client || !user || busy) return;
    const token = epoch;
    busy = true;
    try {
      await rpc('request_access');
      const current = await query(client.from('provision_accounts').select('user_id,username,status').eq('user_id',user.id).single());
      if (token !== epoch) return;
      account = current;
      if (account.status !== 'approved') {
        lock(account.status === 'denied' ? 'Account access denied' : 'Awaiting account approval');
        return;
      }
      const nextFamily = await query(client.from('provision_families').select('id,name,owner_id').maybeSingle());
      if (token !== epoch) return;
      if (!nextFamily) { lock('Create or join a family'); return; }
      const row = await getDocument(nextFamily.id);
      const nextMembers = await rpc('members_list');
      if (token !== epoch) return;
      if (!row) { lock('Family access unavailable'); return; }
      const changed = family?.id !== nextFamily.id;
      const membersChanged = !equal(members,nextMembers);
      family = nextFamily; members = nextMembers;
      if (changed || !state) {
        state = loadCache();
        if (state?.dirty) db = clone(state.data);
        else install(row);
      }
      ready = true;
      if (state.dirty && row.revision !== state.revision && !conflict && !hasOpenEditor()) {
        const merged = state.base && mergeDocuments(state.base,state.data,row.data);
        if (merged) {
          state.revision = row.revision; state.base = clone(row.data);
          state.data = merged; db = clone(merged); persist(); repaint();
        } else conflict = true;
      }
      if (conflict) {
        setStatus('Sync conflict · open Settings to resolve');
      } else if (state.dirty && !hasOpenEditor()) {
        const snapshot = clone(state.data);
        const saved = await query(client.from(TABLE).update({
          data:snapshot, revision:state.revision+1, updated_at:new Date().toISOString()
        }).eq('family_id',family.id).eq('revision',state.revision).select('revision').maybeSingle());
        if (token !== epoch) return;
        if (!saved) {
          setStatus('Another edit arrived · retrying sync'); schedule();
        } else {
          state.revision = saved.revision; state.base = snapshot;
          state.dirty = !equal(state.data,snapshot);
          persist();
          setStatus(state.dirty ? 'Changes saved on device · syncing' : 'Family list synced');
          if (state.dirty) schedule();
        }
      } else if (!state.dirty && row.revision !== state.revision && !hasOpenEditor()) {
        install(row); setStatus('Family list synced'); repaint(); return;
      } else if (!state.dirty) setStatus('Family list synced');
      if (changed || membersChanged || conflict) repaint(changed);
    } catch (error) {
      if (token === epoch) lock('Unable to verify access. Reconnect and try again.');
    } finally {
      if (token === epoch) busy = false;
    }
  }

  function signInForm() {
    if (recovery) return `<h2>Reset password</h2>
      <p class="muted">Use your saved recovery code. If you lost it, ask the Provision administrator for a replacement.</p>
      <form onsubmit="provisionResetPassword(event)">
        <label for="reset-login">Username or email</label><input class="search" id="reset-login" autocomplete="username" autocapitalize="none" required>
        <label for="reset-code">Recovery code</label><input class="search" id="reset-code" autocomplete="off" autocapitalize="none" required>
        <label for="reset-password">New password</label><input class="search" id="reset-password" type="password" autocomplete="new-password" minlength="8" maxlength="72" required>
        <label for="reset-confirm">Confirm password</label><input class="search" id="reset-confirm" type="password" autocomplete="new-password" minlength="8" maxlength="72" required>
        <button class="btn primary wide rowgap">Reset password</button>
      </form><button class="btn wide rowgap" onclick="provisionToggleRecovery()">Back to sign in</button>`;
    return `<h2>${register?'Create an account':'Welcome to Provision'}</h2>
      <p class="muted">${register?'Choose a username and password. Your account will need approval before you can join a family.':'Sign in with your username or existing AtHomeDB email.'}</p>
      <form onsubmit="provisionSignIn(event)">
        <label for="cloud-login">${register?'Username':'Username or email'}</label>
        <input class="search" id="cloud-login" autocomplete="username" autocapitalize="none" required ${register?'pattern="[A-Za-z0-9_]{3,24}"':''}>
        <label for="cloud-password">Password</label>
        <input class="search" id="cloud-password" type="password" autocomplete="${register?'new-password':'current-password'}" required ${register?'minlength="8" maxlength="72"':''}>
        <button class="btn primary wide rowgap" type="submit" ${client?'':'disabled'}>${register?'Create account':'Sign in'}</button>
      </form>
      <button class="btn wide rowgap" onclick="provisionToggleRegister()">${register?'Back to sign in':'Create an account'}</button>
      ${register?'':'<button class="btn wide rowgap" onclick="provisionToggleRecovery()">Forgot password?</button>'}`;
  }
  window.provisionGate = () => {
    if (ready) return '';
    let content;
    if (!user) content = signInForm();
    else if (account?.status === 'approved') content = `<h2>Welcome, ${esc(account.username)}</h2><p>Create a family or enter a code from your family administrator.</p>
      <form onsubmit="provisionCreateFamily(event)"><label for="family-name">Family name</label><input class="search" id="family-name" maxlength="80" required><button class="btn primary wide rowgap">Create family</button></form>
      <form class="rowgap" onsubmit="provisionJoinFamily(event)"><label for="family-code">Invitation code</label><input class="search" id="family-code" autocomplete="off" required><button class="btn wide rowgap">Join family</button></form>`;
    else content = `<h2>${account?.status==='denied'?'Access denied':'Account approval'}</h2><p>${account?.status==='denied'?'Contact the Provision administrator.':'Your account must be approved by the Provision administrator.'}</p>${account?`<p>Username: <strong>${esc(account.username)}</strong></p><p style="overflow-wrap:anywhere">Account ID: ${esc(account.user_id)}</p>`:''}`;
    return `<div class="panel">${content}<p id="cloud-status" class="muted" aria-live="polite">${esc(status)}</p>${user?`<button class="btn wide rowgap" onclick="provisionSyncNow()">Check access</button>${account&&account.status!=='denied'?accountButtons():''}<button class="btn wide rowgap" onclick="provisionSignOut()">Sign out</button>`:''}</div>`;
  };
  window.provisionCloudPanel = () => {
    if (!ready) return '';
    const owner = family.owner_id === user.id;
    return `<h3>Family</h3><div class="panel"><strong>${esc(family.name)}</strong><p class="muted">Signed in as ${esc(account.username)}</p>
    ${members.map(member=>`<div class="flex between rowgap"><span>${esc(member.username)}${member.user_id===family.owner_id?' · Admin':''}${member.status!=='approved'?' · '+esc(member.status):''}</span>${owner && member.user_id!==user.id?`<button class="btn" onclick="provisionRemoveMember('${member.user_id}')">Remove</button>`:''}</div>`).join('')}
    ${owner?`<button id="family-invite-button" class="btn primary wide rowgap" onclick="provisionInvite()">Generate invitation code</button>
    <small>Each new code replaces the previous unused family code.</small>
    ${invite?`<label for="family-invitation-code">Invitation code (single-use, expires in 7 days)</label><input id="family-invitation-code" class="search" readonly value="${esc(invite)}" onclick="this.select()"><button class="btn wide rowgap" onclick="provisionCopyInvitation()">Copy invitation code</button>`:''}
    `:`<button class="btn wide rowgap" onclick="provisionRemoveMember('${user.id}')">Leave family</button>`}
    <p id="cloud-status" class="muted" aria-live="polite">${esc(status)}</p>
    ${conflict?`<p>Another family member changed the list. Export a backup before choosing which version to use.</p><button class="btn wide rowgap" onclick="provisionResolve(false)">Use family copy</button><button class="btn wide rowgap" onclick="provisionResolve(true)">Keep this device’s copy</button>`:'<button class="btn wide rowgap" onclick="provisionSyncNow()">Sync now</button>'}
    <button class="btn wide rowgap" onclick="provisionSignOut()">Sign out</button></div>
    <h3>Account security</h3><div class="panel">${accountButtons()}</div>`;
  };
  function accountButtons() {
    return '<button class="btn wide rowgap" onclick="provisionChangePassword()">Change password</button><button class="btn wide rowgap" onclick="provisionRecoveryCode()">Generate recovery code</button>';
  }
  window.provisionToggleRegister = () => { register = !register; recovery = false; repaint(); };
  window.provisionToggleRecovery = () => { recovery = !recovery; register = false; setStatus('Sign in to Provision'); repaint(); };
  window.provisionResetPassword = async event => {
    event.preventDefault();
    const button = event.target.querySelector('button');
    const password = $('reset-password').value;
    if (password !== $('reset-confirm').value) { setStatus('Passwords do not match.'); return; }
    if (!uuid.test($('reset-code').value.trim())) { setStatus('Enter a valid recovery code.'); return; }
    button.disabled = true;
    setStatus('Resetting password…');
    try {
      const response = await fetch(URL+'/functions/v1/provision-reset-password', {
        method:'POST', headers:{'Content-Type':'application/json',apikey:KEY_PUBLIC},
        body:JSON.stringify({login:$('reset-login').value,code:$('reset-code').value,password})
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'Password reset failed');
      recovery = false; setStatus('Password reset. Sign in with your new password.'); repaint();
    } catch (error) { setStatus(error.message || 'Password reset failed'); }
    finally { button.disabled = false; }
  };
  window.provisionRecoveryCode = async () => {
    if (!user || !account || account.status==='denied') return;
    if (!confirm('Generate a new one-time recovery code? This replaces any previous code.')) return;
    const id = user.id;
    try {
      const code = await rpc('create_password_recovery');
      if (user?.id!==id) return;
      show(`<h2>Recovery code</h2><p>Save this private code somewhere safe. It can reset your password once. It will only be shown here.</p>
        <input id="recovery-code" readonly aria-label="Recovery code" value="${esc(code)}" onclick="this.select()">
        <button class="btn primary wide rowgap" onclick="provisionCopyRecoveryCode()">Copy code</button><button class="btn wide rowgap" onclick="closeModal()">Done</button>`);
      $('modal').addEventListener('close',()=>{const field=$('recovery-code');if(field)field.value='';},{once:true});
    } catch(error) { toast(error.message || 'Could not generate recovery code'); }
  };
  window.provisionCopyRecoveryCode = async () => {
    const field=$('recovery-code');
    try { await navigator.clipboard.writeText(field.value); toast('Recovery code copied'); }
    catch { field.select(); toast('Select and copy the code'); }
  };
  window.provisionChangePassword = () => {
    if (!user) return;
    show(`<h2>Change password</h2><form onsubmit="provisionSubmitPassword(event)">
      <label for="current-password">Current password</label><input id="current-password" type="password" autocomplete="current-password" required>
      <label for="new-password">New password</label><input id="new-password" type="password" autocomplete="new-password" minlength="8" maxlength="72" required>
      <label for="confirm-password">Confirm password</label><input id="confirm-password" type="password" autocomplete="new-password" minlength="8" maxlength="72" required>
      <p id="password-message" class="muted" aria-live="polite"></p><div class="flex"><button type="button" class="btn grow" onclick="closeModal()">Cancel</button><button class="btn primary grow" type="submit">Save password</button></div></form>`);
  };
  window.provisionSubmitPassword = async event => {
    event.preventDefault();
    const button=event.target.querySelector('[type=submit]'), message=$('password-message');
    const password=$('new-password').value;
    if(password!==$('confirm-password').value){message.textContent='Passwords do not match.';return;}
    if(!user?.email)return;
    button.disabled=true; message.textContent='Changing password…';
    const id=user.id;
    try {
      const check=await client.auth.signInWithPassword({email:user.email,password:$('current-password').value});
      if(check.error||check.data.user?.id!==id)throw Error('Current password is incorrect.');
      const {error}=await client.auth.updateUser({password});
      if(error)throw error;
      closeModal();toast('Password changed');
    } catch(error){message.textContent=error.message||'Could not change password';}
    finally{button.disabled=false;}
  };
  window.provisionSyncNow = refresh;
  window.provisionSignIn = async event => {
    event.preventDefault();
    const button = event.target.querySelector('button'); button.disabled = true;
    const login = $('cloud-login').value.trim().toLowerCase();
    const password = $('cloud-password').value;
    try {
      if (register) {
        setStatus('Creating account…');
        const response = await fetch(URL+'/functions/v1/provision-register', {
          method:'POST', headers:{'Content-Type':'application/json',apikey:KEY_PUBLIC},
          body:JSON.stringify({username:login,password})
        });
        const result = await response.json();
        if (!response.ok) throw Error(result.error || 'Registration failed');
      }
      setStatus('Signing in…');
      const {data,error} = await client.auth.signInWithPassword({email:login.includes('@')?login:login+'@provision.invalid',password});
      if (error) throw error;
      await applySession(data.session);
    } catch (error) { setStatus(error.message || 'Sign-in failed'); }
    finally { button.disabled = false; }
  };
  async function mutate(event, action) {
    event?.preventDefault();
    if (busy || !user || account?.status !== 'approved') return;
    busy = true;
    const token = epoch;
    try { await action(); }
    catch (error) { setStatus(error.message || 'Request failed'); toast(status); return; }
    finally { if (token === epoch) busy = false; }
    if (token === epoch) await refresh();
  }
  window.provisionCreateFamily = event => mutate(event, async () => {
    let initial = {...clone(SEED),items:[],history:[]};
    let guest;
    try { guest = JSON.parse(localStorage.getItem(KEY)); } catch {}
    if (guest?.version===1 && confirm('Import this device’s previous grocery list into your new family?')) initial = guest;
    await rpc('create_family',{family_name:$('family-name').value,initial_data:initial});
  });
  window.provisionJoinFamily = event => mutate(event, async () => {
    const code = $('family-code').value.trim();
    if (!uuid.test(code)) throw Error('Enter a valid invitation code.');
    await rpc('join_family',{invitation:code});
  });
  window.provisionInvite = async () => {
    if (!ready || !family) return;
    if (busy) { toast('Sync in progress. Try again in a moment.'); return; }
    const button=$('family-invite-button'), token=epoch, familyId=family.id;
    if(button)button.disabled=true;
    try {
      await mutate(null, async () => {
        const code=await rpc('invite');
        if(token!==epoch || family?.id!==familyId)return;
        invite=code;
        repaint();
      });
    } finally {
      if(button)button.disabled=false;
    }
  };
  window.provisionCopyInvitation = async () => {
    const field=$('family-invitation-code');
    if(!field)return;
    try { await navigator.clipboard.writeText(field.value); toast('Invitation code copied'); }
    catch { field.select(); toast('Select and copy the invitation code'); }
  };
  window.provisionRemoveMember = id => {
    if (!confirm(id===user.id?'Leave this family?':'Remove this member from your family?')) return;
    mutate(null, async () => { await rpc('remove_member',{member_id:id}); if(id===user.id) lock('Create or join a family'); });
  };
  window.provisionResolve = keep => mutate(null, async () => {
    if (!ready || !conflict || !confirm(keep?'Replace the shared family list with this device’s copy?':'Discard pending changes and use the family copy?')) return;
    const row = await getDocument(family.id);
    if (!row) throw Error('Family access unavailable');
    if (keep) { state.revision=row.revision; state.base=clone(row.data); conflict=false; persist(); }
    else install(row);
    repaint();
  });
  window.provisionSignOut = async () => {
    if (state?.dirty && !confirm('Pending changes will remain on this device. Sign out?')) return;
    const {error} = await client.auth.signOut({scope:'local'});
    if (error) { toast('Could not sign out. Try again.'); return; }
    await applySession(null);
  };

  if (client) {
    client.auth.onAuthStateChange((event,session) => {
      if (event==='SIGNED_OUT' || event==='SIGNED_IN' || event==='INITIAL_SESSION') setTimeout(()=>applySession(session),0);
    });
    client.auth.getSession().then(({data,error})=>error?setStatus('Could not restore sign-in'):applySession(data.session));
    setInterval(refresh,15000);
    for (const event of ['online','focus']) window.addEventListener(event,()=>schedule(0));
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(0);});
  } else setStatus('Cloud client unavailable');
  repaint();
})();
