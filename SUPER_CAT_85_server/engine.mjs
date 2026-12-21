import {festivalAt,attendanceView,claimAttendance} from './events.mjs';
import {CATALOG as C} from './catalog.mjs';
const MODES={coop:4,pvp:10,survival:10}, W=960,H=540;
const COLORS=['#f5aa63','#81c9ff','#e89ef3','#a2e27f','#ffd365','#f88d93','#b5a8ff','#6ee0d2','#f1f1f1','#c9a27c'];
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n)),rand=(a,b)=>a+Math.random()*(b-a),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),uid=()=>crypto.randomUUID(), codeNew=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),v=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v%32]).join('');
const isBoss=e=>['boss','goldboss','super','dragon','king'].includes(e.kind), isGreen=e=>['green','goldgreen'].includes(e.kind);
const alive=r=>r.players.filter(p=>p.hp>0), targets=r=>[...alive(r),...r.allies.filter(a=>a.hp>0)];
function nearest(p,ts){let d=Infinity,t=null;for(const q of ts)if(q.hp>0&&dist(p,q)<d){d=dist(p,q);t=q}return t}
class ApiError extends Error{constructor(message,status=400){super(message);this.status=status}}
const fail=(m,s)=>{throw new ApiError(m,s)};
function newProfile(name,token){return {token,name,points:100,atk:1,speed:0,hp:0,rate:0,dodge:0,owned:[],divineOwned:[],divineSlots:Array(10).fill(null),bag:[],tech:['고양이 털뭉치',null,null,null,null,null,null],basic:'할퀴기',armor:[null,null,null,null],companion:false,summoner:false,totalKills:0,wins:0,rounds:0};}
const nameClean=v=>String(v||'고양이').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,18)||'고양이';
export class MemoryStore{
 constructor({profiles={}}={}){this.rows=new Map();this.profiles=new Map(Object.entries(profiles));this.globalClients=new Map();this.globalMessages=[];this.globalRevision=0;this.globalSendTimes=[];}
 profile(token,name){let p=typeof token==='string'&&this.profiles.get(token);if(!p){if(this.profiles.size>=5000)fail('프로필 한도에 도달했습니다.',503);p=newProfile(name,uid());this.profiles.set(p.token,p)}p.name=name;return p}
 getProfile(token){return this.profiles.get(token)}
 async create(r,now){for(const [k,v] of this.rows)if(v.expires<now)this.rows.delete(k);if(this.rows.has(r.code))return false;if(this.rows.size>=150)fail('방이 너무 많습니다. 잠시 후 다시 시도하세요.',503);this.rows.set(r.code,{state:JSON.stringify(r),rev:0,expires:now+120000});return true}
 async load(code,now){let v=this.rows.get(code);return v&&v.expires>=now?{...v}:null}
 async save(r,rev,now){let v=this.rows.get(r.code);if(!v||v.rev!==rev)return false;this.rows.set(r.code,{state:JSON.stringify(r),rev:rev+1,expires:now+(r.players.length?120000:0)});return true}
 rank(){return [...this.profiles.values()].filter(p=>p.rounds||p.totalKills).sort((a,b)=>b.wins-a.wins||b.totalKills-a.totalKills||b.points-a.points).slice(0,20).map(({name,wins,totalKills,rounds},i)=>({rank:i+1,name,wins,totalKills,rounds}))}
}
// One global lobby channel, independent of private battle-room sessions.
const GLOBAL_TTL=45000, GLOBAL_MAX_CLIENTS=500, GLOBAL_MAX_MESSAGES=60;
// Public IDs are distinct from secret profile and chat tokens.
function chatProfile(q){q.publicId ||= uid();q.giftReceipts ||= [];q.singleInbox ||= [];q.giftNotices ||= [];return q}
function giftItem(raw){
 if(!raw||typeof raw!=='object'||typeof raw.name!=='string')return null;
 if(raw.kind==='basic'&&C.basic.includes(raw.name))return {kind:'basic',name:raw.name};
 if(raw.kind==='armor'){const a=C.armor.find(v=>v.name===raw.name);return a?{kind:'armor',name:a.name,part:a.part,hp:a.hp}:null}
 if(raw.kind==='tech'){const [n,p,...rest]=raw.name.split(' ×');if(!rest.length&&C.tech.includes(n)&&(p===undefined||['고양이 털뭉치','바늘 날리기','리퍼','폭탄'].includes(n)&&['3','9'].includes(p)))return {kind:'tech',name:raw.name}}
 return null;
}
function giftTo(data,store,c,now){
 const q=chatProfile(store.getProfile(c.profile));
 const id=typeof data.giftId==='string'?data.giftId:'';
 if(!/^[a-zA-Z0-9_-]{12,80}$/.test(id))fail('잘못된 선물 요청');
 const receipt=q.giftReceipts.find(v=>v.id===id);if(receipt)return receipt;
 const recipient=[...store.globalClients.values()].find(v=>v.publicId===data.targetId&&now-v.seen<=GLOBAL_TTL);
 if(!recipient||recipient.profile===c.profile)fail('접속 중인 다른 친구를 선택하세요.',409);
 const other=chatProfile(store.getProfile(recipient.profile));const source=data.source==='single'?'single':'online';
 if(!['points','item'].includes(data.giftKind))fail('선물 종류를 선택하세요.');
 let amount=0,item=null,index=-1;
 if(data.giftKind==='points'){
  amount=data.amount;if(!Number.isSafeInteger(amount)||amount<=0||amount>1e12)fail('1~1조 P 사이로 입력하세요.');
  if(source==='online'&&(q.points<amount||other.points>1e12-amount))fail('보유 포인트 또는 받는 친구의 한도를 확인해 주세요.');
 }else{
  if(source==='online'){index=data.index;if(!Number.isInteger(index)||index<0||index>=q.bag.length)fail('보관함에서 아이템을 선택하세요.');item=giftItem(q.bag[index]);if(!item||item.name!==data.itemName||item.kind!==data.itemKind)fail('보관함이 변경됐습니다. 다시 선택해 주세요.',409);if(other.bag.length>=300)fail('친구의 보관함이 가득 찼습니다.',409);}
  else {item=giftItem(data.item);if(!item)fail('올바른 아이템을 선택하세요.');}
 }
 if(source==='single'&&other.singleInbox.length>=100)fail('친구의 미수령 선물이 가득 찼습니다.',409);
 if(now-(c.lastGift??-Infinity)<1000)fail('잠시 후 다시 시도하세요.',429);
 c.lastGift=now;
 const description=amount?amount.toLocaleString('ko-KR')+' P':item.name;
 const record={id,from:q.name,to:other.name,at:now,source,amount,item,description};
 if(source==='online'){if(amount){q.points-=amount;other.points+=amount}else{q.bag.splice(index,1);other.bag.push(item)}}
 else other.singleInbox.push({...record,id:q.publicId+':'+id});
 other.giftNotices.push({...record,id:q.publicId+':'+id});other.giftNotices=other.giftNotices.slice(-20);
 q.giftReceipts.push(record);q.giftReceipts=q.giftReceipts.slice(-500);
 return record;
}
function globalChat(data,store,now){
 for(const [key,c] of store.globalClients)if(now-c.seen>GLOBAL_TTL)store.globalClients.delete(key);
 const action=data.action,token=typeof data.chatToken==='string'?data.chatToken:'';
 let c=store.globalClients.get(token);const newClient=!c;
 if(action==='globalLeave'){if(c)store.globalClients.delete(token);return {ok:true};}
 if(action==='globalPoll'){
  if(!c){
   const name=typeof data.name==='string'?data.name.replace(/[\u0000-\u001f\u007f]/g,'').trim():'';
   if(!name)fail('채팅을 사용하려면 이름을 만들어 주세요.');
   if(store.globalClients.size>=GLOBAL_MAX_CLIENTS)fail('전체 채팅방이 가득 찼습니다.',503);
   const q=chatProfile(store.profile(data.profileToken,nameClean(name)));
   c={token:uid(),profile:q.token,publicId:q.publicId,name:q.name,seen:now,lastSend:-Infinity};
   store.globalClients.set(c.token,c);
  }
  c.seen=now;
 }else{
  if(!c)fail('전체 채팅에 다시 접속하세요.',401);
  const q=chatProfile(store.getProfile(c.profile));c.seen=now;
  if(action==='globalSend'){
   const msg=typeof data.text==='string'?data.text.replace(/[\u0000-\u001f\u007f]/g,' ').trim():'';
   if(!msg||Array.from(msg).length>140)fail('메시지는 1~140자로 작성하세요.');
   if(now-c.lastSend<2000)fail('2초 후 다시 보내 주세요.',429);
   store.globalSendTimes=store.globalSendTimes.filter(t=>now-t<1000);
   if(store.globalSendTimes.length>=15)fail('채팅이 많습니다. 잠시 뒤 보내 주세요.',429);
   c.lastSend=now;store.globalSendTimes.push(now);
   store.globalMessages.push({id:uid(),name:c.name,text:msg,at:now});
   if(store.globalMessages.length>GLOBAL_MAX_MESSAGES)store.globalMessages.shift();
   store.globalRevision++;
  }else if(action==='globalGift'){const gift=giftTo(data,store,c,now);return {gift,points:q.points,bag:q.bag}}
  else if(action==='globalAck'){
   const ids=new Set(Array.isArray(data.ids)?data.ids.filter(v=>typeof v==='string').slice(0,100):[]);
   q.singleInbox=q.singleInbox.filter(v=>!ids.has(v.id));return {ok:true};
  }
 }
 const q=chatProfile(store.getProfile(c.profile));
 const peers=[...new Map([...store.globalClients.values()].map(v=>[v.publicId,{id:v.publicId,name:v.name}])).values()];
 return {chatToken:c.token,profileToken:q.token,onlineCount:peers.length,revision:store.globalRevision,me:{id:q.publicId,name:c.name,points:q.points,bag:q.bag,attendance:attendanceView(q,now)},peers,singleInbox:q.singleInbox,gifts:q.giftNotices,...(newClient||data.revision!==store.globalRevision?{messages:store.globalMessages}: {})};
}
const profileView=q=>{const {token,publicId,giftReceipts,singleInbox,giftNotices,...p}=q;return p};
const power=(p,n)=>p.tech.filter(a=>a?.split(' ×')[0]===n).reduce((s,a)=>s+(Number(a.split(' ×')[1])||1),0);
const level=(n,min=0,max=1000000)=>typeof n==='number'&&Number.isFinite(n)?clamp(Math.floor(n),min,max):min;
function cleanSingle(data){
 if(!data||typeof data!=='object'||Array.isArray(data))return null;
 const ids=(v,max)=>Array.isArray(v)?[...new Set(v.slice(0,500).filter(x=>Number.isInteger(x)&&x>=0&&x<max))]:[];
 const slots=(v,n,fn)=>Array.from({length:n},(_,i)=>Array.isArray(v)?fn(v[i],i):null);
 const tech=v=>{if(typeof v!=='string')return null;const [name,m,...rest]=v.split(' ×');if(rest.length||!C.tech.includes(name))return null;if(m===undefined)return name;if(!['고양이 털뭉치','바늘 날리기','리퍼','폭탄'].includes(name)||!['3','9'].includes(m))return null;return name+' ×'+m};
 const gear=data.gear&&typeof data.gear==='object'?data.gear:{},owned=ids(data.owned,C.abilities.length),divineOwned=ids(data.divineOwned,C.divine.length);
 return {atk:level(data.atk,1),speed:level(data.speed),hp:level(data.hp),rate:level(data.rate),dodge:level(data.dodgeUpgrade,0,16),owned,divineOwned,divineSlots:slots(data.divineSlots,10,v=>divineOwned.includes(v)?v:null),tech:slots(gear.tech,7,tech),basic:C.basic.includes(gear.basic)?gear.basic:null,armor:slots(gear.armor,4,(v,i)=>C.armor.some(a=>a.name===v&&a.part===i)?v:null),companion:data.companion===true,summoner:data.summoner===true};
}
function effectiveGrowth(p,q,r){
 const a=r.growthMode!=='online'?p.single:null;
 if(!a)return {...q,singleApplied:false};
 const first=p.loadout==='online'?q:a,second=first===q?a:q;
 // Choose one loadout to avoid duplicating equipment in two saves. Unlocked powers and stat levels are combined.
 const tech=first.tech.some(Boolean)?first.tech:second.tech;
 return {...q,atk:q.atk+a.atk-1,speed:q.speed+a.speed,hp:q.hp+a.hp,rate:q.rate+a.rate,dodge:Math.min(16,q.dodge+a.dodge),owned:[...new Set([...q.owned,...a.owned])],divineOwned:[...new Set([...q.divineOwned,...a.divineOwned])],divineSlots:first.divineSlots.map((v,i)=>v??second.divineSlots[i]),tech,basic:first.basic??second.basic,armor:first.armor.map((v,i)=>v??second.armor[i]),companion:q.companion||a.companion,summoner:q.summoner||a.summoner,singleApplied:true};
}
function attackRate(p){return (power(p.gear,'바람')?10*power(p.gear,'바람'):1/.22)*p.rate}
function publicStats(p){return {attack:p.atk,speed:p.speed*(1+power(p.gear,'물'))*(p.fast?2:1),attackRate:attackRate(p),maxHP:p.max,dodge:p.dodge*100}}
function buildStats(p,q,r){q=effectiveGrowth(p,q,r);p.gear=structuredClone({tech:q.tech,basic:q.basic,armor:q.armor,divineSlots:q.divineSlots,owned:q.owned,companion:q.companion,summoner:q.summoner});p.max=100+q.hp*5+50*power(p.gear,'땅')+q.armor.reduce((a,v)=>a+(C.armor.find(x=>x.name===v)?.hp||0),0);p.hp=p.max;p.atk=q.atk+10*power(p.gear,'불');p.speed=150+20*q.speed;p.rate=1+q.rate*.1;p.dodge=Math.min(.9,.1+.05*q.dodge);p.fast=false;p.bleed=false;p.guard=0;p.cd=Array(5).fill(0);p.divineCD=Array(10).fill(0);p.effects=Array(5).fill(0);p.nextShot=0;p.nextRing=0;p.dashAt=0;p.dashUntil=0;p.shiftAt=0;}
function makePlayer(name,now,q,r,data){const color=COLORS.find(c=>!r.players.some(p=>p.color===c))||COLORS[0];const p={id:uid(),token:uid(),profile:q.token,name, color,x:rand(100,860),y:rand(120,460),seen:now,dx:0,dy:0,attack:false,heal:false,kills:0,lastChat:0,pointsEarned:0,single:cleanSingle(data.singleGrowth),loadout:data.loadout==='online'?'online':'single'};buildStats(p,q,r);return p}
function state(r,p,store){return {revision:r.revision||0,code:r.code,mode:r.mode,stage:r.stage,bossHealth:r.bossHealth,festival:r.festival||null,growthMode:r.growthMode||'single',host:r.host,status:r.status,elapsed:r.elapsed,round:r.round,winner:r.winner,notice:r.notice?.until>r.elapsed?r.notice.text:'',players:r.players.map(({id,name,x,y,hp,max,kills,color,guard,pointsEarned})=>({id,name,x,y,hp,max,kills,color,guard,pointsEarned})),enemies:r.enemies.map(({id,x,y,hp,max,species,kind,boss,type,human,king,shoot})=>({id,x,y,hp,max,species,kind,boss,type,human,king,shoot})),shots:r.shots.map(({x,y,hostile,species,style})=>({x,y,hostile,species,style})),zones:r.zones.map(({x,y,radius,until,style,name,hostile})=>({x,y,radius,until,style,name,hostile})),allies:r.allies.map(({id,x,y,hp,max,owner,kind})=>({id,x,y,hp,max,owner,kind})),chat:r.chat,profile:profileView(store.getProfile(p.profile)),effective:{...p.gear,singleApplied:r.growthMode!=='online'&&!!p.single,loadout:p.loadout},stats:publicStats(p),cooldowns:p.divineCD.map(t=>Math.max(0,t-r.elapsed)),abilityCD:p.cd.map(t=>Math.max(0,t-r.elapsed))}}
function notice(r,text){r.notice={text,until:r.elapsed+2};}
function message(r,name,text,now){r.chat.push({id:uid(),name,text,at:now});r.chat=r.chat.slice(-35)}
function grant(store,p,points,kills=0){const q=store.getProfile(p.profile);if(!q)return;p.pointsEarned+=points;q.points=Math.min(1e12,q.points+points);q.totalKills+=kills}
function hit(r,t,d,owner,store,element){if(!t||t.hp<=0||!Number.isFinite(d)||d<=0)return false;if(t.profile){if(t.guard>r.elapsed||Math.random()<t.dodge)return false;}else{if((t.species===1||t.kind==='dragon')&&Math.random()<(t.kind==='dragon'?.2:.1))return false;if(t.type===4&&element==='바람')d*=2;if(t.guard>r.elapsed)d*=.25}
t.hp=Math.max(0,t.hp-d);if(owner?.profile&&power(owner.gear,'리퍼')&&Math.random()<.2)owner.hp=Math.min(owner.max,owner.hp+power(owner.gear,'리퍼'));
if(t.hp<=0&&owner?.profile){owner.kills++;if(r.enemies.includes(t)){r.kills++;const reward=(t.king?5000:t.kind==='dragon'?5000:({normal:5,gold:10,green:8,goldgreen:12,boss:50,goldboss:75,super:250,human:25}[t.kind]||5))*(t.species===2?2:1);grant(store,owner,reward*(r.festival?2:1),1);if(t.kind==='dragon'&&t.type<4){const q=store.getProfile(owner.profile);if(q.bag.length<300)q.bag.push({kind:'tech',name:['물','땅','불','바람'][t.type]})}if(Math.random()<.2)r.enemyBoost++;if(r.kills%10===0)for(const e of r.enemies)if(e.hp>0&&e.kind!=='dragon'&&!e.king){let extra=e.max*.1/(1+(r.kills/10-1)*.1);e.max+=extra;e.hp+=extra}}else grant(store,owner,50,1)}return true}
function enemyHurt(r,p,d,adapt=false){if(p.hp<=0||p.guard>r.elapsed)return false;if(p.profile&&Math.random()<p.dodge)return false;p.hp=Math.max(0,p.hp-d);if(adapt&&p.profile&&Math.random()<.2){p.atk++;p.dodge=Math.min(.9,p.dodge+.05)}return true}
function zone(r,x,y,radius,style,duration=.35,hostile=true,damage=0,name='',interval=1){if(r.zones.length>=120||!Number.isFinite(x+y))return;r.zones.push({x,y,radius,style,until:r.elapsed+duration,hostile,damage,next:r.elapsed+interval,interval,name})}
function area(r,origin,radius,d,store,owner=null,element=null){const a=owner?[...r.enemies,...(r.mode==='pvp'?alive(r).filter(p=>p.id!==owner.id):[])]:targets(r);for(const t of a)if(dist(origin,t)<radius+(owner&&origin===owner&&(t.kind==='dragon'||t.king)?50:0)){if(owner)hit(r,t,d,owner,store,element);else enemyHurt(r,t,d)}}
function enemyShot(r,e,t,speed,damage,style,radius=55,life=null,offset=0){if(r.shots.length>=320)return;let a=Math.atan2(t.y-e.y,t.x-e.x)+offset,d=dist(e,t);r.shots.push({x:e.x,y:e.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,life:life??Math.min(2,Math.max(.05,d/speed)),damage,hostile:true,species:e.species,style,radius})}
function playerShot(r,p,x,y,a,damage,style='fur',speed=560,element=null){if(r.shots.length>=320)return;r.shots.push({x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,life:3,damage,owner:p.id,hostile:false,style,element})}
function spawnAnimal(r,species,kind,child=false){if(r.enemies.length>=100)return;if(!kind){let u=Math.random();kind=u<1/3?'gold':species===1&&!child&&u<1/3+.1?'green':'normal'}if(kind==='green'&&Math.random()<1/3)kind='goldgreen';if(kind==='boss'&&Math.random()<1/3)kind='goldboss';const hp=({normal:20,gold:30,green:15,goldgreen:22.5,boss:100,goldboss:150,super:500}[kind]||20)*(1+Math.floor(r.kills/10)*.1);r.enemies.push({id:uid(),x:rand(40,920),y:rand(40,140),hp,max:hp,kind,species,boss:isBoss({kind}),angle:rand(0,6.28),change:0,hit:0,summon:r.elapsed+3,shoot:r.elapsed+rand(1,3)/(species===2?3:1)})}
function spawnHuman(r,n,x=rand(40,920),y=rand(40,140)){if(r.enemies.length>=100)return;let hp=[200,350,500,800,300,240,600][n-1];r.enemies.push({id:uid(),x,y,hp,max:hp,kind:'human',human:n,shoot:r.elapsed+rand(1,2)})}
function spawnKing(r,species){const hp=species===1?2500:3500;r.enemies.push({id:uid(),kind:'king',king:true,boss:true,species,x:480,y:110,hp,max:hp,shoot:r.elapsed+1,summon:r.elapsed+(species===1?5:3),attack:0});for(let i=0;i<10;i++)spawnAnimal(r,species,'normal',true)}
function spawnDragon(r,type){if(r.enemies.length>=100)return;const original=type===4?1200000:type>4?C.gods[type-5][0]:100000*5**type;const hp=r.bossHealth==='original'?original:Math.max(500,original/1000)*Math.max(1,r.players.length/2);r.enemies.push({id:uid(),kind:'dragon',boss:true,type,x:rand(100,860),y:100,hp,max:hp,shoot:r.elapsed+3,attack:0,specialNext:r.elapsed+4,specialIndex:0});notice(r,C.bossNames[type]+' 등장!')}
function spawnWave(r){if(r.stage==='humans'){for(let i=0;i<Math.min(10,100-r.enemies.length);i++)spawnHuman(r,(r.humanCount++%7)+1);return}const sp=()=>r.stage==='chicken'?1:r.stage==='mouse'?2:Math.random()<.5?1:2;for(let i=0;i<Math.min(8,1+Math.floor(r.kills/10),100-r.enemies.length);i++){if(r.stage==='all'&&r.elapsed>15&&Math.random()<Math.min(.35,.025+r.elapsed/1200)&&r.enemies.filter(e=>e.kind==='dragon').length<3){spawnDragon(r,Math.floor(rand(0,16)))}else if(r.stage==='all'&&Math.random()<.25)spawnHuman(r,Math.floor(rand(1,8)));else spawnAnimal(r,sp());}}
function begin(r,now,store){r.status='playing';r.round++;r.elapsed=0;r.last=now;r.spawnAt=3;r.nextBoss=1;r.superSpawned=false;r.enemies=[];r.shots=[];r.zones=[];r.allies=[];r.kills=0;r.enemyBoost=0;r.humanCount=0;r.winner='';r.notice=null;for(const p of r.players){const q=store.getProfile(p.profile);buildStats(p,q,r);p.x=rand(100,860);p.y=rand(200,460);p.kills=0;p.pointsEarned=0;p.dx=p.dy=0;p.attack=p.heal=false;q.rounds++;if(p.gear.companion)addAlly(r,p,'companion',Infinity);if(p.gear.summoner)addAlly(r,p,'summoner',Infinity)}if(r.stage.startsWith('boss:'))spawnDragon(r,+r.stage.slice(5));else if(r.stage==='chickenKing'||r.stage==='mouseKing')spawnKing(r,r.stage==='chickenKing'?1:2);else if(r.stage==='union')for(let i=0;i<4;i++)spawnDragon(r,i);else spawnWave(r);}
function finish(r,now,status,winners,store){r.status=status;r.restart=now+5000;r.winner=winners.map(p=>p.name).join(', ');r.shots=[];r.zones=[];for(const p of winners){const q=store.getProfile(p.profile);q.wins++;grant(store,p,100)}}
function addAlly(r,p,kind,duration){if(r.allies.filter(a=>a.owner===p.id).length>=20||r.allies.length>=70)return;const hp=kind==='companion'?200:kind==='summoner'?300:100;r.allies.push({id:uid(),owner:p.id,kind,x:p.x-35,y:p.y,hp,max:hp,until:Number.isFinite(duration)?r.elapsed+duration:1e9,shot:0,count:0,summon:r.elapsed+3,whirl:r.elapsed+5})}
const singleBossStage=r=>r.stage.startsWith('boss:')||['union','chickenKing','mouseKing'].includes(r.stage);
function attackTargets(r,p){return [...r.enemies,...(r.mode==='pvp'?alive(r).filter(t=>t.id!==p.id):[])]}
function cast(r,p,i,store){if(!Number.isInteger(i)||i<0||i>9||p.divineCD[i]>r.elapsed||p.hp<=0)return;const id=p.gear.divineSlots[i];if(id==null){if(i<7&&p.gear.tech[i]?.startsWith('폭탄')){p.divineCD[i]=r.elapsed+10;area(r,p,2000,50*power(p.gear,'폭탄'),store,p);zone(r,p.x,p.y,270,'explosion',.8,false,0,'폭탄')}return}const s=C.divine[id];if(!s)return;const n=s.name,j=s.j,k=s.k,b=nearest(p,attackTargets(r,p)),x=b?.x??p.x,y=b?.y??p.y;p.divineCD[i]=r.elapsed+10;if(/치유|재생/.test(n)){p.hp=Math.min(p.max,p.hp+p.max*.3);zone(r,p.x,p.y,85,'heal',1,false,0,n)}else if(/방패|방어|철벽|보호막|철갑|회피/.test(n)){p.guard=Math.max(p.guard,r.elapsed+3);zone(r,p.x,p.y,65,'shield',1,false,0,n)}else{if(/순간이동|대시|돌진|기습/.test(n)&&b){p.x=clamp(b.x-65,22,938);p.y=clamp(b.y,22,518)}const radius=k===11?320:170;area(r,{x,y},radius,Math.max(1000,p.atk*20)*(j+1)*(k===11?3:1),store,p,j===11?'바람':j===1||j===6?'불':null);zone(r,x,y,radius,j===11?'lightning':j===10?'water':j===1||j===6?'fire':j===0||j===3?'earth':'divine',1.1,false,0,n)}notice(r,p.name+' · '+n)}
function ability(r,p,i){if(!p.gear.owned.includes(i)||p.cd[i]>r.elapsed||p.hp<=0)return;p.cd[i]=r.elapsed+C.abilities[i].cooldown;if(i===0){p.effects[0]=r.elapsed+3;p.nextRing=0}if(i===1)p.effects[1]=r.elapsed+20;if(i===2)addAlly(r,p,'skill',60);if(i===3)p.guard=r.elapsed+10;if(i===4)p.hp=Math.min(p.max,p.hp+30);notice(r,p.name+' · '+C.abilities[i].name)}
function command(r,p,cmd,store){if(typeof cmd!=='string'||r.status!=='playing'||p.hp<=0)return;if(/^d[0-9]$/.test(cmd))cast(r,p,+cmd[1],store);else if(/^a[0-4]$/.test(cmd))ability(r,p,+cmd[1]);else if(cmd==='fast')p.fast=!p.fast;else if((cmd==='dash'||/^dash:(-1|0|1),(-1|0|1)$/.test(cmd))&&p.dashAt<=r.elapsed){const [dx,dy]=cmd==='dash'?[p.dx,p.dy||(!p.dx?-1:0)]:cmd.slice(5).split(',').map(Number);if(dx||dy){p.dashAt=r.elapsed+.8;p.dashUntil=r.elapsed+.18;p.dashX=dx;p.dashY=dy;notice(r,p.name+' · 대시!')}}else if(cmd==='ally'&&p.shiftAt<=r.elapsed){p.shiftAt=r.elapsed+30;addAlly(r,p,'shift',30)}}
function updatePlayer(r,p,dt,now,store){if(p.bleed)p.hp=Math.max(0,p.hp-2.5*dt);if(now-p.seen>750){p.dx=p.dy=0;p.attack=p.heal=false}const dx=p.dashUntil>r.elapsed?p.dashX:p.dx,dy=p.dashUntil>r.elapsed?p.dashY:p.dy,l=Math.max(1,Math.hypot(dx,dy));let v=p.speed*(1+power(p.gear,'물'))*(p.fast?2:1)*(p.dashUntil>r.elapsed?3:1);p.x=clamp(p.x+dx/l*v*dt,22,938);p.y=clamp(p.y+dy/l*v*dt,22,518);if(p.heal)p.hp=Math.min(p.max,p.hp+.5*dt);if(!p.attack)p.nextShot=r.elapsed;if(p.attack&&p.nextShot<=r.elapsed){const interval=1/attackRate(p),cycles=Math.max(1,Math.floor((r.elapsed-p.nextShot)/interval)+1);p.nextShot+=cycles*interval;const damage=p.atk*cycles;const b=nearest(p,attackTargets(r,p)),a=b?Math.atan2(b.y-p.y,b.x-p.x):-Math.PI/2,n=p.effects[1]>r.elapsed?10:1;for(const name of ['고양이 털뭉치','바늘 날리기'])if(power(p.gear,name))for(let j=0;j<n;j++)playerShot(r,p,p.x,p.y,a+(j-(n-1)/2)*.035,damage*power(p.gear,name),name==='바늘 날리기'?'needle':'fur',name==='바늘 날리기'?950:560);for(const [i,name] of ['물','땅','불','바람'].entries())if(b&&power(p.gear,name)){area(r,b,130,damage*power(p.gear,name),store,p,name);zone(r,b.x,b.y,130,['water','earth','fire','lightning'][i],.25,false)}area(r,p,({'할퀴기':65,'물기':95,'꼬리 휘두르기':140}[p.gear.basic]||65),damage,store,p)}if(p.effects[0]>r.elapsed&&p.nextRing<=r.elapsed){p.nextRing=r.elapsed+.1;for(let i=0;i<36;i++)playerShot(r,p,p.x,p.y,i*Math.PI/18+r.elapsed,p.atk,'fur')}}
function updateAlly(r,a,dt){let p=r.players.find(p=>p.id===a.owner&&p.hp>0);if(!p){a.hp=0;return}let d=dist(a,p)||1;if(d>45){a.x+=((p.x-a.x)/d)*160*dt;a.y+=((p.y-a.y)/d)*160*dt}let b=nearest(a,attackTargets(r,p));if(b&&a.shot<=r.elapsed){a.shot=r.elapsed+.25;a.count++;let missile=a.kind==='companion'&&a.count%3===0&&Math.random()<.5;playerShot(r,p,a.x,a.y,Math.atan2(b.y-a.y,b.x-a.x),p.atk*(missile?3:1),missile?'missile':'ally')}if(a.kind==='summoner'&&a.summon<=r.elapsed){a.summon=r.elapsed+3;addAlly(r,p,'recruit',1e9)}if(a.kind==='summoner'&&a.whirl<=r.elapsed){a.whirl=r.elapsed+5;for(let i=0;i<36;i++)playerShot(r,p,a.x,a.y,i*Math.PI/18,p.atk,'ally')}}
function updateEnemy(r,e,dt,store){const p=nearest(e,targets(r));if(!p)return;let dx=p.x-e.x,dy=p.y-e.y,d=Math.hypot(dx,dy)||1,a=Math.atan2(dy,dx);const move=(v,range)=>{if(d>range){e.x=clamp(e.x+dx/d*v*dt,20,940);e.y=clamp(e.y+dy/d*v*dt,20,520)}};
if(e.kind==='human'){const n=e.human,range=[55,55,220,220,270,300,210][n-1];move([90,110,95,120,55,180,85][n-1],range);if(r.elapsed>=e.shoot&&d<range+20){e.shoot=r.elapsed+[1,.8,1.2,.4,2,1.5,2][n-1];const dmg=[3,6,9,12,25,20,18][n-1];if(n<3){enemyHurt(r,p,dmg);zone(r,e.x,e.y,45,'impact',.2)}else enemyShot(r,e,p,360,dmg,n>=5?'shell':'bullet',n>=5?65:18,d/360)}return}
if(e.king){const mouse=e.species===2;move(mouse?600:300,55);while(r.elapsed>=e.shoot){e.shoot+=1/(mouse?10:5);let k=e.attack++%(mouse?3:4);const knock=t=>{let x=t.x-e.x,y=t.y-e.y,l=Math.hypot(x,y)||1;t.x=clamp(t.x+x/l*230,22,938);t.y=clamp(t.y+y/l*230,22,518)};if(k===0){for(const t of targets(r))if(dist(t,e)<105&&(t.guard||0)<=r.elapsed){t.hp=Math.max(0,t.hp-(mouse?25:15));if(mouse)t.bleed=true;knock(t)}notice(r,mouse?'물기 · 지속 피해!':'쪼기!')}else if(mouse){let radius=k===2?220:115;for(const t of targets(r))if(dist(e,t)<radius&&(t.guard||0)<=r.elapsed){t.hp=Math.max(0,t.hp-(k===2?85:35));if(k===1)knock(t)}zone(r,e.x,e.y,radius,k===2?'earth':'impact',.35);notice(r,k===2?'지진!':'꼬리 흔들기!')}else if(k===3){for(let j=0;j<24;j++)enemyShot(r,e,{x:e.x+1,y:e.y},330,5,'feather',12,2,j*Math.PI/12);notice(r,'360도 깃털!')}else{const corn=k===2;enemyShot(r,e,p,350,corn?75:35,corn?'corn':'feather',corn?75:35,d/350);notice(r,corn?'터지는 옥수수!':'날개 치기!')}}if(e.summon<=r.elapsed){e.summon=r.elapsed+(mouse?3:5);for(let i=0;i<Math.min(45-r.enemies.filter(x=>!x.king&&x.hp>0).length,5);i++)spawnAnimal(r,e.species,mouse||i<3?'boss':'green',true)}return}
if(e.kind==='dragon'){let type=e.type,ratio=e.hp/e.max;if(type===4){move(25,55);while(e.shoot<=r.elapsed){e.shoot+=.05;area(r,e,140,10,store);zone(r,e.x,e.y,140,'impact',.15)}return}
if(type>4){const [hp,atk,speed,rate,skills]=C.gods[type-5],m=ratio<=.1?5:ratio<=.25?3:ratio<=.5?2:ratio<=.75?1.5:1;move(speed,65);if(e.shoot<=r.elapsed){e.shoot+=1/rate;e.attack++;area(r,e,e.attack%2?95:125,atk*m,store);if(e.attack%rate===0)zone(r,e.x,e.y,125,'impact',.2)}if(e.specialNext<=r.elapsed){e.specialNext=r.elapsed+3;let i=ratio<=.1?11:e.specialIndex%11;e.specialIndex++;let name=skills[i];notice(r,C.bossNames[type]+' · '+name+'!');if(/치유|재생/.test(name))e.hp=Math.min(e.max,e.hp+e.max*.015);else if(/방패|방어|철벽|보호막|철갑/.test(name))e.guard=r.elapsed+2;else if(/순간이동|대시|돌진|기습/.test(name)){e.x=clamp(p.x-80,20,940);e.y=p.y}else if(/화살|투척|화염탄|검기|물대포|칼날/.test(name)){for(let j=-2;j<=2;j++)enemyShot(r,e,p,350,atk*m,'divine',85,Math.max(.1,d/350),j*.2)}else zone(r,p.x,p.y,130,['water','earth','fire','lightning'][(type-5)%4],3,true,atk*m*(i===11?3:1),name,.7)}return}
const power=ratio<=.1?100:ratio<=.25?75:ratio<=.5?50:ratio<=.75?25:0;move(240+power*3,90);if(e.shoot<=r.elapsed){e.shoot+=1/7;e.attack++;let k=e.attack%4,m=(1+power/100)*5**type;if(k===0||k===1){area(r,e,k===0?300:200,m,store);zone(r,e.x,e.y,k===0?300:200,'impact',.35);notice(r,k===0?'용의 꼬리 휘두르기!':'용의 물기!')}else if(k===2){let name=['물대포','땅 가시','화염방사','번개 폭풍'][type];zone(r,p.x,p.y,130,['water','earth','fire','lightning'][type],4,true,m,name,1);notice(r,name+'!')}else{enemyShot(r,e,p,260,m,'feather',110,Math.max(.1,d/260));notice(r,'용의 폭발 기털!')}}return}
if(isGreen(e)&&e.summon<=r.elapsed){e.summon+=3;for(let j=0;j<4;j++){let u=Math.random()*5;spawnAnimal(r,e.species,u<1.5?'boss':u<3.5?'gold':'normal',true)}}
const damage=(e.kind==='super'?10:isBoss(e)?5:1)+r.enemyBoost;if(e.shoot<=r.elapsed){e.shoot=r.elapsed+(e.kind==='super'?1:3)/(e.species===2?3:1);enemyShot(r,e,p,e.species===2?420:210,damage,'feather')}
e.change-=dt;e.hit-=dt;if(e.change<=0){e.change=rand(.35,1.45);e.angle=Math.random()<.5?a:rand(0,6.28)}const speed=({gold:208,boss:160,goldboss:240,green:130,goldgreen:195,super:180,normal:130}[e.kind]||130)*(e.species===2?2.5:1);e.x+=Math.cos(e.angle)*speed*dt;e.y+=Math.sin(e.angle)*speed*dt;if(e.x<20||e.x>940){e.angle=Math.PI-e.angle;e.x=clamp(e.x,20,940)}if(e.y<20||e.y>520){e.angle=-e.angle;e.y=clamp(e.y,20,520)}if(e.hit<=0){const t=targets(r).find(t=>dist(t,e)<35);if(t){e.hit=(e.kind==='super'?1:.45)/(e.species===2?3:1);enemyHurt(r,t,damage,true)}}}
function simulate(r,dt,now,store){r.elapsed+=dt;for(const p of alive(r))updatePlayer(r,p,dt,now,store);for(const a of r.allies)if(a.hp>0&&a.until>r.elapsed)updateAlly(r,a,dt);
if(!singleBossStage(r)){const spawning=r.mode!=='coop'||r.elapsed<60;if(spawning&&r.spawnAt<=r.elapsed){r.spawnAt+=3;spawnWave(r)}if(r.stage!=='humans'&&!r.superSpawned&&r.elapsed>=30){r.superSpawned=true;spawnAnimal(r,r.stage==='mouse'?2:1,'super');notice(r,'슈퍼 보스 등장!')}if(spawning&&r.stage!=='humans'&&r.nextBoss<=r.elapsed){r.nextBoss++;if(Math.random()<1/50)spawnAnimal(r,r.stage==='mouse'?2:1,'boss')}}
for(const e of r.enemies.slice())if(e.hp>0)updateEnemy(r,e,dt,store);
for(const z of r.zones)if(z.hostile&&z.damage&&z.next<=r.elapsed&&z.until>=r.elapsed){z.next+=z.interval===.7?1:z.interval;area(r,z,z.radius,z.damage,store)}
for(const f of r.shots){const ox=f.x,oy=f.y;f.x+=f.vx*dt;f.y+=f.vy*dt;f.life-=dt;if(f.hostile){if(f.life<=0||targets(r).some(t=>dist(t,f)<20)){zone(r,f.x,f.y,f.radius||55,'explosion',.35);for(const t of targets(r))if(dist(t,f)<(f.radius||55))enemyHurt(r,t,f.damage,true);f.life=0}}else{let p=r.players.find(p=>p.id===f.owner);if(!p){f.life=0;continue}let hitT=null,best=Infinity;for(const t of attackTargets(r,p)){if(t.hp<=0)continue;let dx=f.x-ox,dy=f.y-oy,l=clamp(((t.x-ox)*dx+(t.y-oy)*dy)/(dx*dx+dy*dy||1),0,1);if(Math.hypot(t.x-ox-l*dx,t.y-oy-l*dy)<(t.kind==='dragon'||t.king?65:24)&&l<best){best=l;hitT=t}}if(hitT){hit(r,hitT,f.damage,p,store,f.element);f.life=0}}}
for(const e of r.enemies)if(e.hp<=0&&[5,6].includes(e.human))for(let i=0;i<5;i++)spawnHuman(r,4,clamp(e.x+(i-2)*18,20,940),clamp(e.y+25,20,520));
r.enemies=r.enemies.filter(e=>e.hp>0);r.allies=r.allies.filter(a=>a.hp>0&&a.until>r.elapsed);r.shots=r.shots.filter(f=>f.life>0&&f.x>-30&&f.x<W+30&&f.y>-30&&f.y<H+30);r.zones=r.zones.filter(z=>z.until>r.elapsed);
const survivors=alive(r);if(r.mode==='pvp'&&r.players.length>=2&&survivors.length<=1)finish(r,now,survivors.length?'won':'lost',survivors,store);else if(!survivors.length)finish(r,now,'lost',[],store);else if(r.mode==='coop'&&(singleBossStage(r)||r.elapsed>=60)&&!r.enemies.length)finish(r,now,'won',survivors,store);else if(r.mode==='survival'&&r.elapsed>=90)finish(r,now,'won',survivors,store);else if(r.mode==='pvp'&&r.elapsed>=180)finish(r,now,'won',[...survivors].sort((a,b)=>b.hp/b.max-a.hp/a.max||b.kills-a.kills).slice(0,1),store)}
function advance(r,now,store){r.festival=festivalAt(now);r.players=r.players.filter(p=>now-p.seen<60000);if(!r.players.length)return;if(!r.players.some(p=>p.id===r.host))r.host=r.players[0].id;if(r.status==='playing'){let dt=clamp((now-r.last)/1000,0,.5);r.last=Math.max(now,r.last);while(dt>.0001&&r.status==='playing'){let step=Math.min(1/60,dt);simulate(r,step,now,store);dt-=step}}else if(r.status!=='waiting'&&now>=r.restart){if(r.mode==='pvp'&&r.players.length<2){r.status='waiting';r.enemies=[];r.shots=[]}else begin(r,now,store)}}
function shop(q,d){let item=d.item,id=Number(d.itemId);const pay=n=>{if(!Number.isFinite(n)||q.points<n)fail('포인트가 부족합니다.');q.points-=n};
if(d.action==='buy'){if(['atk','speed','hp','rate','dodge'].includes(item)){if(item==='dodge'&&q.dodge>=16)fail('회피 최대 90%');if(q[item]>=100000)fail('온라인 강화 한도입니다.');pay(item==='dodge'?(q.dodge+1)*100:(q[item]+(item==='atk'?0:1))*10);q[item]++}
else if(item==='ability'&&Number.isInteger(id)&&C.abilities[id]){if(q.owned.includes(id))fail('이미 구매했습니다.');pay(C.abilities[id].cost);q.owned.push(id)}
else if(item==='divine'&&Number.isInteger(id)&&C.divine[id]){if(q.divineOwned.includes(id))fail('이미 구매했습니다.');pay(100000);q.divineOwned.push(id)}
else if(['companion','summoner'].includes(item)){if(q[item])fail('이미 구매했습니다.');pay(item==='companion'?50:10000);q[item]=true}
else if(item==='roll'){if(q.bag.length>=300)fail('보관함을 정리하세요.');const table=d.kind==='tech'?C.tech.map(name=>({kind:'tech',name})):d.kind==='basic'?C.basic.map(name=>({kind:'basic',name})):d.kind==='armor'?C.armor.map(a=>({...a,kind:'armor'})):null;if(!table)fail('뽑기 종류를 선택하세요.');pay(1500);let weights=d.kind==='tech'?[45.1,20,20,10,1.5,1.3,1.1,1]:d.kind==='basic'?[50,25,25]:[12,11,10,9,8,7,6,5,5,4.5,4,3.5,3,2.5,2,1.5,1.2,.9,.6,.3];let u=Math.random()*weights.reduce((a,b)=>a+b,0),i=0;while(i<weights.length-1&&(u-=weights[i])>=0)i++;q.bag.push(table[i]);return table[i].name+' 획득!'}else fail('잘못된 상품입니다.')}
else if(d.action==='equip'){if(d.kind==='divine'){let slot=Number(d.slot),v=d.itemId===null?null:Number(d.itemId);if(!Number.isInteger(slot)||slot<0||slot>9||v!==null&&!q.divineOwned.includes(v))fail('구매한 신 기술만 장착할 수 있습니다.');q.divineSlots[slot]=v}
else {let i=Number(d.index),slot=Number(d.slot),b=q.bag[i];if(!Number.isInteger(i)||!b)fail('아이템이 없습니다.');let old;if(b.kind==='basic'){old=q.basic;q.basic=b.name}else if(b.kind==='tech'&&Number.isInteger(slot)&&slot>=0&&slot<7){old=q.tech[slot];q.tech[slot]=b.name}else if(b.kind==='armor'&&b.part===slot){old=q.armor[slot];q.armor[slot]=b.name}else fail('장착 위치가 맞지 않습니다.');q.bag.splice(i,1);if(old)q.bag.push({kind:b.kind,name:old,...(b.kind==='armor'?{part:slot}:{})})}}
else if(d.action==='merge'){let i=Number(d.index),b=q.bag[i];if(!b||b.kind!=='tech'||!['고양이 털뭉치','바늘 날리기','리퍼','폭탄'].includes(b.name.split(' ×')[0]))fail('합성 불가');let n=Number(b.name.split(' ×')[1])||1;if(n>=9)fail('최대 등급입니다.');let matches=q.bag.map((t,j)=>t.name===b.name&&t.kind==='tech'?j:-1).filter(j=>j>=0).slice(0,3);if(matches.length<3)fail('같은 등급 아이템 3개가 필요합니다.');for(const j of matches.reverse())q.bag.splice(j,1);q.bag.push({kind:'tech',name:b.name.split(' ×')[0]+' ×'+(n*3)})}
else if(d.action==='unequip'){let slot=Number(d.slot),a=d.kind==='tech'?q.tech:d.kind==='armor'?q.armor:null;if(!a||!Number.isInteger(slot)||!a[slot]||q.bag.length>=300)fail('해제할 수 없습니다.');q.bag.push({kind:d.kind,name:a[slot],...(d.kind==='armor'?{part:slot}:{})});a[slot]=null}
else fail('알 수 없는 요청입니다.');return '완료'}
let queue=Promise.resolve();
export function handle(data,store,now=Date.now()){const request=queue.then(()=>processRequest(data,store,now));queue=request.catch(()=>{});return request}
async function processRequest(data,store,now){try{
if(!data||typeof data!=='object')fail('잘못된 요청입니다.');
if(['globalPoll','globalSend','globalLeave','globalGift','globalAck'].includes(data.action))return {status:200,body:globalChat(data,store,now)};
if(data.action==='dailyClaim'){const q=store.getProfile(data.profileToken);if(!q)fail('온라인 이름을 먼저 등록하세요.',401);return {status:200,body:claimAttendance(q,now,1e12)};}
if(data.action==='rank')return {status:200,body:{ranking:store.rank()}};
if(data.action==='create'){const mode=String(data.mode);if(!Object.hasOwn(MODES,mode))fail('모드를 선택해 주세요.');const stage=String(data.stage||'mixed');if(!['all','mixed','chicken','mouse','humans','chickenKing','mouseKing','union',...C.bossNames.map((_,i)=>'boss:'+i)].includes(stage))fail('전투 종류를 선택하세요.');const name=nameClean(data.name),q=store.profile(data.profileToken,name);for(let i=0;i<8;i++){let r={code:codeNew(),mode,stage,bossHealth:data.bossHealth==='original'?'original':'team',growthMode:data.growthMode==='online'?'online':'single',festival:festivalAt(now),host:'',status:'waiting',elapsed:0,round:0,players:[],enemies:[],shots:[],zones:[],allies:[],chat:[],winner:'',last:now};let p=makePlayer(name,now,q,r,data);r.host=p.id;r.players.push(p);message(r,'시스템',name+' 님이 방을 만들었습니다.',now);if(await store.create(r,now))return {status:200,body:{code:r.code,id:p.id,token:p.token,profileToken:q.token,profile:profileView(q)}}}fail('방 생성 실패',503)}
const code=String(data.code||'').toUpperCase();if(!/^[A-Z2-9]{6}$/.test(code))fail('6자리 방 코드를 입력하세요.');const row=await store.load(code,now);if(!row)fail('방이 없거나 만료되었습니다.',404);let r=JSON.parse(row.state);if(data.action!=='join'&&!r.players.some(p=>p.id===data.id&&p.token===data.token))fail('접속이 만료되었습니다. 다시 참가하세요.',403);r.revision=row.rev+1;advance(r,now,store);let result;try{
if(data.action==='join'){if(!r.players.length)fail('방이 종료되었습니다.',404);if(r.status!=='waiting')fail('전투 중입니다. 새 방을 만들어 주세요.',409);if(r.players.length>=MODES[r.mode])fail('방이 가득 찼습니다.',409);let name=nameClean(data.name),q=store.profile(data.profileToken,name),p=makePlayer(name,now,q,r,data);r.players.push(p);message(r,'시스템',name+' 님이 참가했습니다.',now);result={code:r.code,id:p.id,token:p.token,profileToken:q.token,profile:profileView(q)}}
else{const p=r.players.find(p=>p.id===data.id&&p.token===data.token);if(!p)fail('접속이 만료되었습니다. 다시 참가하세요.',403);p.seen=now;const q=store.getProfile(p.profile);if(data.action==='start'){if(p.id!==r.host)fail('방장만 시작할 수 있습니다.',403);if(r.status!=='waiting')fail('이미 시작된 전투입니다.',409);if(r.mode==='pvp'&&r.players.length<2)fail('배틀로얄은 2명 이상 필요합니다.',409);begin(r,now,store)}
else if(data.action==='lobby'){if(p.id!==r.host)fail('방장만 대기실로 이동할 수 있습니다.',403);r.status='waiting';r.enemies=[];r.shots=[];r.zones=[];r.allies=[];r.elapsed=0;r.winner='';for(const t of r.players){buildStats(t,store.getProfile(t.profile),r);t.attack=false}}
else if(data.action==='growth'){if(r.status!=='waiting')fail('대기실에서만 싱글 성장을 적용할 수 있습니다.');p.single=cleanSingle(data.singleGrowth);p.loadout=data.loadout==='online'?'online':'single';buildStats(p,q,r);notice(r,'성장 및 장비 적용 완료')}
else if(data.action==='tick'){p.dx=clamp(Number(data.dx)||0,-1,1);p.dy=clamp(Number(data.dy)||0,-1,1);if(data.attack===true&&!p.attack)p.nextShot=r.elapsed;p.attack=data.attack===true;p.heal=data.heal===true;for(const cmd of Array.isArray(data.commands)?data.commands.slice(0,8):[])command(r,p,cmd,store)}
else if(data.action==='chat'){let msg=String(data.text||'').trim().replace(/[\u0000-\u001f\u007f]/g,'').slice(0,140);if(!msg)fail('메시지를 입력해주세요.');if(now-p.lastChat<800)fail('잠시 뒤에 다시 보내세요.',429);p.lastChat=now;message(r,p.name,msg,now)}
else if(['buy','equip','merge','unequip'].includes(data.action)){if(r.status!=='waiting')fail('대기실에서 상점과 인벤토리를 이용하세요.');let m=shop(q,data);buildStats(p,q,r);notice(r,m)}
else if(data.action==='leave'){r.players=r.players.filter(x=>x.id!==p.id);if(p.id===r.host)r.host=r.players[0]?.id||'';if(r.mode==='pvp'&&r.players.length===1&&r.status==='playing')finish(r,now,'won',r.players,store);message(r,'시스템',p.name+' 님이 나갔습니다.',now)}
else fail('알 수 없는 요청입니다.');result=state(r,p,store)}
}catch(e){await store.save(r,row.rev,now);throw e}if(!(await store.save(r,row.rev,now)))fail('접속이 혼잡합니다.',503);return {status:200,body:result};
}catch(e){if(e instanceof ApiError)return {status:e.status,body:{error:e.message}};console.error('API error',e);return {status:500,body:{error:'서버 오류가 발생했습니다.'}}}}
