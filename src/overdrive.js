import {followCamera} from './cameraFollow.js';
import {mixColors as colors,surfaceMixChannels} from './mixPalette.js';
import {getDensity} from './density.js';
import {roverSweep,roverDetour} from './roverClearance.js';
import {createLunarLandmark,landmarkOffset} from './lunarLandmark.js';
import {addAlienHull} from './alienHull.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone as cloneModel} from 'three/addons/utils/SkeletonUtils.js';
const modelCache=new Map();
export function loadOverdriveAsset(url){
 if(!modelCache.has(url)){const promise=new GLTFLoader().loadAsync(url).then(g=>g.scene).catch(e=>{modelCache.delete(url);throw e;});modelCache.set(url,promise);}
 return modelCache.get(url).then(model=>cloneModel(model));
}


const {clamp,smoothstep}=T.MathUtils;
const TILE=900, RES=42, CLEARANCE=19, GRAVITY=52;
const channels=surfaceMixChannels('OVERDRIVE');
const hash=(x,z,n)=>{const a=Math.sin(x*127.1+z*311.7+n*74.7)*43758.5453;return a-Math.floor(a);};
const first=[{x:0,z:560,r:143,d:50},{x:252,z:274,r:103,d:31},{x:-244,z:186,r:89,d:28}];
function craters(ix,iz){
 return Array.from({length:3},(_,i)=>({x:(ix+.12+.76*hash(ix,iz,i+1))*TILE,z:(iz+.13+.74*hash(ix,iz,i+15))*TILE,r:66+hash(ix,iz,i+29)*114,d:19+hash(ix,iz,i+43)*53}))
  .filter(c=>Math.hypot(c.x,c.z)>245&&first.every(f=>Math.hypot(c.x-f.x,c.z-f.z)>c.r+f.r*.88));
}
const dwellings=[[-85,-38,30],[-160,-29,36],[-243,-40,32],[-119,-108,34],[-202,-108,37],[-274,-118,29],[-48,-105,28],[-152,-174,32],[35,-90,22],[38,-170,25],[-45,-220,23],[-250,-220,24]]
 .map(([x,z,r])=>[x*2.15+90,z*2.15+30,Math.round(r*2.2)]);
const radarFootprint=[0,0,62],padFootprint=[-139,154,49];
const radarStandHeight=37;
// A separate, much wider grid keeps settlements clustered internally, but
// leaves long open stretches between them. The same coordinates always
// produce the same settlement, even after its terrain has streamed out.
const SETTLEMENT_SPACING=2250, HOME_X=244, HOME_Z=670, SITE_SHIFT=450;
const settlementRadius=SITE_SHIFT+950;
const channelAt=(x,z)=>{const n=channels.length;return channels[((1+x+2*z)%n+n)%n];};
export function settlementAt(ix,iz){
 const home=ix===0&&iz===0;
 const x=HOME_X+ix*SETTLEMENT_SPACING+(home?0:(hash(ix,iz,66)-.5)*240);
 const z=HOME_Z+iz*SETTLEMENT_SPACING+(home?0:(hash(ix,iz,67)-.5)*240);
 const site=findSite(x,z,true,[],SITE_SHIFT);
 return site&&{site,channel:channelAt(ix,iz),phase:home?6:hash(ix,iz,68)*48};
}
const closerThan=(a,b,r)=>(a.x-b.x)**2+(a.z-b.z)**2<r*r;
const around=(dx,dz,max)=>{
 const points=[[dx,dz]];
 for(let d=30;d<=max;d+=30)for(let i=0;i<16;i++){
  const a=(i+(d/30%2)*.5)*Math.PI*2/16;
  points.push([dx+Math.cos(a)*d,dz+Math.sin(a)*d]);
 }
 return points;
};
const domePlans=dwellings.map(([dx,dz,r])=>({r,spots:around(dx,dz,180)}));
// Dome sites are packed individually so the larger buildings can wrap around a
// crater while keeping each enlarged foundation (and collider) fully clear.
export function findSite(x,z,station,blocked=[],maxShift=240,bounds=null){
 const near=[...first],extent=maxShift+1100;
 for(let i=Math.floor((x-extent)/TILE);i<=Math.floor((x+extent)/TILE);i++)
  for(let j=Math.floor((z-extent)/TILE);j<=Math.floor((z+extent)/TILE);j++)near.push(...craters(i,j));
 const clear=(o,placed=[])=>{
  if(bounds&&(o.x-o.r<bounds.x||o.x+o.r>bounds.x+TILE||o.z-o.r<bounds.z||o.z+o.r>bounds.z+TILE))return false;
  return Math.hypot(o.x,o.z)>=o.r+110
   &&!near.some(c=>closerThan(o,c,o.r+1.35*c.r+14))
   &&!blocked.some(q=>closerThan(o,q,o.r+q.r+14))
   &&!placed.some(q=>closerThan(o,q,o.r+q.r+9));
 };
 const make=(a,b,[dx,dz,r])=>({x:a+dx,z:b+dz,r});
 const plans=station?domePlans:[];
 let best=null,attempts=0;
 for(const [a,b] of around(x,z,maxShift)){
  const radar=make(a,b,radarFootprint);
  if(!clear(radar))continue;
  if(!station)return {x:a,z:b,area:[radar],domes:[]};
  const pad=make(a,b,padFootprint);
  if(!clear(pad,[radar]))continue;
  const occupied=[radar,pad],domes=[];
  for(const {r,spots} of plans){
   for(const [dx,dz] of spots){
    const footprint=make(a,b,[dx,dz,r+10]);
    if(clear(footprint,occupied)){domes.push([dx,dz,r]);occupied.push(footprint);break;}
   }
  }
  const site={x:a,z:b,area:[radar,...occupied.slice(2),pad],domes};
  if(site.domes.length===plans.length)return site;
  if(!best||site.domes.length>best.domes.length)best=site;
  if(++attempts>=42&&best.domes.length>=5)break;
 }
 return best&&best.domes.length>=4?best:null;
}
function bowl(c,x,z){
 const q=((x-c.x)**2+(z-c.z)**2)/c.r**2;
 if(q>1.82)return 0;
 const r=Math.sqrt(q);
 return -c.d*(1-smoothstep(r,.18,.9))+c.d*.24*Math.exp(-((r-.93)**2)/.018)*(1-smoothstep(r,1,1.35));
}
export function terrainHeight(x,z,near){
 if(!near){
  near=[...first];const a=Math.floor(x/TILE),b=Math.floor(z/TILE);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)near.push(...craters(a+i,b+j));
 }
 let y=18*Math.sin(x*.004)*Math.sin(z*.0045)+12*Math.sin(z*.0104+x*.007)+7*Math.cos(x*.020-z*.016);
 for(const c of near)y+=bowl(c,x,z);
 // Continuous regional geology, shared by rendering, suspension and foundations.
 const distance=Math.hypot(x,z);
 const blend=smoothstep(distance,850,2400);
 const region=.5+.5*Math.sin(x*.00043+Math.cos(z*.00051)*1.7);
 const ridge=Math.pow(.5+.5*Math.sin(x*.0014+z*.00072+1.4*Math.sin(z*.0011)),3);
 const valley=Math.exp(-Math.pow(Math.sin(z*.00105+x*.00037+Math.sin(x*.0008))/.31,2));
 y+=blend*(region*165*ridge-70*valley+24*Math.sin(x*.0019-z*.0012));
 const canyon=Math.exp(-Math.pow(Math.sin(x*.00071+Math.sin(z*.00063)*.8)/.19,2));y-=smoothstep(distance,1800,4200)*canyon*85;
 const massif=Math.pow(Math.max(0,Math.sin(x*.00037+Math.sin(z*.00051)*1.3)*Math.cos(z*.00042)),2.5);y+=smoothstep(distance,2200,4800)*massif*950;
 return y;
}
// Match THREE.PlaneGeometry's triangle split, not the analytic height
// between its vertices: the wireframe is drawn over these same triangles.
export function roverSurfaceHeight(x,z,read=terrainHeight){
 const step=TILE/RES,ix=Math.floor(x/step),iz=Math.floor(z/step);
 const u=x/step-ix,v=z/step-iz,a=read(ix*step,iz*step),b=read(ix*step,(iz+1)*step),
  d=read((ix+1)*step,iz*step);
 return u+v<=1?a+u*(d-a)+v*(b-a):
  b*(1-u)+d*(1-v)+read((ix+1)*step,(iz+1)*step)*(u+v-1);
}

export function roverVertical(state,ground,dt){
 const rise=(ground-state.floor)/dt;
 let {y,vy,grounded}=state;
 if(grounded){
  if(rise<vy-GRAVITY*dt*1.65 && vy>11){grounded=false;vy=Math.min(vy,42);}
  else return {y:ground,floor:ground,vy:clamp(rise,-64,68),grounded:true};
 }
 vy-=GRAVITY*dt;y+=vy*dt;
 if(y<=ground){
  const impact=rise-vy;
  if(impact>33){vy=Math.min(22,impact*.25);y=ground+.03;}
  else {vy=clamp(rise,-64,68);y=ground;grounded=true;}
 }
 return {y,vy,grounded,floor:ground};
}

export function overdrive({ship,camera,controls,status,frontAntennae=[]}){
 let quality='WIREFRAME';try{quality=localStorage.getItem('overdrive-quality')||(localStorage.getItem('overdrive-realism')==='true'?'REALISM':'WIREFRAME');}catch{}if(!['WIREFRAME','REALISM','ULTRA'].includes(quality))quality='WIREFRAME';let realistic=quality!=='WIREFRAME';
 const scene=new T.Scene();scene.background=new T.Color(0x030409);scene.fog=new T.FogExp2(0x07160c,.00021);
 const ambient=new T.HemisphereLight(0xc8d7f0,0x716478,2.1);scene.add(ambient);
 const sunlight=new T.DirectionalLight(0xf6e9d7,2.2);sunlight.position.set(-5,3,-4);scene.add(sunlight);scene.add(sunlight.target);sunlight.shadow.mapSize.set(1024,1024);Object.assign(sunlight.shadow.camera,{left:-650,right:650,top:650,bottom:-650,near:10,far:2400});sunlight.shadow.camera.updateProjectionMatrix();sunlight.shadow.bias=-.00015;sunlight.shadow.normalBias=1.5;
 // Static procedural environment map: no per-frame reflection capture.
 let cinematicEnv;
 function getCinematicEnv(){
 if(cinematicEnv)return cinematicEnv;
 const w=256,h=128,data=new Uint8Array(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const v=y/(h-1),u=x/w,sky=Math.max(0,1-v*2),haze=Math.exp(-Math.pow((v-.5)*8,2)),sun=Math.exp(-Math.pow((u-.62)*18,2)-Math.pow((v-.38)*25,2));
 const i=(y*w+x)*4;data[i]=Math.min(255,35+sky*65+haze*100+sun*180);data[i+1]=Math.min(255,27+sky*95+haze*62+sun*160);data[i+2]=Math.min(255,25+sky*145+haze*35+sun*115);data[i+3]=255;
 }
 cinematicEnv=new T.DataTexture(data,w,h,T.RGBAFormat);cinematicEnv.colorSpace=T.SRGBColorSpace;cinematicEnv.mapping=T.EquirectangularReflectionMapping;cinematicEnv.needsUpdate=true;return cinematicEnv;
 }
 const stars=new Float32Array(1800*3);
 for(let i=0;i<stars.length;i+=3){const a=Math.random()*6.283,y=.05+Math.random()*.95,r=Math.sqrt(1-y*y)*15500;stars.set([r*Math.cos(a),y*15500,r*Math.sin(a)],i);}
 const starGeo=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(stars,3));
 const sky=new T.Points(starGeo,new T.PointsMaterial({color:0xc2d0e7,size:1.55,sizeAttenuation:false,fog:false}));scene.add(sky);
 const horizon=createLunarLandmark();scene.add(horizon);
 function positionHorizon(){horizon.position.copy(craft.position).add(landmarkOffset);}
 const craft=ship.clone(true);scene.add(craft);
 // Hide the orbit hardware; the rover has its own rear pair and half-length front pair.
 for(const o of craft.children)if(o.userData.orbitWing||o.userData.antenna||(o.isLine&&o.geometry.attributes.position.count===2))o.visible=false;
 // Sample the actual underside/nose mesh in craft-local coordinates.
 const hullSamples=[],seenHull=new Set(),sample=new T.Vector3(),localMat=new T.Matrix4();
 craft.updateMatrixWorld(true);
 const inverse=craft.matrixWorld.clone().invert();
 function hullPoint(v){
  const key=v.toArray().map(n=>n.toFixed(2)).join(',');
  if(!seenHull.has(key)){seenHull.add(key);hullSamples.push(v.clone());}
 }
 const triangle=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
 craft.traverseVisible(o=>{
  if(!o.isMesh)return;
  localMat.multiplyMatrices(inverse,o.matrixWorld);
  const pos=o.geometry.attributes.position,index=o.geometry.index;
  for(let i=0;i<(index?.count??pos.count)-2;i+=3){
   triangle.forEach((v,j)=>hullPoint(v.fromBufferAttribute(pos,index?index.getX(i+j):i+j).applyMatrix4(localMat)));
   for(let j=0;j<3;j++)hullPoint(sample.copy(triangle[j]).lerp(triangle[(j+1)%3],.5));
   hullPoint(sample.copy(triangle[0]).add(triangle[1]).add(triangle[2]).multiplyScalar(1/3));
  }
 });
 const metal=new T.MeshBasicMaterial({color:0x242b3b}),rimMat=new T.LineBasicMaterial({color:0x8c9cae});
 function outlined(g,mat,lineMat=rimMat){const group=new T.Group();group.add(new T.Mesh(g,mat),new T.LineSegments(new T.EdgesGeometry(g),lineMat));return group;}
 const wheelGeo=new T.CylinderGeometry(43,43,38,18);wheelGeo.rotateZ(Math.PI/2);
 const tire=new T.MeshBasicMaterial({color:0x161b23}),wheels=[];
 for(const x of [-1,1])for(const z of [-1,1]){
  const pivot=new T.Group();pivot.name='Rover wheel';const wheel=outlined(wheelGeo,tire,new T.LineBasicMaterial({color:0x9ab8a3}));pivot.position.set(x*105,-33,z*65);pivot.add(wheel);for(let i=0;i<18;i++){const a=i*Math.PI*2/18,tread=outlined(new T.BoxGeometry(40,5,10),tire);tread.position.set(0,43*Math.cos(a),43*Math.sin(a));tread.rotation.x=a;wheel.add(tread)}const arm=outlined(new T.BoxGeometry(1,8,10),metal);craft.add(arm);craft.add(pivot);wheels.push({pivot,wheel,z,x,arm});
 }
 const aerial=[];
 for(const side of [-1,1]){
  const base=new T.Vector3(side*39,20,-68),tip=new T.Vector3(side*18,53,-42),g=new T.Group();
  g.position.copy(base);g.add(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),tip]),new T.LineBasicMaterial({color:0xc9d7ee})));
  const lamp=new T.Mesh(new T.SphereGeometry(4,8,6),new T.MeshBasicMaterial({color:0x9bc4f3}));lamp.position.copy(tip);g.add(lamp);craft.add(g);aerial.push({g,lamp,glow:0});
 }
 const frontAerials=frontAntennae.map(({base,tip})=>{
  const g=new T.Group();g.name='Rover front antenna';g.position.copy(base);craft.add(g);
  const half=tip.clone().sub(base).multiplyScalar(.5);
  const rod=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),half]),new T.LineBasicMaterial({color:0xc9d7ee}));
  const cap=new T.Mesh(new T.SphereGeometry(3,8,6),new T.MeshBasicMaterial({color:0x9bc4f3}));cap.position.copy(half);
  g.add(rod,cap);g.visible=false;
  return g;
 });
 const surfaceMat=new T.MeshBasicMaterial({color:0x031009});
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
 const ctx=canvas.getContext('2d');const pixels=ctx.createImageData(256,256);
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){const i=(y*256+x)*4;const n=hash(x,y,91);const broad=Math.sin(x*.049)*Math.cos(y*.049)*13;const v=n*37+broad;pixels.data.set([128+v,83+v*.8,54+v*.65,255],i);}
 ctx.putImageData(pixels,0,0);
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;
 const realisticGround=new T.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:2.5,roughness:.98,vertexColors:true});
 const realMetal=new T.MeshStandardMaterial({color:0x777b80,roughness:.55,metalness:.45});
 const realTire=new T.MeshStandardMaterial({color:0x292522,roughness:.94});
 const originalMaterials=new WeakMap(),originalVisibility=new WeakMap();
 const realShell=new T.MeshStandardMaterial({color:0x9caab2,metalness:.58,roughness:.32});
 const realGlass=new T.MeshStandardMaterial({color:0x263c48,metalness:.55,roughness:.22});
 const habitatGlass=new T.MeshPhysicalMaterial({color:0x90b4c5,transparent:true,opacity:.32,roughness:.16,metalness:.15,depthWrite:false,side:T.FrontSide});
 const warmInterior=new T.MeshStandardMaterial({color:0xc39a70,emissive:0xffa45a,emissiveIntensity:.42,roughness:.7});
 const darkFrame=new T.MeshStandardMaterial({color:0x34434a,metalness:.65,roughness:.36});
 realisticGround.bumpScale=5;
 realisticGround.onBeforeCompile=shader=>{
 shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 terrainP;').replace('#include <begin_vertex>','#include <begin_vertex>\nterrainP=position;');
 shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 terrainP;').replace('#include <color_fragment>','#include <color_fragment>\nfloat strata=sin(terrainP.y*.32+sin(terrainP.x*.032)*1.4+sin(terrainP.z*.04)); float grit=sin(terrainP.x*.77+terrainP.z*.51)*sin(terrainP.z*.83-terrainP.x*.39); diffuseColor.rgb*=.88+.12*strata+.08*grit;');
 };
 const skyDome=new T.Mesh(new T.SphereGeometry(14000,32,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{time:{value:0},cinematic:{value:0}},vertexShader:'varying vec3 p; void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float time; uniform float cinematic; varying vec3 p; float cloud(vec2 q){return sin(q.x)*cos(q.y)*.5+sin(q.x*2.13+q.y*.7)*.23+cos(q.y*4.1-q.x)*.12;} void main(){vec3 d=normalize(p);float h=max(d.y,0.);vec3 c=mix(vec3(.69,.43,.27),vec3(.085,.17,.29),pow(h,.48));vec2 q=d.xz/(h+.19)*4.+vec2(time*.013,0.);float cl=smoothstep(.22,.64,cloud(q))*smoothstep(.04,.18,h);c=mix(c,vec3(.68,.53,.44),cl*.48);float a=max(dot(d,normalize(vec3(-.7,.25,-.6))),0.);c=mix(c,c*vec3(.78,.86,1.08)+vec3(.20,.07,.045)*exp(-h*7.),cinematic);gl_FragColor=vec4(c+pow(a,24.)*vec3(.38,.19,.07)+pow(a,900.)*vec3(1.,.86,.62),1.);}'}));scene.add(skyDome);skyDome.visible=false;
 const planet=new T.Mesh(new T.SphereGeometry(1250,48,32),new T.MeshStandardMaterial({color:0x938e85,roughness:1,fog:false}));scene.add(planet);planet.visible=false;planet.material.onBeforeCompile=shader=>{shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 planetP;').replace('#include <begin_vertex>','#include <begin_vertex>\nplanetP=position;');shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 planetP;').replace('#include <color_fragment>','#include <color_fragment>\nfloat b=.5+.5*sin(planetP.y*.035+sin(planetP.x*.008)*.7); diffuseColor.rgb*=mix(vec3(.48,.65,.85),vec3(1.,.83,.72),b);');};const ring=new T.Mesh(new T.RingGeometry(1530,2520,96),new T.MeshBasicMaterial({color:0xb6a38e,side:T.DoubleSide,transparent:true,opacity:.48,fog:false,depthWrite:false}));ring.rotation.x=1.12;ring.rotation.z=.35;planet.add(ring);
 const rockGeo=new T.IcosahedronGeometry(1,1),rockMat=new T.MeshStandardMaterial({color:0x80604b,roughness:1});
 const rp=rockGeo.attributes.position;for(let i=0;i<rp.count;i++){const x=rp.getX(i),y=rp.getY(i),z=rp.getZ(i),n=1+.18*Math.sin(x*9+y*7)*Math.cos(z*11);rp.setXYZ(i,x*n,y*n,z*n);}rockGeo.computeVertexNormals();
 const crystalGeo=new T.LatheGeometry([new T.Vector2(.65,-1.55),new T.Vector2(1,-1.2),new T.Vector2(.85,.65),new T.Vector2(0,1.55)],6),crystalMats=channels.map(c=>new T.MeshStandardMaterial({color:colors[c],emissive:colors[c],emissiveIntensity:.24,roughness:.19,metalness:.42}));
 // Continuous, overlapping eroded ridge profiles instead of isolated pointed peaks.
 const mountainGeo=new T.PlaneGeometry(2,2,64,40);mountainGeo.rotateX(-Math.PI/2);
 const mp=mountainGeo.attributes.position;
 const mc=new Float32Array(mp.count*3);
 for(let i=0;i<mp.count;i++){
 const x=mp.getX(i),z=mp.getZ(i),edge=Math.max(0,1-x*x)*Math.max(0,1-z*z);
 const ridge=.42+.18*Math.sin(x*5+z*2)+.13*Math.cos(x*11-z*5)+.07*Math.sin(x*23+z*17);
 const crest=Math.pow(Math.max(0,1-Math.abs(z-.16*Math.sin(x*6))),2.1);
 const y=edge*(ridge*.65+crest*.48+.035*Math.sin(x*43+z*31));
 mp.setY(i,y);const shade=.78+.12*Math.sin(y*42+x*2)+.07*Math.cos(x*27+z*18);mc.set([shade,shade,shade],i*3);
 }
 mountainGeo.setAttribute('color',new T.BufferAttribute(mc,3));mountainGeo.computeVertexNormals();
 const mountainMat=new T.MeshStandardMaterial({color:0x9a7359,roughness:1,vertexColors:true});
 const mountains=new T.InstancedMesh(mountainGeo,mountainMat,28),mountDummy=new T.Object3D();mountains.frustumCulled=false;scene.add(mountains);mountains.visible=false;
 for(let i=0;i<28;i++){const a=i*Math.PI*2/28;const radius=4800+hash(i,0,9)*1900;const h=750+hash(i,0,8)*1250;mountDummy.position.set(Math.cos(a)*radius,-240,Math.sin(a)*radius);mountDummy.scale.set(1100+hash(i,0,7)*1100,h,850+hash(i,0,6)*850);mountDummy.rotation.y=-a+Math.PI/2;mountDummy.updateMatrix();mountains.setMatrixAt(i,mountDummy.matrix);}
 const windowMat=new T.MeshStandardMaterial({color:0x223b49,emissive:0x80b9ce,emissiveIntensity:.35,roughness:.25});
 const plantStemGeo=new T.CylinderGeometry(.13,.28,1,6),plantCrownGeo=new T.IcosahedronGeometry(1,1);
 const plantStemMat=new T.MeshStandardMaterial({color:0x59463a,roughness:.92});
 const plantCrownMat=new T.MeshStandardMaterial({color:0xffffff,roughness:.82,vertexColors:false});
 const solarMat=new T.MeshStandardMaterial({color:0x233d60,metalness:.65,roughness:.28});
 const windowGeo=new T.BoxGeometry(1,1,1);const habitatTrim=new T.MeshStandardMaterial({color:0x504b43,roughness:.65,metalness:.3});
 

 const trackCount=4096,trackGeo=new T.BufferGeometry(),trackData=new Float32Array(trackCount*18);
 const trackAttr=new T.BufferAttribute(trackData,3).setUsage(T.DynamicDrawUsage);trackGeo.setAttribute('position',trackAttr);trackGeo.setDrawRange(0,0);
 const tracks=new T.Mesh(trackGeo,new T.MeshBasicMaterial({color:0x66442f,side:T.DoubleSide,transparent:true,opacity:.48,polygonOffset:true,polygonOffsetFactor:-2}));tracks.frustumCulled=false;scene.add(tracks);
 let trackCursor=0,trackUsed=0;const lastTracks=wheels.map(()=>null);
 const dustN=240,dustData=new Float32Array(dustN*3),dustLife=new Float32Array(dustN),dustGeo=new T.BufferGeometry();dustData.fill(1e8);dustGeo.setAttribute('position',new T.BufferAttribute(dustData,3).setUsage(T.DynamicDrawUsage));
 const dust=new T.Points(dustGeo,new T.PointsMaterial({color:0xc39a75,size:5,transparent:true,opacity:.16,depthWrite:false}));dust.frustumCulled=false;scene.add(dust);let dustCursor=0,dustClock=0;
 function wheelEffects(dt,contact){
  tracks.visible=dust.visible=realistic;if(!realistic){lastTracks.fill(null);return;}
  dustClock+=dt;craft.updateMatrixWorld(true);
  for(let i=0;i<wheels.length;i++){
   const p=wheels[i].pivot.getWorldPosition(new T.Vector3());p.y=groundAt(p.x,p.z)+.45;
   const last=lastTracks[i];if(!contact||Math.abs(speed)<3){lastTracks[i]=null;continue;}
   if(!last){lastTracks[i]=p;continue;}const dist=p.distanceTo(last);if(dist<3)continue;
   if(dist<45){const dx=(p.z-last.z)/dist*4,dz=-(p.x-last.x)/dist*4;
    const a=[last.x+dx,groundAt(last.x+dx,last.z+dz)+.5,last.z+dz],b=[last.x-dx,groundAt(last.x-dx,last.z-dz)+.5,last.z-dz],c=[p.x+dx,groundAt(p.x+dx,p.z+dz)+.5,p.z+dz],d=[p.x-dx,groundAt(p.x-dx,p.z-dz)+.5,p.z-dz];
    trackData.set([...a,...b,...c,...b,...d,...c],trackCursor*18);trackCursor=(trackCursor+1)%trackCount;trackUsed=Math.min(trackCount,trackUsed+1);trackAttr.needsUpdate=true;trackGeo.setDrawRange(0,trackUsed*6);
   }lastTracks[i]=p;
   if(dustClock>.045){const k=dustCursor++%dustN;dustData.set([p.x+(Math.random()-.5)*8,p.y+3,p.z+(Math.random()-.5)*8],k*3);dustLife[k]=1.2+Math.random();}
  }if(dustClock>.045)dustClock=0;
  for(let i=0;i<dustN;i++)if(dustLife[i]>0){dustLife[i]-=dt;dustData[i*3+1]+=dt*7;dustData[i*3]+=dt*4;if(dustLife[i]<=0)dustData[i*3+1]=1e8;}dustGeo.attributes.position.needsUpdate=true;
 }

 function styleObject(root){root.traverse(o=>{if(o.isMesh){o.castShadow=quality==='ULTRA'&&!o.material?.transparent;o.receiveShadow=quality==='ULTRA';}if(o.userData.ultraOnly){o.visible=quality==='ULTRA';return;}if(o.userData.hideInRealism)o.visible=!realistic;if(o.userData.solidAlien)o.visible=realistic;if(o.isMesh&&!o.userData.realDetail&&!Array.isArray(o.material)){if(!originalMaterials.has(o))originalMaterials.set(o,o.material);const m=originalMaterials.get(o);const g=o.geometry.type;const small=g==='SphereGeometry'&&o.geometry.parameters.radius<=5;const signal=g==='TorusGeometry'||g==='RingGeometry'||small;if(!signal){o.material=realistic?(o.userData.habitatGlazing?habitatGlass:(m===tire?realTire:m===metal?realMetal:g==='SphereGeometry'?realShell:root===craft?realGlass:realShell)):m;}}if(o.isLineSegments||(root===craft&&o.isLine&&o.geometry.attributes.position.count>2)){if(!originalVisibility.has(o))originalVisibility.set(o,o.visible);o.visible=realistic?false:originalVisibility.get(o);}});}
 const ultraAssets=new Map();
 function attachUltraAsset(parent,url,size){if(ultraAssets.has(parent))return;const entry={model:null};ultraAssets.set(parent,entry);loadOverdriveAsset(url).then(model=>{if(ultraAssets.get(parent)!==entry)return;const bounds=new T.Box3().setFromObject(model),extent=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());const scale=size/Math.max(extent.x,extent.y,extent.z,1e-6);model.scale.multiplyScalar(scale);model.position.sub(center.multiplyScalar(scale));model.position.y+=extent.y*scale*.5;model.visible=quality==='ULTRA';parent.add(model);entry.model=model;}).catch(()=>ultraAssets.delete(parent));}
 const toggle=document.createElement('button');toggle.textContent='OVERDRIVE: '+quality;toggle.style.cssText='position:fixed;left:12px;bottom:48px;z-index:5;padding:8px;background:#172832;color:white;border:1px solid #637984;display:none';
 toggle.style.cssText='display:none';(document.getElementById('panel')||document.body).append(toggle);
 // CC0 Poly Haven: rocks_ground_01 (Rob Tuytel), boulder_01 (Rico Cilliers).
 const ultraGround=new T.MeshStandardMaterial({color:0xbba18b,roughness:.95,vertexColors:true,map:tex});
 let terrainAssetPromise;
 const assetFile=async(id,key,format)=>{const response=await fetch('https://api.polyhaven.com/files/'+id);if(!response.ok)throw Error('Asset manifest unavailable');const data=await response.json();const url=data[key]?.['1k']?.[format]?.url;if(!url)throw Error('Asset format unavailable: '+key);return url;};
 function loadUltraTerrain(){if(terrainAssetPromise)return terrainAssetPromise;terrainAssetPromise=Promise.all(['diff','nor_gl','rough'].map(async key=>{const url=await assetFile('rocks_ground_01',key,'jpg');const t=await new T.TextureLoader().loadAsync(url);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;t.repeat.set(3,3);if(key==='diff')t.colorSpace=T.SRGBColorSpace;return t;})).then(([map,normalMap,roughnessMap])=>{Object.assign(ultraGround,{map,normalMap,roughnessMap,needsUpdate:true});}).catch(e=>{console.warn('ULTRA terrain fallback',e);terrainAssetPromise=null;});return terrainAssetPromise;}
 let boulderURL;
 function addUltraBoulder(g){if(g.userData.boulderRequested)return;g.userData.boulderRequested=true;const p=g.geometry.attributes.position;const i=Math.floor(p.count*.62);const anchor=new T.Group();anchor.position.set(p.getX(i),p.getY(i),p.getZ(i));g.add(anchor);anchor.userData.ultraOnly=true;g.userData.rockSupports.push({x:anchor.position.x,z:anchor.position.z,y:anchor.position.y,r:12,h:12});anchor.visible=quality==='ULTRA';boulderURL??=assetFile('boulder_01','gltf','gltf').catch(e=>{boulderURL=null;throw e;});boulderURL.then(url=>{if(anchor.parent===g)attachUltraAsset(anchor,url,24);}).catch(e=>{console.warn('ULTRA boulder fallback',e);});}
 function styleTile(g){g.receiveShadow=quality==='ULTRA';g.material=quality==='ULTRA'?ultraGround:realistic?realisticGround:surfaceMat;if(quality==='ULTRA'){loadUltraTerrain();addUltraBoulder(g);}g.children[0].visible=!realistic;for(let i=1;i<g.children.length;i++)g.children[i].visible=g.children[i].userData.ultraOnly?quality==='ULTRA':realistic;}
 function applyRealism(){const cinematic=quality==='ULTRA';sunlight.castShadow=cinematic;scene.userData.ultraShadows=cinematic;scene.environment=cinematic?getCinematicEnv():null;scene.environmentIntensity=.85;ambient.intensity=cinematic?1.15:2.1;sunlight.position.set(-5,cinematic?1.8:3,-4);sunlight.target.position.set(0,0,0);skyDome.material.uniforms.cinematic.value=cinematic?1:0;for(const entry of ultraAssets.values())if(entry.model)entry.model.visible=quality==='ULTRA';scene.background.setHex(realistic?0xb78d70:0x030409);scene.fog.color.setHex(realistic?0xb78d70:0x07160c);scene.fog.density=realistic?.00027:.00021;sky.visible=!realistic;sunlight.color.setHex(realistic?0xffc28a:0xf6e9d7);sunlight.intensity=quality==='ULTRA'?3.4:realistic?2.8:2.2;realisticGround.bumpScale=quality==='ULTRA'?7:5;scene.fog.density=quality==='ULTRA'?.00020:realistic?.00027:.00021;styleObject(craft);for(const f of flybys)styleObject(f.ship);for(const f of features.values())if(f){styleObject(f.group);if(f.ufo)styleObject(f.ufo);}skyDome.visible=planet.visible=realistic;mountains.visible=false;for(const f of features.values())if(f)f.group.traverse(o=>{if(o.userData.realDetail)o.visible=o.userData.ultraOnly?quality==='ULTRA':realistic;});horizon.visible=!realistic;tracks.visible=dust.visible=realistic;for(const g of [...tiles.values(),...warmTiles.values()])styleTile(g);toggle.textContent='OVERDRIVE: '+quality;}
 toggle.onclick=()=>{quality=['WIREFRAME','REALISM','ULTRA'][(['WIREFRAME','REALISM','ULTRA'].indexOf(quality)+1)%3];realistic=quality!=='WIREFRAME';try{localStorage.setItem('overdrive-quality',quality);localStorage.setItem('overdrive-realism',String(realistic));}catch{}applyRealism();};const gridMat=new T.LineBasicMaterial({color:0x36d66b,transparent:true,opacity:.65});
 const tiles=new Map(),features=new Map(),surveyed=new Map();
 let vertexTileX=NaN,vertexTileZ=NaN,vertexData=null;
 function terrainVertex(x,z){
  const gx=Math.round(x/TILE*RES),gz=Math.round(z/TILE*RES);
  const ix=Math.floor(gx/RES),iz=Math.floor(gz/RES);
  if(ix!==vertexTileX||iz!==vertexTileZ){
   vertexTileX=ix;vertexTileZ=iz;vertexData=tiles.get(ix+','+iz)?.geometry.attributes.position;
  }
  return vertexData?vertexData.getY((gz-iz*RES)*(RES+1)+gx-ix*RES):terrainHeight(x,z);
 }
 const groundAt=(x,z)=>roverSurfaceHeight(x,z,terrainVertex);
 function rockSupport(x,z){let h=groundAt(x,z);if(!realistic)return h;const ix=Math.floor(x/TILE),iz=Math.floor(z/TILE);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const tile=tiles.get((ix+a)+','+(iz+b));for(const rock of tile?.userData.rockSupports||[]){const d=((x-rock.x)/rock.r)**2+((z-rock.z)/rock.r)**2;if(d<1)h=Math.max(h,rock.y+rock.h*Math.sqrt(1-d));}}return h;}
 const point=new T.Vector3(),upright=new T.Vector3(),invBody=new T.Quaternion(),wheelTurn=new T.Quaternion(),Y=new T.Vector3(0,1,0);
 const wheelSamples=[];
 for(const x of [-20,-10,0,10,20])for(let i=0;i<36;i++){
  const a=i*Math.PI/18;wheelSamples.push(new T.Vector3(x,46.5*Math.cos(a),46.5*Math.sin(a)));
 }
 function chassisClearance(fold){
  function support(p){return rockSupport(craft.position.x+p.x,craft.position.z+p.z)-p.y;}
  function toCraft(v){return v.multiply(craft.scale).applyQuaternion(craft.quaternion);}
  let floor=groundAt(craft.position.x,craft.position.z)+3;
  for(const p of hullSamples)floor=Math.max(floor,support(toCraft(point.copy(p)))+1);
  upright.copy(Y).applyQuaternion(invBody.copy(craft.quaternion).invert()).divide(craft.scale);
  const compression=2.3*fold,droop=3.0*fold;
  for(const w of wheels){
   let wheelFloor=-Infinity;
   wheelTurn.setFromAxisAngle(Y,w.pivot.rotation.y);
   for(const p of wheelSamples){
    toCraft(point.copy(p).multiplyScalar(fold).applyQuaternion(wheelTurn).add(w.pivot.position));
    wheelFloor=Math.max(wheelFloor,support(point)+1.2);
   }
   w.floor=wheelFloor;
   floor=Math.max(floor,wheelFloor-compression);
  }
  return {floor,compression,droop};
 }
 function settleWheels({compression,droop}){
  for(const {pivot,arm,floor,x} of wheels){
   const travel=clamp(floor-craft.position.y,-droop,compression);
   pivot.position.addScaledVector(upright,travel);
   arm.position.addScaledVector(upright,travel*.5);
   arm.rotation.z=Math.atan2(travel*upright.y,x*67);
   if(x<0)arm.rotation.z+=Math.PI;
  }
 }
 let obstacles=[];
 let tileX=NaN,tileZ=NaN;
 // The lunar grid and its wire edges share one set of indices across
 // every tile. Only the positions, including crater heights, are unique.
 const triangles=[],edges=[];
 for(let j=0;j<=RES;j++)for(let i=0;i<=RES;i++){
  const a=j*(RES+1)+i,b=a+RES+1,d=a+1;
  if(i<RES)edges.push(a,d);
  if(j<RES)edges.push(a,b);
  if(i<RES&&j<RES){triangles.push(a,b,d,b,b+1,d);edges.push(b,d);}
 }
 const triIndex=new T.Uint16BufferAttribute(triangles,1),edgeIndex=new T.Uint16BufferAttribute(edges,1);
 function makeTile(ix,iz){
  const near=[...first],x0=ix*TILE,z0=iz*TILE;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)near.push(...craters(ix+i,iz+j));
  const relevant=near.filter(({x,z,r})=>x+1.35*r>=x0&&x-1.35*r<=x0+TILE&&z+1.35*r>=z0&&z-1.35*r<=z0+TILE);
  const positions=new Float32Array((RES+1)**2*3),step=TILE/RES;
  let k=0;
  for(let j=0;j<=RES;j++)for(let i=0;i<=RES;i++){
   const x=x0+i*step,z=z0+j*step;
   positions[k++]=x;positions[k++]=terrainHeight(x,z,relevant);positions[k++]=z;
  }
  // Store identical vertices in both buffers, allowing independent GPU disposal.
  const geometry=index=>new T.BufferGeometry().setIndex(index.clone()).setAttribute('position',new T.BufferAttribute(positions,3));
  const geo=geometry(triIndex);geo.computeVertexNormals();const uv=new Float32Array(positions.length/3*2);for(let i=0;i<positions.length/3;i++){uv[i*2]=positions[i*3]/100;uv[i*2+1]=positions[i*3+2]/100;}geo.setAttribute('uv',new T.BufferAttribute(uv,2));const ground=new T.Mesh(geo,surfaceMat);ground.name='Lunar terrain tile';
  const wire=new T.LineSegments(geometry(edgeIndex),gridMat);wire.position.y=.35;ground.add(wire);
  const rocks=new T.InstancedMesh(rockGeo,rockMat,96),dummy=new T.Object3D();ground.userData.rockSupports=[];
  for(let i=0;i<96;i++){const x=x0+hash(ix,iz,i+100)*TILE,z=z0+hash(ix,iz,i+200)*TILE;const r=1+Math.pow(hash(ix,iz,i+300),3)*19;const base=roverSurfaceHeight(x,z,(a,b)=>terrainHeight(a,b,relevant));dummy.position.set(x,base,z);dummy.scale.set(r,r*.6,r*.8);dummy.rotation.set(0,i*.7,0);if(r>3)ground.userData.rockSupports.push({x,z,y:base,r:r*1.1,h:r*.65});dummy.updateMatrix();rocks.setMatrixAt(i,dummy.matrix);}ground.add(rocks);
  const biome=Math.sin(ix*.72)+Math.cos(iz*.64);
  const tint=new T.Color(0xffffff);
  const cols=new Float32Array(positions.length);for(let i=0;i<cols.length;i+=3){const x=positions[i],z=positions[i+2],y=positions[i+1];const v=.77+.17*Math.sin(x*.008)*Math.cos(z*.007)+.06*Math.sin(x*.043+z*.031);cols.set([v,v,v],i);}geo.setAttribute('color',new T.BufferAttribute(cols,3));
  if(hash(ix,iz,801)>.48){const channelIndex=Math.floor(hash(ix,iz,802)*channels.length);const crystals=new T.InstancedMesh(crystalGeo,crystalMats[channelIndex],18);const cx=x0+180+hash(ix,iz,803)*540,cz=z0+180+hash(ix,iz,804)*540;
   for(let i=0;i<18;i++){const x=cx+(hash(ix,iz,810+i)-.5)*130,z=cz+(hash(ix,iz,850+i)-.5)*130;const h=5+Math.pow(hash(ix,iz,890+i),2)*22;dummy.position.set(x,terrainHeight(x,z,relevant)+h*1.1,z);dummy.scale.set(h*.28,h*.7,h*.28);dummy.rotation.set((hash(i,ix,2)-.5)*.45,i,(hash(i,iz,3)-.5)*.45);dummy.updateMatrix();crystals.setMatrixAt(i,dummy.matrix);}ground.add(crystals);ground.userData.crystal={p:new T.Vector3(cx,terrainHeight(cx,cz,relevant)+15,cz),c:colors[channels[channelIndex]],name:'CRYSTAL FIELD'};}
  // Low alien scrub and taller umbrella-like organisms, decorative and non-solid.
  const count=biome<-.35?128:biome>.65?32:72;
  const stems=new T.InstancedMesh(plantStemGeo,plantStemMat,count),crowns=new T.InstancedMesh(plantCrownGeo,plantCrownMat,count*3);
  const plantColor=new T.Color();
  for(let i=0;i<count;i++){
   const cluster=i%4;const x=x0+120+hash(ix,iz,1700+cluster)*660+(hash(ix,iz,1100+i)-.5)*220,z=z0+120+hash(ix,iz,1800+cluster)*660+(hash(ix,iz,1300+i)-.5)*220;
   const y=roverSurfaceHeight(x,z,(a,b)=>terrainHeight(a,b,relevant));const h=2+Math.pow(hash(ix,iz,1500+i),2)*13;
   dummy.position.set(x,y+h*.5,z);dummy.rotation.set(0,i,0);dummy.scale.set(h*.32,h,h*.32);dummy.updateMatrix();stems.setMatrixAt(i,dummy.matrix);
   for(let j=0;j<3;j++){const a=j*2.094+i;dummy.position.set(x+Math.cos(a)*h*.24,y+h*.85+j*h*.06,z+Math.sin(a)*h*.24);dummy.rotation.set(.2*Math.cos(a),a,.2*Math.sin(a));dummy.scale.set(h*.53,h*.11,h*.29);dummy.updateMatrix();crowns.setMatrixAt(i*3+j,dummy.matrix);plantColor.set(biome<-.35?0x6a9c87:biome>.65?0x99865d:0x98556b).multiplyScalar(.65+.35*hash(i,j,41));crowns.setColorAt(i*3+j,plantColor);}
  }ground.add(stems,crowns);
  styleTile(ground);
  return ground;
 }
 const warmTiles=new Map();
 function activateTile(x,z,key){
  const ground=warmTiles.get(key)??makeTile(x,z);warmTiles.delete(key);
  tiles.set(key,ground);scene.add(ground);vertexTileX=NaN;
 }
 function freeTile(g){for(const o of [...g.children])if(o.userData.ultraOnly){ultraAssets.delete(o);g.remove(o);}scene.remove(g);g.geometry.dispose();g.children.forEach(o=>{if(o.isInstancedMesh)o.dispose();else o.geometry?.dispose();});}
 function makeFeature(site,channel,station,phase){
  const {x,z,area}=site;
  const group=new T.Group(),y=terrainHeight(x,z);group.position.set(x,y,z);scene.add(group);
  group.name=station?'Dome settlement':'Radar outpost';group.userData.mixChannel=channel;
  const color=colors[channel];
  const signalTrim=new T.LineBasicMaterial({color});
  const signalShade=new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(.20),side:T.DoubleSide});
  const mast=outlined(new T.CylinderGeometry(7,15,radarStandHeight,8),metal,signalTrim);mast.position.y=radarStandHeight*.5;group.add(mast);
  const dish=new T.Group();dish.position.y=radarStandHeight;group.add(dish);
  const points=[new T.Vector2(0,0),new T.Vector2(10,1),new T.Vector2(23,5),new T.Vector2(39,14),new T.Vector2(52,26)];
  dish.name='Mixing radar';dish.add(outlined(new T.LatheGeometry(points,18),signalShade,signalTrim));
  const feed=new T.Mesh(new T.SphereGeometry(5,8,6),new T.MeshBasicMaterial({color:colors[channel]}));feed.position.y=48;dish.add(feed);
  let ufo=null,px=0,pz=0,padY=0;
  if(station){
   // The wide domes and the outboard shuttle pad each have their own surveyed footprint.
   px=x+padFootprint[0];pz=z+padFootprint[1];
   // Stagger compact rows of low domes, on circular plinths like the reference.
   const trim=new T.MeshBasicMaterial({color});
   for(const [a,b,r] of site.domes){
    let low=terrainHeight(x+a,z+b),high=low;
    for(let i=0;i<24;i++){
     const angle=i*Math.PI/12;
     const h=terrainHeight(x+a+Math.cos(angle)*r,z+b+Math.sin(angle)*r);
     low=Math.min(low,h);high=Math.max(high,h);
    }
    const foundation=high-low+11;
    const g=new T.Group();g.name='Domestic dome';g.position.set(a,high+5-y,b);group.add(g);
    const base=outlined(new T.CylinderGeometry(r*.99,r,foundation,20),signalShade,signalTrim);base.position.y=-foundation*.5;g.add(base);
    const dome=outlined(new T.SphereGeometry(r,20,10,0,Math.PI*2,0,Math.PI/2),signalShade,signalTrim);dome.scale.y=.72;dome.children[0].userData.habitatGlazing=true;g.add(dome);
    const rim=new T.Mesh(new T.TorusGeometry(r,1.4,4,36),trim);rim.rotation.x=-Math.PI/2;g.add(rim);
    const airlock=outlined(new T.BoxGeometry(18,14,15),metal,signalTrim);airlock.position.set(0,0,-r+1);g.add(airlock);
    const windows=new T.InstancedMesh(windowGeo,windowMat,12),d=new T.Object3D();windows.userData.realDetail=true;
    for(let i=0;i<12;i++){const a=i*Math.PI/6;d.position.set(Math.sin(a)*r*.94,r*.23,Math.cos(a)*r*.94);d.rotation.set(0,a,0);d.scale.set(r*.22,r*.12,2);d.updateMatrix();windows.setMatrixAt(i,d.matrix);}g.add(windows);windows.visible=realistic;const collar=new T.Mesh(new T.CylinderGeometry(r*.99,r*1.04,3,32),habitatTrim);collar.position.y=r*.1;collar.userData.realDetail=true;collar.visible=realistic;g.add(collar);
    // Keep architectural additions inside the existing surveyed footprint.
    const detail=(geo,mat,x,y,z)=>{const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.userData.realDetail=true;m.visible=realistic;g.add(m);return m;};
    const variant=Math.floor(hash(Math.round(x+a),Math.round(z+b),72)*5);
    detail(new T.CylinderGeometry(r*.88,r*.88,3,32),warmInterior,0,1,0);
    detail(new T.CylinderGeometry(r*.16,r*.22,r*.48,12),darkFrame,0,r*.24,0);
    for(let k=0;k<6;k++){
     const angle=k*Math.PI/3;
     const pts=[];for(let j=0;j<=16;j++){const t=j*Math.PI/32;pts.push(new T.Vector3(Math.cos(angle)*r*Math.cos(t),r*.72*Math.sin(t),Math.sin(angle)*r*Math.cos(t)));}
     detail(new T.TubeGeometry(new T.CatmullRomCurve3(pts),16,1.35,5,false),darkFrame,0,0,0);
     const desk=detail(new T.BoxGeometry(r*.22,r*.12,r*.12),warmInterior,Math.cos(angle)*r*.58,r*.09,Math.sin(angle)*r*.58);desk.rotation.y=-angle;
    }
    const band=detail(new T.TorusGeometry(r*.91,1.6,6,40),darkFrame,0,r*.30,0);band.rotation.x=Math.PI/2;
    if(variant===0){
     detail(new T.CylinderGeometry(r*.24,r*.32,r*.45,12),habitatTrim,0,r*.68,0);
     detail(new T.CylinderGeometry(r*.28,r*.28,r*.10,16),windowMat,0,r*.91,0);
     detail(new T.CylinderGeometry(r*.34,r*.28,r*.09,16),realShell,0,r*1.01,0);
    }else if(variant===1){
     for(const side of [-1,1]){
      const panel=detail(new T.BoxGeometry(r*.46,2,r*.33),solarMat,side*r*.55,r*.54,0);panel.rotation.z=side*.28;
      detail(new T.BoxGeometry(3,r*.26,3),habitatTrim,side*r*.55,r*.42,0);
     }
    }else if(variant>=3){
     dome.userData.hideInRealism=true;dome.visible=!realistic;
     detail(new T.BoxGeometry(r*1.35,r*.85,r*1.25),darkFrame,0,r*.42,0);
     detail(new T.BoxGeometry(r*1.45,4,r*1.35),realShell,0,r*.87,0);
     for(let k=-2;k<=2;k++)detail(new T.BoxGeometry(r*.19,r*.18,2),warmInterior,k*r*.24,r*.57,-r*.63);
     if(variant===3){for(const side of [-1,1])detail(new T.CylinderGeometry(r*.19,r*.23,r*.65,16),realMetal,side*r*.35,r*1.19,0);}else{detail(new T.BoxGeometry(r*.65,r*.8,r*.65),realShell,0,r*1.25,0);detail(new T.BoxGeometry(r*.67,r*.24,r*.67),windowMat,0,r*1.65,0);}
    }else{
     detail(new T.CylinderGeometry(r*.39,r*.42,r*.14,20),windowMat,0,r*.64,0);
     detail(new T.CylinderGeometry(r*.46,r*.39,r*.10,20),realShell,0,r*.75,0);
    }
    // Sculpted aerodynamic canopy and continuous illuminated facade bands.
    const canopy=detail(new T.SphereGeometry(r*.78,32,12,0,Math.PI*2,0,Math.PI/2),realShell,0,r*.58,0);canopy.scale.set(1,.22,1);
    const facade=detail(new T.TorusGeometry(r*.79,1.8,8,48),windowMat,0,r*.58,0);facade.rotation.x=Math.PI/2;
    if(variant>=3){
     const crown=detail(new T.CylinderGeometry(r*.23,r*.43,r*.44,6),darkFrame,0,r*1.83,0);
     const halo=detail(new T.TorusGeometry(r*.37,2,8,32),windowMat,0,r*1.65,0);halo.rotation.x=Math.PI/2;
     for(let k=0;k<4;k++){const a=k*Math.PI/2;const fin=detail(new T.BoxGeometry(3,r*.75,r*.24),realShell,Math.cos(a)*r*.58,r*.88,Math.sin(a)*r*.58);fin.rotation.set(0,-a,.22);}
    }
    // ULTRA architectural kit: layered facade, recessed glazing, external supports.
    const premium=(geo,mat,x,y,z)=>{const m=detail(geo,mat,x,y,z);m.userData.ultraOnly=true;m.visible=quality==='ULTRA';return m;};
    for(let level=0;level<3;level++){
     const h=r*(.19+level*.17),rad=r*(.94-level*.10);
     const belt=premium(new T.TorusGeometry(rad,1.1,6,40),darkFrame,0,h,0);belt.rotation.x=Math.PI/2;
     for(let k=0;k<12;k++){const a=k*Math.PI/6;const pane=premium(new T.BoxGeometry(r*.17,r*.085,1.2),windowMat,Math.sin(a)*rad,h+2,Math.cos(a)*rad);pane.rotation.y=a;}
    }
    for(let k=0;k<6;k++){const a=k*Math.PI/3;const support=premium(new T.BoxGeometry(3,r*.62,5),realShell,Math.sin(a)*r*.91,r*.29,Math.cos(a)*r*.91);support.rotation.y=a;support.rotation.x=-.19;}
    if(variant===0||variant===4){premium(new T.CylinderGeometry(r*.12,r*.20,r*.8,8),darkFrame,0,r*1.35,0);const crown=premium(new T.TorusGeometry(r*.22,1.3,6,24),windowMat,0,r*1.72,0);crown.rotation.x=Math.PI/2;}
    const door=detail(new T.BoxGeometry(10,9,1),windowMat,0,1,-r-6);for(let j=0;j<8;j++){const a=j*Math.PI/4;const rib=detail(new T.BoxGeometry(2,r*.18,3),habitatTrim,Math.sin(a)*r*.96,r*.15,Math.cos(a)*r*.96);rib.rotation.y=a;}if(variant===0){detail(new T.CylinderGeometry(1,2,r*.27,8),habitatTrim,0,r*1.17,0);detail(new T.SphereGeometry(3,8,6),windowMat,0,r*1.31,0);}
    for(const side of [-1,1])detail(new T.BoxGeometry(1,8,1),trim,side*6,1,-r-6);
   }
   padY=terrainHeight(px,pz);
   const pad=new T.Mesh(new T.RingGeometry(40,47,24),new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(.52),side:T.DoubleSide}));pad.rotation.x=-Math.PI/2;pad.position.set(px-x,padY-y+2,pz-z);group.add(pad);
   const variant=Math.floor(phase)%3;
   ufo=solidAlien(addAlienHull(new T.Group(),variant,color),variant,color);ufo.scale.setScalar(.87);scene.add(ufo);
  }
  styleObject(group);if(ufo)styleObject(ufo);return {group,dish,feed,ufo,px,pz,padY,channel,phase,x,z,solids:station?area.slice(0,-1):area};
 }
 function discard(f){for(const root of [f.group,f.ufo])root?.traverse(o=>{const entry=ultraAssets.get(o);if(entry){if(entry.model)o.remove(entry.model);ultraAssets.delete(o);}});
  scene.remove(f.group);if(f.ufo)scene.remove(f.ufo);
  for(const root of [f.group,f.ufo])root?.traverse(o=>{if(o.isInstancedMesh)o.dispose();else if(o.geometry)o.geometry.dispose();const m=originalMaterials.get(o)||o.material;if(m&&![metal,rimMat,realShell,realGlass,realMetal,realTire,windowMat,habitatTrim,solarMat,habitatGlass,warmInterior,darkFrame].includes(m))m.dispose();});
 }
 let streamJob=null;
 function stream(landing=false){
  const cx=Math.floor(craft.position.x/TILE),cz=Math.floor(craft.position.z/TILE);
  if(cx!==tileX||cz!==tileZ){
   const jumped=Number.isFinite(tileX)&&Math.max(Math.abs(cx-tileX),Math.abs(cz-tileZ))>1;
   const first=!Number.isFinite(tileX);
   tileX=cx;tileZ=cz;
   streamJob=buildRegion(cx,cz);
   // Direct jumps in testing/re-entry still need immediate solid ground.
   if(jumped&&!landing){while(!streamJob.next().done){}streamJob=null;return;}
   if(first||landing)for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const key=(cx+i)+','+(cz+j);
    if(!tiles.has(key))activateTile(cx+i,cz+j,key);
   }
  }
  if(streamJob?.next().done)streamJob=null;
 }
 function* buildRegion(cx,cz){
  const keepTiles=new Set(),keepFeatures=new Set(),keepSurveys=new Set(),blocked=[];
  const minX=(cx-2)*TILE,maxX=(cx+3)*TILE,minZ=(cz-2)*TILE,maxZ=(cz+3)*TILE;
  // Survey all settlements that could overlap these terrain tiles before
  // placing standalone radars. Unload the geometry and survey as we move on.
  for(let i=Math.ceil((minX-settlementRadius-HOME_X)/SETTLEMENT_SPACING);i<=Math.floor((maxX+settlementRadius-HOME_X)/SETTLEMENT_SPACING);i++){
   for(let j=Math.ceil((minZ-settlementRadius-HOME_Z)/SETTLEMENT_SPACING);j<=Math.floor((maxZ+settlementRadius-HOME_Z)/SETTLEMENT_SPACING);j++){
    const key='settlement:'+i+','+j;keepSurveys.add(key);
    if(!surveyed.has(key)){surveyed.set(key,settlementAt(i,j));yield;}
    const survey=surveyed.get(key);
    if(!survey)continue;
    const {site,channel,phase}=survey;
    blocked.push(...site.area);
    if(!site.area.some(o=>o.x+o.r>=minX&&o.x-o.r<=maxX&&o.z+o.r>=minZ&&o.z-o.r<=maxZ))continue;
    keepFeatures.add(key);
    if(!features.has(key)){features.set(key,makeFeature(site,channel,true,phase));yield;}
   }
  }
  for(const key of surveyed.keys())if(!keepSurveys.has(key))surveyed.delete(key);
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
   const x=cx+i,z=cz+j,key=x+','+z;keepTiles.add(key);
   if(!tiles.has(key)){const warm=warmTiles.has(key);activateTile(x,z,key);if(!warm)yield;}
   if(hash(x,z,65)>=.16)continue;
   keepFeatures.add(key);
   if(!features.has(key)){
    const bounds={x:x*TILE,z:z*TILE};
    const site=findSite((x+.48)*TILE,(z+.5)*TILE,false,blocked,180,bounds);
    features.set(key,site?makeFeature(site,channelAt(x,z),false,hash(x,z,68)*48):null);yield;
   }
  }
  for(const [key,g] of tiles)if(!keepTiles.has(key)){scene.remove(g);warmTiles.set(key,g);tiles.delete(key);vertexTileX=NaN;}
  for(const [key,f] of features)if(!keepFeatures.has(key)){if(f)discard(f);features.delete(key);}
  obstacles=[...features.values()].filter(Boolean).flatMap(f=>f.solids);
  // Warm one outer terrain tile per frame, outside the rendered area.
  // This ring is built during descent, and replenished as the rover moves.
  const warmKeys=new Set();
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)if(Math.max(Math.abs(i),Math.abs(j))===3){
   const x=cx+i,z=cz+j,key=x+','+z;warmKeys.add(key);
   if(!warmTiles.has(key)){warmTiles.set(key,makeTile(x,z));yield;}
  }
  for(const [key,g] of warmTiles)if(!warmKeys.has(key)){freeTile(g);warmTiles.delete(key);}
 }
 // Drifting patrols complement the pad launches. Each pass is anchored once
 // in world space so the fleet does not slide or reset as the rover moves.
 const traffic=new T.Group();traffic.name='Overdrive UFO traffic';scene.add(traffic);
 function solidAlien(group,variant,color){
 const hull=new T.MeshStandardMaterial({color:0x78838b,metalness:.65,roughness:.36}),dark=new T.MeshStandardMaterial({color:0x26343e,metalness:.5,roughness:.3}),glow=new T.MeshBasicMaterial({color});
 const solid=new T.Group();solid.userData.solidAlien=true;solid.visible=realistic;group.add(solid);
 const part=(geo,mat,x=0,y=0,z=0)=>{const m=new T.Mesh(geo,mat);m.userData.realDetail=true;m.position.set(x,y,z);solid.add(m);return m;};
 if(variant%3===0){part(new T.SphereGeometry(65,32,16),hull).scale.y=.25;part(new T.SphereGeometry(25,24,12),dark,0,13,0).scale.y=.65;part(new T.TorusGeometry(58,2,8,40),glow).rotation.x=Math.PI/2;}
 else if(variant%3===1){part(new T.OctahedronGeometry(65,1),hull).scale.set(.7,.5,1.4);part(new T.SphereGeometry(22,20,12),dark,0,18,18).scale.set(.8,.45,1.4);for(const x of [-25,25]){part(new T.CylinderGeometry(9,12,28,12),dark,x,-5,-45).rotation.x=Math.PI/2;part(new T.CircleGeometry(8,16),glow,x,-5,-60).rotation.y=Math.PI;}}
 else{part(new T.TorusGeometry(50,12,12,40),hull);part(new T.IcosahedronGeometry(22,2),dark);part(new T.TorusGeometry(50,2,6,40),glow,0,0,10);}
 for(let k=0;k<8;k++){const a=k*Math.PI/4;part(new T.SphereGeometry(2.4,8,6),glow,Math.cos(a)*38,-8,Math.sin(a)*38);}
 const premium=(geo,mat,x,y,z)=>{const m=part(geo,mat,x,y,z);m.userData.ultraOnly=true;m.visible=quality==='ULTRA';return m;};
 const engine=new T.MeshStandardMaterial({color:0x9bdcff,emissive:0x54baff,emissiveIntensity:2,roughness:.25});
 if(variant%3===0){for(let k=0;k<12;k++){const a=k*Math.PI/6;const panel=premium(new T.BoxGeometry(12,2,7),dark,Math.cos(a)*48,10,Math.sin(a)*48);panel.rotation.y=-a;premium(new T.SphereGeometry(3,10,8),engine,Math.cos(a)*39,-13,Math.sin(a)*39);}}
 else if(variant%3===1){for(const side of [-1,1]){const wing=premium(new T.BoxGeometry(42,3,28),hull,side*35,-4,-12);wing.rotation.y=side*.45;premium(new T.CylinderGeometry(8,10,35,16),dark,side*28,-5,-49).rotation.x=Math.PI/2;premium(new T.SphereGeometry(7,12,8),engine,side*28,-5,-67).scale.z=.3;}}
 else{for(let k=0;k<8;k++){const a=k*Math.PI/4;const spoke=premium(new T.BoxGeometry(35,5,7),dark,Math.cos(a)*32,Math.sin(a)*32,0);spoke.rotation.z=a;premium(new T.SphereGeometry(4,10,8),engine,Math.cos(a)*50,Math.sin(a)*50,-8);}}
 styleObject(group);return group;
 }
 const flybys=Array.from({length:6},(_,i)=>{
  const channel=channels[i%channels.length];
  const ship=solidAlien(addAlienHull(new T.Group(),i,colors[channel]),i,colors[channel]);ship.userData.mixChannel=channel;ship.name='UFO flyby';ship.scale.setScalar(.78+i%3*.12);
  ship.visible=false;traffic.add(ship);
  const materials=[...new Set(ship.children.filter(m=>m.material).map(m=>m.material))];
  for(const m of materials){m.transparent=true;m.opacity=0;m.depthWrite=false;}
  return {ship,materials,curve:null,cycle:-1,period:33+i*2,phase:5+i*4,channel,high:i%3===2};
 });
 const targetPoint=new T.Vector3(),tangent=new T.Vector3();
 function updateFlybys(sources){
  const density=getDensity();
  const count=[3,5,6][density]??5;
  for(let i=0;i<flybys.length;i++){
   const f=flybys[i],clock=age+f.phase,cycle=Math.floor(clock/f.period);
   if(i>=count){f.ship.visible=false;continue;}
   if(f.cycle!==cycle||!f.curve){
    f.cycle=cycle;
    const sign=(i+cycle)%2?-1:1,angle=yaw+(i-2)*.14;
    const sin=Math.sin(angle),cos=Math.cos(angle),x=craft.position.x,z=craft.position.z;
    const base=terrainHeight(x,z);
    const point=(side,forward,height)=>new T.Vector3(x+cos*side+sin*forward,base+height,z-sin*side+cos*forward);
    const climb=f.high||(i+cycle)%4===3;
    f.curve=new T.CubicBezierCurve3(
     point(sign*1980,1040+i*70,climb?680:250+i%3*48),
     point(sign*620,600+i*45,climb?190:95+i%2*37),
     point(-sign*730,660+i*40,climb?320:100+i%3*44),
     point(-sign*(climb?1610:2300),climb?2810:1650,climb?5300:380)
    );
   }
   const t=(clock%f.period)/f.period;
   const alpha=smoothstep(t,0,.12)*(1-smoothstep(t,.82,1));
   f.ship.visible=alpha>.018;
   if(!f.ship.visible)continue;
   f.curve.getPoint(t,f.ship.position);f.curve.getTangent(t,tangent);
   f.ship.lookAt(targetPoint.copy(f.ship.position).add(tangent));
   f.ship.rotateZ(Math.sin(t*Math.PI*2+i)*.14);
   for(const m of f.materials)m.opacity=alpha;
   const dist=f.ship.position.distanceToSquared(craft.position);
   if(alpha>.55&&dist<1650**2&&dist>150**2)sources.push({p:f.ship.position.clone(),c:colors[f.channel],name:'ALIEN CRAFT'});
  }
 }
 const waveGeo=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Float32Array(48*3),3));
 const wave=new T.Line(waveGeo,new T.LineBasicMaterial({color:0xffffff,transparent:true,opacity:.91}));wave.frustumCulled=false;wave.visible=false;scene.add(wave);
 let age=0,departure=-1,departureHeight=CLEARANCE,yaw=0,speed=0,signalWait=1.5,packet=null,vertical=null,bank=0,pitch=0;
 let manualTime=0,avoidSide=0;
 const forward=new T.Vector3(),side=new T.Vector3(),prev=new T.Vector3(),unit=new T.Vector3(0,1,0),pt=new T.Vector3(),heli=new T.Vector3();
 const rot=new T.Quaternion(),euler=new T.Euler(0,0,0,'YXZ');
 function transmit(dt,ready){
  const sources=[];
  if(realistic)for(const g of tiles.values()){const c=g.userData.crystal;if(c&&c.p.distanceToSquared(craft.position)<1200**2)sources.push(c);}
  for(const f of features.values()){
   if(!f)continue;
   f.dish.rotation.set(.84,age*.35+f.phase,.15,'YXZ');
   const p=f.feed.getWorldPosition(new T.Vector3());
   if(p.distanceToSquared(craft.position)<1800**2)sources.push({p,c:colors[f.channel],name:'RADAR'});
   if(f.ufo){
    const local=(age+f.phase)%59;
    const power=clamp((local-10)/23,0,1),exit=clamp((local-33)/12,0,1),a=power*5;
    f.ufo.visible=local<45;
    const base=f.padY+26;
    f.ufo.position.set(f.px+Math.sin(a)*620*power-1350*exit**2,base+420*Math.sin(power*Math.PI*.5)+5900*exit**2,f.pz+(1-Math.cos(a))*490*power+1600*exit);
    if(local>10)f.ufo.lookAt(heli.copy(f.ufo.position).add(new T.Vector3(600*Math.cos(a)-800*exit,170+1100*exit,490*Math.sin(a)+800*exit+1)));
    else f.ufo.rotation.set(0,.35,0);
    if(local>10&&f.ufo.visible&&f.ufo.position.distanceToSquared(craft.position)<2150**2)sources.push({p:f.ufo.position.clone(),c:colors[f.channel],name:'ALIEN CRAFT'});
   }
  }
  updateFlybys(sources);
  if(!ready||departure>=0){packet=null;wave.visible=false;return;}
  if(!packet){
   signalWait-=dt;
   if(signalWait<=0&&sources.length){
    const [a,b]=sources.reduce((s,v)=>(s[v.name==='ALIEN CRAFT'?1:0].push(v),s),[[],[]]);
    const pool=b.length&&Math.random()<.54?b:a.length?a:b;
    const s=pool[Math.floor(Math.random()*pool.length)];
    packet={...s,u:0,lamp:aerial[Math.random()<.5?0:1]};wave.material.color.setHex(s.c);signalWait=2.3+Math.random()*1.9;
   }
  }
  wave.visible=!!packet;
  if(!packet)return;
  const end=packet.lamp.lamp.getWorldPosition(new T.Vector3());
  packet.u+=dt*520/Math.max(120,packet.p.distanceTo(end));
  side.copy(end).sub(packet.p).cross(unit).normalize();
  const buf=waveGeo.attributes.position;
  for(let i=0;i<buf.count;i++){
   const s=clamp(packet.u-(buf.count-1-i)*.008,0,1);
   pt.copy(packet.p).lerp(end,s).addScaledVector(side,20*Math.sin(i*.68-age*8)*Math.sin(Math.PI*s));
   buf.setXYZ(i,pt.x,pt.y,pt.z);
  }
  buf.needsUpdate=true;
  if(packet.u>=1){packet.lamp.lamp.material.color.setHex(packet.c);packet.lamp.glow=age+1.6;packet=null;wave.visible=false;}
 }
 return {
  scene,craft,
  enter(){
   toggle.style.display='inline-block';lastTracks.fill(null);applyRealism();
   age=0;departure=-1;yaw=0;speed=0;bank=0;pitch=0;packet=null;wave.visible=false;signalWait=1.5;vertical=null;manualTime=0;avoidSide=0;
   craft.position.set(0,2500,0);for(const f of flybys){f.curve=null;f.cycle=-1;f.ship.visible=false;}craft.quaternion.identity();craft.scale.setScalar(.4);
   for(const g of frontAerials){g.visible=false;g.scale.setScalar(.001);}
   for(const a of aerial){a.glow=0;a.g.scale.setScalar(.001);a.lamp.material.color.setHex(0x9bc4f3);}
   controls.target.copy(craft.position);camera.up.set(0,1,0);camera.position.set(0,2580,-315);camera.lookAt(craft.position);stream(true);
  },
  depart(){if(departure<0){departureHeight=craft.position.y-terrainHeight(craft.position.x,craft.position.z);departure=0;}},
  exit(){toggle.style.display='none';const offset=camera.position.clone().sub(craft.position);ship.quaternion.copy(craft.quaternion);camera.position.copy(ship.position).add(offset);controls.target.copy(ship.position);},
  update(dt,{pilot=true,autoCam=true,cameraReturning=false,cruise=35,x=0,y=0}={}){
   if(dt<=0)return false;
   age+=dt;if(departure>=0)departure+=dt;
   const ready=age>=8,groundedTravel=ready&&departure<0;
   const gp=navigator.getGamepads?.()[0];if(Math.abs(gp?.axes?.[0]??0)>.16)x=gp.axes[0];if(Math.abs(gp?.axes?.[1]??0)>.16)y=gp.axes[1];
   const stick=clamp(x,-1,1),throttle=clamp(-y,-1,1);
   const fold=departure<0?smoothstep(age,3,7):1-smoothstep(departure,1.2,6.8);
   craft.scale.set(.4*(1-.48*fold),.4*(1-.4*fold),.4*(1-.37*fold));
   prev.copy(craft.position);
   if(groundedTravel){
    if(Math.abs(stick)>.08||Math.abs(throttle)>.12){manualTime=4;avoidSide=0;}else manualTime=Math.max(0,manualTime-dt);
    const auto=pilot&&manualTime===0;
    const drift=auto?.34*Math.sin((age-9)*.082)+.21*Math.sin((age-9)*.21):0;
    let steering=Math.abs(stick)>.08?stick:drift;
    let goal=cruise*3.1;if(throttle>.1)goal+=(310-goal)*throttle;if(throttle<-.1)goal+=(45+goal)*throttle;
    const x0=craft.position.x,z0=craft.position.z;
    if(auto&&goal>0){
     const horizon=Math.max(180,speed*1.65);
     const turn=roverDetour(x0,z0,yaw,horizon,obstacles,avoidSide);
     if(turn){avoidSide=Math.sign(turn.angle);steering=clamp(-turn.angle*2.7,-1,1);goal=Math.min(goal,Math.max(28,turn.ahead*horizon*.56));}
     else avoidSide=0;
    }
    speed+=(goal-speed)*(1-Math.exp(-dt*1.85));
    yaw-=dt*steering*(.63+.59*Math.min(1,Math.abs(speed)/130))*(speed< -8?-1:1);
    forward.set(Math.sin(yaw),0,Math.cos(yaw));
    const dx=forward.x*speed*dt,dz=forward.z*speed*dt;
    const safe=roverSweep(x0,z0,dx,dz,obstacles);
    if(safe<1){craft.position.x=x0+dx*Math.max(0,safe-.012);craft.position.z=z0+dz*Math.max(0,safe-.012);speed=0;}
    else craft.position.addScaledVector(forward,dt*speed);
    const X=craft.position.x,Z=craft.position.z;
    // Fit pitch and roll to the terrain under the four wheel stations.
    const fx=forward.x*18,fz=forward.z*18,rx=forward.z*22,rz=-forward.x*22;
    const lf=groundAt(X+fx-rx,Z+fz-rz),rf=groundAt(X+fx+rx,Z+fz+rz),
     lr=groundAt(X-fx-rx,Z-fz-rz),rr=groundAt(X-fx+rx,Z-fz+rz);
    const slope=-(lf+rf-lr-rr)/72,lean=(rf+rr-lf-lr)/88;
    pitch+=(clamp(vertical&&!vertical.grounded?-vertical.vy*.005:slope,-.42,.42)-pitch)*(1-Math.exp(-dt*7));
    bank+=(clamp((vertical&&!vertical.grounded?0:lean)-steering*Math.min(.12,Math.abs(speed)*.001),-.34,.34)-bank)*(1-Math.exp(-dt*5));
    for(const {wheel,pivot,z} of wheels){wheel.rotation.x+=dt*speed*.09;pivot.rotation.y=z>0?-.3*steering:0;}
   }else{
    speed=0;
    const floor=terrainHeight(craft.position.x,craft.position.z)+(departure>=0?departureHeight:CLEARANCE);
    craft.position.y=floor+2470*(1-smoothstep(age,0,8))+(departure>=0?6550*smoothstep(departure,0,11):0);
    pitch*=Math.exp(-dt*2);bank*=Math.exp(-dt*2);
   }
   craft.quaternion.slerp(rot.setFromEuler(euler.set(pitch,yaw,bank,'YXZ')),1-Math.exp(-dt*7));
   const ext=smoothstep(age,6,9)*(departure>=0?1-smoothstep(departure,0,2):1);
   for(const g of frontAerials){g.visible=ext>.005;g.scale.setScalar(Math.max(.001,ext));}
   for(const a of aerial){a.g.scale.setScalar(Math.max(.001,ext));if(a.glow<age)a.lamp.material.color.setHex(0x9bc4f3);}
   for(const {pivot,x,z,arm} of wheels){pivot.scale.setScalar(Math.max(.001,fold));pivot.position.set(x*(42+63*fold),-10-23*fold,z*65);arm.position.set(x*(35+35*fold),-10-23*fold,z*65);arm.scale.set(Math.max(.001,70*fold),Math.max(.001,fold),Math.max(.001,fold));}
   stream();
   if(fold>.98){
    const support=chassisClearance(fold),floor=support.floor;
    if(groundedTravel){
     vertical=roverVertical(vertical??{y:Math.max(craft.position.y,floor),floor,vy:0,grounded:true},floor,dt);
     craft.position.y=vertical.y;
    }else if(departure>=0)craft.position.y=Math.max(floor,craft.position.y);
    else craft.position.y=Math.max(floor,groundAt(craft.position.x,craft.position.z)+CLEARANCE)+2470*(1-smoothstep(age,0,8));
    settleWheels(support);
   }else for(const {arm} of wheels)arm.rotation.z=0;
   if(quality==='ULTRA'){sunlight.target.position.set(craft.position.x,groundAt(craft.position.x,craft.position.z),craft.position.z);sunlight.position.copy(sunlight.target.position).add(new T.Vector3(-850,520,-680));}wheelEffects(dt,groundedTravel&&!!vertical?.grounded);skyDome.position.copy(craft.position);skyDome.material.uniforms.time.value=age;mountains.position.set(Math.round(craft.position.x/24000)*24000,0,Math.round(craft.position.z/24000)*24000);planet.position.copy(craft.position).add(new T.Vector3(-4200,2800,8500));
   transmit(dt,ready&&ext>.8);
   sky.position.copy(craft.position);
   camera.position.add(pt.copy(craft.position).sub(prev));controls.target.copy(craft.position);
   if(autoCam||!ready||departure>=0){followCamera(camera,craft.position,pt.set(-Math.sin(yaw)*257,111,-Math.cos(yaw)*257),dt,2.7,cameraReturning);camera.up.set(0,1,0);}
   controls.update();positionHorizon();
   document.body.dataset.skyBoost=String(departure>=0?smoothstep(departure,4,10):0);
   status.textContent='OVERDRIVE / '+(departure>=0?'ASCENT':!ready?'LANDING':!vertical?.grounded?'LOW GRAVITY HOP':pilot&&manualTime===0?'LUNAR CRUISE':'FREE DRIVE')+(wave.visible&&packet?' / '+packet.name+' SIGNAL':'');
   return departure>=11;
  }
 };
}
