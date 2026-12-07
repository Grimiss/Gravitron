import assert from 'node:assert/strict';
import * as T from 'three';
import {overdrive,roverSurfaceHeight,terrainHeight} from '../src/overdrive.js';

globalThis.document={body:{dataset:{}}};
Object.defineProperty(globalThis,'navigator',{value:{getGamepads:()=>[]}});
const cache=new Map();
const floor=(x,z)=>roverSurfaceHeight(x,z,(gx,gz)=>{
 const k=gx+','+gz;
 if(!cache.has(k))cache.set(k,terrainHeight(gx,gz));
 return cache.get(k);
});
const v=new T.Vector3(),opts={pilot:false,autoCam:true,cruise:100,y:-1};
let worstTyre=Infinity,worstHull=Infinity,hops=0,samples=0;
for(const [startX,xControl] of [[0,0],[280,0],[-260,0],[35,.37],[-35,-.35]]){
 const ship=new T.Group();
 // Sample hull geometry with the real rover nose and underside dimensions.
 const nose=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([
  -28.8,7.2,108,28.8,7.2,108,39.6,-20.16,-75.6,
  -28.8,7.2,108,39.6,-20.16,-75.6,-39.6,-20.16,-75.6
 ],3));
 const hull=new T.Mesh(nose,new T.MeshBasicMaterial());hull.name='Test hull';ship.add(hull);
 const status={};
 const world=overdrive({ship,camera:new T.PerspectiveCamera(),controls:{target:new T.Vector3(),update(){}},status});
 world.enter();
 for(let i=0;i<165;i++)world.update(.05,{pilot:false,cruise:0});
 world.craft.position.x=startX;
 const wheels=world.craft.children.filter(o=>o.name==='Rover wheel');
 assert.equal(wheels.length,4);
 const body=world.craft.getObjectByName('Test hull');
 function verify(){
  world.craft.updateMatrixWorld(true);
  for(const root of [...wheels,body])root.traverse(o=>{
   if(!o.isMesh)return;
   const p=o.geometry.attributes.position;
   for(let j=0;j<p.count;j++){
    v.fromBufferAttribute(p,j).applyMatrix4(o.matrixWorld);
    const clear=v.y-floor(v.x,v.z)-.35;
    if(root===body)worstHull=Math.min(worstHull,clear);
    else worstTyre=Math.min(worstTyre,clear);
    assert(clear>=-.04,`clipping ${clear.toFixed(3)} at ${v.x.toFixed(1)},${v.z.toFixed(1)}`);
   }
  });
  samples++;
 }
 for(let i=0;i<245;i++){
  world.update(.035,{...opts,x:i<90?xControl:0});
  if(status.textContent.includes('HOP'))hops++;
  if(i%3===0)verify();
 }
 world.depart();
 for(let i=0;i<30;i++){world.update(.035,opts);verify();}
}
assert(hops>0,'low-gravity hops are still possible');
console.log({samples,hops,worstTyre,worstHull},'no wheel or hull penetration in the crater, turn, and takeoff tests');
