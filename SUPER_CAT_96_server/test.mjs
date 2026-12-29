import {test} from 'node:test';import assert from 'node:assert/strict';import {handle,MemoryStore} from './engine.mjs';import {CATALOG} from './catalog.mjs';
const setup=async(mode='coop',stage='mixed',bossHealth='team')=>{let store=new MemoryStore(),now=1000000;let call=(d)=>handle(d,store,now),next=(dt=140)=>now+=dt;
let a=(await call({action:'create',name:'A',mode,stage,bossHealth})).body,b=(await call({action:'join',code:a.code,name:'B'})).body;
let act=(p,action,more={})=>call({code:p.code,id:p.id,token:p.token,action,...more});let mutate=async(fn)=>{let row=await store.load(a.code,now);let r=JSON.parse(row.state);fn(r);await store.save(r,row.rev,now)};
return {store,call,next,a,b,act,mutate}};
test('all 3 modes, shared combat, unique colors, private session identifiers',async()=>{for(const mode of ['coop','pvp','survival']){let {a,b,act,next}=await setup(mode);assert.equal((await act(b,'start')).status,403);let s=(await act(a,'start')).body;assert.equal(s.players.length,2);assert.notEqual(s.players[0].color,s.players[1].color);assert.equal(s.players[0].name,'A');assert(!JSON.stringify(s).includes(a.token));assert(!JSON.stringify(s).includes(a.profileToken));let x=s.players[0].x;await act(a,'tick',{dx:1,attack:true});next();s=(await act(a,'tick',{dx:1,attack:true})).body;assert(s.players[0].x>x);assert(s.enemies.length);let v=(await act(b,'tick')).body;assert.equal(v.players[0].x,s.players[0].x);assert.equal(v.code,a.code);assert.equal((await act(b,'leave')).status,200);assert.equal((await act(b,'tick')).status,403)}});
test('shop, inventory, all 144 gods, cooldown, rank, chat and profile recovery',async()=>{const {store,a,b,act,next,call,mutate}=await setup();let q=store.getProfile(a.profileToken);q.points=20000000;
assert.equal(CATALOG.divine.length,254);for(let id=0;id<144;id++){let res=await act(a,'buy',{item:'divine',itemId:id});assert.equal(res.status,200)}assert.equal(q.divineOwned.length,144);assert.equal((await act(a,'buy',{item:'divine',itemId:0})).status,400);
for(let i=0;i<10;i++)assert.equal((await act(a,'equip',{kind:'divine',slot:i,itemId:i})).status,200);
for(let i=0;i<5;i++)assert.equal((await act(a,'buy',{item:'ability',itemId:i})).status,200);
for(const kind of ['tech','basic','armor'])assert.equal((await act(a,'buy',{item:'roll',kind})).status,200);
let item=q.bag.findIndex(v=>v.kind==='tech');assert.equal((await act(a,'equip',{index:item,slot:1})).status,200);assert(q.tech[1]);assert.equal((await act(a,'unequip',{kind:'tech',slot:1})).status,200);
q.bag.push(...Array.from({length:3},()=>({name:'고양이 털뭉치',kind:'tech'})));assert.equal((await act(a,'merge',{index:q.bag.length-1})).status,200);assert(q.bag.some(v=>v.name==='고양이 털뭉치 ×3'));
assert.equal((await act(a,'buy',{item:'companion'})).status,200);assert.equal((await act(a,'chat',{text:'안녕 <script>'})).status,200);assert.equal((await act(b,'tick')).body.chat.at(-1).text,'안녕 <script>');assert.equal((await act(a,'chat',{text:'too soon'})).status,429);
assert.equal((await act(a,'start')).status,200);assert.equal((await act(a,'buy',{item:'atk'})).status,400);next(100);let s=(await act(a,'tick',{commands:['d0','a3']})).body;assert(s.cooldowns[0]>9);assert(s.abilityCD[3]>30);assert(s.allies.length);assert(s.zones.some(z=>z.name==='포도탄'));assert((await call({action:'rank'})).body.ranking.length>=1);
assert.equal((await act(a,'lobby')).status,200);await act(a,'leave');let c=await call({action:'create',name:'A',mode:'coop',profileToken:a.profileToken});assert.equal(c.body.profile.divineOwned.length,144);assert.equal(c.body.profileToken,a.profileToken);
});
test('original enemy roster, patterns and optional original boss health',async()=>{for(const stage of ['chicken','mouse','humans','chickenKing','mouseKing','union','boss:0','boss:1','boss:2','boss:3','boss:4','boss:5','boss:15','all']){let {a,b,act,next,mutate}=await setup('survival',stage,'original');let s=(await act(a,'start')).body;assert(s.enemies.length>0,stage);if(stage==='boss:0')assert.equal(s.enemies[0].max,100000);if(stage==='mouseKing')assert.equal(s.enemies[0].max,3500);await mutate(r=>{for(const p of r.players){p.max=p.hp=1e9;p.guard=1e9}for(const e of r.enemies){e.x=400;e.y=250;e.shoot=0;if(e.kind==='dragon')e.specialNext=0}for(const p of r.players){p.x=490;p.y=250}});
let effects=0;for(let i=0;i<20;i++){next(200);s=(await act(a,'tick')).body;assert(s.enemies.length>0);assert(s.players.every(p=>Number.isFinite(p.hp)));effects+=s.shots.length+s.zones.length;}assert(effects>0||stage==='humans'||stage==='all',stage)}});
test('enemy reward and server-owned score',async()=>{let {store,a,act,next,mutate,call}=await setup();await act(a,'start');await mutate(r=>{let p=r.players[0];p.x=480;p.y=250;p.atk=1000;let e=r.enemies[0];e.species=2;e.x=480;e.y=230;e.hp=1;e.kind='normal';e.shoot=999;e.change=999;e.angle=0;});await act(a,'tick',{attack:true,points:1e10});next(140);let s=(await act(a,'tick',{attack:true})).body;assert(s.profile.points>=110);assert(s.profile.points<1000);assert(s.profile.totalKills>=1);assert((await call({action:'rank'})).body.ranking.some(x=>x.totalKills>=1))});

test('single-player purchased levels, items and abilities transfer without importing points',async()=>{
 const store=new MemoryStore();let now=2000000;const call=(d)=>handle(d,store,now);
 const singleGrowth={atk:101,speed:12,hp:20,rate:50,dodgeUpgrade:16,points:1e10,owned:[0,3,999],divineOwned:[0,143,999],divineSlots:[0,143,999],gear:{tech:['고양이 털뭉치 ×3','물','불','땅','바람','리퍼','폭탄'],basic:'물기',armor:['나무 신발','나무 흉갑',null,null]},companion:true,summoner:true};
 const a=(await call({action:'create',mode:'coop',name:'싱글 고양이',singleGrowth})).body;
 const b=(await call({action:'join',code:a.code,name:'친구',singleGrowth:{atk:11,speed:1,gear:{tech:['고양이 털뭉치']}}})).body;
 const act=(p,action,more={})=>call({code:a.code,id:p.id,token:p.token,action,...more});
 let s=(await act(a,'tick')).body;
 assert.equal(s.growthMode,'single');assert.equal(s.profile.points,100);assert.equal(s.profile.atk,1);
 assert.deepEqual(s.stats,{attack:111,speed:780,attackRate:60,maxHP:252,dodge:90});
 assert.deepEqual(s.effective.owned,[0,3]);assert.deepEqual(s.effective.divineSlots.slice(0,3),[0,143,null]);assert.equal(s.effective.armor[1],null);
 assert.equal(s.effective.tech[0],'고양이 털뭉치 ×3');assert.equal(s.effective.basic,'물기');assert.equal(s.effective.companion,true);assert.equal(s.effective.summoner,true);
 assert.equal((await act(b,'tick')).body.stats.attack,11);
 s=(await act(a,'buy',{item:'atk'})).body;assert.equal(s.stats.attack,112);assert.equal(s.profile.points,90);
 s=(await act(a,'buy',{item:'rate'})).body;assert(Math.abs(s.stats.attackRate-61)<1e-8);assert.equal(s.profile.points,80);
 s=(await act(a,'growth',{singleGrowth,loadout:'online'})).body;assert.equal(s.effective.basic,'할퀴기');assert.equal(s.effective.tech[0],'고양이 털뭉치');assert.equal(s.stats.attack,102);
 s=(await act(a,'growth',{singleGrowth,loadout:'single'})).body;assert.equal(s.stats.attack,112);assert.equal(s.profile.points,80);
 assert.equal((await act(a,'start')).status,200);now+=140;
 s=(await act(a,'tick',{commands:['a3','d0','d1']})).body;assert(s.abilityCD[3]>30);assert(s.cooldowns[0]>9);assert(s.cooldowns[1]>9);assert(s.allies.some(x=>x.kind==='summoner'));assert(s.allies.some(x=>x.kind==='companion'));
 assert.equal((await act(a,'growth',{singleGrowth})).status,400);
 assert.equal((await act(a,'lobby')).body.stats.attack,112);
 const fair=(await call({action:'create',mode:'pvp',name:'싱글 고양이',profileToken:a.profileToken,growthMode:'online',singleGrowth})).body;
 const f=(await call({...fair,action:'tick'})).body;assert.equal(f.growthMode,'online');assert.equal(f.stats.attack,2);assert.equal(f.stats.maxHP,100);assert.equal(f.effective.singleApplied,false);assert.equal(f.effective.summoner,false);
});
test('extreme imported rates, invalid values and no duplicated growth',async()=>{
 const store=new MemoryStore();let now=3000000;const call=(d)=>handle(d,store,now);
 const singleGrowth={atk:1e12,speed:-42,hp:'999999',rate:1000000,dodgeUpgrade:99,owned:[0,5,'1'],gear:{tech:['고양이 털뭉치 ×999','물 ×3','바람','고양이 털뭉치'],armor:['철 흉갑']},divineOwned:[143],divineSlots:[142,143]};
 const a=(await call({action:'create',name:'A',mode:'survival',singleGrowth})).body;
 const act=(action,more={})=>call({...a,action,...more});
 let s=(await act('tick')).body;assert.equal(s.stats.attack,1e6);assert.equal(s.stats.speed,150);assert.equal(s.stats.maxHP,100);assert.equal(s.stats.dodge,90);assert.deepEqual(s.effective.tech.slice(0,4),[null,null,'바람','고양이 털뭉치']);assert.equal(s.stats.attackRate,1000010);assert.equal(s.effective.divineSlots[0],null);
 s=(await act('growth',{singleGrowth})).body;assert.equal(s.stats.attack,1e6);
 await act('start');let row=await store.load(a.code,now),r=JSON.parse(row.state);r.players[0].x=480;r.players[0].y=400;r.enemies[0].x=480;r.enemies[0].y=50;r.enemies[0].change=999;r.enemies[0].angle=0;r.enemies[0].shoot=999;await store.save(r,row.rev,now);
 await act('tick',{attack:true});now+=100;await act('tick',{attack:true});row=await store.load(a.code,now);r=JSON.parse(row.state);assert(r.shots.length<20);assert(r.shots.some(sh=>!sh.hostile&&sh.damage>1e6));
});

test('global lobby chat reaches separate rooms and unjoined players without exposing session tokens',async()=>{
 const store=new MemoryStore();let now=4000000;const call=d=>handle(d,store,now);
 const a=(await call({action:'globalPoll',name:'A'})).body;
 const b=(await call({action:'globalPoll',name:'B'})).body;
 const c=(await call({action:'globalPoll',name:'C'})).body;
 assert.equal(c.onlineCount,3);assert.deepEqual(c.messages,[]);
 const ra=(await call({action:'create',mode:'coop',name:'A'})).body;
 const rb=(await call({action:'create',mode:'survival',name:'B'})).body;
 assert.notEqual(ra.code,rb.code);
 const sent=(await call({action:'globalSend',chatToken:a.chatToken,name:'A',text:'전체 채팅 안녕! <script>',revision:a.revision})).body;
 assert.equal(sent.messages[0].text,'전체 채팅 안녕! <script>');
 for(const person of [b,c]){let got=(await call({action:'globalPoll',name:person===b?'B':'C',chatToken:person.chatToken,revision:person.revision})).body;assert.equal(got.messages[0].id,sent.messages[0].id);assert.equal(got.onlineCount,3);assert(!JSON.stringify(got).includes(a.chatToken));}
 const unchanged=(await call({action:'globalPoll',chatToken:b.chatToken,revision:sent.revision})).body;assert.equal(unchanged.messages,undefined);
 const room=(await call({action:'chat',code:ra.code,id:ra.id,token:ra.token,text:'private room'})).body;
 assert.equal(room.chat.at(-1).text,'private room');assert(!room.chat.some(m=>m.text===sent.messages[0].text));
 assert(!store.globalMessages.some(m=>m.text==='private room'));
 assert.equal((await call({action:'globalSend',chatToken:a.chatToken,text:'spam'})).status,429);
 assert.equal((await call({action:'globalSend',chatToken:'invalid-token',text:'spam'})).status,401);
 assert.equal((await call({action:'globalSend',chatToken:c.chatToken,text:'x'.repeat(141)})).status,400);
 await call({action:'globalLeave',chatToken:c.chatToken});
 assert.equal((await call({action:'globalPoll',chatToken:a.chatToken})).body.onlineCount,2);
 now+=46000;
 const rejoin=(await call({action:'globalPoll',chatToken:a.chatToken,name:'A',profileToken:a.profileToken,revision:sent.revision})).body;
 assert.equal(rejoin.onlineCount,1);assert.notEqual(rejoin.chatToken,a.chatToken);assert.equal(rejoin.messages[0].id,sent.messages[0].id);
});

test('global chat history bound and cooldown across polling',async()=>{
 const store=new MemoryStore();let now=8000000;const call=d=>handle(d,store,now);
 const a=(await call({action:'globalPoll',name:'A'})).body;
 for(let i=0;i<75;i++){now+=2100;assert.equal((await call({action:'globalSend',chatToken:a.chatToken,text:'메시지 '+i})).status,200)}
 let latest=(await call({action:'globalPoll',chatToken:a.chatToken})).body;
 assert.equal(latest.messages.length,60);assert.equal(latest.messages[0].text,'메시지 15');assert.equal(latest.messages.at(-1).text,'메시지 74');
});

import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('./game.html',import.meta.url),'utf8');
const between=(a,b)=>{let i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,a);return html.slice(i,j)};
test('single progression migrates older saves and counts 300 mixed birds across runs, even if the cat dies',()=>{
 const ctx=vm.createContext({});
 vm.runInContext(between('function migrateMixedProgress(q)','migrateMixedProgress(save);')+'\n'+between('const stageGroups=','function stageName(id)'),ctx);
 const run=expr=>vm.runInContext(expr,ctx);
 assert.equal(run("var save=migrateMixedProgress({birdKills:100,mouseKills:200});stageUnlocked(21)"),true);
 assert.equal(run('save.mixedKills'),0);
 run('for(let i=0;i<150;i++)recordMixedKill(save,20,i%2+1)');
 assert.equal(run('mixedGoalReached(save,20,150)'),false);
 run('save=JSON.parse(JSON.stringify(save));migrateMixedProgress(save);for(let i=0;i<149;i++)recordMixedKill(save,20,i%2+1)');
 assert.equal(run('save.mixedKills'),299);
 assert.equal(run('stageUnlocked(21)'),true);
 run('recordMixedKill(save,1,1);recordMixedKill(save,20,undefined)');
 assert.equal(run('save.mixedKills'),299);
 assert.equal(run('recordMixedKill(save,20,2);mixedGoalReached(save,20,150)'),true);
 assert.equal(run('stageUnlocked(21)'),true);
 assert.equal(run('save=migrateMixedProgress({birdKills:250,mouseKills:350});stageUnlocked(21)'),true);
 assert.equal(run('save.mixedKills'),300);
 assert.equal(run('save=migrateMixedProgress({birdKills:200,mouseKills:300});save.mixedKills'),200);
 assert.equal(run('save.birdKills+=50;migrateMixedProgress(save);save.mixedKills'),200);
 assert.equal(run('save=migrateMixedProgress({birdKills:100,mouseKills:200,mixedClear:true});stageUnlocked(21)'),true);
 assert.equal(run('mixedGoalReached(save,20,1)'),false);
 assert.equal(run('mixedGoalReached(save,20,300)'),true);
});
test('single and online mobile pointer taps issue correctly directed double-tap dashes',()=>{
 let now=1000;const make=()=>({children:[],dataset:{},append(...children){this.children.push(...children)},setPointerCapture(){}});
 const ctx=vm.createContext({document:{createElement:make},performance:{now:()=>now},make});
 vm.runInContext("let keys=new Set(),onlineKeys=new Set(),onlineState={status:'playing'},mode='play',elapsed=1,dashReady=0,dashUntil=0,dashX=0,dashY=0,commands=[];function singleFrozen95(){return false}function msg(){}function onlineCommand(c){commands.push(c)};const onlineDirCodes=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];",ctx);
 vm.runInContext(between('const singleTouchTaps=new Map()','let slash=0'),ctx);
 vm.runInContext(between('const dirs64=','function controls64(')+between('function controls64(',"\n$('c').after"),ctx);
 const run=expr=>vm.runInContext(expr,ctx);
 const pad=run('var mobilePanel=controls64(false);mobilePanel.children[0]');
 const right=pad.children[5],upRight=pad.children[2];
 const tap=(button,id=1)=>{let e={pointerId:id,preventDefault(){}};button.onpointerdown(e);button.onpointerup(e)};
 tap(right);assert.equal(run('dashUntil'),0);
 now+=200;tap(right);assert.equal(run('dashX'),1);assert.equal(run('dashY'),0);assert.equal(run('dashUntil'),1.18);
 now+=400;tap(upRight);now+=100;tap(upRight);assert.equal(run('dashX'),1); // cooldown
 run('elapsed=2');now+=800;tap(upRight);now+=200;tap(upRight);
 assert(Math.abs(run('dashX')-Math.SQRT1_2)<1e-8);assert(Math.abs(run('dashY')+Math.SQRT1_2)<1e-8);
 vm.runInContext(between('const onlineHeld=new Map();','for(const [label,...codes]'),ctx);
 const onlineButton=run("var onlineButton=make();onlineHold(onlineButton,['ArrowDown','ArrowLeft']);onlineButton");
 now+=800;tap(onlineButton);now+=180;tap(onlineButton);assert.equal(run('commands.at(-1)'),'dash:-1,1');
 now+=1000;tap(onlineButton);now+=400;tap(onlineButton);assert.equal(run('commands.length'),1); // too slow
});
test('online directional dash works even when the mobile finger has already lifted',async()=>{
 const {a,act,next,mutate}=await setup('coop','chicken');
 await act(a,'start');
 await mutate(r=>{let p=r.players[0];p.x=480;p.y=270;p.speed=150;p.dx=0;p.dy=0;p.guard=100;});
 let s=(await act(a,'tick',{dx:0,dy:0,commands:['dash:-1,1']})).body;
 let before=s.players.find(p=>p.id===a.id);
 next(100);s=(await act(a,'tick',{dx:0,dy:0,commands:['dash:1,-1']})).body;let after=s.players.find(p=>p.id===a.id);
 assert(after.x<before.x-20&&after.y>before.y+20); // opposite dash rejected during cooldown
 assert.equal(s.notice,'A · 대시!');
});

import {dayKey,festivalAt,attendanceReward,claimAttendance} from './events.mjs';
test('unlimited attendance, trailing-digit rewards and Korean festive calendar',()=>{
 const at=s=>Date.parse(s+'T03:00:00Z');
 for(const [n,p] of [[1,1000],[2,1000],[5,5000],[9,1000],[10,10000],[11,1000],[15,5000],[20,10000],[30,10000],[40,10000],[100,10000],[101,1000],[10000,10000]])assert.equal(attendanceReward(n),p);
 for(const [date,id] of [['2026-02-17','seollal'],['2026-03-03','fullmoon'],['2026-06-19','dano'],['2026-09-25','chuseok'],['2026-10-31','halloween'],['2026-12-22','dongji'],['2026-12-25','christmas']])assert.equal(festivalAt(at(date))?.id,id,date);
 assert.equal(festivalAt(at('2025-07-25')),null);assert.equal(dayKey(Date.parse('2026-12-21T15:00:00Z')),'2026-12-22');
 const q={points:0};const start=at('2026-01-01');
 for(let i=0;i<101;i++){const a=claimAttendance(q,start+i*86400000);assert.equal(a.streak,i+1);assert.equal(a.base,attendanceReward(i+1));assert.equal(claimAttendance(q,start+i*86400000).total,0)}
 assert.equal(claimAttendance(q,start+103*86400000).streak,1);
 const holiday={points:0};assert.equal(claimAttendance(holiday,at('2026-12-25')).total,11000);assert.equal(claimAttendance(holiday,at('2026-12-25')).total,0);
});
test('named chat, attendance and gifts remain separate, idempotent and private',async()=>{
 const store=new MemoryStore();let now=Date.parse('2026-10-31T03:00:00Z');const call=d=>handle(d,store,now);
 assert.equal((await call({action:'globalPoll'})).status,400);
 const a=(await call({action:'globalPoll',name:'A'})).body,b=(await call({action:'globalPoll',name:'B'})).body;
 assert(!JSON.stringify(b).includes(a.profileToken));assert(!JSON.stringify(b).includes(a.chatToken));
 const pa=store.getProfile(a.profileToken),pb=store.getProfile(b.profileToken);
 assert.equal((await call({action:'dailyClaim',profileToken:a.profileToken})).body.total,11000);
 assert.equal((await call({action:'dailyClaim',profileToken:a.profileToken})).body.total,0);
 const gift=(more)=>call({action:'globalGift',chatToken:a.chatToken,targetId:b.me.id,giftId:crypto.randomUUID(),source:'online',...more});
 const id=crypto.randomUUID();const request={giftId:id,giftKind:'points',amount:1000};
 assert.equal((await gift(request)).status,200);assert.equal(pa.points,10100);assert.equal(pb.points,1100);
 assert.equal((await gift(request)).status,200);assert.equal(pa.points,10100);assert.equal(pb.points,1100);
 now+=1200;assert.equal((await gift({giftKind:'points',amount:100000})).status,400);
 pa.bag.push({kind:'tech',name:'고양이 털뭉치 ×3'});
 assert.equal((await gift({giftKind:'item',index:0,itemName:'고양이 털뭉치 ×3',itemKind:'tech'})).status,200);
 assert.equal(pa.bag.length,0);assert.equal(pb.bag[0].name,'고양이 털뭉치 ×3');
 now+=1200;assert.equal((await gift({source:'single',giftKind:'points',amount:555})).status,200);
 now+=1200;assert.equal((await gift({source:'single',giftKind:'item',item:{kind:'basic',name:'물기'}})).status,200);
 assert.equal(pa.points,10100);assert.equal(pb.points,1100);assert.equal(pb.bag.length,1);
 const incoming=(await call({action:'globalPoll',chatToken:b.chatToken})).body;
 assert.equal(incoming.singleInbox.length,2);assert.equal(incoming.singleInbox[0].amount,555);
 assert.equal((await call({action:'globalAck',chatToken:b.chatToken,ids:incoming.singleInbox.map(g=>g.id)})).status,200);
 assert.equal(pb.singleInbox.length,0);assert.equal((await gift({targetId:a.me.id,giftKind:'points',amount:1})).status,409);
});
test('holiday enemy reward doubles on actual online battle',async()=>{
 const store=new MemoryStore();let now=Date.parse('2026-10-31T03:00:00Z');const call=d=>handle(d,store,now);
 const a=(await call({action:'create',mode:'coop',stage:'mouse',name:'A'})).body;
 const act=(action,more={})=>call({code:a.code,id:a.id,token:a.token,action,...more});
 await act('start');let row=await store.load(a.code,now),r=JSON.parse(row.state);
 Object.assign(r.players[0],{x:480,y:250,atk:1000});Object.assign(r.enemies[0],{species:2,x:480,y:230,hp:1,kind:'normal',shoot:999,change:999,angle:0});await store.save(r,row.rev,now);
 await act('tick',{attack:true});now+=140;const s=(await act('tick',{attack:true})).body;
 assert.equal(s.festival.id,'halloween');assert.equal(s.profile.points,120);assert.equal(s.profile.totalKills,1);
});

import {TECH_WEIGHTS,HUMAN_HP,usArmyOrder,KRONOS_SKILLS,KRONOS_HP,KRONOS_SPEED,humanInterval,humanDamage,cloverMultiplier,divinePrice} from './rules92.mjs';
test('v86 roster, rates, clover odds, and 100 Kronos powers',()=>{
 assert.deepEqual(HUMAN_HP.slice(0,7),[800,1400,2000,3200,1200,960,2400]);
 const order=usArmyOrder();for(const [n,c] of [[1,10],[2,15],[3,30],[4,500],[5,50],[6,50],[8,10],[9,1]])assert.equal(order.filter(x=>x===n).length,c);
 assert.equal(humanInterval(5),3);assert.equal(humanDamage(5,500),75);assert.equal(humanInterval(6),.5);assert.equal(humanDamage(6,500),2);assert.equal(humanInterval(8),2);assert(Math.abs(humanDamage(8,200)/humanDamage(8,100)-1.1)<1e-12);
 assert.equal(TECH_WEIGHTS[0],40);assert.equal(TECH_WEIGHTS.at(-1),5.1);assert(Math.abs(TECH_WEIGHTS.reduce((x,y)=>x+y)-100)<1e-10);assert.equal(cloverMultiplier(true,()=>.05),2);assert.equal(cloverMultiplier(true,()=>.11),1);
 assert.equal(KRONOS_SKILLS.length,100);assert.equal(new Set(KRONOS_SKILLS.map(z=>z.name)).size,100);assert.equal(KRONOS_HP,250000000);assert.equal(KRONOS_SPEED(150),100);assert.equal(divinePrice(144),1000000);assert.equal(divinePrice(143),100000);
});
test('online first chickens, Space bomb and earned reward',async()=>{
 const {store,a,act,next,mutate}=await setup('coop','chicken');const q=store.getProfile(a.profileToken);
 q.tech=['폭탄',null,null,null,null,null,null];await act(a,'start');
 let s=(await act(a,'tick')).body;assert.equal(s.enemies[0].hp,2);
 await mutate(r=>{r.players[0].x=480;r.players[0].y=400;r.enemies[0].x=30;r.enemies[0].y=30;});
 await act(a,'tick',{attack:true});next(100);s=(await act(a,'tick',{attack:true})).body;
 assert.equal(s.players[0].kills,1);assert.equal(s.players[0].pointsEarned,5);
 let row=await store.load(a.code,1000100),r=JSON.parse(row.state);assert(r.players[0].bombNext>=7);
 await mutate(r=>{r.spawnAt=r.elapsed;r.earlyChickenCount=10;r.kills=0});next(100);s=(await act(a,'tick',{attack:false})).body;assert(s.enemies.some(e=>e.max>=15));
});
test('US stage base, tank crew and unlimited-distance shots',async()=>{
 const {store,a,act,next,mutate}=await setup('coop','usarmy');await act(a,'start');
 let s=(await act(a,'tick')).body;assert(s.enemies.length>0);
 await mutate(r=>{r.enemies=[{id:'base',kind:'human',human:9,x:480,y:100,hp:2500,max:2500,shoot:0},{id:'sniper',kind:'human',human:8,x:30,y:30,hp:2000,max:2000,shoot:0},{id:'tank',kind:'human',human:5,x:40,y:40,hp:1200,max:1200,shoot:0},{id:'jet',kind:'human',human:6,x:40,y:30,hp:960,max:960,shoot:0}];r.players.forEach(p=>{p.x=900;p.y=500;p.guard=999});r.spawnAt=999;});
 next(100);s=(await act(a,'tick')).body;assert(s.enemies.some(e=>e.human===10));assert(s.enemies.some(e=>e.human===11));assert(s.shots.some(x=>x.style==='shell'));assert(s.shots.some(x=>x.style==='bullet'));
 let row=await store.load(a.code,1000100),r=JSON.parse(row.state);assert(r.shots.some(x=>x.damage===75));assert(r.shots.some(x=>x.damage===2));assert(r.shots.some(x=>x.damage>9&&x.damage<30));assert(r.enemies.find(x=>x.id==='base').x===480);
 await mutate(r=>{r.enemies.find(e=>e.id==='base').hp=0});next(100);s=(await act(a,'tick')).body;assert(s.enemies.filter(e=>e.human===4).length>=15);
});
test('Kronos exact health, 100 unique abilities, purchase and equipped cast',async()=>{
 const {store,a,act,next,mutate}=await setup('coop','boss:16');let q=store.getProfile(a.profileToken);q.points=101000000;
 for(let i=144;i<244;i++)assert.equal((await act(a,'buy',{item:'divine',itemId:i})).status,200);
 assert.equal(q.points,1000000);assert.equal(q.divineOwned.length,100);assert.equal((await act(a,'equip',{kind:'divine',slot:0,itemId:243})).status,200);
 let s=(await act(a,'start')).body;assert.equal(s.enemies[0].max,250000000);
 await mutate(r=>{r.players.forEach(p=>p.guard=999);r.enemies[0].specialNext=999});
 next(100);s=(await act(a,'tick',{commands:['d0']})).body;assert(s.cooldowns[0]>9);assert(s.zones.some(z=>z.name===KRONOS_SKILLS[99].name));
});

test('single HTML script initialization and new gameplay in simulated DOM',async()=>{
const script=html.split('<script>')[1].split('</script>')[0];
const store=new Map(),handlers={},ctx2d=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),measureText:()=>({width:50})},{get:(o,k)=>o[k]||(()=>{})});
const make=()=>({children:[],dataset:{},style:{setProperty(){},removeProperty(){}},classList:{toggle(){},add(){},remove(){},contains(){return false}},value:'',hidden:true,textContent:'',innerHTML:'',append(...v){this.children.push(...v)},appendChild(v){this.children.push(v);return v},replaceChildren(...v){this.children=v},remove(){},after(){},before(){},setAttribute(){},getAttribute(){return null},querySelector(){return make()},querySelectorAll(){return []},addEventListener(){},getContext(){return ctx2d},getBoundingClientRect(){return {left:0,top:0,width:960,height:540}},closest(){return null},focus(){}});
const ids=new Map([...html.matchAll(/\bid="([\w-]+)"/g)].map(m=>[m[1],make()]));
const d={body:make(),documentElement:make(),getElementById:id=>ids.get(id)||null,createElement:make,createTextNode:text=>({textContent:text}),createTreeWalker:()=>({nextNode:()=>null}),querySelectorAll:()=>[],addEventListener(){},get hidden(){return false}};
const ctx=vm.createContext({document:d,localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},location:{protocol:'file:',href:'file:///game.html'},console,performance:{now:()=>1000},requestAnimationFrame(){},setInterval(){},clearInterval(){},setTimeout(){},clearTimeout(){},addEventListener:(name,f)=>{(handlers[name]||=[]).push(f)},MutationObserver:class{observe(){}},NodeFilter:{SHOW_TEXT:4},URL,URLSearchParams,Blob,navigator:{},Math,Intl,structuredClone,crypto,TextEncoder,matchMedia:()=>({matches:false})});ctx.window=ctx;
vm.runInContext(script,ctx,{filename:'game.html'});const run=x=>vm.runInContext(x,ctx);
run("choose64('pc');finishTutor();");
// Explicitly entering the event code starts the server event and displays the event panel.
if(process.env.SUPER_CAT_EVENT_TEST_CODE){
 ctx.eventTestCode=process.env.SUPER_CAT_EVENT_TEST_CODE;
 run("var eventRequest94=onlineRequest,eventChatStart94=startGlobalChat;var calls94=[];location.protocol='https:';startGlobalChat=()=>{};onlineRequest=async data=>{calls94.push(data.action);return {event:{id:'creator',name:'제작자 특별 이벤트',until:1801000,multiplier:2},serverNow:1000}};$('chatName').value='이승호';$('creatorCodeInput').value=eventTestCode");
 await run("registerChatName()");
 assert.equal(run("$('creatorEvent94').hidden"),false);assert.equal(run("$('eventNotice94').hidden"),false);assert.equal(run("calls94[0]"),"creatorEventSet");assert.equal(run("activeCreatorEvent94().multiplier"),2);
 run("closeCreatorEvent94();creatorEventCode94='';creatorEvent94=null;creatorEventActive94=false;creatorVerified90=false;creatorCode90='';chatRegisteredName='';onlineRequest=eventRequest94;startGlobalChat=eventChatStart94;location.protocol='file:';refreshDaily(false)");
}
assert.equal(run("$('attendanceCard').hidden"),false);
assert.equal(run("hasGear('고양이 털뭉치')"),true);assert.equal(run("save.gear.basic"),'할퀴기');run("drawTutor90(1.1)");
run("stage=1;start();birds=[{x:520,y:400,hp:50000000,max:50000000,kind:'human',human:9,shoot:999}];save.gear.tech[1]='냥냥 펀치';activatePunch90();for(let i=0;i<100;i++){elapsed+=.01;tickPunch90()}");assert.equal(run("birds[0].hp"),20000000);run("save.gear.tech[1]=null;home()");

// Independent single-player allies actually roam and engage when owner stands still.
run("save.companion=true;save.summoner=true;stage=1;start();birds=[{x:180,y:160,hp:50000000,max:50000000,kind:'human',human:9,shoot:999}];cat.x=900;cat.y=490;companion.x=670;companion.y=330;summoner.x=650;summoner.y=360;for(let i=0;i<30;i++)update(.025);draw()");
assert(run("companion.x")<650);assert(run("summoner.x")<630);assert(run("companion.moving"));assert.equal(run("cat.x"),900);
run("save.companion=false;save.summoner=false;home()");
run("claimSingleDaily();");assert.equal(run("$('attendanceCard').hidden"),true);assert.equal(run('save.attendanceStreak'),1);
run("stage=1;start();for(let i=0;i<9;i++)spawn();");assert.equal(run('birds.filter(b=>b.earlyBird).length'),10);run("for(const b of birds){hitEnemy(b,1,true);hitEnemy(b,1,true)};update(.01);draw()");
assert.equal(run('kills'),10);assert.equal(run('roundEarned')>=50,true);run('cat.hp=0;update(.01);draw()');assert.equal(run('mode'),'over');
// Existing 100 chickens + 199 mice and one real final mouse death unlock the king.
run("var saved94=structuredClone(save);home();save.birdKills=100;save.mouseKills=199;save.mixedKills=0;save.mixedClear=false;save.chickenKingClear=false;save.mouseKingClear=false;stage=2;start()");
assert.equal(run("birds[0].species"),2);assert.equal(run("stageUnlocked(21)"),false);
run("birds[0].hp=0;update(.01)");assert.equal(run("save.mouseKills"),200);assert.equal(run("stageUnlocked(21)"),true);
run("home();stage=21;start()");assert.equal(run("birds.find(b=>b.king).species"),1);
run("birds.find(b=>b.king).hp=0;update(.01)");assert.equal(run("mode"),"win");assert.equal(run("stageUnlocked(22)"),true);assert.equal(run("$('nextDragon87').hidden"),false);
run("goNextStage89()");assert.equal(run("stage"),22);assert.equal(run("birds.find(b=>b.king).species"),2);
run("birds.find(b=>b.king).hp=0;update(.01)");assert.equal(run("mode"),"win");assert.equal(run("stageUnlocked(23)"),true);assert.equal(run("$('nextDragon87').hidden"),false);
run("save=saved94;persist();home()");
run("home();save.mouseKingClear=true;save.humanClears=[true,true,true,true,true];stage=29;start();");assert.equal(run('armyOrder.length'),666);
run("save.atk=10000;save.hp=1000000;save.rate=100;save.gear.tech=['불','고양이 털뭉치',null,null,null,null,null];start();keys.add('Space');for(let i=0;i<2500&&mode==='play';i++)update(.1)");
assert.equal(run('mode'),'win');assert(run('kills')>=666);assert.equal(run('birds.length'),0);assert.equal(run('queuedHumans.length'),0);assert.equal(run('save.humanClears[5]'),true);assert.equal(run('stageUnlocked(3)'),true);assert.equal(run('$("nextDragon87").hidden'),false);run('showStages()');assert.equal(run('stagePage'),3);run('stage=3;start()');assert.equal(run('birds[0].max'),100000);
// Each actual single-player boss victory must unlock precisely the next stage.
run("save.atk=1e12;save.hp=1000000;save.rate=100;save.gear.tech=['불','고양이 털뭉치',null,null,null,null,null];save.dragonWins=Array(17).fill(0);save.allDragonsClear=false;stage=3;start()");
const stages89=[3,4,5,6,28,7,8,9,10,11,12,13,14,15,16,17,18,30];
assert.equal(run('stageUnlocked(4)'),false);
for(let i=0;i<stages89.length-1;i++){
 const cur=stages89[i],next=stages89[i+1];assert.equal(run('stage'),cur);
 run("keys.add('Space');for(let n=0;n<100&&mode==='play';n++)update(.1)");
 assert.equal(run('mode'),'win','single boss '+cur);assert.equal(run('stageUnlocked('+next+')'),true);
 if(cur!==28)assert.equal(run('save.dragonWins['+(cur-3)+']'),1);
 assert.equal(run('$("nextDragon87").hidden'),false);run('goNextStage89()');
}
assert.equal(run('stage'),30);assert.equal(run('birds[0].hp'),250000000);
assert.equal(run('save.allDragonsClear'),true);
run("elapsed=4;update(.01);draw();");assert.equal(run('birds[0].specialIndex'),1);assert(run('birds[0].kronosCast>elapsed'));assert.equal(run('birds[0].kronosKind'),0);
// The embedded art selects the expected crop for all four poses, not just the vector fallback.
const sprite=ids.get('kronosSprite91');sprite.complete=true;sprite.naturalWidth=1247;sprite.naturalHeight=1261;
const spriteDraws=[];ctx2d.drawImage=(...args)=>spriteDraws.push(args);
run("drawKronosBody(g,{x:480,y:240},0);drawKronosBody(g,{x:480,y:240,kronosMoving:true},.1);drawKronosBody(g,{x:480,y:240,kronosSwing:1.15},1);drawKronosBody(g,{x:480,y:240,kronosCast:1.5},1)");
assert.equal(spriteDraws.length,4);assert.deepEqual(spriteDraws.map(a=>a.slice(1,3)),[[0,0],[623,0],[0,600],[623,600]]);
sprite.complete=false;
// All twelve original god stages use four valid sprite rectangles in both renderers.
const godCount=run("Object.keys(GOD_ART92).length");assert.equal(godCount,12);
for(let type=4;type<16;type++){
 const meta=JSON.parse(run("JSON.stringify(GOD_ART92["+type+"])"));
 const img=ids.get("godAtlas92_"+meta.atlas);assert(img);img.complete=true;img.naturalWidth=meta.width;img.naturalHeight=meta.height;
 const before=spriteDraws.length;
 run("drawGodSprite92(g,{x:480,y:240,type:"+type+"},0);drawGodSprite92(g,{x:480,y:240,type:"+type+",godMoving:true},.1);drawGodSprite92(g,{x:480,y:240,type:"+type+",godSwing:1.18},1);drawGodSprite92(g,{x:480,y:240,type:"+type+",godCast:1.5},1)");
 assert.equal(spriteDraws.length,before+4);
 for(let j=0;j<4;j++)assert.deepEqual(spriteDraws[before+j].slice(1,5),meta.poses[j].slice(0,4));
 run("drawHumanGod({x:480,y:240,type:"+type+"});onlineGod(g,{x:480,y:240,type:"+type+"},0)");
 assert.equal(spriteDraws.length,before+6);
 img.complete=false;
}

run("chatRegisteredName='이승호';grantCreator();");assert.equal(run('save.divineOwned.length'),254);run("assignDivine(0,136);assignDivine(1,136);");assert.equal(run('save.divineSlots[0]'),null);assert.equal(run('save.divineSlots[1]'),136);run("stage=1;start();birds=[{kind:'human',human:1,hp:1e8,max:1e8,x:550,y:400,shoot:999}];assignDivine(0,64);castDivine(1);castDivine(0);draw();");assert.equal(run('singleSummons.length'),3);assert.equal(run('singleSpellFields.some(f=>f.cage)'),true);assert.equal(run('save.gear.armor.every(a=>a.startsWith("네더라이트"))'),true);
// 95: first unlock ends; the next attempt continues until manual quit or death.
run("home();save.birdKills=99;stage=1;start();birds[0].hp=0;update(.01)");assert.equal(run("mode"),'win');assert.equal(run("$('nextDragon87').hidden"),false);
run("start();birds[0].hp=0;update(.01)");assert.equal(run("mode"),'play');assert.equal(run("roundReplay95"),true);run("quitSingle95()");assert.equal(run("mode"),'menu');
// Boss stages always end after the required boss kill(s), even on repeats.
for(const n of [3,4,5,6,7,18,21,22,30]){
 run("home();stage="+n+";start();");
 assert.equal(run("mode"),'play','replay stage '+n);
 run("for(const b of birds)if(b.kind==='dragon'||b.king)b.hp=0;update(.01)");
 assert.equal(run("mode"),'win','replay boss stage '+n);assert.equal(run("birds.length"),0);
}
run("home();stage=28;start();birds.find(b=>b.kind==='dragon').hp=0;update(.01)");
assert.equal(run("mode"),'play');assert.equal(run("birds.filter(b=>b.kind==='dragon').length"),3);
run("for(const b of birds)if(b.kind==='dragon')b.hp=0;update(.01)");assert.equal(run("mode"),'win');
run("home();stage=1;start();birds=[{x:800,y:80,hp:100,max:100,kind:'human',human:9,shoot:999}];feathers=[{x:800,y:100,vx:1,vy:0,t:20,damage:1}];save.divineSlots[0]=144;castDivine(0);keys.add('ArrowRight');for(let i=0;i<200;i++)update(.05)");
assert.equal(run("birds[0].hp"),80);assert.equal(run("birds[0].x"),800);assert.equal(run("feathers[0].x"),800);assert(run("cat.x")>500);
run("home();shopPage=4;showShop();");
assert.equal(run('mode'),'shop');
});

import {uniqueDivineSlots,placeDivine,SKY_DRAGON_HP,sniperRetreat,spellSpec,performSpell,teleportGod,rootLock,breathGeometry,breathHit,minionStep} from './rules92.mjs';
test('87 unique divine equip, teleport for every god, distance scaling and sky dragon HP',()=>{
 assert.deepEqual(uniqueDivineSlots([137,2,137]).slice(0,3),[137,2,null]);assert.deepEqual(placeDivine([137,2],1,137).slice(0,3),[null,137,null]);
 for(let j=0;j<13;j++)assert(CATALOG.divine.some(s=>s.j===j&&s.name.includes('순간이동')),String(j));
 assert.equal(divinePrice(244),100000);assert.equal(SKY_DRAGON_HP,12500000/3);assert.equal(humanInterval(8),2);assert(Math.abs(humanDamage(8,300)/humanDamage(8,200)-1.1)<1e-10);
 const e={x:480,y:270},t={x:500,y:300};sniperRetreat(e,t,2);assert(e.x<480&&e.y<270);let b={x:300,y:200};assert.equal(teleportGod(b,t,0),false);assert.equal(teleportGod(b,t,7),true);assert(Math.hypot(b.x-t.x,b.y-t.y)>100);
});
test('87 named spells perform real cages, wolves, healing, fields, seals',()=>{
 const cat={x:200,y:200,hp:50,max:100,atk:1},enemy={x:300,y:200,hp:100000,max:100000},fields=[],summons=[];
 const cast=(name,j=0,k=0)=>performSpell({name,j,k,now:1,caster:cat,targets:[enemy],damage:(t,d)=>t.hp-=d,field:z=>fields.push(z),spawn:(kind,x,y,d,until)=>summons.push({minion:kind,x,y,damage:d,until})});
 cast('전기 감옥',11,4);assert.equal(enemy.rootUntil,4);enemy.x=400;rootLock(enemy,2);assert.equal(enemy.x,300);assert(fields.some(z=>z.cage));
 cast('늑대 소환',5,4);assert.equal(summons.length,3);assert(summons.every(m=>m.minion==='wolf'));const m=summons[0];m.x=enemy.x;m.y=enemy.y;let hp=enemy.hp;minionStep(m,enemy,.1,2,(t,d)=>t.hp-=d);assert(enemy.hp<hp);
 cast('신의 재생',11,8);assert.equal(cat.hp,80);cast('기술 봉인',9,5);assert(enemy.sealUntil>1);cast('번개 폭풍',11,0);assert(fields.some(z=>z.name==='번개 폭풍'&&z.dot>0));assert(spellSpec('올림포스의 분노',11).radius>320);
 const beam=breathGeometry({x:100,y:100,type:0},0);assert.equal(beam.x,157);assert(breathHit(beam,{x:350,y:100}));assert(!breathHit(beam,{x:70,y:100}));assert(!breathHit(beam,{x:350,y:300}));
});
test('87 online equipment migration, physical cages, wolf summons, US victory and breath timing',async()=>{
 const {store,a,act,next,mutate}=await setup('coop','humans');const q=store.getProfile(a.profileToken);q.divineOwned=[136,64,244];q.divineSlots=[136,136,64,null,null,null,null,null,null,null];
 let s=(await act(a,'equip',{kind:'divine',slot:1,itemId:136})).body;assert.deepEqual(s.profile.divineSlots.slice(0,3),[null,136,64]);
 await act(a,'start');await mutate(r=>{r.enemies=[{id:'target',kind:'human',human:1,x:310,y:250,hp:1e8,max:1e8,shoot:999}];r.players[0].x=210;r.players[0].y=250;r.spawnAt=999});
 next(100);s=(await act(a,'tick',{commands:['d1','d2']})).body;assert(s.zones.some(z=>z.cage&&z.name==='전기 감옥'));assert(s.allies.filter(m=>m.minion==='wolf').length===3);
 let e=s.enemies.find(e=>e.id==='target'),x=e.x,y=e.y;next(500);s=(await act(a,'tick')).body;e=s.enemies.find(e=>e.id==='target');assert.equal(e.x,x);assert.equal(e.y,y);
 const us=await setup('coop','usarmy');await us.act(us.a,'start');await us.mutate(r=>{r.humanCount=r.armyOrder.length;r.enemies=[];r.humanQueue=[];r.spawnAt=999});us.next(100);s=(await us.act(us.a,'tick')).body;assert.equal(s.status,'won');assert.equal(s.profile.usArmyClear,true);
 const dr=await setup('coop','boss:3','original');s=(await dr.act(dr.a,'start')).body;assert.equal(s.enemies[0].max,SKY_DRAGON_HP);
 await dr.mutate(r=>{const e=r.enemies[0];e.x=100;e.y=250;e.shoot=999;r.players[0].x=480;r.players[0].y=250;r.players[0].hp=r.players[0].max=100;r.players[0].dodge=0;r.players[1].x=900;r.players[1].y=500;r.breaths=[{...breathGeometry(e,0),source:e.id,next:r.elapsed+.1,until:r.elapsed+1}]});dr.next(500);s=(await dr.act(dr.a,'tick')).body;assert(Math.abs(s.players[0].hp-99.5)<1e-8);assert(s.breaths[0].x>157);
});


import {US_BASE_SUPPLY_LIMIT,usArmyDamage,segmentHitFraction} from './rules92.mjs';
test('90 restored US unit damage and collision geometry without changing HP elsewhere',()=>{
 const t={kind:'human',human:9,max:2500,hp:2500,x:200,y:50};
 assert.equal(usArmyDamage(29,t,1),1);assert.equal(usArmyDamage('usarmy',t,10000),10000);
 assert.equal(usArmyDamage(27,t,1),1);assert.equal(usArmyDamage('usarmy',t,0),0);
 assert.equal(usArmyDamage('usarmy',t,NaN),0);
 assert(segmentHitFraction(100,50,300,50,t)<1);assert.equal(segmentHitFraction(100,100,300,100,t),Infinity);
});
test('90 original US damage and unlimited base supply, and full US round victory using actual attacks',async()=>{
 const us=await setup('coop','usarmy');const q=us.store.getProfile(us.a.profileToken);q.hp=1000000;
 await us.act(us.a,'start');
 await us.mutate(r=>{r.enemies=[{id:'test',kind:'human',human:4,x:490,y:400,hp:3200,max:3200,shoot:999}];r.humanQueue=[];r.spawnAt=999;r.players[0].x=480;r.players[0].y=400;r.players[0].gear.tech=Array(7).fill(null)});
 await us.act(us.a,'tick',{attack:true});us.next(200);let s=(await us.act(us.a,'tick',{attack:true})).body;
 assert(s.enemies[0].hp<3200&&s.enemies[0].hp>3190);assert(s.armyProgress.active<=1);
 // Base already exhausted: never create a new tank/harbor beyond the cap.
 await us.mutate(r=>{r.enemies=[{id:'base',kind:'human',human:9,x:30,y:50,hp:2500,max:2500,shoot:0,supplies:5}];r.players[0].attack=false;r.players[0].guard=999;});
 us.next(500);s=(await us.act(us.a,'tick')).body;assert(s.enemies.length>=3);assert.equal(s.enemies.find(e=>e.human===9).supplies,6);
 // New full round: the same 666 originals plus finite reinforcements are all
 // actually spawned and defeated by the engine, not removed by a test.
 const full=await setup('survival','usarmy');const big=full.store.getProfile(full.a.profileToken);big.hp=1000000;big.atk=10000;big.rate=100;big.tech=['불','고양이 털뭉치',null,null,null,null,null];
 await full.act(full.a,'start');await full.act(full.a,'tick',{attack:true});
 for(let i=0;i<500;i++){full.next(500);s=(await full.act(full.a,'tick',{attack:true})).body;if(s.status==='won')break;}
 assert.equal(s.status,'won');assert.equal(s.armyProgress.spawned,666);assert.equal(s.armyProgress.active,0);assert.equal(s.armyProgress.queued,0);assert.equal(s.profile.usArmyClear,true);assert(s.players[0].kills>=666);
 const round=s.round;full.next(7000);s=(await full.act(full.a,'tick')).body;assert.equal(s.round,round);assert.equal(s.status,'won');
});


import {nextBossStage} from './rules92.mjs';
test('89 next boss order and multiplayer one-win advancement',async()=>{
 const order=['boss:0','boss:1','boss:2','boss:3','union',...Array.from({length:13},(_,i)=>'boss:'+(i+4))];
 assert.equal(order.length,18);assert.equal(nextBossStage('boss:16'),null);assert.equal(nextBossStage('usarmy'),null);
 const x=await setup('coop','boss:0','original'),q=x.store.getProfile(x.a.profileToken);q.hp=1000000;q.atk=1e12;q.rate=100;q.tech=['불','고양이 털뭉치',null,null,null,null,null];
 let s=(await x.act(x.a,'start')).body;
 assert.equal((await x.act(x.a,'nextboss')).status,409);
 for(let i=0;i<order.length;i++){
  assert.equal(s.stage,order[i]);
  await x.act(x.a,'tick',{attack:true});for(let n=0;n<200;n++){
   x.next(100);
   const me=s.players.find(p=>p.id===x.a.id)||s.players[0],target=s.enemies.filter(e=>e.kind==='dragon').sort((a,b)=>Math.hypot(a.x-me.x,a.y-me.y)-Math.hypot(b.x-me.x,b.y-me.y))[0];
   let dx=0,dy=0;if(target&&Math.hypot(target.x-me.x,target.y-me.y)>180){dx=Math.sign(target.x-me.x);dy=Math.sign(target.y-me.y)}
   s=(await x.act(x.a,'tick',{attack:true,dx,dy})).body;if(s.status==='won')break;
  }
  assert.equal(s.status,'won',order[i]);assert.equal(s.bossClearedRound,true);assert.equal(s.nextBoss,order[i+1]||null);
  await x.act(x.b,'tick');assert.equal((await x.act(x.b,'nextboss')).status,403);
  if(i===0){const r=s.round;x.next(6000);s=(await x.act(x.a,'tick')).body;assert.equal(s.round,r);assert.equal(s.status,'won')}
  if(i<order.length-1){s=(await x.act(x.a,'nextboss')).body;assert.equal(s.status,'playing');assert.equal(s.bossClearedRound,false);}
 }
 assert.equal((await x.act(x.a,'nextboss')).status,409);
});

import {PUNCH_NAME,PUNCH_DAMAGE,beginPunch,punchDue,groundBreath,catBreath} from './rules92.mjs';
test('90 punch exactly 300 attacks across irregular frames and cannot restart early',()=>{
 const actor={};assert(beginPunch(actor,0));assert(!beginPunch(actor,.5));let count=0;
 for(let i=0;i<30;i++)count+=punchDue(actor,i/29);
 assert.equal(count,300);assert.equal(count*PUNCH_DAMAGE,30000000);assert.equal(punchDue(actor,2),0);
 assert(beginPunch(actor,2));assert.equal(punchDue(actor,2.009),0);assert.equal(punchDue(actor,2.01),3);
});
test('90 dragon ground spikes and mouth-origin cat elements use actual hit geometry',()=>{
 const ground=groundBreath({x:600,y:100});assert(breathHit(ground,{x:630,y:100}));assert(!breathHit(ground,{x:80,y:100}));
 const beam=catBreath({x:120,y:150,face:0},{x:400,y:150},0);assert.equal(beam.x,144);assert(breathHit(beam,{x:400,y:150}));assert(!breathHit(beam,{x:110,y:150}));
 assert.equal(catBreath({x:100,y:100},{x:400,y:100},1).x,400);
});
test('90 online punch requires equipment, deals exact 30 million on a nearby arcade target and preserves facing',async()=>{
 const a=await setup('coop','mixed'),q=a.store.getProfile(a.a.profileToken);
 q.tech=[PUNCH_NAME,null,null,null,null,null,null];q.hp=1000000;await a.act(a.a,'start');
 await a.mutate(r=>{let p=r.players[0];p.x=480;p.y=250;r.enemies=[{id:'punch-target',kind:'human',human:9,x:535,y:250,hp:50000000,max:50000000,shoot:999}];r.spawnAt=999;});
 await a.act(a.a,'tick',{commands:['punch']});for(let i=0;i<10;i++){a.next(100);await a.act(a.a,'tick')}
 let s=(await a.act(a.a,'tick')).body;assert.equal(s.enemies[0].hp,20000000);
 await a.mutate(r=>{r.players[0].gear.tech=Array(7).fill(null);r.players[0].punchStart=null;r.players[0].punchTicks=100});
 await a.act(a.a,'tick',{commands:['punch'],dx:1});a.next(200);s=(await a.act(a.a,'tick',{dx:1})).body;assert.equal(s.enemies[0].hp,20000000);assert.equal(s.players[0].face,0);assert(s.players[0].moving);
});
test('90 reserved creator name requires code on lobby, create and join; verified gift only',async()=>{
 let a=await setup();
 for(const d of [{action:'globalPoll',name:'이승호'},{action:'create',name:'이승호',mode:'coop'},{action:'join',name:'이승호',code:a.a.code}]){
  assert.equal((await a.call(d)).status,403);assert.equal((await a.call({...d,creatorCode:'000000'})).status,403);
 }
 const code=process.env.SUPER_CAT_CREATOR_TEST_CODE;
 if(!code)return;
 let c=(await a.call({action:'globalPoll',name:'이승호',creatorCode:code})).body;assert(c.chatToken);assert.equal(a.store.getProfile(c.profileToken).creatorVerified,true);
 let friend=(await a.call({action:'globalPoll',name:'친구'})).body;
 assert.equal((await a.call({action:'globalCreator',chatToken:friend.chatToken,punch:true})).status,403);
 let grant=await a.call({action:'globalCreator',chatToken:c.chatToken,punch:true});assert.equal(grant.status,200);assert.equal(grant.body.bag.at(-1).name,PUNCH_NAME);
 let gift=await a.call({action:'globalGift',chatToken:c.chatToken,source:'online',giftKind:'item',index:0,itemName:PUNCH_NAME,itemKind:'tech',giftId:'punch_gift_test_90',targetId:friend.me.id});assert.equal(gift.status,200);assert.equal(a.store.getProfile(friend.profileToken).bag[0].name,PUNCH_NAME);
 await a.call({action:'globalCreator',chatToken:c.chatToken});assert.equal(a.store.getProfile(c.profileToken).atk,100000);
 assert.equal((await a.call({action:'create',mode:'coop',name:'이승호',profileToken:c.profileToken})).status,200);
});

import {freeCatStep} from './rules92.mjs';
test('91 autonomous cats approach distant enemies, evade close enemies, roam without enemies, and respect immobilization',()=>{
 const owner={x:900,y:450,hp:100},enemy={x:140,y:100,hp:100000},a={x:500,y:340,hp:100};
 for(let i=0;i<60;i++)freeCatStep(a,enemy,[a,owner],1/60,i/60,160,()=>.3);
 assert(a.x<410&&a.y<320);assert(a.moving&&Number.isFinite(a.face));assert(Math.hypot(a.x-owner.x,a.y-owner.y)>500);
 a.x=170;a.y=100;a.aiVX=a.aiVY=0;for(let i=0;i<40;i++)freeCatStep(a,enemy,[a,owner],1/60,3+i/60,160,()=>.7);assert(Math.hypot(a.x-enemy.x,a.y-enemy.y)>65);
 const idle={x:480,y:270,hp:100};for(let i=0;i<60;i++)freeCatStep(idle,null,[idle],1/60,i/60,160,()=>.1);assert(Math.hypot(idle.x-480,idle.y-270)>75);
 idle.rootUntil=4;const x=idle.x,y=idle.y;freeCatStep(idle,null,[],.1,2);assert.equal(idle.x,x);assert.equal(idle.y,y);assert.equal(idle.moving,false);
 const border={x:22,y:22,hp:100};for(let i=0;i<90;i++)freeCatStep(border,{x:0,y:0,hp:100},[],1/60,i/60);assert(border.x>=22&&border.x<=938&&border.y>=22&&border.y<=518);
});
test('91 multiplayer allied cats independently pursue, fire, and synchronize their own positions',async()=>{
 const {store,a,b,act,next,mutate}=await setup('coop','mixed');let q=store.getProfile(a.profileToken);q.companion=true;q.summoner=true;q.hp=10000;await act(a,'start');
 await mutate(r=>{r.players[0].x=900;r.players[0].y=490;r.players[1].x=880;r.players[1].y=460;r.enemies=[{id:'base',kind:'human',human:9,x:160,y:150,hp:10000000,max:10000000,shoot:999}];r.spawnAt=999;r.allies.forEach((z,i)=>{z.x=650+i*30;z.y=320+i*30;z.shot=0})});
 let s;
 for(let i=0;i<10;i++){next(100);s=(await act(a,'tick')).body}
 assert(s.allies.every(z=>z.x<630&&z.moving&&Number.isFinite(z.face)));assert(s.shots.some(z=>z.style==='ally'||z.style==='missile'));assert.equal(s.players[0].x,900);
 let peer=(await act(b,'tick')).body;assert.deepEqual(peer.allies,s.allies);
});
test('91 Kronos movement and spell animation are synchronized without reducing HP or changing skills',async()=>{
 const {a,act,next,mutate}=await setup('coop','boss:16');await act(a,'start');
 await mutate(r=>{r.players[0].x=650;r.players[0].y=350;r.players[1].x=940;r.players[1].y=500;r.players.forEach(p=>p.guard=999);r.enemies[0].x=200;r.enemies[0].y=200;r.enemies[0].specialNext=0;});
 next(100);const s=(await act(a,'tick')).body,e=s.enemies.find(e=>e.type===16);assert.equal(e.max,250000000);assert(e.kronosMoving);assert.equal(e.kronosFace,1);assert(e.kronosCast>s.elapsed);assert.equal(e.kronosKind,0);assert(e.x>200);
});

test('91 offline original Kronos art is embedded as a full PNG sprite sheet',()=>{
 const m=html.match(/id="kronosSprite91"[^>]*src="data:image\/png;base64,([A-Za-z0-9+/=]+)"/);
 assert(m);const buf=Buffer.from(m[1],'base64');assert.equal(buf.subarray(1,4).toString(),'PNG');assert.equal(buf.readUInt32BE(16),1247);assert.equal(buf.readUInt32BE(20),1261);
});

import {godMovePose92,godSwingPose92,godCastPose92,godPose92} from './rules92.mjs';
test('92 deity sprite animation states do not change combat positions or stats',()=>{
 const b={x:100,y:100,hp:12345,type:4},t={x:400,y:200};
 godMovePose92(b,t,Math.hypot(300,100),25,0);
 assert.equal(b.godMoving,true);assert.equal(b.godFace,1);assert.equal(godPose92(b,.1),1);
 godSwingPose92(b,1);assert.equal(godPose92(b,1.18),2);
 godCastPose92(b,2,'포도탄');assert.equal(godPose92(b,2.1),3);assert.equal(b.godSpell,'포도탄');
 assert.equal(b.hp,12345);assert.equal(b.x,100);assert.equal(b.y,100);
});
test('92 all twelve mythic boss visual states synchronize in real multiplayer combat',async()=>{
 for(let type=4;type<16;type++){
  const {store,a,act,next,mutate}=await setup('coop','boss:'+type,'original');
  const profile=store.getProfile(a.profileToken);profile.hp=100000;await act(a,'start');
  await mutate(r=>{r.players.forEach((p,i)=>{p.x=700+i*120;p.y=400;p.guard=1000});const e=r.enemies[0];e.x=180;e.y=120;e.specialNext=999;});
  next(100);let s=(await act(a,'tick')).body;
  let e=s.enemies.find(o=>o.type===type);assert(e.godMoving,'moving '+type);assert.equal(e.godFace,1);const max=e.max;
  await mutate(r=>{const e=r.enemies[0];e.specialNext=0;e.shoot=0;r.players[0].x=e.x+70;r.players[0].y=e.y;});
  next(100);s=(await act(a,'tick')).body;e=s.enemies.find(o=>o.type===type);
  assert(e.godCast>s.elapsed,'casting '+type);assert(e.godSwing>s.elapsed,'strike '+type);assert(typeof e.godSpell==='string');assert.equal(e.max,max);
 }
});

// 93: run the actual 3D renderer with isolated offscreen contexts.
function loadModel93(){
 const code=html.slice(html.indexOf('// SUPER CAT 96: true 3-dimensional'),html.indexOf('// END SC93_MODEL_RENDERER'));
 const calls={canvas:0,draw:0,poly:0,transform:0};
 const makeCtx=()=>({save(){},restore(){},translate(){},scale(){},ellipse(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){calls.poly++},stroke(){},clip(){},transform(){calls.transform++},setTransform(){},drawImage(){calls.draw++},getImageData(x,y,w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(){}});
 const main=makeCtx();
 const sandbox=vm.createContext({document:{createElement(){calls.canvas++;const ctx=makeCtx();return {getContext(){return ctx}}}},main,calls});
 vm.runInContext(code,sandbox);return {main,calls,run:s=>vm.runInContext(s,sandbox)};
}
test('93 animal meshes have real XYZ vertices, articulated legs, direction-dependent projection',()=>{
 const {run}=loadModel93();
 for(const kind of ['cat','chicken','mouse','wolf']){
  const spec=JSON.stringify(kind);
  const a=run('sc93Mesh('+spec+', "#b98551",0,true)'),b=run('sc93Mesh('+spec+', "#b98551",Math.PI/2,true)');
  const z=a.flatMap(f=>f.v.map(v=>v[2]));assert(a.length>200);assert(Math.max(...z)-Math.min(...z)>20);assert(a.every(f=>f.v.every(v=>v.length===3&&v.every(Number.isFinite))));assert.notDeepEqual(a,b);
 }
 assert.notDeepEqual(run('sc93ReliefVertex(100,50,200,200,0)'),run('sc93ReliefVertex(100,50,200,200,.3)'));
});
test('93 projected animal frames use offscreen geometry and reuse cached images',()=>{
 const {run,calls}=loadModel93();
 for(const kind of ['cat','chicken','mouse','wolf']){const k=JSON.stringify(kind);assert(run('sc93Animal(main,'+k+',100,100,48,0,undefined,0,true)'));assert(run('sc93Animal(main,'+k+',100,100,48,0,undefined,Math.PI/2,true)'));}
 assert.equal(calls.canvas,8);assert(calls.poly>1000);const canvasCount=calls.canvas,polyCount=calls.poly;
 assert(run("sc93Animal(main,'cat',200,150,48,0,undefined,0,true)"));assert.equal(calls.canvas,canvasCount);assert.equal(calls.poly,polyCount+1);assert(calls.draw>=9);
});
test('93 deity relief uses textured triangle geometry, every original atlas remains embedded, and caches pose',()=>{
 const {run,calls}=loadModel93();
 assert(run("sc93DrawRelief(main,{},[10,10,220,400,120,400,.32],1,'god4:idle')"));
 assert(calls.transform>=100);assert(calls.draw>=100);let n=calls.transform;
 assert(run("sc93DrawRelief(main,{},[10,10,220,400,120,400,.32],1,'god4:idle')"));
 assert.equal(calls.transform,n);
 for(let i=0;i<6;i++){const m=html.match(new RegExp('id="godAtlas92_'+i+'"[^>]+src="data:image/webp;base64,([^"]+)"'));assert(m);const buf=Buffer.from(m[1],'base64');assert.equal(buf.subarray(0,4).toString(),'RIFF');assert.equal(buf.subarray(8,12).toString(),'WEBP')}
 assert(html.includes("sc93DrawRelief(ctx,image,art.poses[pose]"));assert(html.includes("sc93DrawRelief(ctx,sprite,KRONOS_POSES91[name]"));
});

test('94 existing species totals unlock chicken king without 300 additional mixed kills',()=>{
 const ctx=vm.createContext({});vm.runInContext(between('function migrateMixedProgress(q)','migrateMixedProgress(save);')+'\n'+between('const stageGroups=','function stageName(id)'),ctx);
 const run=expr=>vm.runInContext(expr,ctx);
 assert.equal(run('var save=migrateMixedProgress({birdKills:100,mouseKills:199,mixedKills:0});stageUnlocked(21)'),false);
 assert.equal(run('save.mouseKills++;stageUnlocked(21)'),true);
 assert.equal(run('stageUnlocked(22)'),false);
 assert.equal(run('save.chickenKingClear=true;stageUnlocked(22)'),true);
 assert.equal(run('save=JSON.parse(JSON.stringify(save));migrateMixedProgress(save);stageUnlocked(21)&&stageUnlocked(22)'),true);
 assert.equal(run('save.mouseKingClear=true;stageUnlocked(23)'),true);
 assert.equal(run('save={birdKills:0,mouseKills:300,mixedKills:0};stageUnlocked(21)'),true);
 assert.equal(run('save={birdKills:0,mouseKills:0,mixedKills:300};stageUnlocked(21)'),true);
});
test('94 dedicated event code affects both independent rooms, expires and does not stack with holidays',async()=>{
 const store=new MemoryStore();let now=Date.parse('2026-10-31T03:00:00Z');
 const call=d=>handle(d,store,now);
 const set=(name,creatorCode,enabled=true)=>call({action:'creatorEventSet',name,creatorCode,enabled});
 assert.equal((await set('이승호','000000')).status,403);
 assert.equal((await set('다른 이름',process.env.SUPER_CAT_EVENT_TEST_CODE||'000000')).status,403);
 assert.equal((await call({action:'creatorEventStatus'})).body.event,null);
 const code=process.env.SUPER_CAT_EVENT_TEST_CODE;if(!code)return;
 const a=(await call({action:'create',mode:'coop',stage:'mouse',name:'A'})).body,b=(await call({action:'create',mode:'coop',stage:'mouse',name:'B'})).body;
 const act=(p,action,more={})=>call({code:p.code,id:p.id,token:p.token,action,...more});
 await act(a,'start');await act(b,'start');
 let activated=await set('이승호',code);assert.equal(activated.status,200);const until=activated.body.event.until;
 assert.equal(until,now+1800000);assert.equal((await call({action:'creatorEventStatus'})).body.event.multiplier,2);
 now+=1000;assert.equal((await set('이승호',code)).body.event.until,until);
 for(const room of [a,b]){
  const row=await store.load(room.code,now),r=JSON.parse(row.state);r.last=now;
  Object.assign(r.players[0],{x:480,y:250,atk:1000});Object.assign(r.enemies[0],{species:2,x:480,y:230,hp:1,kind:'normal',shoot:999,change:999,angle:0});await store.save(r,row.rev,now);
  await act(room,'tick',{attack:true});now+=140;
  const s=(await act(room,'tick',{attack:true})).body;
  assert.equal(s.festival.id,'creator');assert.equal(s.profile.points,120);assert.equal(s.profile.totalKills,1);
 }
 assert.equal((await set('이승호',code,false)).body.event,null);assert.equal((await act(a,'tick')).body.festival.id,'halloween');
 assert.equal((await set('이승호',code)).status,200);now+=1800001;assert.equal((await call({action:'creatorEventStatus'})).body.event,null);
 const creator=await call({action:'globalPoll',name:'이승호',creatorCode:code});assert.equal(creator.status,200);
});
test('94 punch animated paws use distinct 3D attack frames and one-second end',()=>{
 const {run,calls}=loadModel93();
 const normal=run("sc93Mesh('cat','#b98551',0,false,false)"),punch=run("sc93Mesh('cat','#b98551',0,false,true)");
 assert.notDeepEqual(normal,punch);assert(Math.max(...punch.flatMap(f=>f.v.map(v=>v[0])))>Math.max(...normal.flatMap(f=>f.v.map(v=>v[0]))));
 assert(run("sc93Animal(main,'cat',100,100,48,0,undefined,0,false,0.05)"));
 assert(run("sc93Animal(main,'cat',100,100,48,0,undefined,0,false,0.10)"));assert.equal(calls.canvas,2);
 assert(run("sc93Animal(main,'cat',100,100,48,0,undefined,0,false,0.10)"));assert.equal(calls.canvas,2);
 const cx=vm.createContext({});vm.runInContext(between('function punchPhase94(', '\nfunction drawRoundResult'),cx);
 assert.equal(vm.runInContext('punchPhase94({punchStart:5},5)',cx),0);
 assert.equal(vm.runInContext('punchPhase94({punchStart:5},6)',cx),-1);
 assert.equal(vm.runInContext('punchPhase94({punchStart:null},5)',cx),-1);
 assert(html.includes('paintOnlineArena94({...s,elapsed:t})'));
});

import {bossReward95,BOSS_REWARDS95,startTimeStop95,timeStopTicks95} from './rules92.mjs';
test('95 rewards and Kronos name-based strengths; exactly 20 universal time-stop ticks',()=>{
 assert.deepEqual(BOSS_REWARDS95,[1500,2000,2500,3000,5000,6000,7000,8000,9000,10000,10500,11000,11500,12000,12500,13000,15000]);
 assert.equal(KRONOS_SKILLS[0].name,'시간 멈춤');assert.equal(CATALOG.divine[144].name,'시간 멈춤');assert.equal(KRONOS_SKILLS[0].radius,Infinity);
 assert(KRONOS_SKILLS.some(z=>z.damage>50));assert(KRONOS_SKILLS.some(z=>z.damage===50));assert(KRONOS_SKILLS.some(z=>z.damage>1&&z.damage<50));
 assert(KRONOS_SKILLS.filter(z=>[4,5,6].includes(z.kind)).every(z=>z.damage===0));
 const st=startTimeStop95('caster',1);assert.equal(timeStopTicks95(st,1.49),0);assert.equal(timeStopTicks95(st,1.5),1);assert.equal(timeStopTicks95(st,11),19);assert.equal(timeStopTicks95(st,30),0);
});
test('95 time stop freezes enemies, friendly players and hostile projectiles, with fixed damage',async()=>{
 const {store,a,b,act,next,mutate}=await setup('coop','all');
 const q=store.getProfile(a.profileToken);q.divineOwned=[144];q.divineSlots[0]=144;q.hp=100;
 await act(a,'start');await mutate(r=>{
  r.players[0].x=120;r.players[0].y=260;r.players[1].x=600;r.players[1].y=400;r.players[1].dx=1;
  r.spawnAt=999;r.nextBoss=999;r.enemies=[{id:'freeze-target',x:850,y:60,kind:'human',human:9,hp:100,max:100,shoot:999}];
  r.shots=[{x:800,y:100,vx:-100,vy:0,life:2,hostile:true,damage:10,radius:10}];
 });
 let s=(await act(a,'tick',{commands:['d0'],dx:1})).body;
 assert.equal(s.timeStop.caster,a.id);const x=s.players[1].x,px=s.players[0].x;
 for(let i=0;i<20;i++){next(500);s=(await act(a,'tick',{dx:1})).body;await act(b,'tick',{dx:1,attack:true,commands:['fast']});}
 assert.equal(s.enemies[0].hp,80);assert.equal(s.enemies[0].x,850);assert.equal(s.players[1].x,x);assert(s.players[0].x>px);
 assert.equal(s.shots[0].x,800);next(250);s=(await act(a,'tick')).body;assert(s.players[1].x>x);assert(s.shots[0].x<800);
});
test('96 first and repeat online boss rounds end at one kill; union requires all four',async()=>{
 for(const stage of ['boss:0','boss:1','boss:2','boss:3','boss:4','boss:15','boss:16','chickenKing','mouseKing','union']){
  const {a,act,next,mutate}=await setup('coop',stage);
  for(let attempt=1;attempt<=2;attempt++){
   await act(a,'start');
   if(stage==='union'){
    await mutate(r=>{r.enemies[0].hp=0});next(100);
    let s=(await act(a,'tick')).body;assert.equal(s.status,'playing');assert.equal(s.enemies.filter(e=>e.kind==='dragon').length,3);
   }
   await mutate(r=>{for(const e of r.enemies)if(e.king||e.kind==='dragon')e.hp=0});next(100);
   let s=(await act(a,'tick')).body;assert.equal(s.status,'won',stage+' attempt '+attempt);assert.equal(s.round,attempt);
   assert(!s.enemies.some(e=>e.kind==='dragon'||e.king));
   next(6000);s=(await act(a,'tick')).body;assert.equal(s.status,'won');
   await act(a,'lobby');
  }
 }
});
test('95 dragon mesh has depth and real multi-jointed wings, all four colors rendered',()=>{
 const code=html.slice(html.indexOf('// SUPER CAT 96: true 3-dimensional'),html.indexOf('// END SC93_MODEL_RENDERER'));
 const cx=vm.createContext({Math});vm.runInContext(code,cx);
 const m=vm.runInContext("sc93Mesh('dragon','#487fbd',0,true)",cx);
 assert(m.length>700);const p=m.flatMap(f=>f.v);assert(Math.max(...p.map(v=>v[2]))>40);assert(Math.max(...p.map(v=>v[1]))>40);assert(Math.min(...p.map(v=>v[1]))< -40);
 assert.notEqual(JSON.stringify(vm.runInContext("sc93Mesh('dragon','#487fbd',0,true)",cx)),JSON.stringify(vm.runInContext("sc93Mesh('dragon','#487fbd',Math.PI/2,true)",cx)));
 assert(html.includes("sc93Animal(ctx,'dragon',b.x,b.y,90"));
});
test('95 Kronos enemy time stop freezes both players and still applies exactly 20 HP loss',async()=>{
 const {a,b,act,next,mutate}=await setup('coop','boss:16');
 await act(a,'start');await mutate(r=>{
  r.players.forEach((p,i)=>{p.x=650+i*50;p.y=350;p.hp=p.max=100;p.guard=999;p.dx=1;});
  r.enemies[0].x=100;r.enemies[0].y=100;r.enemies[0].specialNext=0;r.enemies[0].shoot=999;
 });
 next(20);let s=(await act(a,'tick',{dx:1})).body;assert.equal(s.timeStop.caster,s.enemies[0].id);
 const positions=s.players.map(p=>p.x);
 for(let i=0;i<20;i++){next(500);s=(await act(a,'tick',{dx:1,attack:true})).body;await act(b,'tick',{dx:1,attack:true});}
 assert.deepEqual(s.players.map(p=>p.hp),[80,80]);assert.deepEqual(s.players.map(p=>p.x),positions);
});
