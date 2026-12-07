import {addAlienHull,alienColors} from './alienHull.js';
import * as T from 'three';

const {clamp,smoothstep}=T.MathUtils;
const TILE=900, RES=42, CLEARANCE=19, GRAVITY=52;
const colors=[0xef4141,0x398cff,0x36d66b,0xf2ce38];
const hash=(x,z,n)=>{const a=Math.sin(x*127.1+z*311.7+n*74.7)*43758.5453;return a-Math.floor(a);};
const first=[{x:0,z:560,r:143,d:50},{x:252,z:274,r:103,d:31},{x:-244,z:186,r:89,d:28}];
// A continuous charted river. Feature clearance applies to full footprints,
 // including pad and dome edges, not just the centre of an outpost.
export const riverX=z=>-465+195*Math.sin(z*.0019+.52)+105*Math.sin(z*.0047-.4);
export const riverHalfWidth=z=>50+13*Math.sin(z*.0024+.8);
export function riverClear(x,z,radius){
 const offset=Math.abs(x-riverX(z));
 // Derivative bounds for the centreline and width protect the full z span.
 return offset>riverHalfWidth(z)+radius*(1+195*.0019+105*.0047+13*.0024)+16;
}
export function chartFeature(x,z,station){
 const pad=station?260:70;
 const side=x<riverX(z)?-1:1;
 if(riverClear(x,z,pad))return x;
 return Math.round(riverX(z)+side*(riverHalfWidth(z)+1.90*pad+37));
}
function craters(ix,iz){
 return Array.from({length:3},(_,i)=>({x:(ix+.12+.76*hash(ix,iz,i+1))*TILE,z:(iz+.13+.74*hash(ix,iz,i+15))*TILE,r:66+hash(ix,iz,i+29)*114,d:19+hash(ix,iz,i+43)*53}))
  .filter(c=>Math.hypot(c.x,c.z)>245&&first.every(f=>Math.hypot(c.x-f.x,c.z-f.z)>c.r+f.r*.88));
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
 const offset=Math.abs(x-riverX(z)),w=riverHalfWidth(z);
 return y-15*(1-smoothstep(offset,w*.45,w+36));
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

export function overdrive({ship,camera,controls,status}){
 const scene=new T.Scene();scene.background=new T.Color(0x030409);scene.fog=new T.FogExp2(0x07160c,.00021);
 scene.add(new T.HemisphereLight(0xc8d7f0,0x716478,2.1));
 const sunlight=new T.DirectionalLight(0xf6e9d7,2.2);sunlight.position.set(-5,3,-4);scene.add(sunlight);
 const stars=new Float32Array(1800*3);
 for(let i=0;i<stars.length;i+=3){const a=Math.random()*6.283,y=.05+Math.random()*.95,r=Math.sqrt(1-y*y)*15500;stars.set([r*Math.cos(a),y*15500,r*Math.sin(a)],i);}
 const starGeo=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(stars,3));
 const sky=new T.Points(starGeo,new T.PointsMaterial({color:0xc2d0e7,size:1.55,sizeAttenuation:false,fog:false}));scene.add(sky);
 // A fixed celestial bearing gives the rover a reference when it turns.
 const horizon=new T.Mesh(new T.PlaneGeometry(3300,3300),new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{},
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 v;
  void main(){vec2 p=(v-.5)*2.;float r=length(p);
   float solid=1.-smoothstep(.72,.74,r);
   float stripes=1.-step(.47,fract((p.y+.8)*16.));float band=smoothstep(.04,.65,-p.y);
   float glow=exp(-max(0.,r-.62)*9.)*(1.-smoothstep(.71,1.,r));
   vec3 tint=mix(vec3(.86,.23,.49),vec3(1.,.51,.24),1.-smoothstep(-.65,.65,p.y));
   gl_FragColor=vec4(tint, max(solid*(1.-band*.87*stripes),glow*.23));}`
 }));horizon.renderOrder=-1;scene.add(horizon);
 const horizonOffset=new T.Vector3(-4200,310,11900);
 function positionHorizon(){horizon.position.copy(craft.position).add(horizonOffset);horizon.quaternion.copy(camera.quaternion);}
 const craft=ship.clone(true);scene.add(craft);
 // Retract all orbit rods and mounts; the rover carries just the two upper rear aerials.
 for(const o of craft.children)if(o.userData.orbitWing||o.userData.antenna||(o.isLine&&o.geometry.attributes.position.count===2))o.visible=false;
 const metal=new T.MeshBasicMaterial({color:0x242b3b}),rimMat=new T.LineBasicMaterial({color:0x8c9cae});
 function outlined(g,mat,lineMat=rimMat){const group=new T.Group();group.add(new T.Mesh(g,mat),new T.LineSegments(new T.EdgesGeometry(g),lineMat));return group;}
 const wheelGeo=new T.CylinderGeometry(43,43,38,18);wheelGeo.rotateZ(Math.PI/2);
 const tire=new T.MeshBasicMaterial({color:0x161b23}),wheels=[];
 for(const x of [-1,1])for(const z of [-1,1]){
  const pivot=new T.Group(),wheel=outlined(wheelGeo,tire,new T.LineBasicMaterial({color:0x9ab8a3}));pivot.position.set(x*105,-33,z*65);pivot.add(wheel);for(let i=0;i<18;i++){const a=i*Math.PI*2/18,tread=outlined(new T.BoxGeometry(40,5,10),tire);tread.position.set(0,43*Math.cos(a),43*Math.sin(a));tread.rotation.x=a;wheel.add(tread)}const arm=outlined(new T.BoxGeometry(1,8,10),metal);craft.add(arm);craft.add(pivot);wheels.push({pivot,wheel,z,x,arm});
 }
 const aerial=[];
 for(const side of [-1,1]){
  const base=new T.Vector3(side*39,20,-68),tip=new T.Vector3(side*18,53,-42),g=new T.Group();
  g.position.copy(base);g.add(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),tip]),new T.LineBasicMaterial({color:0xc9d7ee})));
  const lamp=new T.Mesh(new T.SphereGeometry(4,8,6),new T.MeshBasicMaterial({color:0x9bc4f3}));lamp.position.copy(tip);g.add(lamp);craft.add(g);aerial.push({g,lamp,glow:0});
 }
 const surfaceMat=new T.MeshBasicMaterial({color:0x031009});const gridMat=new T.LineBasicMaterial({color:0x36d66b,transparent:true,opacity:.65});
 const tiles=new Map(),features=new Map();
 let tileX=NaN,tileZ=NaN;
 const riverMat=new T.MeshBasicMaterial({color:0x075667,transparent:true,opacity:.77,side:T.DoubleSide});
 const bankMat=new T.LineBasicMaterial({color:0x46c9df,transparent:true,opacity:.72});
 // Sample the rendered triangular grid so the fine river ribbon never dips behind a bank tile.
 function riverSurface(x,z){
  const step=TILE/RES,ix=Math.floor(x/step),iz=Math.floor(z/step),a=x/step-ix,b=z/step-iz;
  const h=(dx,dz)=>terrainHeight((ix+dx)*step,(iz+dz)*step);
  if(a+b<=1)return h(0,0)*(1-a-b)+h(1,0)*a+h(0,1)*b;
  return h(1,1)*(a+b-1)+h(1,0)*(1-b)+h(0,1)*(1-a);
 }
 function makeRiver(iz){
  const xyz=[],bn=[],indices=[];
  const ROWS=100;
  for(let i=0;i<=ROWS;i++){
   const z=(iz+i/ROWS)*TILE,center=riverX(z),w=riverHalfWidth(z);
   for(let j=0;j<=6;j++){
    const x=center+w*(j/3-1),y=riverSurface(x,z)+4;
    xyz.push(x,y,z);
    if((j===0||j===6)&&i>0){
     const prev=z-TILE/ROWS,xp=riverX(prev)+riverHalfWidth(prev)*(j/3-1);
     bn.push(xp,riverSurface(xp,prev)+5,prev,x,y+1,z);
    }
    if(i>0&&j>0){const a=i*7+j;indices.push(a-8,a-7,a,a-8,a,a-1);}
   }
  }
  const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(xyz,3));geo.setIndex(indices);
  const banks=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(bn,3));
  const g=new T.Group();g.add(new T.Mesh(geo,riverMat),new T.LineSegments(banks,bankMat));scene.add(g);return g;
 }
 const rivers=new Map();
 function makeTile(ix,iz){
  const near=[...first];
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)near.push(...craters(ix+i,iz+j));
  const g=new T.PlaneGeometry(TILE,TILE,RES,RES);g.rotateX(-Math.PI/2);g.translate((ix+.5)*TILE,0,(iz+.5)*TILE);
  const pos=g.attributes.position;
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),z=pos.getZ(i),h=terrainHeight(x,z,near);
   pos.setY(i,h);
  }
  const ground=new T.Mesh(g,surfaceMat);const wire=new T.LineSegments(new T.WireframeGeometry(g),gridMat);wire.position.y=.35;ground.add(wire);scene.add(ground);
  return ground;
 }
 const dishMat=new T.MeshBasicMaterial({color:0x2a3448,side:T.DoubleSide});
 function makeFeature(x,z,channel,station,phase){
  x=chartFeature(x,z,station);
  const group=new T.Group(),y=terrainHeight(x,z);group.position.set(x,y,z);scene.add(group);
  const mast=outlined(new T.CylinderGeometry(5,11,90,6),metal);mast.position.y=44;group.add(mast);
  const dish=new T.Group();dish.position.y=89;group.add(dish);
  const points=[new T.Vector2(0,0),new T.Vector2(10,1),new T.Vector2(23,5),new T.Vector2(39,14),new T.Vector2(52,26)];
  dish.add(outlined(new T.LatheGeometry(points,18),dishMat,new T.LineBasicMaterial({color:0x9cacbf})));
  const feed=new T.Mesh(new T.SphereGeometry(5,8,6),new T.MeshBasicMaterial({color:colors[channel]}));feed.position.y=48;dish.add(feed);
  let ufo=null,px=0,pz=0;
  if(station){
   // Put each shuttle on its own lit pad, with habitat modules lower than the dish.
   px=x-139;pz=z+113;
   const dwellings=[[-164,-13,48],[-112,-102,50],[-44,47,31]];
   for(const [a,b,r] of dwellings){
    const g=new T.Group();g.position.set(a,terrainHeight(x+a,z+b)-y,b);group.add(g);
    const dome=outlined(new T.SphereGeometry(r,16,8,0,Math.PI*2,0,Math.PI/2),new T.MeshBasicMaterial({color:0x132b2c}),new T.LineBasicMaterial({color:0x77d6b3}));dome.scale.y=.74;g.add(dome);
    const rim=new T.Mesh(new T.TorusGeometry(r,1.7,5,32),new T.MeshBasicMaterial({color:0x32745b}));rim.rotation.x=-Math.PI/2;rim.position.y=2;g.add(rim);
    const airlock=outlined(new T.BoxGeometry(15,13,16),metal);airlock.position.set(0,7,-r+1);g.add(airlock);
   }
   const pad=new T.Mesh(new T.RingGeometry(40,47,24),new T.MeshBasicMaterial({color:0x7d8470,side:T.DoubleSide}));pad.rotation.x=-Math.PI/2;pad.position.set(px-x,terrainHeight(px,pz)-y+2,pz-z);group.add(pad);
   const variant=Math.floor(phase)%3;
   ufo=addAlienHull(new T.Group(),variant,alienColors[(Math.floor(phase)+channel)%6]);ufo.scale.setScalar(.87);scene.add(ufo);
  }
  return {group,dish,feed,ufo,px,pz,channel,phase,x,z};
 }
 function discard(f){
  scene.remove(f.group);if(f.ufo)scene.remove(f.ufo);
  for(const root of [f.group,f.ufo])root?.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material&&![metal,rimMat,dishMat].includes(o.material))o.material.dispose();});
 }
 function stream(){
  const cx=Math.floor(craft.position.x/TILE),cz=Math.floor(craft.position.z/TILE);
  if(cx===tileX&&cz===tileZ)return;tileX=cx;tileZ=cz;
  const keep=new Set();
  for(let row=cz-2;row<=cz+2;row++)if(!rivers.has(row)&&Math.abs(riverX((row+.5)*TILE)-craft.position.x)<2900)rivers.set(row,makeRiver(row));
  for(const [row,g] of rivers)if(Math.abs(row-cz)>2||Math.abs(riverX((row+.5)*TILE)-craft.position.x)>3200){scene.remove(g);g.children.forEach(o=>o.geometry.dispose());rivers.delete(row);}
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
   const x=cx+i,z=cz+j,key=x+','+z;keep.add(key);
   if(!tiles.has(key))tiles.set(key,makeTile(x,z));
   if(!features.has(key)){
    const h=hash(x,z,65);
    features.set(key,x===0&&z===0?makeFeature(234,452,2,false,0):x===-1&&z===0?makeFeature(281,835,1,true,6):h<.27?makeFeature((x+.48)*TILE,(z+.5)*TILE,Math.floor(hash(x,z,67)*4),h<.095,hash(x,z,68)*48):null);
   }
  }
  for(const [key,g] of tiles)if(!keep.has(key)){scene.remove(g);g.geometry.dispose();g.children.forEach(o=>o.geometry?.dispose());tiles.delete(key);const f=features.get(key);if(f)discard(f);features.delete(key);}
 }
 const waveGeo=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Float32Array(48*3),3));
 const wave=new T.Line(waveGeo,new T.LineBasicMaterial({color:0xffffff,transparent:true,opacity:.91}));wave.frustumCulled=false;wave.visible=false;scene.add(wave);
 let age=0,departure=-1,yaw=0,speed=0,signalWait=1.5,packet=null,vertical=null,bank=0,pitch=0;
 let manualTime=0;
 const forward=new T.Vector3(),side=new T.Vector3(),prev=new T.Vector3(),unit=new T.Vector3(0,1,0),pt=new T.Vector3(),heli=new T.Vector3();
 const rot=new T.Quaternion(),euler=new T.Euler(0,0,0,'YXZ');
 function transmit(dt,ready){
  const sources=[];
  for(const f of features.values()){
   if(!f)continue;
   f.dish.rotation.set(.84,age*.35+f.phase,.15,'YXZ');
   const p=f.feed.getWorldPosition(new T.Vector3());
   if(p.distanceToSquared(craft.position)<1800**2)sources.push({p,c:colors[f.channel],name:'RADAR'});
   if(f.ufo){
    const local=(age+f.phase)%59;
    const power=clamp((local-10)/23,0,1),exit=clamp((local-33)/12,0,1),a=power*5;
    f.ufo.visible=local<45;
    const base=terrainHeight(f.px,f.pz)+26;
    f.ufo.position.set(f.px+Math.sin(a)*620*power-1350*exit**2,base+420*Math.sin(power*Math.PI*.5)+5900*exit**2,f.pz+(1-Math.cos(a))*490*power+1600*exit);
    if(local>10)f.ufo.lookAt(heli.copy(f.ufo.position).add(new T.Vector3(600*Math.cos(a)-800*exit,170+1100*exit,490*Math.sin(a)+800*exit+1)));
    else f.ufo.rotation.set(0,.35,0);
    if(local>10&&f.ufo.visible&&f.ufo.position.distanceToSquared(craft.position)<2150**2)sources.push({p:f.ufo.position.clone(),c:colors[(f.channel+1)%4],name:'ALIEN CRAFT'});
   }
  }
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
   age=0;departure=-1;yaw=0;speed=0;bank=0;pitch=0;packet=null;wave.visible=false;signalWait=1.5;vertical=null;manualTime=0;
   craft.position.set(0,2500,0);craft.quaternion.identity();craft.scale.setScalar(.4);
   for(const a of aerial){a.glow=0;a.g.scale.setScalar(.001);a.lamp.material.color.setHex(0x9bc4f3);}
   controls.target.copy(craft.position);camera.up.set(0,1,0);camera.position.set(0,2580,-315);camera.lookAt(craft.position);stream();
  },
  depart(){if(departure<0)departure=0;},
  exit(){const offset=camera.position.clone().sub(craft.position);ship.quaternion.copy(craft.quaternion);camera.position.copy(ship.position).add(offset);controls.target.copy(ship.position);},
  update(dt,{pilot=true,autoCam=true,cruise=35,x=0,y=0}={}){
   if(dt<=0)return false;
   age+=dt;if(departure>=0)departure+=dt;
   const ready=age>=8,groundedTravel=ready&&departure<0;
   const gp=navigator.getGamepads?.()[0];if(Math.abs(gp?.axes?.[0]??0)>.16)x=gp.axes[0];if(Math.abs(gp?.axes?.[1]??0)>.16)y=gp.axes[1];
   const stick=clamp(x,-1,1),throttle=clamp(-y,-1,1);
   const fold=departure<0?smoothstep(age,3,7):1-smoothstep(departure,1.2,6.8);
   craft.scale.set(.4*(1-.48*fold),.4*(1-.4*fold),.4*(1-.37*fold));
   prev.copy(craft.position);
   if(groundedTravel){
    if(Math.abs(stick)>.08)manualTime=4;else manualTime=Math.max(0,manualTime-dt);
    const drift=pilot&&manualTime===0?.34*Math.sin((age-9)*.082)+.21*Math.sin((age-9)*.21):0;
    const steering=Math.abs(stick)>.08?stick:drift;
    let goal=cruise*3.1;if(throttle>.1)goal+=(310-goal)*throttle;if(throttle<-.1)goal+=(45+goal)*throttle;
    speed+=(goal-speed)*(1-Math.exp(-dt*1.85));
    yaw-=dt*steering*(.63+.59*Math.min(1,Math.abs(speed)/130))*(speed< -8?-1:1);
    forward.set(Math.sin(yaw),0,Math.cos(yaw));
    craft.position.addScaledVector(forward,dt*speed);
    const floor=terrainHeight(craft.position.x,craft.position.z)+CLEARANCE;
    vertical=roverVertical(vertical??{y:floor,floor,vy:0,grounded:true},floor,dt);
    craft.position.y=vertical.y;
    const slope=terrainHeight(craft.position.x+forward.x*34,craft.position.z+forward.z*34)-terrainHeight(craft.position.x-forward.x*34,craft.position.z-forward.z*34);
    pitch+=(clamp(vertical.grounded?-slope/68:-vertical.vy*.005,-.42,.42)-pitch)*(1-Math.exp(-dt*5));
    bank+=((-steering*Math.min(.2,Math.abs(speed)*.0015))-bank)*(1-Math.exp(-dt*3));
    for(const {wheel,pivot,z} of wheels){wheel.rotation.x+=dt*speed*.09;pivot.rotation.y=z>0?-.3*steering:0;}
   }else{
    speed=0;
    const floor=terrainHeight(craft.position.x,craft.position.z)+CLEARANCE;
    craft.position.y=floor+2470*(1-smoothstep(age,0,8))+(departure>=0?6550*smoothstep(departure,0,11):0);
    pitch*=Math.exp(-dt*2);bank*=Math.exp(-dt*2);
   }
   craft.quaternion.slerp(rot.setFromEuler(euler.set(pitch,yaw,bank,'YXZ')),1-Math.exp(-dt*7));
   const ext=smoothstep(age,6,9)*(departure>=0?1-smoothstep(departure,0,2):1);
   for(const a of aerial){a.g.scale.setScalar(Math.max(.001,ext));if(a.glow<age)a.lamp.material.color.setHex(0x9bc4f3);}
   for(const {pivot,x,z,arm} of wheels){pivot.scale.setScalar(Math.max(.001,fold));pivot.position.set(x*(42+63*fold),-10-23*fold,z*65);arm.position.set(x*(35+35*fold),-10-23*fold,z*65);arm.scale.set(Math.max(.001,70*fold),Math.max(.001,fold),Math.max(.001,fold));}
   stream();transmit(dt,ready&&ext>.8);
   sky.position.copy(craft.position);
   camera.position.add(pt.copy(craft.position).sub(prev));controls.target.copy(craft.position);
   if(autoCam||!ready||departure>=0){camera.position.lerp(pt.set(-Math.sin(yaw)*257,111,-Math.cos(yaw)*257).add(craft.position),1-Math.exp(-dt*2.7));camera.up.set(0,1,0);}
   controls.update();positionHorizon();
   document.body.dataset.skyBoost=String(departure>=0?smoothstep(departure,4,10):0);
   status.textContent='OVERDRIVE / '+(departure>=0?'ASCENT':!ready?'LANDING':!vertical?.grounded?'LOW GRAVITY HOP':pilot&&manualTime===0?'LUNAR CRUISE':'FREE DRIVE')+(wave.visible&&packet?' / '+packet.name+' SIGNAL':'');
   return departure>=11;
  }
 };
}
