const clamp=(zoom)=>Math.min(1.8,Math.max(.65,zoom));

// Zoom the lens rather than moving the camera. The automatic camera is
// still free to follow the ship, and its normal framing stays relative to
// the selected zoom on every planet.
export function attachCameraZoom({element,camera,autoActive,canDrag,onDragStart,onDragEnd,onChange=()=>{}}){
 const pointers=new Map();
 let pinching=false,lastSpan=0,dragging=false;
 function set(value){
  if(!Number.isFinite(value))return;
  camera.zoom=clamp(value);
  camera.updateProjectionMatrix();
  onChange(camera.zoom);
 }
 const nudge=direction=>set(camera.zoom*Math.pow(1.15,direction));
 const span=()=>{
  const [a,b]=pointers.values();
  return a?.touch&&b?.touch?Math.hypot(a.x-b.x,a.y-b.y):0;
 };
 function onDown(e){
  if(!autoActive())return;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,originX:e.clientX,originY:e.clientY,touch:e.pointerType==='touch'});
  if(e.pointerType==='touch'&&pointers.size>=2){pinching=true;lastSpan=span();}
 }
 function onMove(e){
  const p=pointers.get(e.pointerId);
  if(!p||!autoActive())return;
  p.x=e.clientX;p.y=e.clientY;
  if(pinching){
   // Don’t hand a pinch (or its remaining finger) off as a camera drag.
   e.preventDefault();e.stopImmediatePropagation();
   const next=span();
   if(lastSpan>3&&next>3)set(camera.zoom*next/lastSpan);
   lastSpan=next;
  }else if(!dragging&&canDrag()&&(p.touch||e.buttons)&&Math.hypot(p.x-p.originX,p.y-p.originY)>6){
   dragging=true;onDragStart();
  }
 }
 function onEnd(e){
  if(!pointers.delete(e.pointerId))return;
  lastSpan=span();
  if(pointers.size===0){
   pinching=false;
   if(dragging){dragging=false;onDragEnd();}
  }
 }
 const capture={capture:true,passive:false};
 element.addEventListener('wheel',e=>{
  if(!autoActive()||!e.deltaY)return;
  e.preventDefault();e.stopImmediatePropagation();
  const amount=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?180:1);
  nudge(Math.max(-2,Math.min(2,-amount/100)));
 },capture);
 element.addEventListener('pointerdown',onDown,capture);
 element.addEventListener('pointermove',onMove,capture);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])element.addEventListener(type,onEnd,capture);
 return {nudge,set};
}
