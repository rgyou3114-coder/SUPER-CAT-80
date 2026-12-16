import {test} from 'node:test';import assert from 'node:assert/strict';import {handle,MemoryStore,D1Store} from './engine.mjs';import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';
function makeD1(){const db=new DatabaseSync(':memory:');db.exec(readFileSync('drizzle/0000_rooms.sql','utf8'));return {prepare(sql){const query=db.prepare(sql);return {bind(...args){return {first:async()=>query.get(...args),run:async()=>({meta:{changes:query.run(...args).changes}})}}}}}}
for(const [name,factory] of [['node',()=>new MemoryStore()],['d1',()=>new D1Store(makeD1())]])test(name+' - three modes, room controls, synchronized play',async()=>{
for(const mode of ['coop','pvp','survival']){const db=factory();let now=1000000;const call=(data)=>handle(data,db,now);const a=await call({action:'create',mode,name:'A'});assert.equal(a.status,200);assert.equal(a.body.code.length,6);
const b=await call({action:'join',code:a.body.code,name:'B'});assert.equal(b.status,200);assert.notEqual(a.body.id,b.body.id);
assert.equal((await call({...b.body,action:'start'})).status,403);assert.equal((await call({...a.body,token:'fake',action:'start'})).status,403);
let r=await call({...a.body,action:'start'});assert.equal(r.status,200);assert.equal(r.body.players.length,2);assert.equal(r.body.status,'playing');assert(!JSON.stringify(r.body).includes(a.body.token));
const origin=r.body.players.find(p=>p.id===a.body.id).x;
await call({...a.body,action:'tick',dx:1,dy:0,attack:true});
now+=200;const [x,y]=await Promise.all([call({...a.body,action:'tick',dx:1,attack:true}),call({...b.body,action:'tick',dx:-1,attack:true})]);assert.equal(x.status,200);assert.equal(y.status,200);assert(x.body.players.find(p=>p.id===a.body.id).x>origin);assert(x.body.enemies.length>0);assert.equal(x.body.code,y.body.code);
for(let i=0;i<30;i++){now+=200;let q=await call({...a.body,action:'tick',attack:true});assert.equal(q.status,200);await call({...b.body,action:'tick',attack:true})}
assert.equal((await call({...a.body,action:'leave'})).status,200);let z=await call({...b.body,action:'tick'});assert.equal(z.body.host,b.body.id);assert.equal(z.body.players.length,1);assert.equal((await call({...a.body,action:'tick'})).status,403);
}}
);
