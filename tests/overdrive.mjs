import * as T from 'three';
import assert from 'node:assert/strict';
import {findSite,overdrive,settlementAt} from '../src/overdrive.js';
import {roverSweep,roverDetour} from '../src/roverClearance.js';
assert.equal(findSite(0,560,false,[],0),null);
assert.equal(findSite(0,740,false,[],0),null);
for(const home of [[0,560,false],[244,670,true],[-390,730,true],[630,1280,true],[-620,1390,true]]){
 const site=findSite(...home,[],540);assert(site);
 for(const o of site.area)assert(Math.hypot(o.x,o.z-560)>o.r+143*1.35+14);
}
const block=[{x:0,z:100,r:45}];
assert(Math.abs(roverSweep(0,0,0,200,block)-.09)<.00001);
assert(Math.abs(roverSweep(0,200,0,-200,block)-.09)<.00001);
assert.equal(roverSweep(100,0,0,200,block),1);
assert.equal(roverSweep(0,17,0,-200,block),1);
assert(roverDetour(0,-180,0,250,block));assert.equal(roverDetour(300,0,0,200,block),null);
globalThis.document={body:{dataset:{}}};Object.defineProperty(globalThis,'navigator',{value:{getGamepads:()=>[]}});
const frontAntennae=[-28.8,28.8].map(x=>({base:new T.Vector3(x,7.2,108),tip:new T.Vector3(x,7.2,166)}));
const status={},camera=new T.PerspectiveCamera(),w=overdrive({frontAntennae,ship:new T.Group(),camera,status,controls:{target:new T.Vector3(),update(){}}});w.enter();
const front=w.craft.children.filter(c=>c.name==='Rover front antenna');
assert.equal(front.length,2);
assert(front.every(g=>!g.visible));
for(let i=0;i<front.length;i++){
 const g=front[i],{base,tip}=frontAntennae[i],positions=g.children[0].geometry.attributes.position;
 assert(g.position.equals(base));
 assert(Math.abs(new T.Vector3().fromBufferAttribute(positions,1).length()-tip.distanceTo(base)/2)<1e-5);
}
const kinds=name=>w.scene.children.filter(c=>c.name===name);
assert.equal(kinds('Lunar terrain tile').length,9,'central floor is ready on entry');
for(let frame=0;frame<100;frame++)w.update(.025,{pilot:false,cruise:0});
assert.equal(kinds('Lunar terrain tile').length,25,'visible terrain preloads during descent');
const clusters=kinds('Dome settlement');
assert(clusters.length>=2,'nearby settlements preload before touchdown');
for(const cluster of clusters){
 const domes=cluster.children.filter(c=>c.name==='Domestic dome');
 assert(domes.length>=4,'retain a clustered settlement layout');
 assert(domes.every(d=>d.children[1].children[0].geometry.parameters.radius>=61),'enlarged domes');
 assert(cluster.getObjectByName('Mixing radar').position.y<45,'short radar stand');
}
const home=settlementAt(0,0).site;
const o=clusters.find(c=>c.position.x===home.x&&c.position.z===home.z),z=o.position.z,x=o.position.x;
const step=(dt,n,opts)=>{for(let i=0;i<n;i++)w.update(dt,opts);};
step(.025,335,{pilot:false,cruise:0});w.craft.position.set(x+40,30,z-240);
step(.05,170,{pilot:false,cruise:100,y:-1});
assert(Math.hypot(w.craft.position.x-x,w.craft.position.z-z)>=99&&Math.hypot(w.craft.position.x-x,w.craft.position.z-z)<100, 'rover stops at radar footprint at max throttle');
step(.025,110,{pilot:false,cruise:0,y:1});assert(w.craft.position.z<z-154, 'rover can reverse away');
w.enter();step(.025,335,{pilot:false,cruise:0});
const domes=o.children.filter(c=>c.name==='Domestic dome');
const edge=domes.reduce((a,b)=>a.position.x<b.position.x?a:b);
w.craft.position.set(x+edge.position.x,30,z+Math.min(...domes.map(d=>d.position.z))-200);
step(.05,170,{pilot:false,cruise:100,y:-1});
const domeClear=Math.min(...domes.map(d=>Math.hypot(w.craft.position.x-x-d.position.x,w.craft.position.z-z-d.position.z)-d.children[1].children[0].geometry.parameters.radius-47));
assert(domeClear>=0&&domeClear<1,'rover stops at a dome footprint');
w.enter();step(.025,335,{pilot:true,cruise:0});w.craft.position.set(x,30,z-260);
let min=Infinity;
for(let i=0;i<440;i++){
 step(.025,1,{pilot:true,cruise:65});
 min=Math.min(min,Math.hypot(w.craft.position.x-x,w.craft.position.z-z));
}
assert(min>=98.8);assert(w.craft.position.z>z+140||Math.abs(w.craft.position.x-x)>190, 'autopilot travels around radar');
assert(front.every(g=>g.visible&&g.scale.x===1),'front antennas extend after landing');
w.depart();let i=0;while(!w.update(.025,{cruise:35})&&i++<500);assert(i<500);assert(front.every(g=>!g.visible),'front antennas retract for ascent');w.exit();
// Drive out of the landing region and check that whole new settlements
// stream in. Visiting the same stretch again must keep its layout.
w.enter();
step(.025,335,{pilot:false,cruise:0});
w.craft.position.set(1050,30,1250);
step(.05,440,{pilot:false,cruise:100,y:-1});
assert(w.craft.position.z>6900,'free drive reaches multiple outer districts');
const outer=settlementAt(0,3);
assert(w.scene.children.some(c=>c.name==='Dome settlement'&&c.position.x===outer.site.x&&c.position.z===outer.site.z));
w.craft.position.set(0,30,0);step(.05,1,{pilot:false,cruise:0});
assert(w.scene.children.some(c=>c.name==='Dome settlement'&&c.position.x===o.position.x&&c.position.z===o.position.z));
assert(!w.scene.children.some(c=>c.name==='Dome settlement'&&c.position.x===outer.site.x&&c.position.z===outer.site.z));
const network=[];
for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
 const {site,channel}=settlementAt(i,j);
 assert(site.domes.length>=4);
 for(const other of network){
  const d=Math.hypot(site.x-other.x,site.z-other.z);
  assert(d>1200,'settlements still have open space between them');
  if(d<2400)for(const a of site.area)for(const b of other.area)assert(Math.hypot(a.x-b.x,a.z-b.z)>a.r+b.r+14);
 }
 network.push({...site,channel});
}
assert(Math.hypot(home.x-settlementAt(0,1).site.x,home.z-settlementAt(0,1).site.z)<2800,
 'the first outbound settlement is closer than before');
assert.equal(new Set(network.map(o=>o.channel)).size,3);
console.log({clusters:clusters.length,closestAutoPass:min.toFixed(1),finalX:w.craft.position.x.toFixed(1),finalZ:w.craft.position.z.toFixed(1)},'crater bowl/rim, three non-home colours, max-speed stopping, reversing, steering around and ascent passed');
