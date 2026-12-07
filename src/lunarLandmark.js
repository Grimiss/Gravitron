import * as T from 'three';
export const landmarkOffset=new T.Vector3(-4200,440,11900);
export function createLunarLandmark(){
 const group=new T.Group();group.name='Lunar wireframe companion';
 const radius=330;
 const globe=new T.SphereGeometry(radius,24,16);
 group.add(new T.Mesh(globe,new T.MeshBasicMaterial({color:0x090719,fog:false})));
 const net=new T.LineBasicMaterial({color:0xcd85ec,transparent:true,opacity:.73,fog:false});
 const stripes=new T.LineBasicMaterial({color:0xa96ae5,transparent:true,opacity:.56,fog:false});
 function loop(mat,point){
  const pts=Array.from({length:96},(_,i)=>point(i/96*Math.PI*2));
  group.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),mat));
 }
 for(let k=1;k<12;k++){
  const a=k*Math.PI/12;loop(net,b=>new T.Vector3(331*Math.sin(a)*Math.cos(b),331*Math.cos(a),331*Math.sin(a)*Math.sin(b)));
 }
 for(let k=0;k<12;k++){
  const a=k*Math.PI/12;loop(net,b=>new T.Vector3(331*Math.cos(a)*Math.sin(b),331*Math.cos(b),331*Math.sin(a)*Math.sin(b)));
 }
 for(const r of [418,449])loop(stripes,a=>new T.Vector3(r*Math.cos(a),0,r*Math.sin(a)));
 group.rotation.z=.24;group.rotation.x=.24;group.scale.setScalar(3.55);
 return group;
}
