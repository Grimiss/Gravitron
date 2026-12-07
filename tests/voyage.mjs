import assert from 'node:assert/strict';
import {createVoyage,storedVoyageMinutes,saveVoyageMinutes} from '../src/voyage.js';

const v=createVoyage({random:()=>0,minutes:2});
const at=(phase,dt,extra={})=>v.tick(dt,{phase,currentSector:1,worldIndex:0,...extra});
v.start(1);
assert.equal(v.remaining,120);
assert.equal(at('space',119),null);
const first=at('space',1);
assert.equal(first.kind,'land');
assert.equal(at('transit',95),null,'landing does not count towards a stay');
assert.equal(at('surface',50),null);
assert.equal(v.remaining,70);
v.setMinutes(3);
assert.equal(v.remaining,130,'extending the timer keeps elapsed time');
v.setMinutes(1);
assert.equal(v.remaining,10,'shortening the timer keeps elapsed time');
assert.equal(at('surface',9),null);
assert.deepEqual(at('surface',1),{kind:'depart'});
assert.equal(at('transit',40),null,'ascent does not count towards flight time');
assert.equal(at('space',40,{busy:true}),null,'anomalies pause the timer');
assert.equal(at('space',59),null);
assert.equal(at('space',1).kind,'land');
assert.equal(at('surface',20),null);
v.setMinutes(0);assert.equal(v.minutes,1);
v.stop();assert.equal(at('surface',1000),null);
v.start(1);assert.equal(v.remaining,60);
for(let i=0;i<4;i++){assert.equal(at('space',60).kind,'land');assert.equal(at('surface',60).kind,'depart');}
assert.equal(at('space',60).kind,'WORMHOLE');
assert.equal(at('space',10,{currentSector:2,busy:true}),null);
assert.equal(v.remaining,60);
assert.equal(at('space',60,{currentSector:2}).kind,'land');

const settings=new Map();
globalThis.sessionStorage={getItem:k=>settings.get(k)??null,setItem:(k,value)=>settings.set(k,value)};
assert.equal(storedVoyageMinutes(),5);
saveVoyageMinutes(12);assert.equal(storedVoyageMinutes(),12);
saveVoyageMinutes(99);assert.equal(storedVoyageMinutes(),12);
console.log('Voyage timing, live adjustments, persistence, route, and transition pauses passed');
