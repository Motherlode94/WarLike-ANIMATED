// WarLike ANIMATED — the film camera of a 3D clip (WA.05), pure data. A clip may carry `camera`: keys
// {t, p:[x,y,z] position, target:[x,y,z] the point it looks at, focal (mm), i?, b?} eased like the bone keys.
// The camera belongs to the film: the GLB for games and the WarLike Store keeps the character clips only.
import {ease,INTERPOLATIONS} from './clip-model.js';

/** Height of the film frame in mm (full frame 36 × 24): 50 mm gives the usual « normal » view. */
export const SENSOR=24;
const EPSILON=1e-4,finite=v=>Number.isFinite(v),round=t=>Math.round(t*1e4)/1e4;
export const fovFromFocal=mm=>2*Math.atan(SENSOR/2/Math.min(1200,Math.max(4,mm)))*180/Math.PI;
export const focalFromFov=deg=>SENSOR/2/Math.tan(deg*Math.PI/360);
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(x=>finite(Number(x)))?v.map(Number):null;

/** Sets (or replaces) a camera key. Returns the time used. */
export function setCameraKey(clip,t,{p,target,focal=35}){
 const pos=vec(p),aim=vec(target),mm=Number(focal);if(!pos||!aim||!finite(mm)||mm<=0)throw Error('Clé de caméra invalide.');
 const time=round(Math.min(clip.duration,Math.max(0,Number(t)||0))),keys=clip.camera??=[];
 const key={t:time,p:pos,target:aim,focal:Math.min(1200,Math.max(4,mm))},old=keys.findIndex(k=>Math.abs(k.t-time)<EPSILON);
 if(old>=0){if(keys[old].i)key.i=keys[old].i;if(keys[old].b)key.b=keys[old].b;keys[old]=key}else{keys.push(key);keys.sort((a,b)=>a.t-b.t)}
 return time;
}
export function removeCameraKey(clip,t){const keys=clip.camera||[],n=keys.length;clip.camera=keys.filter(k=>Math.abs(k.t-t)>=EPSILON);if(!clip.camera.length)delete clip.camera;return n-(clip.camera?.length||0)}
export function setCameraInterpolation(clip,t,interpolation,handles=null){
 if(!INTERPOLATIONS.includes(interpolation))throw Error('Interpolation inconnue : '+interpolation);
 const k=(clip.camera||[]).find(k=>Math.abs(k.t-t)<EPSILON);if(!k)return 0;
 if(interpolation==='linear')delete k.i;else k.i=interpolation;if(interpolation==='bezier'&&handles)k.b=handles.map(Number);else delete k.b;return 1;
}
const mix=(a,b,u)=>a.map((x,j)=>x+(b[j]-x)*u);
/** The camera at a time ({p, target, focal}), or null when the clip has no camera key. */
export function sampleCamera(clip,t){
 const keys=clip.camera;if(!keys?.length)return null;
 const pick=k=>({p:[...k.p],target:[...k.target],focal:k.focal});
 if(t<=keys[0].t)return pick(keys[0]);if(t>=keys.at(-1).t)return pick(keys.at(-1));
 const i=keys.findIndex(k=>k.t>t),a=keys[i-1],b=keys[i],u=ease(a,(t-a.t)/(b.t-a.t));
 return {p:mix(a.p,b.p,u),target:mix(a.target,b.target,u),focal:a.focal+(b.focal-a.focal)*u};
}
export const MOVES=Object.freeze({dolly:'Travelling avant',truck:'Travelling latéral',orbit:'Orbite 90°',crane:'Grue (plongée)',zoom:'Zoom avant (focale × 2)'});
/** Replaces the clip's camera with a classic move that starts from `view` and lasts the whole clip (eased). */
export function cameraMove(clip,kind,view){
 const start={p:vec(view.p),target:vec(view.target),focal:Number(view.focal)||35};if(!start.p||!start.target||!MOVES[kind])throw Error('Mouvement de caméra inconnu.');
 const d=start.p.map((x,j)=>x-start.target[j]),dist=Math.hypot(...d)||1,T=clip.duration,keys=[];
 const at=(u,p,target,focal=start.focal)=>keys.push({t:round(T*u),p,target,focal});
 if(kind==='dolly')at(1,mix(start.p,start.target,.45),start.target);
 else if(kind==='truck'){const side=[d[2]/Math.hypot(d[0],d[2])||1,0,-d[0]/Math.hypot(d[0],d[2])||0].map(x=>x*dist*.4);at(1,start.p.map((x,j)=>x+side[j]),start.target.map((x,j)=>x+side[j]))}
 else if(kind==='orbit'){for(let n=1;n<=4;n++){const a=n/4*Math.PI/2,c=Math.cos(a),s=Math.sin(a);at(n/4,[start.target[0]+d[0]*c+d[2]*s,start.p[1],start.target[2]-d[0]*s+d[2]*c],start.target)}}
 else if(kind==='crane')at(1,[start.p[0],start.p[1]+dist*.6,start.p[2]],start.target);
 else if(kind==='zoom')at(1,start.p,start.target,start.focal*2);
 clip.camera=[{t:0,p:start.p,target:start.target,focal:start.focal,...(kind==='orbit'?{}:{i:'easeInOut'})},...keys];
 return clip.camera.length;
}
/** Checked copy of saved camera keys (unknown fields dropped), or undefined. */
export function readCamera(value,duration){
 if(!Array.isArray(value))return undefined;const clip={duration,camera:[]};
 for(const k of value.slice(0,2000))try{const t=setCameraKey(clip,k.t,k);if(INTERPOLATIONS.includes(k.i)&&k.i!=='linear')setCameraInterpolation(clip,t,k.i,Array.isArray(k.b)&&k.b.length===4&&k.b.every(x=>finite(Number(x)))?k.b:null)}catch{}
 return clip.camera.length?clip.camera:undefined;
}
