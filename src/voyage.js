export const DEFAULT_VOYAGE_MINUTES=5;
export const MAX_VOYAGE_MINUTES=30;
const key='gravitron-voyage-minutes';
const valid=value=>Number.isInteger(value)&&value>=1&&value<=MAX_VOYAGE_MINUTES;
export function storedVoyageMinutes(){
 try {
  const value=Number(globalThis.sessionStorage?.getItem(key));
  if(valid(value))return value;
 } catch {}
 return DEFAULT_VOYAGE_MINUTES;
}
export function saveVoyageMinutes(value){
 if(!valid(value))return;
 try {globalThis.sessionStorage?.setItem(key,String(value));} catch {}
}

/** Autonomous itinerary. Landing, ascent and anomalies pause the countdown. */
export function createVoyage({random=Math.random,minutes=DEFAULT_VOYAGE_MINUTES}={}) {
 let active=false,remaining=0,mode='space',sector,queue=[],tours=0,blackDone=false,pulseAt=0,explored=0,abyssStage=0;
 let duration=(valid(minutes)?minutes:DEFAULT_VOYAGE_MINUTES)*60;
 function resetRoute(){
  queue=[0,1,2,3];
  for(let i=queue.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[queue[i],queue[j]]=[queue[j],queue[i]];}
  blackDone=false;
 }
 return {
  get active(){return active;},
  get remaining(){return Math.max(0,remaining);},
  get minutes(){return duration/60;},
  setMinutes(value){
   if(!valid(value))return;
   const next=value*60;
   if(active)remaining+=next-duration;
   duration=next;
  },
  start(currentSector){active=true;remaining=duration;mode='space';sector=currentSector;tours=0;resetRoute();},
  stop(){active=false;},
  tick(dt,{phase,busy,currentSector,worldIndex}){
   if(!active)return null;
   if(sector!==currentSector){sector=currentSector;tours++;resetRoute();remaining=duration;}
   if(busy||phase==='transit')return null;
   if(mode!==phase){mode=phase;remaining=duration;pulseAt=14;explored=0;abyssStage=0;}
   remaining-=dt;
   if(remaining<=0){
    if(mode==='surface'){remaining=duration;return {kind:'depart'};}
    if(queue.length){remaining=duration;return {kind:'land',index:queue.shift()};}
    if(tours%2===1&&!blackDone){blackDone=true;remaining=duration;return {kind:'BLACK HOLE'};}
    remaining=duration;return {kind:'WORMHOLE'};
   }
   if(mode==='surface'){
    explored+=dt;
    if(worldIndex===1&&abyssStage===0&&explored>=duration*.15){abyssStage=1;return {kind:'dive',enabled:true};}
    if(worldIndex===1&&abyssStage===1&&explored>=duration*.76){abyssStage=2;return {kind:'dive',enabled:false};}
    if(worldIndex===3&&explored>=pulseAt){pulseAt+=12+random()*14;return {kind:'steer',x:random()<.5?-1:1};}
   }
   return null;
  }
 };
}
