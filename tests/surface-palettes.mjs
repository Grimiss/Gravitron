import assert from 'node:assert/strict';
import * as T from 'three';
import {mixColors,worldNames,surfacePalette,surfaceMixChannels} from '../src/mixPalette.js';
import {skyline} from '../src/skyline.js';
import {abyss} from '../src/abyss.js';
import {overdrive,settlementAt} from '../src/overdrive.js';
import {hover} from '../src/hover.js';

globalThis.document={body:{dataset:{}},createElement:()=>({style:{}}),querySelector:()=>({append(){}})};
Object.defineProperty(globalThis,'navigator',{value:{getGamepads:()=>[]}});
for(const [index,make] of [skyline,abyss,overdrive,hover].entries()){
 const name=worldNames[index],palette=surfacePalette(name),own=mixColors[index];
 const expected=mixColors.filter(c=>c!==own);
 assert.deepEqual(palette,expected);
 const world=make({ship:new T.Group(),camera:new T.PerspectiveCamera(),status:{},controls:{target:new T.Vector3(),update(){}}});
 world.enter();
 for(let frame=0;frame<32;frame++)world.update(.05,{pilot:false,autoCam:true,cruise:0,x:0,y:0});
 // Inspect the actual scene materials, including prebuilt traffic and props.
 const actual=new Set();
 world.scene.traverse(o=>{
  const c=o.material?.color?.getHex();
  if(!mixColors.includes(c))return;
  if(c===own){
   const pos=o.geometry.attributes.position;
   if(name==='OVERDRIVE')assert(o.isLineSegments&&o.parent.isMesh&&o.parent.geometry.type==='PlaneGeometry','green is reserved for the lunar grid');
   else if(name==='HOVER'){
    assert(o.isLineSegments&&o.parent.isGroup);
    for(let i=0;i<pos.count;i++)assert([8,190].includes(pos.getY(i)),'yellow is reserved for road guides');
   }else assert.fail(name+' props use the planet colour');
  }else actual.add(c);
 });
 assert.deepEqual([...actual].sort(),[...expected].sort());
 if(name==='OVERDRIVE'){
  const allowed=surfaceMixChannels(name);
  for(let x=-3;x<=3;x++)for(let z=-3;z<=3;z++)assert(allowed.includes(settlementAt(x,z)?.channel));
  const fleet=world.scene.getObjectByName('Overdrive UFO traffic');
  for(const ship of fleet.children){
   assert(allowed.includes(ship.userData.mixChannel));
   assert(ship.children.every(o=>o.material.color.getHex()===mixColors[ship.userData.mixChannel]));
  }
 }
}
console.log('All four actual surface scenes use the three non-home mixing colours for items.');
