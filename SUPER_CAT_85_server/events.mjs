// Shared calendar / attendance rules. All game days use modern Korea Standard Time.
export function dayKey(now=Date.now()){return new Date(now+9*3600000).toISOString().slice(0,10)}
export function attendanceReward(streak){
 if(streak===1||streak===10)return 1000;
 if(streak===20)return 20000;
 if(streak===30)return 30000;
 if(streak%10===0)return 10000;
 return 100;
}
const lunarFormatter=(()=>{try{return new Intl.DateTimeFormat('ko-KR-u-ca-dangi',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric'})}catch{return null}})();
const festivalCache=new Map();
export function winterSolsticeDay(year){
 // Approximate December solstice Julian ephemeris day (Meeus, 2000–3000) plus periodic correction.
 const y=(year-2000)/1000,J=2451900.05952+365242.74049*y-.06223*y*y-.00823*y*y*y+.00032*y*y*y*y;
 const t=(J-2451545)/36525,rad=Math.PI/180,w=(35999.373*t-2.47)*rad,delta=1+.0334*Math.cos(w)+.0007*Math.cos(2*w);
 const terms=[[485,324.96,1934.136],[203,337.23,32964.467],[199,342.08,20.186],[182,27.85,445267.112],[156,73.14,45036.886],[136,171.52,22518.443],[77,222.54,65928.934],[74,296.72,3034.906],[70,243.58,9037.513],[58,119.81,33718.147],[52,297.17,150.678],[50,21.02,2281.226],[45,247.54,29929.562],[44,325.15,31555.956],[29,60.93,4443.417],[18,155.12,67555.328],[17,288.79,4562.452],[16,198.04,62894.029],[14,199.76,31436.921],[12,95.39,14577.848],[12,287.11,31931.756],[12,320.81,34777.259],[9,227.73,1222.114],[8,15.45,16859.074]];
 const sum=terms.reduce((s,[a,b,c])=>s+a*Math.cos((b+c*t)*rad),0);
 return dayKey((J+.00001*sum/delta-2440587.5)*86400000-70000);
}
export function festivalAt(now=Date.now()){
 const key=dayKey(now);if(festivalCache.has(key))return festivalCache.get(key);
 const [y,m,d]=key.split('-').map(Number);let event=null;
 if(m===10&&d===31)event={id:'halloween',name:'할로윈'};
 else if(m===12&&d===25)event={id:'christmas',name:'크리스마스'};
 else if(m===12&&key===winterSolsticeDay(y))event={id:'dongji',name:'동지'};
 else if(lunarFormatter&&lunarFormatter.resolvedOptions().calendar==='dangi'){
  const parts=lunarFormatter.formatToParts(new Date(now)),lm=parts.find(p=>p.type==='month')?.value,ld=parts.find(p=>p.type==='day')?.value;
  const lunarKey=lm+'-'+ld;
  event=({'1-1':{id:'seollal',name:'설날'},'1-15':{id:'fullmoon',name:'정월 대보름'},'5-5':{id:'dano',name:'단오'},'8-15':{id:'chuseok',name:'추석'}})[lunarKey]||null;
 }
 if(festivalCache.size>=400)festivalCache.clear();festivalCache.set(key,event);return event;
}
export function attendanceView(q,now=Date.now()){
 const today=dayKey(now),prev=dayKey(now-86400000),last=typeof q.attendanceDay==='string'?q.attendanceDay:'';
 const stored=Number.isSafeInteger(q.attendanceStreak)&&q.attendanceStreak>0?q.attendanceStreak:0;
 const claimed=last===today,streak=claimed?stored:last===prev?stored:0;
 const next=claimed?streak:streak+1,event=festivalAt(now);
 return {today,claimed,streak,next,reward:attendanceReward(next||1),event,eventClaimed:q.festivalDay===today,holidayReward:event?10000:0};
}
export function claimAttendance(q,now=Date.now(),maxPoints=Number.MAX_SAFE_INTEGER){
 const v=attendanceView(q,now);let base=0,holiday=0;
 if(!v.claimed&&(!q.attendanceDay||q.attendanceDay<v.today)){q.attendanceDay=v.today;q.attendanceStreak=v.next;base=v.reward;}
 if(v.event&&!v.eventClaimed&&(!q.festivalDay||q.festivalDay<v.today)){q.festivalDay=v.today;holiday=10000;}
 q.points=Math.min(maxPoints,Math.max(0,Number(q.points)||0)+base+holiday);
 return {...attendanceView(q,now),base,holiday,total:base+holiday,points:q.points};
}
