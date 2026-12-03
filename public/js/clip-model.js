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
/** The value of a bone property at a time (linear, quaternions slerped), or null without keys. */
export function sample(clip,bone,property,time){
 const keys=clip.tracks[bone]?.[property];if(!keys?.length)return null;
 if(time<=keys[0].t)return [...keys[0].v];if(time>=keys.at(-1).t)return [...keys.at(-1).v];
 const i=keys.findIndex(k=>k.t>time),a=keys[i-1],b=keys[i],u=(time-a.t)/(b.t-a.t);
 return property==='rotation'?slerp(a.v,b.v,u):a.v.map((x,j)=>x+(b.v[j]-x)*u);
}

/** Track descriptors ready for three.js KeyframeTracks (`bone.quaternion`, `bone.position`, `bone.scale`). */
export function trackDescriptors(clip){
 const out=[];
 for(const [bone,track] of Object.entries(clip.tracks))for(const [property,keys] of Object.entries(track)){
  if(!keys.length)continue;
  out.push({name:bone+'.'+(property==='rotation'?'quaternion':property),type:property==='rotation'?'quaternion':'vector',times:keys.map(k=>k.t),values:keys.flatMap(k=>k.v)});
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
export function readProject(value){
 if(!value||value.schema!==PROJECT_SCHEMA||!Array.isArray(value.clips))throw Error('Projet WarLike ANIMATED invalide.');
 const clips=[];
 for(const c of value.clips.slice(0,64)){
  const clip=createClip(c?.name,{duration:c?.duration,fps:c?.fps});
  for(const [bone,track] of Object.entries(c?.tracks||{}))for(const [p,keys] of Object.entries(track||{}))if(PROPERTIES[p]&&Array.isArray(keys))for(const k of keys)try{setKey(clip,bone,p,k.t,k.v)}catch{}
  clip.name=uniqueClipName(clips,clip.name);clips.push(clip);
 }
 return {model:String(value.model||''),clips};
}
