// Shared fictional arcade combat rules; no real-world weapon simulation.
export const TECH_WEIGHTS=[40,20,20,10,1.5,1.3,1.1,1,5.1];
export const HUMAN_HP=[800,1400,2000,3200,1200,960,2400,2000,2500,1250,3200];
export const HUMAN_NAMES=['주먹 인간','칼 인간','총 인간','군인','탱크','제트기','폭탄병','저격소총 인간','베이스','항구','미니건 인간'];
export const humanRange=n=>[55,55,220,220,270,300,210,400,0,0,270][n-1];
export const humanSpeed=n=>[90,110,95,120,55,180,85,95,0,0,85][n-1];
export const humanInterval=n=>[1,.8,1.2,.4,3,.5,2,3,3,Infinity,5][n-1];
export const humanDamage=(n,d)=>n===8?Math.min(1e15,9*1.5**Math.floor(d/15)):[3,6,9,12,75,2,18,9,0,0,.5][n-1];
export function usArmyOrder(){const a=[];for(const [n,count] of [[1,10],[2,15],[3,30],[4,500],[5,50],[6,50],[8,10],[9,1]])for(let i=0;i<count;i++)a.push(n); // shuffle except first small wave
 for(let i=a.length-1;i>1;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a;}
export const KRONOS_HP=250000000;
export const KRONOS_SPEED=s=>Math.max(0,s-50);
const timeForms=['시간','모래시계','시계탑','황금 톱니','별의 시대','시간의 균열','과거','미래','영원','태초'];
const timeEffects=['충격파','광선','운석','연속 폭발','회복','보호막','순간이동','시간 함정','회오리','종말'];
export const KRONOS_SKILLS=timeForms.flatMap((form,tier)=>timeEffects.map((effect,kind)=>({name:form+' · '+effect,tier,kind,radius:80+tier*15,damage:10+tier*5})));
export const KRONOS_NAMES=KRONOS_SKILLS.map(x=>x.name);
export const divinePrice=id=>id>=144?1000000:100000;
export const creatorName=n=>n==='이승호';
export const creatorLabel=n=>creatorName(n)?n+' [제작자]':n;
export const cloverMultiplier=(equipped,random=Math.random)=>equipped&&random()<.1?2:1;
export function earlyChicken(stage,species,count){return (stage===1||stage==='chicken')&&species===1&&count<10}
