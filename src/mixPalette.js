// Canonical order shared by the planets and the four mixing channels.
export const mixColors=Object.freeze([0xef4141,0x398cff,0x36d66b,0xf2ce38]);
export const worldNames=Object.freeze(['SKYLINE','ABYSS','OVERDRIVE','HOVER']);
export function surfaceMixChannels(world){
 const home=worldNames.indexOf(world);
 if(home<0)throw new RangeError('Unknown world: '+world);
 return mixColors.map((_,channel)=>channel).filter(channel=>channel!==home);
}
export const surfacePalette=world=>surfaceMixChannels(world).map(channel=>mixColors[channel]);
