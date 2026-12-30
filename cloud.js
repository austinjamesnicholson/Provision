/* Provision cloud adapter — Supabase JS 2.119.2, vendored from Waypoint. */
(() => {
  'use strict';
  const URL = 'https://fkkwjpbpfkeqkjkuwigp.supabase.co';
  const KEY_PUBLIC = "sb_publishable_LLOwPAK9MTCfRFioZ_r-xQ_cQbGnUW1";
  const TABLE = 'provision_documents';
  const CACHE_PREFIX = 'provision-v1-account:';
  const clone = value => JSON.parse(JSON.stringify(value));
  const validId = value => typeof value === 'string' && /^[a-z0-9]+$/i.test(value);
  const validDoc = d => {
    try {
      return d.version === 1 && ['grocery','hardware'].includes(d.store) &&
        Array.isArray(d.categories) && d.categories.every(c => typeof c === 'string') &&
        Array.isArray(d.sections) && d.sections.every(s => validId(s.id) && typeof s.name === 'string' && ['grocery','hardware'].includes(s.store)) &&
        Array.isArray(d.items) && d.items.every(i => validId(i.id) && typeof i.name === 'string' && d.sections.some(s => s.id === i.section) && ['idle','needed','cart'].includes(i.status)) &&
        Array.isArray(d.history) && d.history.every(t => validId(t.id) && typeof t.date === 'string' && ['grocery','hardware'].includes(t.store) && Array.isArray(t.lines) && t.lines.every(l => validId(l.id) && typeof l.name === 'string'));
    } catch { return false; }
  };
  const client = window.supabase?.createClient(URL, KEY_PUBLIC, {auth:{storageKey:'provision-athomedb-auth',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  let user = null, state = null, active = false, busy = false, conflict = false, timer, epoch = 0;
  let status = client ? 'Checking sign-in…' : 'Cloud client unavailable. Device-only mode.';
  function guest() { try {const d=JSON.parse(localStorage.getItem(KEY));return validDoc(d)?d:clone(SEED);} catch{return clone(SEED);} }
  function setStatus(message){status=message;const el=$('cloud-status');if(el)el.textContent=message;const badge=$('cloud-indicator');if(badge)badge.textContent=message;}
  function repaint(){if (!$('modal').open) render(); setStatus(status);}
  function persist(){
    if (!user || !state) return false;
    try { localStorage.setItem(CACHE_PREFIX+user.id,JSON.stringify(state)); return true; }
    catch { toast('Device storage failed. Export a backup.'); return false; }
  }
  function loadCache(id) {
    try {const c=JSON.parse(localStorage.getItem(CACHE_PREFIX+id));return c && validDoc(c.data) && Number.isInteger(c.revision) && c.revision>=0 && typeof c.dirty==='boolean'?c:null;}catch{return null;}
  }
  window.provisionCloudSave = () => {
    if (!active || !state) {
      try {localStorage.setItem(KEY,JSON.stringify(db));return true;} catch {toast('Storage failed. Export a backup.');return false;}
    }
    state.data=clone(db);state.dirty=true; const ok=persist();
    if(!conflict) {setStatus('Changes saved on device · waiting to sync');schedule();}
    return ok;
  };
  function schedule(delay=450){clearTimeout(timer);timer=setTimeout(()=>sync(),delay);}
  function same(token,id){return epoch===token && user?.id===id;}
  async function remote(id){
    const {data,error}=await client.from(TABLE).select('revision,data,updated_at').eq('user_id',id).maybeSingle();
    if(error)throw error;if(data && (!validDoc(data.data)||!Number.isInteger(data.revision)))throw Error('Invalid cloud document');
    return data;
  }
  function install(row) {
    state={revision:row.revision,data:clone(row.data),dirty:false};db=clone(row.data);active=true;conflict=false;persist();repaint();
  }
  async function applySession(session){
    const next=session?.user??null;
    if(next?.id===user?.id && (active||busy))return;
    const token=++epoch;
    clearTimeout(timer);busy=false;conflict=false;
    if(active && state && user) persist();
    if($('modal').open)closeModal();
    user=next;state=null;active=false;
    db=guest();
    if(!next){setStatus(client?'Not signed in · device only':'Cloud client unavailable');repaint();return;}
    const id=next.id;state=loadCache(id);
    if(state){db=clone(state.data);active=true;setStatus(state.dirty?'Saved on device · waiting to sync':'Checking cloud…');repaint();schedule(0);return;}
    setStatus('Loading your cloud list…');repaint();busy=true;
    try{
      const row=await remote(id);if(!same(token,id))return;
      if(row){install(row);setStatus('Synced with AtHomeDB');}
      else{
        const existing=clone(db);
        state={revision:0,data:clone(existing),dirty:true};active=true;
        // Never upload previously restored private data silently into a different account.
        if(!confirm('This account has no Provision cloud list yet. Upload this device’s current list? Select Cancel to start with the demo list.')) state.data=clone(SEED);
        db=clone(state.data);persist();setStatus('Creating your cloud list…');repaint();schedule();
      }
    }catch(e){if(same(token,id)){setStatus('Could not load cloud list · device-only until connection returns');repaint();}}
    finally{if(same(token,id))busy=false;}
  }
  async function sync(){
    if(!client||!user||busy||conflict||$('modal').open)return;
    if(!navigator.onLine){setStatus(state?.dirty?'Offline · changes saved on device':'Offline · device copy');return;}
    if(!active){await applySession({user});return;}
    const token=epoch,id=user.id;busy=true;if(state.dirty)setStatus('Syncing changes…');
    try{
      const row=await remote(id);if(!same(token,id))return;
      if(!state.dirty){
        if(row && row.revision!==state.revision)install(row);
        if(!row){state.revision=0;state.dirty=true;persist();schedule();}
        else setStatus('Synced with AtHomeDB');
        return;
      }
      if((row?.revision??0)!==state.revision){
        conflict=true;setStatus('Sync conflict · open Settings to resolve');repaint();return;
      }
      const snapshot=clone(state.data), revision=state.revision+1;
      const payload={user_id:id,revision,data:snapshot,updated_at:new Date().toISOString()};
      let result;
      if(state.revision===0) result=await client.from(TABLE).insert(payload).select('revision').single();
      else result=await client.from(TABLE).update(payload).eq('user_id',id).eq('revision',state.revision).select('revision').maybeSingle();
      if(!same(token,id))return;
      if(result.error && result.error.code!=='23505')throw result.error;
      if(!result.data){conflict=true;setStatus('Sync conflict · open Settings to resolve');repaint();return;}
      state.revision=result.data.revision;
      // A user may edit the list while the network request is running.
      state.dirty=JSON.stringify(state.data)!==JSON.stringify(snapshot);persist();
      setStatus(state.dirty?'Changes saved on device · waiting to sync':'Synced with AtHomeDB');
      if(state.dirty)schedule();
    }catch(e){if(same(token,id))setStatus('Sync unavailable · changes retained on device');}
    finally{if(same(token,id))busy=false;}
  }
  window.provisionCloudPanel=()=> `<h3>Cloud sync</h3><div class="panel"><strong>AtHomeDB</strong><p id="cloud-status" class="muted" aria-live="polite">${esc(status)}</p>${user?`<small>Signed in as ${esc(user.email||'AtHomeDB account')}</small>${conflict?`<p>Another device changed this list. Export a backup before choosing which copy to keep.</p><button class="btn wide rowgap" onclick="provisionResolve(false)">Use cloud copy</button><button class="btn wide rowgap" onclick="provisionResolve(true)">Keep this device’s copy</button>`:`<button class="btn wide rowgap" onclick="provisionSyncNow()">Sync now</button>`}<button class="btn wide rowgap" onclick="provisionSignOut()">Sign out</button>`:`<p>Sign in with your existing AtHomeDB account to sync this list across devices.</p><form onsubmit="provisionSignIn(event)"><label for="cloud-email">Email</label><input class="search" id="cloud-email" type="email" autocomplete="username" required><label for="cloud-password">Password</label><input class="search" id="cloud-password" type="password" autocomplete="current-password" required><button class="btn primary wide rowgap" type="submit" ${client?'':'disabled'}>Sign in</button></form>`}</div>`;
  window.provisionSyncNow=()=>sync();
  window.provisionSignIn=async e=>{
    e.preventDefault();if(!client)return;
    const button=e.target.querySelector('button');button.disabled=true;
    const email=$('cloud-email').value.trim(), password=$('cloud-password').value;
    setStatus('Signing in…');
    try{
      const {data,error}=await client.auth.signInWithPassword({email,password});
      if(error)throw error;
      await applySession(data.session);
    }catch(e){setStatus('Sign-in failed · '+(e.message||'check your connection'));}
    finally{button.disabled=false;}
  };
  window.provisionSignOut=async()=>{
    if(!client)return;
    if(state?.dirty&&!confirm('Unsynced changes will remain on this device under this account. Sign out anyway?'))return;
    const {error}=await client.auth.signOut({scope:'local'});
    if(error){toast('Could not sign out. Try again.');return;}
    await applySession(null);
  };
  window.provisionResolve=async keep=>{
    if(!user||!state||busy||!conflict)return;
    if(!confirm(keep?'Replace the current cloud list with this device’s copy?':'Replace this device’s pending changes with the cloud copy?'))return;
    const token=epoch,id=user.id;busy=true;
    try{
      const row=await remote(id);if(!same(token,id))return;
      if(keep){state.revision=row?.revision??0;state.dirty=true;conflict=false;persist();repaint();schedule();}
      else if(row){install(row);setStatus('Synced with AtHomeDB');}
      else {setStatus('Cloud list not found · keep device copy to restore it');}
    }catch{setStatus('Could not resolve conflict · try again online');}
    finally{if(same(token,id))busy=false;}
  };
  if(client){
    client.auth.onAuthStateChange((_event,session)=>setTimeout(()=>applySession(session),0));
    client.auth.getSession().then(({data,error})=>{if(error)setStatus('Could not restore sign-in');else applySession(data.session);}).catch(()=>setStatus('Could not restore sign-in'));
    setInterval(()=>sync(),15000);
    window.addEventListener('online',()=>schedule(0));
    window.addEventListener('focus',()=>schedule(0));
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(0);});
  }
  repaint();
})();
