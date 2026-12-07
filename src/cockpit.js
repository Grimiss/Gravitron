/** Orbit-only canopy. Lamps indicate received GRAVITRON packets, not audio levels. */
export function createCockpit(colors) {
 const frame=document.createElement('div');
 frame.id='gravitron-cockpit';frame.hidden=true;frame.setAttribute('aria-hidden','true');
 frame.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:1;overflow:hidden';
 frame.innerHTML=`<svg width="100%" height="100%" viewBox="0 0 1280 800" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
 <defs>
  <linearGradient id="canopy" x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#343c43"/><stop offset=".38" stop-color="#11191f"/><stop offset="1" stop-color="#05080b"/></linearGradient>
  <linearGradient id="panel-fill" x2="0" y2="1"><stop stop-color="#181f24"/><stop offset="1" stop-color="#080c0f"/></linearGradient>
 </defs>
 <path d="M0 0H1280V800H0Z M208 99 466 41H814L1072 99 1208 418 1028 602H252L72 418Z" fill="url(#canopy)" fill-rule="evenodd"/>
 <path d="M208 99 466 41H814L1072 99 1208 418 1028 602H252L72 418Z" fill="none" stroke="#718086" stroke-width="2"/>
 <g fill="#131b20" stroke="#414e56" stroke-width="2">
  <path d="M61 367 82 431 430 197 465 43 446 48 407 177Z"/>
  <path d="M1219 367 1198 431 850 197 815 43 834 48 873 177Z"/>
  <path d="M0 693 237 573 468 566 507 534H773L812 566 1043 573 1280 693V800H0Z" fill="url(#panel-fill)"/>
 </g>
 <path d="M485 565 512 541H768L795 565 773 623H507Z" fill="#060b0e" stroke="#334751" stroke-width="3"/>
 <path d="M300 586h119m442 0h119M332 597h62m492 0h62M350 609h24m532 0h24" stroke="#6b635b" stroke-width="4" opacity=".55"/>
 <g id="cockpit-lamps" stroke="#05080a" stroke-width="6"></g>
 <g fill="#93b9a9" font-family="monospace" text-anchor="middle" font-size="12" letter-spacing="3">
  <text x="640" y="607">SIGNAL RECEIVE</text><text x="640" y="639" id="cockpit-cruise">CRUISE SET 35%</text>
 </g>
 <path d="M611 360h15m28 0h15m-29-24v12m0 24v12" fill="none" stroke="#9abc99" opacity=".53"/>
 </svg>`;
 const svg=frame.querySelector('#cockpit-lamps');
 const lamps=colors.map((c,i)=>{
  const el=document.createElementNS('http://www.w3.org/2000/svg','circle');
  el.setAttribute('cx',String(565+i*50));el.setAttribute('cy','575');el.setAttribute('r','11');
  el.setAttribute('fill','#'+c.toString(16).padStart(6,'0'));svg.append(el);
  return {el,until:-Infinity};
 });
 const readout=frame.querySelector('#cockpit-cruise');
 document.body.append(frame);let lastCruise=-1;
 return {
  hide(){frame.hidden=true;},
  pulse(channel,time){if(lamps[channel])lamps[channel].until=time+1.25;},
  update(show,cruise,time){
   frame.hidden=!show;if(!show)return;
   if(cruise!==lastCruise){lastCruise=cruise;readout.textContent='CRUISE SET '+cruise+'%';}
   for(const {el,until} of lamps){const a=Math.max(0,Math.min(1,(until-time)*2.5));el.style.opacity=String(.28+a*.72); el.style.filter=a>0?'drop-shadow(0 0 8px '+el.getAttribute('fill')+')':'';}
  },
 };
}
