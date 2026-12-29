// Shared fictional arcade combat rules; no real-world weapon simulation.
export const TECH_WEIGHTS=[40,20,20,10,1.5,1.3,1.1,1,5.1];
export const HUMAN_HP=[800,1400,2000,3200,1200,960,2400,2000,2500,1250,3200];
export const HUMAN_NAMES=['주먹 인간','칼 인간','총 인간','군인','탱크','제트기','폭탄병','저격소총 인간','베이스','항구','미니건 인간'];
export const humanRange=n=>[55,55,220,220,270,300,210,400,0,0,270][n-1];
export const humanSpeed=n=>[90,110,95,120,55,180,85,95,0,0,85][n-1];
export const humanInterval=n=>[1,.8,1.2,.4,3,.5,2,2,3,Infinity,5][n-1];
export const humanDamage=(n,d)=>n===8?Math.min(1e15,9*1.1**Math.floor(d/100)):[3,6,9,12,75,2,18,9,0,0,.5][n-1];
export function usArmyOrder(){const a=[];for(const [n,count] of [[1,10],[2,15],[3,30],[4,500],[5,50],[6,50],[8,10],[9,1]])for(let i=0;i<count;i++)a.push(n); // shuffle except first small wave
 for(let i=a.length-1;i>1;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a;}
export const KRONOS_HP=250000000;
export const KRONOS_SPEED=s=>Math.max(0,s-50);
const timeForms=['시간','모래시계','시계탑','황금 톱니','별의 시대','시간의 균열','과거','미래','영원','태초'];
const timeEffects=['충격파','광선','운석','연속 폭발','회복','보호막','순간이동','시간 함정','회오리','종말'];
// Strength is determined by the meaning of the named skill, not by player ATK.
export const KRONOS_SKILLS=timeForms.flatMap((form,tier)=>timeEffects.map((effect,kind)=>{
 const damage=Math.round([50,60,75,65,0,0,0,25,40,100][kind]*[1,.8,1.1,1.2,1.3,1.15,.9,1.25,1.4,1.5][tier]);
 return tier===0&&kind===0?{name:'시간 멈춤',tier,kind,radius:Infinity,damage:1,timeStop:true}:{name:form+' · '+effect,tier,kind,radius:150+tier*23,damage};
}));
export const BOSS_REWARDS95=[1500,2000,2500,3000,5000,6000,7000,8000,9000,10000,10500,11000,11500,12000,12500,13000,15000];
export const bossReward95=type=>BOSS_REWARDS95[type]??5;
export function startTimeStop95(caster,now){return {caster,started:now,until:now+10,next:now+.5,ticks:0}}
export function timeStopTicks95(stop,now){let n=0;if(!stop)return n;while(stop.ticks<20&&stop.next<=now+1e-8){stop.next+=.5;stop.ticks++;n++}return n}
export function pauseActor95(a,dt){if(!a)return;for(const key of Object.keys(a))if(typeof a[key]==='number'&&Number.isFinite(a[key])&&(/Until$|At$|Next$|Cast$|Swing$|Warp$/.test(key)||['shoot','shot','summon','next','whirl','guard','until','nextShot','nextRing','punchStart','lastVisual'].includes(key)))a[key]+=dt;for(const key of ['effects','cd','divineCD'])if(Array.isArray(a[key]))a[key]=a[key].map(n=>n>0?n+dt:n)}

export const KRONOS_NAMES=KRONOS_SKILLS.map(x=>x.name);
export const divinePrice=id=>id>=144&&id<244?1000000:100000;
export const creatorName=n=>String(n).normalize('NFKC').trim()==='이승호';
export const CREATOR_HASH='343fed95fa3ec23758f5de6ba7bcccd57c5b2a1eb406ffdb08c80933602afa3d';
export const CREATOR_EVENT_HASH='72fa5accbd687f7617a758d2e1f497b67cc789a30559fe1c7c9237a75f94b58b';
export const creatorLabel=n=>creatorName(n)?n+' [제작자]':n;
export const cloverMultiplier=(equipped,random=Math.random)=>equipped&&random()<.1?2:1;
export function earlyChicken(stage,species,count){return (stage===1||stage==='chicken')&&species===1&&count<10}

export const SKY_DRAGON_HP=100000*5**3/3;
export function uniqueDivineSlots(slots){const seen=new Set();return Array.from({length:10},(_,i)=>{const v=slots?.[i];if(v==null||seen.has(v))return null;seen.add(v);return v})}
export function placeDivine(slots,i,id){const a=uniqueDivineSlots(slots);if(id!=null)for(let j=0;j<a.length;j++)if(a[j]===id)a[j]=null;a[i]=id;return a}
export function sniperRetreat(e,t,dt){const x=t.x<480?940:20,y=t.y<270?520:20,dx=x-e.x,dy=y-e.y,d=Math.hypot(dx,dy);if(d>1){const step=Math.min(d,humanSpeed(8)*dt);e.x+=dx/d*step;e.y+=dy/d*step}}
export function teleportGod(e,t,now){if(e.rootUntil>now||e.sealUntil>now||e.sleepUntil>now)return false;if(e.teleportAt==null)e.teleportAt=now+7;if(e.teleportAt>now)return false;e.teleportAt=now+7;e.godWarp=now+.42;const a=Math.atan2(e.y-t.y,e.x-t.x)+Math.PI*.65;e.x=Math.max(35,Math.min(925,t.x+170*Math.cos(a)));e.y=Math.max(35,Math.min(505,t.y+170*Math.sin(a)));return true}
export function rootLock(e,now){if(e.rootUntil>now){e.x=e.rootX;e.y=e.rootY}}
export function breathGeometry(e,angle){return {x:e.x+Math.cos(angle)*57,y:e.y+Math.sin(angle)*57,angle,type:e.type}}
export function breathHit(b,t){if(b.ground)return Math.hypot(t.x-b.x,t.y-b.y)<(b.radius||130);const dx=t.x-b.x,dy=t.y-b.y,forward=dx*Math.cos(b.angle)+dy*Math.sin(b.angle),side=Math.abs(-dx*Math.sin(b.angle)+dy*Math.cos(b.angle));return forward>=-18&&forward<=480&&side<22+Math.max(0,forward)*.13}
export function spellSpec(name,k){let kind='strike',summon=null;
 if(/감옥|덫|석화|시간 함정/.test(name))kind='cage';
 else if(/소환수 추방/.test(name))kind='banish';
 else if(/늑대 소환|기계 병사 소환|식물 소환|공작 소환|전사 소환|해양 괴물 소환|환영 소환|분신|거대 나무/.test(name)){kind='summon';summon=/늑대/.test(name)?'wolf':/식물|나무/.test(name)?'plant':/공작/.test(name)?'peacock':/해양/.test(name)?'sea':/기계|전사/.test(name)?'warrior':'clone'}
 else if(/생명력 흡수/.test(name))kind='drain';
 else if(/치유|재생|회복/.test(name))kind='heal';
 else if(/봉인/.test(name))kind='seal';
 else if(/반사|반격/.test(name))kind='reflect';
 else if(/방패 돌진|무적 돌진|대시|돌진|기습|순간이동|잔상/.test(name))kind='teleport';
 else if(/방패|방어|철벽|보호막|철갑|회피|예측|은신/.test(name))kind='guard';
 else if(/속도 증가|광전사|광란|공격력 강화|전쟁의 함성/.test(name))kind='buff';
 else if(/수면|매혹/.test(name))kind='sleep';
 else if(/혼란|환각|약화|감소|파괴|방해|실명|저주|가뭄|표식|약점|권위/.test(name))kind='debuff';
 else if(/광선|물대포|화염방사|칼날|검기|투척|화살|화염탄|포도탄|폭탄|망치|창|채찍|유도 번개/.test(name)&&!/화살비|폭풍/.test(name))kind='ray';
 else if(/폭풍|회오리|안개|눈보라|독|용암|용광로|폭포|지뢰|시간|운석|연쇄 번개|화살비|출혈|월식|축제|연속|낙뢰/.test(name))kind='field';
 else if(/파도|해일|쓰나미|지진|충격파|소용돌이/.test(name))kind='wave';
 return {kind,summon,radius:k===11?440:260}
}
export function spellTone(name,j){return /번개|천둥|낙뢰|전기/.test(name)||j===11?'lightning':/물|바다|해일|파도|쓰나미/.test(name)||j===10?'water':/불|화염|용암|태양|운석/.test(name)||j===1||j===6?'fire':/땅|대지|뿌리|덩굴|식물|나무/.test(name)||j===3?'earth':'divine'}
export function performSpell({name,j,k,now,caster,targets,allies=[],damage,spawn,field,hostile=false}){
 const spec=spellSpec(name,k),{kind,radius}=spec, live=targets.filter(t=>t&&t.hp>0),nearest=live.reduce((b,t)=>!b||Math.hypot(t.x-caster.x,t.y-caster.y)<Math.hypot(b.x-caster.x,b.y-caster.y)?t:b,null),o=nearest||caster;
 const style=spellTone(name,j),n=hostile?Math.max(1,caster.spellDamage||10):Math.max(1000,caster.atk*20)*(j+1)*(k===11?3:1),range=hostile?radius*.8:radius;
 const fx=(x,y,duration=1,extra={})=>field({x,y,sx:caster.x,sy:caster.y,radius:range,style,name,kind,hostile,until:now+duration,...extra});
 const nearby=()=>live.filter(t=>Math.hypot(t.x-o.x,t.y-o.y)<=range);
 if(kind==='heal'){caster.hp=Math.min(caster.max,caster.hp+caster.max*(hostile?.015:.3));fx(caster.x,caster.y,1,{style:'heal'});return}
 if(kind==='guard'){caster.guard=Math.max(caster.guard||0,now+3);fx(caster.x,caster.y,3,{style:'shield',radius:55});return}
 if(kind==='reflect'){caster.reflectUntil=now+4;fx(caster.x,caster.y,4,{style:'shield',radius:55});return}
 if(kind==='buff'){caster.buffUntil=now+5;fx(caster.x,caster.y,5,{radius:55});return}
 if(kind==='teleport'){if(caster.rootUntil>now)return;let x=caster.x,y=caster.y;if(nearest){caster.x=Math.max(24,Math.min(936,o.x-80));caster.y=Math.max(24,Math.min(516,o.y+35))}fx(caster.x,caster.y,.7,{sx:x,sy:y,radius:60});if(/돌진|기습/.test(name))for(const t of nearby())damage(t,n*.5);return}
 if(kind==='summon'){for(let i=0;i<(spec.summon==='wolf'?3:2);i++)spawn(spec.summon,Math.max(25,Math.min(935,caster.x+(i-1)*35)),Math.max(25,Math.min(515,caster.y+45)),n*.18,now+12);fx(caster.x,caster.y,1,{radius:60});return}
 if(kind==='banish'){for(const t of live)if(t.minion||t.kind?.startsWith('divine-')||t.owner)damage(t,n*2);fx(o.x,o.y,1);return}
 if(kind==='cage'){for(const t of nearby()){t.rootUntil=now+3;t.rootX=t.x;t.rootY=t.y;damage(t,n*.25);fx(t.x,t.y,3,{radius:Math.max(30,t.kind==='dragon'?70:27),cage:true})}return}
 if(kind==='seal'||kind==='sleep'||kind==='debuff'){for(const t of nearby()){if(kind==='seal'){t.sealUntil=now+4;t.shoot=Math.max(t.shoot||0,now+4);t.specialNext=Math.max(t.specialNext||0,now+4)}else if(kind==='sleep')t.sleepUntil=now+3;else{t.slowUntil=now+4;t.weakUntil=now+4;t.markUntil=now+4}damage(t,n*.2)}fx(o.x,o.y,3);return}
 if(kind==='field'){fx(o.x,o.y,3,{dot:n*.18,next:now+.5,interval:.5});return}
 if(kind==='ray'){const angle=Math.atan2(o.y-caster.y,o.x-caster.x);for(const t of live){let dx=t.x-caster.x,dy=t.y-caster.y;if(Math.hypot(t.x-o.x,t.y-o.y)<range*.55||dx*Math.cos(angle)+dy*Math.sin(angle)>=0&&Math.abs(-dx*Math.sin(angle)+dy*Math.cos(angle))<45)damage(t,n)}fx(o.x,o.y,.65,{angle});return}
 for(const t of nearby()){damage(t,n);if(kind==='drain')caster.hp=Math.min(caster.max,caster.hp+Math.min(n*.1,caster.max*.1));if(kind==='wave'&&(t.rootUntil||0)<=now){const dx=t.x-o.x,dy=t.y-o.y,d=Math.hypot(dx,dy)||1;t.x=Math.max(22,Math.min(938,t.x+dx/d*95));t.y=Math.max(22,Math.min(518,t.y+dy/d*95))}}
 fx(o.x,o.y,1.1);
}
export function minionStep(m,t,dt,now,damage){if(!t||m.rootUntil>now||m.sleepUntil>now)return;let dx=t.x-m.x,dy=t.y-m.y,d=Math.hypot(dx,dy)||1;if(d>32){const step=Math.min(d-30,(m.minion==='wolf'?250:145)*dt);m.x+=dx/d*step;m.y+=dy/d*step}if(d<48&&(m.next||0)<=now&&!(m.sealUntil>now)){m.next=now+.65;damage(t,m.damage)}}

// Original army strength: no minimum damage or reinforcement quota.
export const US_BASE_SUPPLY_LIMIT=Infinity;
export function usArmyDamage(stage,enemy,damage){return Number.isFinite(damage)&&damage>0?damage:0}
export const PUNCH_NAME='냥냥 펀치',PUNCH_DAMAGE=100000,PUNCH_TICKS=100;
export function punchDue(actor,now){const start=actor.punchStart;if(!Number.isFinite(start)||actor.punchTicks>=PUNCH_TICKS)return 0;const due=Math.min(PUNCH_TICKS,Math.floor((now-start+1e-8)*100));const count=Math.max(0,due-actor.punchTicks);actor.punchTicks+=count;return count*3}
export function beginPunch(actor,now){if(Number.isFinite(actor.punchStart)&&now<actor.punchStart+1)return false;actor.punchStart=now;actor.punchTicks=0;return true}
export function groundBreath(target,type=1){return {x:target.x,y:target.y,angle:0,type,ground:true,radius:130}}
export function catBreath(source,target,type){const a=target?Math.atan2(target.y-source.y,target.x-source.x):source.face??-Math.PI/2;if(type===1)return groundBreath(target||{x:source.x+Math.cos(a)*100,y:source.y+Math.sin(a)*100});const face=source.face??a,x=source.x+Math.cos(face)*24,y=source.y+Math.sin(face)*24;return {x,y,angle:target?Math.atan2(target.y-y,target.x-x):face,type}}
export function enemyHitRadius(enemy){return enemy.kind==='dragon'||enemy.king?65:([5,6,9,10].includes(enemy.human)?36:24)}
export function segmentHitFraction(x1,y1,x2,y2,t){const dx=x2-x1,dy=y2-y1;const f=Math.max(0,Math.min(1,((t.x-x1)*dx+(t.y-y1)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(t.x-x1-f*dx,t.y-y1-f*dy)<enemyHitRadius(t)?f:Infinity}

// Boss progression: one victory per named stage, union remains its own stage.
export function nextBossStage(stage){
 if(stage==='union')return 'boss:4';
 if(typeof stage!=='string'||!/^boss:\d+$/.test(stage))return null;
 const n=Number(stage.slice(5));
 if(n===3)return 'union';
 return n>=0&&n<16?'boss:'+(n+1):null;
}

// Independent allied-cat steering. Every cat has its own goal and orbit direction.
export function freeCatStep(a,target,peers,dt,now,speed=160,random=Math.random){
 const bound=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
 if(!(a.hp>0)||a.sleepUntil>now||a.rootUntil>now){a.moving=false;a.aiVX=a.aiVY=0;return}
 const live=target&&target.hp>0;
 const active=!!live;
 if(a.aiCombat!==active||!Number.isFinite(a.aiUntil)||now>=a.aiUntil){
  a.aiCombat=active;a.aiUntil=now+1.4+random()*2.2;
  a.aiSide=random()<.5?-1:1;
  a.aiRadius=115+random()*65;
  a.aiGoalX=50+random()*860;a.aiGoalY=50+random()*440;
 }
 let vx=0,vy=0;
 if(live){
  let dx=target.x-a.x,dy=target.y-a.y,d=Math.hypot(dx,dy);
  if(d<.001){dx=Math.cos(a.aiSide*1.7);dy=Math.sin(a.aiSide*1.7);d=1}
  const radius=a.aiRadius+(target.kind==='dragon'||target.king?45:0);
  // Approach a distant target, keep space from nearby enemies, circle between attacks.
  const radial=bound((d-radius)/100,-1,1),tangent=(.28+.72*(1-Math.min(1,Math.abs(radial))))*a.aiSide;
  vx=dx/d*radial-dy/d*tangent;vy=dy/d*radial+dx/d*tangent;
 }else{
  if(Math.hypot(a.aiGoalX-a.x,a.aiGoalY-a.y)<24){
   a.aiGoalX=50+random()*860;a.aiGoalY=50+random()*440;
  }
  const dx=a.aiGoalX-a.x,dy=a.aiGoalY-a.y,d=Math.hypot(dx,dy)||1;
  vx=dx/d*.72;vy=dy/d*.72;
 }
 // Separate the cats, even when they are attacking the same target.
 for(const other of peers||[]){
  if(other===a||!(other?.hp>0))continue;
  let dx=a.x-other.x,dy=a.y-other.y,d=Math.hypot(dx,dy);
  if(d>=44)continue;
  if(d<.001){const angle=a.aiSide*2.1+(a.aiGoalX||0)*.013;dx=Math.cos(angle);dy=Math.sin(angle);d=1;}
  const push=(44-d)/44*1.65;vx+=dx/d*push;vy+=dy/d*push;
 }
 // Soft steering at borders and smooth acceleration, rather than teleporting.
 if(a.x<65)vx+=(65-a.x)/43;if(a.x>895)vx-=(a.x-895)/43;
 if(a.y<60)vy+=(60-a.y)/38;if(a.y>480)vy-=(a.y-480)/38;
 const length=Math.max(1,Math.hypot(vx,vy)),blend=1-Math.exp(-9*dt);
 a.aiVX=(a.aiVX||0)*(1-blend)+vx/length*blend;
 a.aiVY=(a.aiVY||0)*(1-blend)+vy/length*blend;
 const slow=a.slowUntil>now?.5:1,ox=a.x,oy=a.y;
 a.x=bound(a.x+a.aiVX*speed*slow*dt,22,938);
 a.y=bound(a.y+a.aiVY*speed*slow*dt,22,518);
 a.moving=Math.hypot(a.x-ox,a.y-oy)>.0001;
 if(a.moving)a.face=Math.atan2(a.y-oy,a.x-ox);
 else if(live)a.face=Math.atan2(target.y-a.y,target.x-a.x);
}

// Sprite states are visual indicators only: no combat timing is changed.
export function godMovePose92(b,target,dist,speed,now){
 if(Math.abs(target.x-b.x)>.01)b.godFace=target.x>=b.x?1:-1;
 b.godMoving=dist>65&&speed>0&&!(b.rootUntil>now)&&!(b.sleepUntil>now);
}
export function godSwingPose92(b,now){if(!(b.godSwing>now))b.godSwing=now+.36}
export function godCastPose92(b,now,name){b.godCast=now+.82;b.godSpell=name}
export function godPose92(b,t){
 if((b.godCast||0)>t)return 3;
 if((b.godSwing||0)>t&&Math.sin(Math.PI*Math.min(1,(b.godSwing-t)/.36))>.1)return 2;
 return b.godMoving&&!(b.rootUntil>t)&&!(b.sleepUntil>t)&&Math.sin(t*11)>-.2?1:0;
}
