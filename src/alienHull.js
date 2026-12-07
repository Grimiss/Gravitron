import * as T from 'three';
export const alienColors=[0xe9bd7d,0x6dd9e7,0xd99bdc,0x8ed8ac,0xbca4fa,0x9bc4f3];

export function addAlienHull(group,variant,color){
 const material=new T.LineBasicMaterial({color});
 function part(geometry){
  const edge=new T.EdgesGeometry(geometry,18);geometry.dispose();
  const mesh=new T.LineSegments(edge,material);group.add(mesh);return mesh;
 }
 if(variant%3===0){
  part(new T.SphereGeometry(65,12,6)).scale.y=.25;
  part(new T.SphereGeometry(25,10,5)).position.y=15;
 }else if(variant%3===1){
  part(new T.OctahedronGeometry(65)).scale.set(.7,.5,1.4);
 }else{
  part(new T.TorusGeometry(50,12,5,16));
  part(new T.IcosahedronGeometry(22));
 }
 return group;
}
