// WarLike ANIMATED — 2D cut-out (puppet) animation, pure data (WA.04; camera, multiplane parallax and shots: WA.05;
// sound tracks: WA.06; effects — particles, lightning, opacity, blend, blur, colour key: WA.08). No DOM: the workspace draws and edits it.
// A puppet is a tree of parts (rectangle, ellipse, image or mouth). Each part turns around its pivot; children
// follow their parent (2D bones, forward kinematics). Properties x, y, rot (degrees), sx, sy get keys on frames,
// eased like the 3D clips (same `i` / `b` per key). The mouth part changes shape over time (lipsync): from text, from
// the loudness of a sound, or by hand.
import {ease,INTERPOLATIONS} from './clip-model.js';

export const CUTOUT_SCHEMA='warlike.animated.cutout.v1';
export const TRANSFORM=Object.freeze(['x','y','rot','sx','sy']);
/** Keyable properties: the transform, and `op` (opacity 0..1, children multiply it). */
export const PROPS=Object.freeze([...TRANSFORM,'op']);
export const KINDS=Object.freeze(['rect','ellipse','image','mouth','camera','fx']);
export const BLENDS=Object.freeze(['normal','add','screen','multiply']);
/** Mouth shapes (after Preston Blair): rest, MBP (closed lips), A (wide open), E, O, U, FV (teeth on lip), L (tongue). */
export const MOUTHS=Object.freeze(['rest','MBP','A','E','O','U','FV','L']);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const num=(v,d)=>Number.isFinite(Number(v))?Number(v):d;
let serial=0;const newId=p=>p+'-'+Date.now().toString(36)+'-'+(serial++).toString(36);

export function createCutout({width=1280,height=720,fps=24,frames=48,background='#ffffff'}={}){
 return {schema:CUTOUT_SCHEMA,width:clamp(Math.round(num(width,1280)),16,4096),height:clamp(Math.round(num(height,720)),16,4096),
  fps:clamp(Math.round(num(fps,24)),1,60),frames:clamp(Math.round(num(frames,48)),1,20000),background:/^#[0-9a-f]{6}$/i.test(background)?background:'#ffffff',
  parts:[],tracks:{},mouth:{part:null,keys:[]},shots:[{f:0,name:'Plan 1'}],sounds:[]};
}

// ---- Parts --------------------------------------------------------------------------------------------------------
/** Adds a part. `pivot` is a fraction of the size (0.5, 0.5 = centre); x, y are relative to the parent's pivot. */
export function addPart(doc,{name,kind='rect',parent=null,w=100,h=100,color='#e2483d',radius=.2,image=null,pivot=[.5,.5],x=0,y=0,rot=0,sx=1,sy=1,op=1,z,parallax=1,blend='normal',blur=0,fx=null,key=null}={}){
 if(!KINDS.includes(kind)||kind==='camera')throw Error('Type de pièce inconnu : '+kind);
 if(parent!==null&&partById(doc,parent)?.kind==='camera')throw Error('La caméra ne porte pas de pièce.');
 if(parent!==null&&!doc.parts.some(p=>p.id===parent))throw Error('Parent introuvable.');
 const part={id:newId('part'),name:String(name||'Pièce '+(doc.parts.length+1)).slice(0,48),kind,parent,w:clamp(num(w,100),1,8192),h:clamp(num(h,100),1,8192),
  color:/^#[0-9a-f]{6}$/i.test(color)?color:'#e2483d',radius:clamp(num(radius,.2),0,.5),pivot:[num(pivot[0],.5),num(pivot[1],.5)],
  x:num(x,0),y:num(y,0),rot:num(rot,0),sx:num(sx,1),sy:num(sy,1),op:clamp(num(op,1),0,1),z:num(z,doc.parts.length),parallax:clamp(num(parallax,1),0,5)};
 if(kind==='image'&&typeof image==='string'&&image.startsWith('data:image/'))part.image=image;
 look(part,{blend,blur,fx,key});
 if(kind==='mouth'){part.images={};if(!doc.mouth.part)doc.mouth.part=part.id}
 doc.parts.push(part);return part;
}
export const partById=(doc,id)=>doc.parts.find(p=>p.id===id)||null;
export const childrenOf=(doc,id)=>doc.parts.filter(p=>p.parent===id);
export function isDescendant(doc,id,ancestor){let p=partById(doc,id);for(let n=0;p&&n<1000;n++){if(p.parent===ancestor)return true;p=partById(doc,p.parent)}return false}
/** Removes a part; its children move to its parent (they keep their place on screen at frame `frame`). */
export function removePart(doc,id,frame=0){
 const part=partById(doc,id);if(!part)return false;
 for(const c of childrenOf(doc,id))setParent(doc,c.id,part.parent,frame);
 doc.parts=doc.parts.filter(p=>p.id!==id);delete doc.tracks[id];
 if(doc.mouth.part===id){doc.mouth.part=doc.parts.find(p=>p.kind==='mouth')?.id||null}
 return true;
}
/** Attaches a part to another (or to nothing), keeping its place on screen at `frame`. Refuses loops. */
export function setParent(doc,id,parent,frame=0){
 const part=partById(doc,id);if(!part)throw Error('Pièce introuvable.');
 if(parent===id||(parent!==null&&(!partById(doc,parent)||isDescendant(doc,parent,id))))throw Error('Une pièce ne peut pas dépendre d’elle-même.');
 if(part.kind==='camera'||(parent!==null&&partById(doc,parent).kind==='camera'))throw Error('La caméra reste seule : elle ne s’attache pas.');
 const world=worldMatrices(doc,frame),from=world.get(id),to=parent===null?IDENTITY:world.get(parent);
 const local=decompose(multiply(invert(to),from)),now=poseOf(doc,id,frame);
 part.parent=parent;
 for(const p of TRANSFORM){const delta=local[p]-now[p];part[p]+=delta;for(const k of doc.tracks[id]?.[p]||[])k.v+=delta}
 return part;
}

/** Moves the pivot (fraction of the size) without moving anything on screen at `frame`: the part's x, y (rest and
 *  keys) follow, and its children move back by the same amount. */
export function movePivot(doc,id,frame,u,v){
 const p=partById(doc,id);if(!p)throw Error('Pièce introuvable.');u=num(u,p.pivot[0]);v=num(v,p.pivot[1]);
 const pose=poseOf(doc,id,frame),r=pose.rot*Math.PI/180,du=(u-p.pivot[0])*p.w,dv=(v-p.pivot[1])*p.h,dx=du*pose.sx,dy=dv*pose.sy;
 const ox=dx*Math.cos(r)-dy*Math.sin(r),oy=dx*Math.sin(r)+dy*Math.cos(r);p.pivot=[u,v];p.x+=ox;p.y+=oy;
 for(const k of doc.tracks[id]?.x||[])k.v+=ox;for(const k of doc.tracks[id]?.y||[])k.v+=oy;
 for(const c of childrenOf(doc,id)){c.x-=du;c.y-=dv;for(const k of doc.tracks[c.id]?.x||[])k.v-=du;for(const k of doc.tracks[c.id]?.y||[])k.v-=dv}
}

// ---- Keys ---------------------------------------------------------------------------------------------------------
/** Sets a key (replaces the one on the same frame). */
export function setKey(doc,id,prop,frame,value){
 if(!PROPS.includes(prop))throw Error('Propriété inconnue : '+prop);if(!partById(doc,id))throw Error('Pièce introuvable.');
 const f=clamp(Math.round(num(frame,0)),0,doc.frames-1),keys=((doc.tracks[id]??={})[prop]??=[]);
 const old=keys.find(k=>k.f===f);if(old)old.v=num(value,0);else{keys.push({f,v:num(value,0)});keys.sort((a,b)=>a.f-b.f)}
}
/** Keys every property of a part at a frame with its current values. */
export function keyPart(doc,id,frame){const v=poseOf(doc,id,frame);for(const p of PROPS)setKey(doc,id,p,frame,v[p])}
export function removeKeys(doc,id,frame){let n=0;for(const keys of Object.values(doc.tracks[id]||{})){const i=keys.findIndex(k=>k.f===frame);if(i>=0){keys.splice(i,1);n++}}return n}
export const keyFrames=(doc,id=null)=>[...new Set(Object.entries(doc.tracks).filter(([p])=>id===null||p===id).flatMap(([,t])=>Object.values(t).flat().map(k=>k.f)))].sort((a,b)=>a-b);
export function setInterpolation(doc,id,frame,interpolation,handles=null){
 if(!INTERPOLATIONS.includes(interpolation))throw Error('Interpolation inconnue : '+interpolation);
 let n=0;for(const keys of Object.values(doc.tracks[id]||{}))for(const k of keys)if(k.f===frame){if(interpolation==='linear')delete k.i;else k.i=interpolation;if(interpolation==='bezier'&&handles)k.b=handles.map(Number);else delete k.b;n++}
 return n;
}
export const interpolationAt=(doc,id,frame)=>Object.values(doc.tracks[id]||{}).flat().find(k=>k.f===frame)?.i||(keyFrames(doc,id).includes(frame)?'linear':null);
/** Changes a property: on a key (auto key, or when the property already has keys), or else the rest value. */
export function editProp(doc,id,prop,frame,value,{autoKey=false}={}){
 const part=partById(doc,id);if(!part)throw Error('Pièce introuvable.');
 if(autoKey||doc.tracks[id]?.[prop]?.length)setKey(doc,id,prop,frame,value);else part[prop]=num(value,part[prop]);
}
/** Number of frames; keys past the end are dropped. */
export function setFrames(doc,frames){doc.frames=clamp(Math.round(num(frames,doc.frames)),1,20000);
 for(const t of Object.values(doc.tracks))for(const p of Object.keys(t))t[p]=t[p].filter(k=>k.f<doc.frames);doc.mouth.keys=doc.mouth.keys.filter(k=>k.f<doc.frames);cleanShots(doc)}

// ---- Effects (WA.08) -------------------------------------------------------------------------------------------------
// Any part may glow (blend `add` / `screen`), darken (`multiply`) or be blurred (`blur` px). An image may lose a
// colour (`key`: green or blue screen). A part of kind `fx` emits particles or lightning; every particle is computed
// from the frame number alone (no simulation state): scrubbing, playback and render always give the same picture.
export const FX=Object.freeze({
 fire:{name:'Feu',rate:55,life:.9,speed:130,spread:40,size:36,grow:-.6,gravity:-80,color:'#ffcf4a',color2:'#e2483d',blend:'add',alpha:.5},
 smoke:{name:'Fumée',rate:14,life:2.6,speed:50,spread:30,size:40,grow:2,gravity:-20,color:'#8a8f99',color2:'#d6dae0',alpha:.45},
 sparks:{name:'Étincelles',rate:80,life:.6,speed:380,spread:70,size:5,grow:-.5,gravity:600,color:'#fff1a8',color2:'#ff7a1a',blend:'add',streak:true},
 magic:{name:'Magie',rate:50,life:1.4,speed:80,spread:360,size:10,grow:-.4,gravity:-30,color:'#b28cff',color2:'#5be3ff',blend:'add',twinkle:true},
 rain:{name:'Pluie',rate:220,life:1.1,speed:900,spread:4,size:2,gravity:0,color:'#a9c8ff',color2:'#a9c8ff',area:true,streak:true,alpha:.7},
 snow:{name:'Neige',rate:40,life:6,speed:70,spread:20,size:7,gravity:0,color:'#ffffff',color2:'#e8f1ff',area:true,drift:30},
 explosion:{name:'Explosion',burst:140,life:1.1,speed:520,spread:360,size:22,grow:-.7,gravity:120,color:'#fff3b0',color2:'#e2483d',blend:'add'},
 lightning:{name:'Éclair',lightning:true,size:5,color:'#e9f3ff',color2:'#8fb8ff',blend:'add',rate:6}
});
const HEX=/^#[0-9a-f]{6}$/i;
function look(part,{blend,blur,fx,key}={}){
 part.blend=BLENDS.includes(blend)?blend:'normal';part.blur=clamp(num(blur,0),0,50);
 if(part.kind==='fx'){const type=FX[fx?.type]?fx.type:'fire',base=FX[type];
  part.fx={type,rate:clamp(num(fx?.rate,base.rate||base.burst),1,2000),size:clamp(num(fx?.size,base.size),.5,500),speed:clamp(num(fx?.speed,base.speed||0),0,5000),
   color:HEX.test(fx?.color)?fx.color:base.color,color2:HEX.test(fx?.color2)?fx.color2:base.color2,start:Math.max(0,Math.round(num(fx?.start,0))),end:Math.max(0,Math.round(num(fx?.end,0))),seed:Math.round(num(fx?.seed,1))|0}}
 if(part.kind==='image'&&key&&HEX.test(key.color))part.key={color:key.color,tolerance:clamp(num(key.tolerance,.3),0,1)};
}
/** Sets an effect field (see FX); `type` resets the other values to that effect's defaults. */
export function setFx(part,field,value){
 if(part.kind!=='fx')throw Error('Ce n’est pas un effet.');
 if(field==='type'){if(!FX[value])throw Error('Effet inconnu : '+value);const base=FX[value];part.fx={...part.fx,type:value,rate:base.rate||base.burst,size:base.size,speed:base.speed||0,color:base.color,color2:base.color2};part.blend=base.blend||'normal';return part}
 look(part,{blend:part.blend,blur:part.blur,fx:{...part.fx,[field]:value}});return part;
}
// Small deterministic random numbers (mulberry32).
function random(seed){let a=seed>>>0;return ()=>{a=a+0x6d2b79f5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
const mixHex=(a,b,u)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-u)+parseInt(b.slice(i,i+2),16)*u).toString(16).padStart(2,'0')).join('');
/** The particles of an effect part at a frame, in the part's own space (y down; emission goes up, -y). */
export function particles(doc,part,frame){
 const fx=part.fx,base=FX[fx.type];if(!fx||base.lightning)return [];
 const t=(frame-fx.start)/doc.fps,stop=fx.end>fx.start?(fx.end-fx.start)/doc.fps:Infinity,out=[];if(t<0)return out;
 const speedScale=fx.speed/(base.speed||1),one=(k,born)=>{
  const r=random((fx.seed*7919+k*104729)|0),age=t-born,life=base.life*(.7+.6*r());if(age<0||age>life)return;
  const a=(-90+(r()-.5)*base.spread)*Math.PI/180,v=(base.speed||0)*speedScale*(.6+.8*r()),u=age/life;
  let x=Math.cos(a)*v*age+(base.area?(r()-.5)*part.w:0),y=Math.sin(a)*v*age+.5*base.gravity*age*age+(base.area?-part.h/2:0);
  if(base.area&&!base.spread)x+=0;if(base.drift)x+=Math.sin(age*2+k)*base.drift;
  const size=fx.size*(.6+.8*r())*Math.max(.05,1+(base.grow||0)*u);let alpha=(base.alpha??1)*(1-u)*(u<.1?u/.1:1);
  if(base.twinkle)alpha*=.5+.5*Math.sin(age*25+k);
  out.push({x,y,size,alpha:Math.max(0,alpha),color:mixHex(fx.color,fx.color2,u),vx:Math.cos(a)*v,vy:Math.sin(a)*v+base.gravity*age});
 };
 if(base.burst){for(let k=0;k<fx.rate;k++)one(k,0);return out}
 const first=Math.max(0,Math.floor((t-base.life*1.3)*fx.rate)),last=Math.floor(Math.min(t,stop)*fx.rate);
 for(let k=first;k<=last;k++)one(k,k/fx.rate);
 return out;
}
/** A lightning bolt at a frame: a jagged line (points) going down the part's height, with branches; new every 2
 *  frames, `null` between strikes (one strike in `rate` per second ≈ flicker). */
export function lightning(doc,part,frame){
 const fx=part.fx;if(!fx||!FX[fx.type].lightning||frame<fx.start||(fx.end>fx.start&&frame>fx.end))return null;
 const tick=Math.floor((frame-fx.start)/2),r=random((fx.seed*31+tick*977)|0);if(r()>Math.min(1,fx.rate/12))return null;
 const bolt=(x,y,len,depth)=>{const pts=[[x,y]],n=12;for(let i=1;i<=n;i++)pts.push([x+(r()-.5)*part.w*.5*(i<n?1:.2),y+len*i/n]);return {pts,depth}};
 const main=bolt(0,-part.h/2,part.h,0),out=[main];for(let b=0;b<3;b++){const at=main.pts[2+Math.floor(r()*8)];out.push(bolt(at[0],at[1],part.h*(.2+.25*r()),1))}
 return out;
}

// ---- Camera and shots (WA.05) -------------------------------------------------------------------------------------
// The camera is a part of kind `camera` (never drawn): x, y = the point it looks at, rot = its roll, sx = zoom
// (2 = twice as close). Its keys never cross a shot boundary: a new shot is a cut. Each root part has a parallax
// (multiplane): 0 = fixed to the screen (sky), 0.5 = far decor, 1 = the scene, more than 1 = foreground.
export const cameraOf=doc=>doc.parts.find(p=>p.kind==='camera')||null;
/** The camera, created (centred, zoom 1) if the animation has none yet. */
export function ensureCamera(doc){
 let cam=cameraOf(doc);if(cam)return cam;
 cam={id:newId('camera'),name:'Caméra',kind:'camera',parent:null,w:doc.width,h:doc.height,color:'#bbf45b',radius:0,pivot:[.5,.5],x:doc.width/2,y:doc.height/2,rot:0,sx:1,sy:1,op:1,z:1e6,parallax:1,blend:'normal',blur:0};
 doc.parts.push(cam);return cam;
}
const cleanShots=doc=>{const seen=new Set();doc.shots=doc.shots.filter(s=>s.f<doc.frames&&!seen.has(s.f)&&seen.add(s.f)).sort((a,b)=>a.f-b.f);if(doc.shots[0]?.f!==0)doc.shots.unshift({f:0,name:'Plan 1'})};
/** The shot at a frame: {index, f (first frame), end (last frame), name}. */
export function shotAt(doc,frame){let i=0;for(let n=0;n<doc.shots.length;n++)if(doc.shots[n].f<=frame)i=n;const s=doc.shots[i];return {index:i,f:s.f,end:(doc.shots[i+1]?.f??doc.frames)-1,name:s.name}}
/** Starts a new shot (a cut) at a frame. */
export function addShot(doc,frame,name){const f=clamp(Math.round(num(frame,0)),0,doc.frames-1);const old=doc.shots.find(s=>s.f===f);
 if(old){if(name)old.name=String(name).slice(0,48);return old}const shot={f,name:String(name||'Plan '+(doc.shots.length+1)).slice(0,48)};doc.shots.push(shot);cleanShots(doc);return shot}
export function removeShot(doc,frame){if(frame===0)return false;const n=doc.shots.length;doc.shots=doc.shots.filter(s=>s.f!==frame);return doc.shots.length<n}
/** Pose of the camera at frame for a part of parallax p. */
function cameraPose(doc,frame,p=1){
 const cam=cameraOf(doc);if(!cam)return null;const c=poseOf(doc,cam.id,frame),W=doc.width/2,H=doc.height/2;
 return {x:W+(c.x-W)*p,y:H+(c.y-H)*p,rot:c.rot*p,zoom:Math.max(.05,1+(c.sx-1)*p)};
}
/** The view matrix (sheet → screen) of the camera at a frame, for a part of parallax p. */
export function viewMatrix(doc,frame,p=1){
 const c=cameraPose(doc,frame,p);if(!c)return IDENTITY;const r=-c.rot*Math.PI/180,cos=Math.cos(r)*c.zoom,sin=Math.sin(r)*c.zoom;
 return multiply([cos,sin,-sin,cos,doc.width/2,doc.height/2],[1,0,0,1,-c.x,-c.y]);
}

// ---- Pose -----------------------------------------------------------------------------------------------------------
function value(keys,rest,frame){
 if(!keys?.length)return rest;if(frame<=keys[0].f)return keys[0].v;if(frame>=keys.at(-1).f)return keys.at(-1).v;
 const i=keys.findIndex(k=>k.f>frame),a=keys[i-1],b=keys[i];return a.v+(b.v-a.v)*ease(a,(frame-a.f)/(b.f-a.f));
}
/** x, y, rot, sx, sy of a part at a (possibly fractional) frame. */
export function poseOf(doc,id,frame){const part=partById(doc,id);let t=doc.tracks[id]||{};
 if(part.kind==='camera'&&doc.shots.length>1){const s=shotAt(doc,Math.floor(frame));t=Object.fromEntries(Object.entries(t).map(([p,keys])=>{const inside=keys.filter(k=>k.f>=s.f&&k.f<=s.end);
  return [p,inside.length?inside:keys.filter(k=>k.f<s.f).slice(-1)]}))}
 return Object.fromEntries(PROPS.map(p=>[p,value(t[p],part[p],frame)]))}
// 2D affine matrices as [a,b,c,d,e,f] (the canvas setTransform order).
export const IDENTITY=Object.freeze([1,0,0,1,0,0]);
export const multiply=(m,n)=>[m[0]*n[0]+m[2]*n[1],m[1]*n[0]+m[3]*n[1],m[0]*n[2]+m[2]*n[3],m[1]*n[2]+m[3]*n[3],m[0]*n[4]+m[2]*n[5]+m[4],m[1]*n[4]+m[3]*n[5]+m[5]];
export function invert([a,b,c,d,e,f]){const det=a*d-b*c||1e-12;return [d/det,-b/det,-c/det,a/det,(c*f-d*e)/det,(b*e-a*f)/det]}
export const apply=(m,[x,y])=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
export function localMatrix({x,y,rot,sx,sy}){const r=rot*Math.PI/180,c=Math.cos(r),s=Math.sin(r);return [c*sx,s*sx,-s*sy,c*sy,x,y]}
function decompose([a,b,c,d,e,f]){const sx=Math.hypot(a,b),rot=Math.atan2(b,a)*180/Math.PI,sy=(a*d-b*c)/(sx||1e-12);return {x:e,y:f,rot,sx,sy}}
/** World matrix of every part at a frame (origin = the part's pivot). */
export function worldMatrices(doc,frame,{view=false}={}){
 const out=new Map(),views=new Map(),visit=(id,depth)=>{if(out.has(id))return out.get(id);const part=partById(doc,id);
  const plane=part.parallax??1;if(view&&!part.parent&&part.kind!=="camera"&&!views.has(plane))views.set(plane,viewMatrix(doc,frame,plane));
  const root=view&&!part.parent&&part.kind!=='camera'?views.get(plane):IDENTITY;
  const parent=part.parent&&depth<1000?visit(part.parent,depth+1):root,m=multiply(parent,localMatrix(poseOf(doc,id,frame)));out.set(id,m);return m};
 for(const p of doc.parts)visit(p.id,0);return out;
}
/** Parts in drawing order (z, then creation order). */
export const drawOrder=doc=>doc.parts.map((p,i)=>[p,i]).sort((a,b)=>a[0].z-b[0].z||a[1]-b[1]).map(([p])=>p);
/** The topmost part under a point of the sheet, or null. */
export function hitTest(doc,frame,point,{view=false}={}){
 const world=worldMatrices(doc,frame,{view});
 for(const part of drawOrder(doc).reverse()){if(part.kind==='camera')continue;
  const [lx,ly]=apply(invert(world.get(part.id)),point),u=lx/part.w+part.pivot[0],v=ly/part.h+part.pivot[1];
  if(part.kind==='ellipse'||part.kind==='mouth'?(u-.5)**2+(v-.5)**2<=.25:u>=0&&u<=1&&v>=0&&v<=1)return part;
 }
 return null;
}

// ---- Lipsync --------------------------------------------------------------------------------------------------------
/** The mouth shape at a frame. */
export function mouthAt(doc,frame){let shape='rest';for(const k of doc.mouth.keys){if(k.f>frame)break;shape=k.shape}return shape}
export function setMouth(doc,frame,shape){
 if(!MOUTHS.includes(shape))throw Error('Forme de bouche inconnue : '+shape);
 const f=clamp(Math.round(num(frame,0)),0,doc.frames-1),old=doc.mouth.keys.find(k=>k.f===f);
 if(old)old.shape=shape;else{doc.mouth.keys.push({f,shape});doc.mouth.keys.sort((a,b)=>a.f-b.f)}
}
const RULES=[[/^(ou|où|u|û|ù|w)/,'U'],[/^(eau|au|o|ô)/,'O'],[/^(a|à|â)/,'A'],[/^(e|é|è|ê|ë|i|î|ï|y)/,'E'],[/^(m|b|p)/,'MBP'],[/^(f|v|ph)/,'FV'],[/^(th|l|n|t|d)/,'L'],[/^[a-zçœæ]/,'E']];
/** Mouth shapes of a text, letter group by letter group; spaces and punctuation are pauses (`rest`). */
export function textToMouths(text){
 const s=String(text).toLowerCase().normalize('NFC'),out=[];
 for(let i=0;i<s.length;){
  if(/[.!?;:…]/.test(s[i])){out.push({shape:'rest',pause:3});i++;continue}
  if(/[\s,'’-]/.test(s[i])){if(out.at(-1)?.shape!=='rest')out.push({shape:'rest',pause:1});i++;continue}
  const rest=s.slice(i),rule=RULES.find(([re])=>re.test(rest));
  if(!rule){i++;continue}
  const len=rest.match(rule[0])[0].length;out.push({shape:rule[1]});i+=len;
 }
 return out;
}
/** Writes mouth keys from a text, starting at `start`, `rate` mouth shapes per second. Returns the last frame used. */
export function lipsyncText(doc,text,{start=0,rate=12}={}){
 const units=textToMouths(text);if(!units.length)return start;
 const step=doc.fps/clamp(num(rate,12),1,30);let f=start,end=start;
 for(const unit of units)end+=step*(unit.pause||1);
 doc.mouth.keys=doc.mouth.keys.filter(k=>k.f<start||k.f>end);
 let last=null;
 for(const unit of units){const frame=Math.round(f);if(frame>=doc.frames)break;if(unit.shape!==last){setMouth(doc,frame,unit.shape);last=unit.shape}f+=step*(unit.pause||1)}
 if(Math.round(f)<doc.frames)setMouth(doc,Math.round(f),'rest');
 return Math.min(doc.frames-1,Math.round(f));
}
/** Loudness (RMS) of each animation frame of a sound. */
export function audioLevels(samples,sampleRate,fps){
 const per=sampleRate/fps,out=[];
 for(let f=0;f*per<samples.length;f++){const a=Math.floor(f*per),b=Math.min(samples.length,Math.floor((f+1)*per));let sum=0;for(let i=a;i<b;i++)sum+=samples[i]*samples[i];out.push(Math.sqrt(sum/Math.max(1,b-a)))}
 return out;
}
/** Writes mouth keys from loudness: silence → rest, then E, O, A as it gets louder; each shape held 2 frames or more. */
export function lipsyncLevels(doc,levels,{start=0}={}){
 const peak=Math.max(...levels,1e-9),end=Math.min(doc.frames-1,start+levels.length);
 doc.mouth.keys=doc.mouth.keys.filter(k=>k.f<start||k.f>end);
 let last=null,since=0;
 levels.forEach((level,i)=>{const f=start+i;if(f>=doc.frames)return;const r=level/peak;
  const shape=r<.12?'rest':r<.35?'E':r<.65?'O':'A';
  if(shape!==last&&(last===null||f-since>=2)){setMouth(doc,f,shape);last=shape;since=f}});
 if(end<doc.frames&&last!=='rest')setMouth(doc,end,'rest');
 return doc.mouth.keys.length;
}

// ---- Sound tracks (WA.06) -----------------------------------------------------------------------------------------------
// A sound is placed on the timeline from frame `start`; `levels` is its loudness per animation frame (waveform,
// lipsync). The audio bytes themselves stay outside the document (the browser's storage, or the saved file).
/** Adds a sound track. `levels` = loudness per frame at the animation's fps. */
export function addSound(doc,{id=newId('sound'),name='Son',levels=[],start=0,volume=1,muted=false}={}){
 const sound={id:String(id).slice(0,64),name:String(name).slice(0,80),start:Math.max(0,Math.round(num(start,0))),volume:clamp(num(volume,1),0,2),muted:muted===true,
  levels:Array.from(levels.slice?levels.slice(0,72000):[],v=>Math.round(clamp(num(v,0),0,1)*1000)/1000)};
 doc.sounds.push(sound);return sound;
}
export const soundById=(doc,id)=>doc.sounds.find(s=>s.id===id)||null;
export function removeSound(doc,id){const n=doc.sounds.length;doc.sounds=doc.sounds.filter(s=>s.id!==id);return doc.sounds.length<n}
export function moveSound(doc,id,start){const s=soundById(doc,id);if(s)s.start=clamp(Math.round(num(start,s.start)),0,doc.frames-1);return s}
/** Frames needed to hear every sound to its end. */
export const soundEnd=doc=>Math.max(0,...doc.sounds.map(s=>s.start+s.levels.length));
/** Lipsync from a placed sound track. */
export function lipsyncSound(doc,id){const s=soundById(doc,id);if(!s)throw Error('Piste introuvable.');return lipsyncLevels(doc,s.levels,{start:s.start})}
/** Frames where a sound gets suddenly louder (dialogue starts, beats): handy marks to put keys on. */
export function soundMarks(levels,{threshold=.25,gap=4}={}){
 const peak=Math.max(...levels,1e-9),out=[];let last=-gap;
 for(let i=1;i<levels.length;i++){const a=levels[i-1]/peak,b=levels[i]/peak;if(b-a>threshold&&i-last>=gap){out.push(i);last=i}}
 return out;
}

// ---- Example puppet ------------------------------------------------------------------------------------------------
/** A simple character to start from: torso, head with eyes and a mouth, arms and legs in two pieces. */
export function addSamplePuppet(doc){
 const cx=doc.width/2,cy=doc.height*.52,k=doc.height/720,P=(o)=>addPart(doc,o);
 const torso=P({name:'Torse',w:150*k,h:190*k,color:'#3b82f6',radius:.3,pivot:[.5,.9],x:cx,y:cy+60*k,z:3});
 const T=torso.id,limb=(name,parent,x,y,w,h,color,z)=>P({name,parent,w,h,color,radius:.5,pivot:[.5,.08],x,y,z});
 const head=P({name:'Tête',kind:'ellipse',parent:T,w:150*k,h:140*k,color:'#f6c89f',pivot:[.5,.95],y:-165*k,z:6});
 P({name:'Œil gauche',kind:'ellipse',parent:head.id,w:18*k,h:26*k,color:'#1b1b1f',x:-30*k,y:-80*k,z:7});
 P({name:'Œil droit',kind:'ellipse',parent:head.id,w:18*k,h:26*k,color:'#1b1b1f',x:30*k,y:-80*k,z:7});
 P({name:'Bouche',kind:'mouth',parent:head.id,w:60*k,h:40*k,color:'#7a1f2b',y:-35*k,z:7});
 const armL=limb('Bras gauche',T,-70*k,-150*k,36*k,95*k,'#3b82f6',2),armR=limb('Bras droit',T,70*k,-150*k,36*k,95*k,'#3b82f6',8);
 limb('Avant-bras gauche',armL.id,0,82*k,30*k,85*k,'#f6c89f',1);limb('Avant-bras droit',armR.id,0,82*k,30*k,85*k,'#f6c89f',9);
 const legL=limb('Cuisse gauche',T,-38*k,-12*k,44*k,100*k,'#26304a',2),legR=limb('Cuisse droite',T,38*k,-12*k,44*k,100*k,'#26304a',2);
 limb('Jambe gauche',legL.id,0,88*k,38*k,95*k,'#26304a',1);limb('Jambe droite',legR.id,0,88*k,38*k,95*k,'#26304a',1);
 return torso;
}

/** A simple multiplane set: sky fixed to the screen, far hills, a near ground and a bush in the foreground. */
export function addSampleSet(doc){
 const W=doc.width,H=doc.height,z=Math.min(0,...doc.parts.filter(p=>p.kind!=='camera').map(p=>p.z))-10;
 addPart(doc,{name:'Ciel',w:W*1.6,h:H*1.6,color:'#9fd3f5',radius:0,x:W/2,y:H/2,z,parallax:0});
 addPart(doc,{name:'Collines',kind:'ellipse',w:W*1.8,h:H*.7,color:'#7cc47f',x:W/2,y:H*.92,z:z+1,parallax:.4});
 addPart(doc,{name:'Sol',w:W*2.4,h:H*.4,color:'#c9a46b',radius:0,x:W/2,y:H*.98,z:z+2,parallax:1});
 return addPart(doc,{name:'Buisson',kind:'ellipse',w:W*.3,h:H*.22,color:'#2f7d3a',x:W*.15,y:H*.98,z:1000,parallax:1.6});
}

// ---- File -----------------------------------------------------------------------------------------------------------
/** Reads a saved cut-out animation, checking every value; unknown fields are dropped, loops are cut. */
export function readCutout(value){
 if(!value||value.schema!==CUTOUT_SCHEMA||!Array.isArray(value.parts))throw Error('Animation de pantin invalide.');
 const doc=createCutout(value),ids=new Set();
 for(const p of value.parts.slice(0,500)){
  if(!p||typeof p.id!=='string'||ids.has(p.id)||!KINDS.includes(p.kind))continue;
  const part={id:p.id.slice(0,64),name:String(p.name||'Pièce').slice(0,48),kind:p.kind,parent:typeof p.parent==='string'?p.parent:null,
   w:clamp(num(p.w,100),1,8192),h:clamp(num(p.h,100),1,8192),color:/^#[0-9a-f]{6}$/i.test(p.color)?p.color:'#e2483d',radius:clamp(num(p.radius,.2),0,.5),
   pivot:[num(p.pivot?.[0],.5),num(p.pivot?.[1],.5)],x:num(p.x,0),y:num(p.y,0),rot:num(p.rot,0),sx:num(p.sx,1),sy:num(p.sy,1),op:clamp(num(p.op,1),0,1),z:num(p.z,0),parallax:clamp(num(p.parallax,1),0,5)};
  look(part,p);
  if(part.kind==='camera'){if(doc.parts.some(q=>q.kind==='camera'))continue;part.parent=null}
  if(part.kind==='image'&&typeof p.image==='string'&&p.image.startsWith('data:image/'))part.image=p.image;
  if(part.kind==='mouth'){part.images={};for(const m of MOUTHS){const src=p.images?.[m];if(typeof src==='string'&&src.startsWith('data:image/'))part.images[m]=src}}
  ids.add(part.id);doc.parts.push(part);
 }
 for(const part of doc.parts)if(part.parent&&(!ids.has(part.parent)||partById(doc,part.parent).kind==='camera'||isDescendant(doc,part.parent,part.id)||part.parent===part.id))part.parent=null;
 for(const [id,track] of Object.entries(value.tracks||{}))if(ids.has(id))for(const p of PROPS)for(const k of Array.isArray(track?.[p])?track[p]:[])
  if(Number.isFinite(Number(k?.f))&&Number.isFinite(Number(k?.v))){setKey(doc,id,p,k.f,k.v);const key=doc.tracks[id][p].find(x=>x.f===Math.round(k.f));
   if(INTERPOLATIONS.includes(k.i)&&k.i!=='linear')key.i=k.i;if(k.i==='bezier'&&Array.isArray(k.b)&&k.b.length===4&&k.b.every(Number.isFinite))key.b=k.b.slice()}
 if(Array.isArray(value.shots)){doc.shots=[];for(const s of value.shots.slice(0,1000))if(Number.isFinite(Number(s?.f)))doc.shots.push({f:clamp(Math.round(Number(s.f)),0,doc.frames-1),name:String(s.name||'Plan').slice(0,48)});cleanShots(doc)}
 for(const s of Array.isArray(value.sounds)?value.sounds.slice(0,32):[])if(s&&typeof s.id==='string'&&!soundById(doc,s.id.slice(0,64))&&Array.isArray(s.levels))addSound(doc,s);
 if(typeof value.style==='string'&&/^[a-z]{1,24}$/.test(value.style))doc.style=value.style;
 doc.mouth.part=ids.has(value.mouth?.part)&&partById(doc,value.mouth.part).kind==='mouth'?value.mouth.part:doc.parts.find(p=>p.kind==='mouth')?.id||null;
 for(const k of Array.isArray(value.mouth?.keys)?value.mouth.keys:[])if(MOUTHS.includes(k?.shape)&&Number.isFinite(Number(k.f)))setMouth(doc,k.f,k.shape);
 return doc;
}
