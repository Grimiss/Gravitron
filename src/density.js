const key='gravitron-density';
const labels=['LOW','MED','HIGH'];
let current=1;
try {
 const saved=globalThis.sessionStorage?.getItem(key);
 if(saved!=null&&labels[Number(saved)])current=Number(saved);
} catch { /* The in-memory choice still works if browser storage is blocked. */ }

export const getDensity=()=>current;
export const densityLabel=()=> 'DENSITY: '+labels[current];

export function setDensity(value){
 if(!Number.isInteger(value)||!labels[value])return current;
 current=value;
 try { globalThis.sessionStorage?.setItem(key,String(current)); } catch {}
 return current;
}
