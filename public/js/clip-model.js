// Animation clips as data: per bone, keyframes of rotation (quaternion), position and scale.
// Pure module (no three.js): the editor turns clips into three.js AnimationClips to play and export them,
// and turns the clips of a loaded GLB back into this form to edit them.

export const PROJECT_SCHEMA='warlike.animated.project.v1';
export const PROPERTIES=Object.freeze({rotation:4,position:3,scale:3});
const EPSILON=1e-4;
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const round=t=>Math.round(t*10000)/10000;

/** A new empty clip. */
export function createClip(name='Clip',{duration=1,fps=30}={}){
 return {name:cleanName(name),duration:Math.max(.05,Number(duration)||1),fps:Math.max(1,Math.min(120,Math.round(Number(fps)||30))),tracks:{}};
}
export function cleanName(name){const text=String(name??'').replace(/[\u0000-\u001f]/g,'').trim().slice(0,64);return text||'Clip'}
/** A unique clip name among the given clips (« Marche », « Marche 2 »…). */
export function uniqueClipName(clips,name){const base=cleanName(name);let candidate=base,i=2;while(clips.some(c=>c.name===candidate))candidate=base+' '+i++;return candidate}

/** Sets (or replaces) a keyframe; times are rounded to 0.1 ms and clamped to the clip. */
export function setKey(clip,bone,property,time,value){
 const size=PROPERTIES[property];if(!size)throw Error('Propriété inconnue : '+property);
 if(!Array.isArray(value)||value.length!==size||!value.every(finite))throw Error('Valeur de clé invalide pour '+property);
 const t=round(Math.min(clip.duration,Math.max(0,Number(time)||0)));
 const v=property==='rotation'?normalize(value):[...value];
 const keys=((clip.tracks[bone]??={})[property]??=[]);
 const existing=keys.find(k=>Math.abs(k.t-t)<EPSILON);
 if(existing)existing.v=v;else{keys.push({t,v});keys.sort((a,b)=>a.t-b.t)}
 return t;
}
export function removeKey(clip,bone,time,property=null){
 const track=clip.tracks[bone];if(!track)return 0;let removed=0;
 for(const p of property?[property]:Object.keys(track)){
  const before=track[p]?.length||0;track[p]=(track[p]||[]).filter(k=>Math.abs(k.t-time)>=EPSILON);removed+=before-track[p].length;if(!track[p].length)delete track[p];
 }
 if(!Object.keys(track).length)delete clip.tracks[bone];
 return removed;
}
/** Key times of one bone (all properties), or of the whole clip. */
export function keyTimes(clip,bone=null){
 const times=new Set();
 for(const [name,track] of Object.entries(clip.tracks))if(!bone||name===bone)for(const keys of Object.values(track))for(const k of keys)times.add(k.t);
 return [...times].sort((a,b)=>a-b);
}
/** Moves every key at `from` to `to` (one bone or all). */
export function moveKeys(clip,from,to,bone=null){
 const t=round(Math.min(clip.duration,Math.max(0,to)));let moved=0;
 for(const [name,track] of Object.entries(clip.tracks)){if(bone&&name!==bone)continue;for(const keys of Object.values(track)){const k=keys.find(x=>Math.abs(x.t-from)<EPSILON);if(!k)continue;const clash=keys.findIndex(x=>x!==k&&Math.abs(x.t-t)<EPSILON);if(clash>=0)keys.splice(clash,1);k.t=t;keys.sort((a,b)=>a.t-b.t);moved++}}
 return moved;
}
/** Changes the duration; keys after the new end are removed. */
export function setDuration(clip,duration){
 clip.duration=Math.max(.05,Number(duration)||clip.duration);
 for(const [bone,track] of Object.entries(clip.tracks))for(const [p,keys] of Object.entries(track)){track[p]=keys.filter(k=>k.t<=clip.duration+EPSILON);if(!track[p].length)delete track[p];if(!Object.keys(track).length)delete clip.tracks[bone]}
}

export function normalize(q){const l=Math.hypot(...q)||1;return q.map(x=>x/l)}
function slerp(a,b,t){
 let [ax,ay,az,aw]=a,[bx,by,bz,bw]=b,dot=ax*bx+ay*by+az*bz+aw*bw;
 if(dot<0){bx=-bx;by=-by;bz=-bz;bw=-bw;dot=-dot}
 if(dot>.9995)return normalize([ax+(bx-ax)*t,ay+(by-ay)*t,az+(bz-az)*t,aw+(bw-aw)*t]);
 const th=Math.acos(dot),s=Math.sin(th),wa=Math.sin((1-t)*th)/s,wb=Math.sin(t*th)/s;
 return [ax*wa+bx*wb,ay*wa+by*wb,az*wa+bz*wb,aw*wa+bw*wb];
}
// ---- Interpolation (WA.02) ------------------------------------------------------------------------------------------
// Each key says how the motion leaves it, up to the next key: `i` = linear (default), constant (hold the pose:
// stepped animation, as in anime « on twos »), easeIn, easeOut, easeInOut, or bezier with `b`=[x1,y1,x2,y2]
// (the same curve as CSS cubic-bezier). Missing `i` means linear: older projects play as before.
export const INTERPOLATIONS=Object.freeze(['linear','constant','easeIn','easeOut','easeInOut','bezier']);
const PRESETS={easeIn:[.42,0,1,1],easeOut:[0,0,.58,1],easeInOut:[.42,0,.58,1]};
/** cubic-bezier(x1,y1,x2,y2)(u), solved for x by Newton then bisection. */
export function cubicBezier([x1,y1,x2,y2],u){
 if(u<=0)return 0;if(u>=1)return 1;
 const bx=t=>3*x1*t*(1-t)**2+3*x2*t*t*(1-t)+t**3,by=t=>3*y1*t*(1-t)**2+3*y2*t*t*(1-t)+t**3,dx=t=>3*x1*(1-t)**2+6*(x2-x1)*t*(1-t)+3*(1-x2)*t*t;
 let t=u;for(let n=0;n<8;n++){const e=bx(t)-u,d=dx(t);if(Math.abs(e)<1e-7)return by(t);if(Math.abs(d)<1e-6)break;t-=e/d}
 let lo=0,hi=1;t=u;for(let n=0;n<40;n++){const x=bx(t);if(Math.abs(x-u)<1e-7)break;if(x<u)lo=t;else hi=t;t=(lo+hi)/2}
 return by(t);
}
/** The eased progress (0..1) leaving key `k`. */
export function ease(k,u){const i=k?.i||'linear';if(i==='constant')return 0;if(i==='linear')return u;if(i==='bezier')return cubicBezier(validHandles(k.b)?k.b:PRESETS.easeInOut,u);return PRESETS[i]?cubicBezier(PRESETS[i],u):u}
const validHandles=b=>Array.isArray(b)&&b.length===4&&b.every(finite)&&b[0]>=0&&b[0]<=1&&b[2]>=0&&b[2]<=1;
/** Sets how the motion leaves the keys of a bone at a time (every property, or one). Returns how many keys changed. */
export function setInterpolation(clip,bone,time,interpolation,handles=null,property=null){
 if(!INTERPOLATIONS.includes(interpolation))throw Error('Interpolation inconnue : '+interpolation);
 if(interpolation==='bezier'&&!validHandles(handles))throw Error('Poignées de Bézier invalides (x entre 0 et 1).');
 let changed=0;const track=clip.tracks[bone]||{};
 for(const p of property?[property]:Object.keys(track))for(const k of track[p]||[])if(Math.abs(k.t-time)<EPSILON){
  if(interpolation==='linear')delete k.i;else k.i=interpolation;
  if(interpolation==='bezier')k.b=handles.map(Number);else delete k.b;changed++}
 return changed;
}
/** The interpolation of a bone's keys at a time ('linear' when there is none or they differ, with `mixed`). */
export function interpolationAt(clip,bone,time){
 const found=Object.values(clip.tracks[bone]||{}).flatMap(keys=>keys.filter(k=>Math.abs(k.t-time)<EPSILON));
 if(!found.length)return null;const kinds=new Set(found.map(k=>k.i||'linear'));
 return {interpolation:[...kinds][0],mixed:kinds.size>1,handles:found.find(k=>k.b)?.b||null};
}
/** The value of a bone property at a time (eased, quaternions slerped), or null without keys. */
export function sample(clip,bone,property,time){
 const keys=clip.tracks[bone]?.[property];if(!keys?.length)return null;
 if(time<=keys[0].t)return [...keys[0].v];if(time>=keys.at(-1).t)return [...keys.at(-1).v];
 const i=keys.findIndex(k=>k.t>time),a=keys[i-1],b=keys[i],u=ease(a,(time-a.t)/(b.t-a.t));
 return property==='rotation'?slerp(a.v,b.v,u):a.v.map((x,j)=>x+(b.v[j]-x)*u);
}

/** Track descriptors ready for three.js KeyframeTracks (`bone.quaternion`, `bone.position`, `bone.scale`). */
export function trackDescriptors(clip){
 const out=[];
 for(const [bone,track] of Object.entries(clip.tracks))for(const [property,keys] of Object.entries(track)){
  if(!keys.length)continue;
  const name=bone+'.'+(property==='rotation'?'quaternion':property),type=property==='rotation'?'quaternion':'vector';
  // Linear everywhere: the keys themselves. Otherwise the curve is baked: a sample per frame and at every
  // key, plus the held value just before a key that follows a constant one (players and glTF are linear).
  if(keys.every(k=>!k.i||k.i==='linear')){out.push({name,type,times:keys.map(k=>k.t),values:keys.flatMap(k=>k.v)});continue}
  const times=new Set(keys.map(k=>k.t)),step=1/clip.fps;
  for(let t=keys[0].t;t<keys.at(-1).t;t+=step)times.add(round(t));
  for(let n=0;n+1<keys.length;n++)if(keys[n].i==='constant')times.add(round(keys[n+1].t-1e-4));
  const sorted=[...times].filter(t=>t>=keys[0].t-EPSILON&&t<=keys.at(-1).t+EPSILON).sort((a,b)=>a-b);
  out.push({name,type,times:sorted,values:sorted.flatMap(t=>sample(clip,bone,property,t))});
 }
 return out;
}
/** A clip from three.js-like tracks ({name:'Bone.quaternion', times, values}). Unknown properties are kept out. */
export function clipFromTracks(name,duration,tracks,{fps=30}={}){
 const clip=createClip(name,{duration:Math.max(.05,duration||0),fps});
 for(const track of tracks){
  const dot=track.name.lastIndexOf('.');if(dot<1)continue;
  const bone=track.name.slice(0,dot),kind=track.name.slice(dot+1),property=kind==='quaternion'?'rotation':kind;
  const size=PROPERTIES[property];if(!size)continue;
  const values=Array.from(track.values);
  Array.from(track.times).forEach((t,i)=>{const v=values.slice(i*size,i*size+size);if(v.length===size&&v.every(finite)){const keys=((clip.tracks[bone]??={})[property]??=[]);keys.push({t:round(t),v:property==='rotation'?normalize(v):v})}});
 }
 return clip;
}

/** A saved project: the model's name and the clips. */
export function projectData({model='',clips=[]}){return {schema:PROJECT_SCHEMA,model:String(model).slice(0,200),clips:structuredClone(clips)}}
/** Reads a saved project. `camera(keys, duration)` checks a clip's film camera (camera-model.js readCamera); without
 *  it the camera is dropped. */
export function readProject(value,{camera=null}={}){
 if(!value||value.schema!==PROJECT_SCHEMA||!Array.isArray(value.clips))throw Error('Projet WarLike ANIMATED invalide.');
 const clips=[];
 for(const c of value.clips.slice(0,64)){
  const clip=createClip(c?.name,{duration:c?.duration,fps:c?.fps});
  for(const [bone,track] of Object.entries(c?.tracks||{}))for(const [p,keys] of Object.entries(track||{}))if(PROPERTIES[p]&&Array.isArray(keys))for(const k of keys)try{const t=setKey(clip,bone,p,k.t,k.v);if(INTERPOLATIONS.includes(k.i)&&k.i!=='linear')try{setInterpolation(clip,bone,t,k.i,k.b,p)}catch{}}catch{}
  const film=camera?.(c?.camera,clip.duration);if(film)clip.camera=film;
  clip.name=uniqueClipName(clips,clip.name);clips.push(clip);
 }
 return {model:String(value.model||''),clips};
}
