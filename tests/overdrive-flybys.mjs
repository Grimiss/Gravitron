import * as T from 'three';
import assert from 'node:assert/strict';
import {overdrive} from '../src/overdrive.js';
import {setDensity} from '../src/density.js';
setDensity(2);globalThis.document={body:{dataset:{}}};Object.defineProperty(globalThis,'navigator',{value:{getGamepads:()=>[]}});
const world=overdrive({ship:new T.Group(),camera:new T.PerspectiveCamera(),status:{},controls:{target:new T.Vector3(),update(){}}});world.enter();
const fly=world.scene.getObjectByName('Overdrive UFO traffic'),old=new Map();
assert.equal(fly.children.length,6);
let maxCount=0,maxAltitude=0,lowPasses=0;
for(let i=0;i<2000;i++){
 world.update(.04,{cruise:0,pilot:false});
 const show=fly.children.filter(o=>o.visible);
 maxCount=Math.max(maxCount,show.length);
 for(const o of fly.children){
  if(!o.visible){old.delete(o);continue;}
  assert(o.position.toArray().every(Number.isFinite));
  if(old.has(o))assert(o.position.distanceTo(old.get(o))<50,'visible craft does not teleport');
  old.set(o,o.position.clone());
  if(o.position.distanceTo(world.craft.position)<1400&&o.position.y<520)lowPasses++;
  maxAltitude=Math.max(maxAltitude,o.position.y);
 }
}
assert(maxCount>=5&&maxAltitude>3200&&lowPasses>20);
setDensity(0);world.update(.04,{cruise:0,pilot:false});assert(fly.children.filter(o=>o.visible).length<=3);
console.log({maxCount,maxAltitude:Math.round(maxAltitude),lowPasses},'low passes, high departures, continuous paths and density passed');
