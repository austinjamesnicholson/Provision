import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { householdCommand as command, readHousehold, validateData } from '../lib/household.mjs';

function setup(){
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(readFileSync('drizzle/'+file,'utf8'));
 const prepare=query=>({bind:(...args)=>({first:async()=>sql.prepare(query).get(...args)||null,execute:()=>sql.prepare(query).run(...args)})});
 const db={prepare,batch:async statements=>{sql.exec('BEGIN');try{const results=statements.map(s=>s.execute());sql.exec('COMMIT');return results;}catch(error){sql.exec('ROLLBACK');throw error;}}};
 const ctx=vm.createContext({});vm.runInContext(readFileSync('public/seed.js','utf8')+';this.seed=SEED',ctx);
 return {db,data:JSON.parse(JSON.stringify(ctx.seed)),sql};
}
const rejectsStatus=(promise,status)=>assert.rejects(promise,e=>e.status===status);

test('two accounts share changes; unrelated accounts cannot read or write',async()=>{
 const {db,data}=setup();const home=await command(db,'alice',{action:'create',data});
 const {code}=await command(db,'alice',{action:'invite',household:home.id});
 const joined=await command(db,'bob',{action:'join',code});assert.equal(joined.id,home.id);
 data.items[0].status='cart';await command(db,'bob',{action:'save',household:home.id,data,revision:1});
 assert.equal((await readHousehold(db,'alice')).data.items[0].status,'cart');
 assert.equal(await readHousehold(db,'stranger'),null);
 await rejectsStatus(command(db,'stranger',{action:'save',household:home.id,data,revision:2}),403);
 await rejectsStatus(command(db,'bob',{action:'invite',household:home.id}),403);
});
test('stale writes cannot overwrite a newer list',async()=>{
 const {db,data}=setup();const home=await command(db,'alice',{action:'create',data});
 data.items[0].name='Fresh apples';await command(db,'alice',{action:'save',household:home.id,data,revision:1});
 data.items[0].name='Stale apples';await rejectsStatus(command(db,'alice',{action:'save',household:home.id,data,revision:1}),409);
 assert.equal((await readHousehold(db,'alice')).data.items[0].name,'Fresh apples');
});
test('invitations expire, are single use, and household capacity is two',async()=>{
 const {db,data}=setup();const home=await command(db,'alice',{action:'create',data},0);
 const first=await command(db,'alice',{action:'invite',household:home.id},0);
 await rejectsStatus(command(db,'bob',{action:'join',code:first.code},8*86400_000),409);
 const next=await command(db,'alice',{action:'invite',household:home.id});
 await rejectsStatus(command(db,'bob',{action:'join',code:first.code}),409);
 await command(db,'bob',{action:'join',code:next.code});
 await rejectsStatus(command(db,'charlie',{action:'join',code:next.code}),409);
 await rejectsStatus(command(db,'alice',{action:'invite',household:home.id}),409);
});
test('invalid identifiers and malformed records never reach shared storage',()=>{
 const {data}=setup();data.items[0].id="x');alert(1)//";assert.throws(()=>validateData(data),e=>e.status===400);
 data.items=[null];assert.throws(()=>validateData(data),e=>e.status===400);
});
test('a person has one household and creation failures roll back atomically',async()=>{
 const {db,data,sql}=setup();await command(db,'alice',{action:'create',data});
 await rejectsStatus(command(db,'alice',{action:'create',data}),409);
 assert.equal(sql.prepare('SELECT count(*) AS n FROM households').get().n,1);
});
