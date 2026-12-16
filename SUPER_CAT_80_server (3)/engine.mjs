const MODES={coop:4,pvp:10,survival:10};
const W=960,H=540;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const rand=(min,max)=>min+Math.random()*(max-min);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const uid=()=>crypto.randomUUID();
const codeNew=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),v=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v%32]).join('');
class ApiError extends Error{constructor(message,status=400){super(message);this.status=status}}
const fail=(message,status)=>{throw new ApiError(message,status)};
function player(name,now){return {id:uid(),token:uid(),name:String(name||'고양이').trim().slice(0,18)||'고양이',x:rand(110,W-110),y:rand(110,H-110),hp:100,dx:0,dy:0,attack:false,seen:now,lastShot:0,kills:0};}
function publicState(r){return {code:r.code,mode:r.mode,host:r.host,status:r.status,elapsed:r.elapsed,round:r.round,players:r.players.map(({id,name,x,y,hp,kills})=>({id,name,x,y,hp,kills})),enemies:r.enemies.map(({id,x,y,hp,max,species,boss})=>({id,x,y,hp,max,species,boss})),shots:r.shots.map(({x,y,hostile})=>({x,y,hostile})),winner:r.winner};}
function begin(r,now){r.status='playing';r.round++;r.elapsed=0;r.last=now;r.spawnAt=0;r.bossSpawned=false;r.enemies=[];r.shots=[];r.winner='';for(const p of r.players){p.hp=100;p.x=rand(100,W-100);p.y=rand(100,H-100);p.lastShot=0;p.kills=0;p.dx=p.dy=0;p.attack=false;}}
function finish(r,now,status,winner=''){r.status=status;r.restart=now+5000;r.winner=winner;r.shots=[];}
function newEnemy(r,boss=false){const edge=Math.floor(rand(0,4)),x=edge===0?20:edge===1?W-20:rand(20,W-20),y=edge===2?20:edge===3?H-20:rand(20,H-20);const species=Math.random()<.5?1:2, hp=boss?350+70*r.players.length:20+Math.floor(r.elapsed/15)*6;
r.enemies.push({id:uid(),x,y,hp,max:hp,species,boss,nextAttack:r.elapsed+rand(.8,2),speed:boss?75:species===2?105:65});}
function shoot(r,p,target,angle){const a=target?Math.atan2(target.y-p.y,target.x-p.x):angle; r.shots.push({x:p.x,y:p.y,vx:Math.cos(a)*370,vy:Math.sin(a)*370,owner:p.id,damage:8,life:1.7,hostile:false});}
function closest(p,list){let best=null,d=Infinity;for(let t of list){let x=dist(p,t);if(x<d){d=x;best=t}}return best;}
function simulate(r,dt,now){r.elapsed+=dt;
const alive=()=>r.players.filter(p=>p.hp>0);
for(const p of alive()){if(now-p.seen>700){p.dx=p.dy=0;p.attack=false;}const len=Math.max(1,Math.hypot(p.dx,p.dy));p.x=clamp(p.x+p.dx/len*210*dt,20,W-20);p.y=clamp(p.y+p.dy/len*210*dt,30,H-20);
if(p.attack&&r.elapsed-p.lastShot>=.25&&r.shots.length<180){p.lastShot=r.elapsed;const targets=r.mode==='pvp'?[...r.enemies,...alive().filter(t=>t.id!==p.id)]:r.enemies;const t=closest(p,targets);if(t)shoot(r,p,t,0);else shoot(r,p,null,Math.atan2(p.dy||-1,p.dx));}}
if(r.elapsed>=r.spawnAt){r.spawnAt=r.elapsed+3;for(let i=0;i<Math.min(2+Math.floor(r.players.length/2),65-r.enemies.length);i++)if(r.mode!=='coop'||r.elapsed<45)newEnemy(r);}
if(r.mode!=='pvp'&&r.elapsed>=45&&!r.bossSpawned){newEnemy(r,true);r.bossSpawned=true;}
for(let e of r.enemies){const p=closest(e,alive());if(!p)break;const d=dist(e,p)||1;if(d>24){e.x+=((p.x-e.x)/d)*e.speed*dt;e.y+=((p.y-e.y)/d)*e.speed*dt;}if(r.elapsed>=e.nextAttack){e.nextAttack=r.elapsed+(e.boss?.8:1.6);if(d<32)p.hp=Math.max(0,p.hp-(e.boss?12:4));else if(d<300&&r.shots.length<180){r.shots.push({x:e.x,y:e.y,vx:(p.x-e.x)/d*210,vy:(p.y-e.y)/d*210,damage:e.boss?10:4,life:1.8,hostile:true});}}}
for(const f of r.shots){const ox=f.x,oy=f.y;f.x+=f.vx*dt;f.y+=f.vy*dt;f.life-=dt;const targets=f.hostile?alive():r.mode==='pvp'?[...r.enemies,...alive().filter(p=>p.id!==f.owner)]:r.enemies;let hit=null,best=Infinity;for(const t of targets){if(t.hp<=0)continue;const dx=f.x-ox,dy=f.y-oy,ratio=clamp(((t.x-ox)*dx+(t.y-oy)*dy)/(dx*dx+dy*dy||1),0,1);if(Math.hypot(t.x-(ox+ratio*dx),t.y-(oy+ratio*dy))<(t.boss?28:17)&&ratio<best){best=ratio;hit=t;}}if(hit){hit.hp=Math.max(0,hit.hp-f.damage);f.life=0;if(hit.hp===0&&!f.hostile){let p=r.players.find(p=>p.id===f.owner);if(p)p.kills++;}}}
r.shots=r.shots.filter(f=>f.life>0&&f.x>-20&&f.x<W+20&&f.y>-20&&f.y<H+20);r.enemies=r.enemies.filter(e=>e.hp>0);
const survivors=alive();
if(r.mode==='pvp'&&r.players.length>=2&&survivors.length<=1)finish(r,now,survivors.length?'won':'lost',survivors[0]?.name||'');
else if(!survivors.length)finish(r,now,'lost');
else if(r.mode==='coop'&&r.bossSpawned&&!r.enemies.length)finish(r,now,'won','협동팀');
else if(r.mode==='survival'&&r.elapsed>=90)finish(r,now,'won',survivors.map(p=>p.name).join(', '));
else if(r.mode==='pvp'&&r.elapsed>=180){const top=[...survivors].sort((a,b)=>b.hp-a.hp||b.kills-a.kills);finish(r,now,'won',top[0]?.name||'');}
}
function advance(r,now){r.players=r.players.filter(p=>now-p.seen<60000);if(!r.players.length)return;if(!r.players.some(p=>p.id===r.host))r.host=r.players[0].id;
if(r.status==='playing'){let dt=clamp((now-r.last)/1000,0,.5);r.last=now;while(dt>0.0001&&r.status==='playing'){let step=Math.min(.05,dt);simulate(r,step,now);dt-=step}}
else if(r.status!=='waiting'&&now>=r.restart){if(r.mode==='pvp'&&r.players.length<2){r.status='waiting';r.enemies=[];r.shots=[];}else begin(r,now);}}
export async function handle(data,store,now=Date.now()){
try{if(!data||typeof data!=='object')fail('잘못된 요청입니다.');
if(data.action==='create'){const mode=String(data.mode);if(!Object.hasOwn(MODES,mode))fail('모드를 선택해 주세요.');const p=player(data.name,now);for(let i=0;i<12;i++){const r={code:codeNew(),mode,host:p.id,status:'waiting',elapsed:0,round:0,players:[p],enemies:[],shots:[],winner:'',last:now};if(await store.create(r,now))return {status:200,body:{code:r.code,id:p.id,token:p.token}};}fail('방을 만들 수 없습니다. 다시 시도하세요.',503);}
const code=String(data.code||'').toUpperCase();if(!/^[A-Z2-9]{6}$/.test(code))fail('6자리 방 코드를 입력하세요.');
if(!['join','tick','start','leave'].includes(data.action))fail('알 수 없는 요청입니다.');
for(let retry=0;retry<10;retry++){const row=await store.load(code,now);if(!row)fail('방이 없거나 만료되었습니다.',404);const r=JSON.parse(row.state);advance(r,now);let result;
if(data.action==='join'){if(!r.players.length)fail('방이 종료되었습니다.',404);if(r.status!=='waiting')fail('전투 중입니다. 새 방을 만들어 주세요.',409);if(r.players.length>=MODES[r.mode])fail('방이 가득 찼습니다.',409);const p=player(data.name,now);r.players.push(p);result={code:r.code,id:p.id,token:p.token};}
else{const p=r.players.find(p=>p.id===data.id&&p.token===data.token);if(!p)fail('접속이 만료되었습니다. 다시 참가하세요.',403);p.seen=now;
if(data.action==='start'){if(p.id!==r.host)fail('방장만 시작할 수 있습니다.',403);if(r.status!=='waiting')fail('이미 시작된 전투입니다.',409);if(r.mode==='pvp'&&r.players.length<2)fail('배틀로얄은 2명 이상 필요합니다.',409);begin(r,now);}
if(data.action==='tick'){p.dx=clamp(Number(data.dx)||0,-1,1);p.dy=clamp(Number(data.dy)||0,-1,1);p.attack=data.attack===true;}
if(data.action==='leave'){r.players=r.players.filter(t=>t.id!==p.id);if(p.id===r.host)r.host=r.players[0]?.id||'';if(r.mode==='pvp'&&r.players.length===1&&r.status==='playing')finish(r,now,'won',r.players[0].name);}
result=publicState(r);}
if(await store.save(r,row.rev,now))return {status:200,body:result};}
fail('접속이 혼잡합니다. 잠시 후 다시 시도하세요.',503);
}catch(e){if(e instanceof ApiError)return {status:e.status,body:{error:e.message}};console.error('API error',e);return {status:500,body:{error:'서버 오류가 발생했습니다.'}};}}
export class MemoryStore{constructor(){this.rows=new Map()}async create(r,now){if(this.rows.has(r.code))return false;for(const [k,v] of this.rows)if(v.expires<now)this.rows.delete(k);this.rows.set(r.code,{state:JSON.stringify(r),rev:0,expires:now+120000});return true}async load(code,now){const row=this.rows.get(code);return row&&row.expires>=now?{...row}:null}async save(r,rev,now){const prev=this.rows.get(r.code);if(!prev||prev.rev!==rev)return false;this.rows.set(r.code,{state:JSON.stringify(r),rev:rev+1,expires:now+(r.players.length?120000:0)});return true}}
export class D1Store{constructor(db){this.db=db}async create(r,now){await this.db.prepare('DELETE FROM rooms WHERE expires < ?').bind(now).run();const res=await this.db.prepare('INSERT OR IGNORE INTO rooms(code,state,rev,expires) VALUES(?,?,0,?)').bind(r.code,JSON.stringify(r),now+120000).run();return res.meta.changes===1}async load(code,now){return this.db.prepare('SELECT state,rev FROM rooms WHERE code=? AND expires>=?').bind(code,now).first()}async save(r,rev,now){const res=await this.db.prepare('UPDATE rooms SET state=?,rev=rev+1,expires=? WHERE code=? AND rev=?').bind(JSON.stringify(r),now+(r.players.length?120000:0),r.code,rev).run();return res.meta.changes===1}}
