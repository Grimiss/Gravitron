import assert from 'node:assert/strict';
import * as T from 'three';
import {attachCameraZoom} from '../src/cameraZoom.js';
import {createCameraHold,followCamera} from '../src/cameraFollow.js';

const camera=new T.PerspectiveCamera(),listeners={};
const element={addEventListener:(type,fn)=>listeners[type]=fn};
let ms=0,auto=true;
const hold=createCameraHold(()=>ms);
const zoom=attachCameraZoom({element,camera,autoActive:()=>auto,canDrag:()=>true,onDragStart:()=>hold.start(),onDragEnd:()=>hold.stop()});
const fire=(type,props={})=>{
 const e={pointerId:1,pointerType:'touch',clientX:0,clientY:0,preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;},...props};
 listeners[type](e);return e;
};
assert(fire('wheel',{deltaY:-100}).stopped);assert.equal(camera.zoom,1.15);assert.equal(hold.tick(),'follow');
zoom.set(1);
fire('pointerdown');fire('pointerdown',{pointerId:2,clientX:40});
assert(fire('pointermove',{pointerId:2,clientX:60}).prevented);assert.equal(camera.zoom,1.5);
fire('pointerup',{pointerId:2});fire('pointermove',{clientX:15});fire('pointerup');
assert.equal(hold.tick(),'follow','pinch and remaining finger do not start a hold');
fire('pointerdown');fire('pointermove',{clientX:12});assert.equal(hold.tick(),'manual');
ms=12000;assert.equal(hold.tick(),'manual','countdown does not run until release');
fire('pointerup');ms=21999;assert.equal(hold.tick(),'manual');
ms=22000;assert.equal(hold.tick(),'resume');
ms=22001;assert.equal(hold.tick(),'returning');
const ship=new T.Vector3(300,0,50),behind=new T.Vector3(0,80,-340);
camera.position.copy(ship).add(new T.Vector3(0,80,340));
for(let i=0;i<240;i++){
 followCamera(camera,ship,behind,1/60,2,true);
 assert(camera.position.distanceTo(ship)>335,'rear return arcs around the ship');
}
assert(camera.position.clone().sub(ship).distanceTo(behind)<14);
assert.equal(camera.zoom,1.5,'follow return never resets zoom');
hold.hold();ms+=10000;assert.equal(hold.tick(),'resume','fixed view can use the same timeout');
auto=false;assert(!fire('wheel',{deltaY:-100}).stopped);
zoom.set(99);assert.equal(camera.zoom,1.8);
zoom.set(-1);assert.equal(camera.zoom,.65);
console.log('Wheel, pinch, hold-after-release, smooth rear framing, fixed view timeout and persistent zoom passed.');
