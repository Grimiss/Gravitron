/** Autonomous itinerary. Transition time is not counted against a visit. */
export function createVoyage({random=Math.random,spaceMin=180,spaceMax=300,surfaceTime=300}={}) {
 let active=false,remaining=0,mode='space',sector,queue=[],tours=0,blackDone=false,pulseAt=0,explored=0,abyssStage=0;
 const space=()=>spaceMin+random()*(spaceMax-spaceMin);
 function resetRoute(){
  queue=[0,1,2,3];
  for(let i=queue.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[queue[i],queue[j]]=[queue[j],queue[i]];}
  blackDone=false;
 }
 return {
  get active(){return active;},
  get remaining(){return Math.max(0,remaining);},
  start(currentSector){active=true;remaining=space();mode='space';sector=currentSector;tours=0;resetRoute();},
  stop(){active=false;},
  tick(dt,{phase,busy,currentSector,worldIndex}){
   if(!active)return null;
   if(sector!==currentSector){sector=currentSector;tours++;resetRoute();remaining=space();}
   if(busy||phase==='transit')return null;
   if(mode!==phase){mode=phase;remaining=mode==='surface'?surfaceTime:space();pulseAt=14;explored=0;abyssStage=0;}
   remaining-=dt;
   if(remaining<=0){
    if(mode==='surface'){remaining=space();return {kind:'depart'};}
    if(queue.length){remaining=space();return {kind:'land',index:queue.shift()};}
    if(tours%2===1&&!blackDone){blackDone=true;remaining=space();return {kind:'BLACK HOLE'};}
    remaining=space();return {kind:'WORMHOLE'};
   }
   if(mode==='surface'){
    explored+=dt;
    if(worldIndex===1&&abyssStage===0&&explored>=surfaceTime*.15){abyssStage=1;return {kind:'dive',enabled:true};}
    if(worldIndex===1&&abyssStage===1&&explored>=surfaceTime*.76){abyssStage=2;return {kind:'dive',enabled:false};}
    if(worldIndex===3&&explored>=pulseAt){pulseAt+=12+random()*14;return {kind:'steer',x:random()<.5?-1:1};}
   }
   return null;
  }
 };
}
