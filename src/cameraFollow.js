import {Spherical,Vector3,MathUtils} from 'three';

export function createCameraHold(now=()=>performance.now()){
 let dragging=false,deadline=0,returnUntil=0;
 return {
  start(){dragging=true;deadline=0;returnUntil=0;},
  stop(){if(dragging){dragging=false;deadline=now()+10000;returnUntil=0;}},
  hold(){deadline=now()+10000;returnUntil=0;},
  clear(){dragging=false;deadline=returnUntil=0;},
  tick(){
   if(dragging||now()<deadline)return 'manual';
   if(deadline){deadline=0;returnUntil=now()+4600;return 'resume';}
   return now()<returnUntil?'returning':'follow';
  }
 };
}

const start=new Spherical(),end=new Spherical(),delta=new Vector3();
// Arc around the ship rather than taking a straight line through its hull.
export function followCamera(camera,target,offset,dt,response,returning){
 if(!returning){
  camera.position.lerp(delta.copy(target).add(offset),1-Math.exp(-dt*response));
  return;
 }
 start.setFromVector3(delta.copy(camera.position).sub(target));
 end.setFromVector3(offset);
 if(start.radius<.01){camera.position.copy(target).add(offset);return;}
 const blend=1-Math.exp(-dt*1.1);
 start.theta+=MathUtils.euclideanModulo(end.theta-start.theta+Math.PI,2*Math.PI)*blend-Math.PI*blend;
 start.phi=MathUtils.lerp(start.phi,end.phi,blend);
 start.radius=MathUtils.lerp(start.radius,end.radius,blend);start.makeSafe();
 camera.position.copy(delta.setFromSpherical(start)).add(target);
}
