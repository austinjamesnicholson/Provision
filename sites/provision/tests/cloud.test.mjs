import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
function setup(){
 const storage=new Map();let post=async()=>({revision:2}),offline=false;
 const user={id:'alice',email:'alice@example.com'};
 const row={id:'house',revision:1,data:{items:[]},dirty:true};
 storage.set('provision-sites-user-v1',JSON.stringify(user));storage.set('provision-sites-household-v1:alice',JSON.stringify(row));
 const context=vm.createContext({window:{addEventListener(){},location:{assign(){}}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
 document:{querySelector:()=>null,getElementById:()=>null,addEventListener(){}},AbortController,clearTimeout(){},setTimeout:()=>0,setInterval(){},
 structuredClone,page:'list',db:{items:[]},KEY:'local',SEED:{items:[]},render(){},esc:String,toast(){},confirm:()=>true,
 fetch:async(_url,options)=>{if(offline)throw Error('Offline');const result=options.method==='POST'?await post():{user,household:row};return {ok:!result.error,status:result.error?409:200,json:async()=>result};}});
 vm.runInContext(readFileSync('public/js/cloud.js','utf8'),context);
 return {storage,context,api:context.window.ProvisionCloud,setPost:fn=>post=fn,setOffline:()=>offline=true};
}
test('a conflicting upload keeps offline edits and stops further uploads',async()=>{
 const t=setup();let calls=0;t.setPost(async()=>{calls++;return {error:'Another device changed this list.'}});await t.api.start();await t.api.sync();
 assert.equal(calls,1);assert.equal(JSON.parse(t.storage.get('provision-sites-household-v1:alice')).dirty,true);assert.match(t.api.panel(),/Export my edits/);
});
test('edits during an upload remain queued against its new revision',async()=>{
 const t=setup();let finish;t.setPost(()=>new Promise(resolve=>finish=resolve));const start=t.api.start();await new Promise(resolve=>setImmediate(resolve));
 t.api.record({items:[{id:'new'}]});finish({revision:2});await start;
 const saved=JSON.parse(t.storage.get('provision-sites-household-v1:alice'));assert.equal(saved.revision,2);assert.equal(saved.dirty,true);assert.equal(saved.data.items[0].id,'new');
});
test('offline startup restores this accounts saved list and preserves queued writes',async()=>{
 const t=setup();t.setOffline();await t.api.start();assert.equal(t.context.db.items.length,0);t.api.record({items:[{id:'offline'}]});
 assert.equal(JSON.parse(t.storage.get('provision-sites-household-v1:alice')).data.items[0].id,'offline');
});
test('sign-out restores device-only data and clears the offline identity hint',async()=>{
 const t=setup();t.storage.set('local',JSON.stringify({items:[{id:'private'}]}));await t.api.start();t.api.logout();
 assert.equal(t.context.db.items[0].id,'private');assert.equal(t.storage.has('provision-sites-user-v1'),false);assert.equal(t.api.record({items:[]}),false);
});
