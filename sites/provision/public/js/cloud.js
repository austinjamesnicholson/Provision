/* The shared list is saved locally before upload; revisions prevent lost edits. */
window.ProvisionCloud = (() => {
  const HINT = 'provision-sites-user-v1';
  const cacheKey = id => 'provision-sites-household-v1:' + id;
  let user=null, state=null, busy=false, conflict=false, externalChange=false, generation=0, timer;
  let status='Connecting to your shared list…';
  const editing = () => Boolean(document.querySelector('dialog[open]'));
  const notify = message => {
    status=message;
    const banner=document.getElementById('sync-banner');
    if(banner) banner.textContent=message;
    if(page==='settings' && !editing()) render();
  };
  const persist = () => localStorage.setItem(cacheKey(user.id), JSON.stringify(state));
  async function request(command) {
    const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),12000);
    try {
      const response=await fetch('/api/household', {
        method:command?'POST':'GET', credentials:'same-origin', cache:'no-store',
        headers:command?{'Content-Type':'application/json'}:{},
        body:command?JSON.stringify(command):undefined, signal:controller.signal,
      });
      let result;
      try { result=await response.json(); } catch { throw Error('Sign in again or reconnect to sync.'); }
      if(!response.ok) { const error=Error(result.error||'Unable to sync.'); error.status=response.status; throw error; }
      return result;
    } finally { clearTimeout(timeout); }
  }
  function deviceList() {
    try { return JSON.parse(localStorage.getItem(KEY))||structuredClone(SEED); }
    catch { return structuredClone(SEED); }
  }
  function setUser(next) {
    if(user?.id===next?.id && Boolean(user)===Boolean(next)) return;
    user=next;state=null;conflict=false;externalChange=false;generation++;
    if(user) {
      localStorage.setItem(HINT,JSON.stringify(user));
      const saved=localStorage.getItem(cacheKey(user.id));
      if(saved)state=JSON.parse(saved);
    } else localStorage.removeItem(HINT);
    db=state?structuredClone(state.data):deviceList();
    if(editing())closeModal();
    render();
  }
  function adopt(row) {
    const next={id:row.id,data:row.data,revision:row.revision,dirty:false};
    localStorage.setItem(cacheKey(user.id),JSON.stringify(next));
    state=next;db=structuredClone(row.data);conflict=false;externalChange=false;generation++;render();
  }
  async function run(task) {
    if(busy)return;
    busy=true;
    try { await task(); }
    catch(error) { notify(error.message);toast(error.message); }
    finally { busy=false; }
  }
  async function sync() {
    if(busy||conflict)return;
    busy=true;
    try {
      // Recheck identity before every upload; never send one account's cached
      // household to a different signed-in account on a shared browser.
      const remote=await request();
      setUser(remote.user);
      if(!user) { notify('Device-only list. Sign in from Settings to share it.');return; }
      if(!state) {
        if(remote.household && !editing())adopt(remote.household);
        notify(state?'Shared list is up to date.':'Signed in. Create or join your household in Settings.');return;
      }
      if(!remote.household || remote.household.id!==state.id) {
        conflict=true;notify('Shared household access changed. Export a backup before signing out.');return;
      }
      if(state.dirty) {
        const stamp=generation;
        try {
          const result=await request({action:'save',household:state.id,data:structuredClone(state.data),revision:state.revision});
          state.revision=result.revision;
          if(generation===stamp)state.dirty=false;
          persist();
        } catch(error) {
          if(error.status===409) {
            conflict=true;
            notify('Another device changed this list. Open Settings to review the sync conflict.');return;
          }
          throw error;
        }
      } else if(remote.household.revision!==state.revision && !editing()) {
        adopt(remote.household);
      }
      notify(state.dirty?'Saved on this device; more changes are waiting to sync.':'Shared list is up to date.');
    } catch(error) {
      notify(state?'Offline or sync unavailable. Changes stay saved on this device.':'Connect to sign in or open your shared list.');
    } finally {busy=false;}
  }
  return {
    record(data) {
      if(!user||!state)return false;
      if(externalChange)throw Error('Another tab changed this list. Export your edits before reloading.');
      const next={...state,data:structuredClone(data),dirty:true};
      localStorage.setItem(cacheKey(user.id),JSON.stringify(next));state=next;generation++;
      if(!conflict)notify('Saved on this device; waiting to sync.');
      return true;
    },
    schedule() {clearTimeout(timer);timer=setTimeout(sync,700);},
    panel() {
      return `<h3>Shared household</h3><div class="panel"><p role="status">${esc(status)}</p>${!user?
        '<a class="btn primary wide cloud-link" href="/signin-with-chatgpt?return_to=%2Fapp.html" target="_top">Sign in with ChatGPT</a><p class="notice">Provision uses your ChatGPT identity to protect your household. Your grocery data is stored in this app’s database.</p>':
        `<p>Signed in as ${esc(user.email)}</p>${state?
          `<button class="btn wide" onclick="ProvisionCloud.sync()">Sync now</button><button class="btn wide rowgap" onclick="ProvisionCloud.invite()">Invite the other person</button>${conflict?
            '<p class="notice">Your edits are still on this device. Export a backup before loading the shared version. You can then reapply any changes you need.</p><button class="btn wide" onclick="exportData()">Export my edits</button><button class="btn wide rowgap" onclick="ProvisionCloud.loadShared()">Load shared version</button>':''}`:
          '<button class="btn primary wide" onclick="ProvisionCloud.create()">Share this device’s current list</button><button class="btn wide rowgap" onclick="ProvisionCloud.join()">Join with invitation code</button><button class="btn wide rowgap" onclick="ProvisionCloud.sync()">Check for my shared list</button>'}
          <button class="btn wide rowgap" onclick="ProvisionCloud.logout()">Sign out</button><p class="notice">Shared data stays cached on this trusted device for offline use.</p>`}</div>`;
    },
    sync,
    create() {return run(async()=>{
      if(!user||state)return;
      if(!confirm('Share this device’s list, store routes, and purchase history with a new household?'))return;
      const snapshot=structuredClone(db);
      const row=await request({action:'create',data:snapshot});
      const latest=structuredClone(db), changed=JSON.stringify(latest)!==JSON.stringify(snapshot);
      adopt(row);
      if(changed){db=latest;this.record(latest);this.schedule();}
      notify('Household created. Invite the other person from Settings.');
    });},
    join() {return run(async()=>{
      if(!user||state)return;
      const code=prompt('Paste the invitation code from the other person.');
      if(!code?.trim())return;
      if(!confirm('Open the shared household? Your device-only list stays saved separately.'))return;
      adopt(await request({action:'join',code:code.trim()}));notify('You joined the shared household.');
    });},
    invite() {return run(async()=>{
      const {code}=await request({action:'invite',household:state.id});
      show(`<h2>Invite the other person</h2><p>First, share the private site with their ChatGPT email using the site’s Share controls. Then send them this code to join your list in Settings.</p><p>This code works once and expires in seven days. Creating another code cancels the previous one.</p><label for="invite-code">Invitation code</label><input id="invite-code" class="sync-code" readonly value="${esc(code)}"><button class="btn wide rowgap" onclick="ProvisionCloud.copyInvite()">Copy code</button><button class="btn wide rowgap" onclick="closeModal()">Done</button>`);
    });},
    copyInvite() {const input=document.getElementById('invite-code');input.select();navigator.clipboard.writeText(input.value).then(()=>toast('Code copied')).catch(()=>toast('Select and copy the code.'));},
    loadShared() {return run(async()=>{
      if(!confirm('Replace this device’s shared-list edits with the saved shared version? Export your edits first if you need them.'))return;
      const result=await request();
      if(result.user?.id!==user?.id || !result.household || result.household.id!==state.id)throw Error('Sign in to the same household first.');
      adopt(result.household);notify('Loaded the shared version.');
    });},
    logout() {
      if(busy){toast('Please wait for sync to finish.');return;}
      if(state?.dirty&&!confirm('Unsynced edits will stay saved for this account on this device. Sign out?'))return;
      setUser(null);
      window.location.assign('/signout-with-chatgpt?return_to=%2Fapp.html');
    },
    async start() {
      try {
        const hint=JSON.parse(localStorage.getItem(HINT)||'null');
        if(hint)setUser(hint);
      } catch {notify('Could not reopen the saved household. Export a backup if needed.');}
      await sync();
      setInterval(()=>{if(!document.hidden)sync();},15000);
      window.addEventListener('online',sync);
      document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});
      window.addEventListener('storage',event=>{
        if(event.key===HINT){window.location.reload();return;}
        if(user && event.key===cacheKey(user.id) && event.newValue) {
          conflict=true;externalChange=true;
          notify('This household changed in another tab. Export any edits, then reload this tab before continuing.');
        }
      });
    }
  };
})();
