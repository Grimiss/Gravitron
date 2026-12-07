const roverRadius=37;

// Earliest safe fraction of the full move, not just a test at its endpoint.
// Includes the rover's wide wheels; all footprints stay solid during hops.
export function roverSweep(x,z,dx,dz,obstacles,extra=0){
 const a=dx*dx+dz*dz;
 if(a<1e-10)return 1;
 let first=1;
 for(const o of obstacles){
  const px=x-o.x,pz=z-o.z,r=o.r+roverRadius+extra;
  const b=px*dx+pz*dz,c=px*px+pz*pz-r*r;
  if(b>=0)continue;
  if(c<=0){first=0;continue;}
  const d=b*b-a*c;
  if(d<=0)continue;
  const t=(-b-Math.sqrt(d))/a;
  if(t>=0&&t<first)first=t;
 }
 return first;
}

// Bias towards the last chosen side to avoid dithering in front of a cluster.
export function roverDetour(x,z,yaw,distance,obstacles,preferred=0){
 const ray=a=>roverSweep(x,z,Math.sin(yaw+a)*distance,Math.cos(yaw+a)*distance,obstacles,16);
 const ahead=ray(0);
 if(ahead===1)return null;
 let angle=0,score=-Infinity;
 for(const sign of [-1,1])for(const offset of [.38,.67,.95,1.27,1.57]){
  const a=sign*offset;
  const rating=ray(a)-offset*.23+(sign===preferred?.13:0);
  if(rating>score){score=rating;angle=a;}
 }
 return {angle,ahead};
}
