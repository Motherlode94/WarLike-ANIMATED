// WarLike ANIMATED — 3D editor: load a rigged GLB, pose its bones on a timeline, play the clips, export a GLB
// with its clips and the WarLike Store entry that installs it.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {createClip,uniqueClipName,setKey,removeKey,keyTimes,moveKeys,setDuration,trackDescriptors,clipFromTracks,projectData,readProject,sample,ease,setInterpolation,interpolationAt} from './clip-model.js';
import {setCameraKey,removeCameraKey,setCameraInterpolation,sampleCamera,cameraMove,readCamera,fovFromFocal,focalFromFov,MOVES} from './camera-model.js';
import {wireRender,wireSprites} from './render-ui.js';
import {mapHumanoid,missingRoles,retargetPose,restWorld,qmul,qinv,qrot} from './retarget-model.js';
import {storeEntry,storeManifest,normalizedSize,STORE_CATEGORIES} from './store-manifest.js';

const $=id=>document.getElementById(id);
const PROJECT_KEY='warlike.animated.autosave.v1';
// Everything the page exposes to its tests and tools (no hidden state elsewhere).
const app=globalThis.warlikeAnimated={model:null,modelName:'',bones:[],rest:new Map(),clips:[],clip:null,bone:null,time:0,playing:false,loop:true,dirty:false,status:''};

// ---- Scene -------------------------------------------------------------------------------------------------------
const view=$('viewport'),renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,alpha:true});
renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));renderer.outputColorSpace=THREE.SRGBColorSpace;view.append(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color('#10141b');
const camera=new THREE.PerspectiveCamera(45,1,.01,500);camera.position.set(2.5,2,3.5);
scene.add(new THREE.HemisphereLight('#dfe8ff','#2a2f3a',1.6));
const sun=new THREE.DirectionalLight('#ffffff',2.2);sun.position.set(3,6,4);scene.add(sun);
const grid=new THREE.GridHelper(10,20,'#3b4554','#232a35');scene.add(grid);
const orbit=new OrbitControls(camera,renderer.domElement);orbit.target.set(0,1,0);orbit.enableDamping=true;
const gizmo=new TransformControls(camera,renderer.domElement);gizmo.setMode('rotate');gizmo.setSpace('local');gizmo.size=.8;
scene.add(gizmo.getHelper());
gizmo.addEventListener('dragging-changed',e=>{orbit.enabled=!e.value;if(!e.value&&$('autoKey').checked&&app.bone)addKey()});
gizmo.addEventListener('objectChange',()=>{app.dirty=true;showBone()});
let skeletonHelper=null,mixer=null,action=null;
const clock=new THREE.Clock();
function resize(){const r=view.getBoundingClientRect();renderer.setSize(r.width,r.height,false);camera.aspect=r.width/Math.max(1,r.height);camera.updateProjectionMatrix()}
new ResizeObserver(resize).observe(view);resize();
renderer.setAnimationLoop(()=>{
 const dt=clock.getDelta();if(app.rendering)return;
 if(app.playing&&app.clip){app.time+=dt;if(app.time>app.clip.duration){if(app.loop)app.time%=app.clip.duration;else{app.time=app.clip.duration;app.playing=false;syncPlay()}}poseAt(app.time);drawTimeline()}
 if(!filmView())orbit.update();
 renderer.render(scene,camera);
});
const status=text=>{app.status=text;$('status').textContent=text};
// ---- Film camera (WA.05): keys on the clip; « Regarder par la caméra du film » drives the view -----------------------
camera.fov=fovFromFocal(35);camera.updateProjectionMatrix();
function filmView(){
 const film=$('camLook').checked&&app.clip?sampleCamera(app.clip,app.time):null;if(!film)return false;
 camera.position.set(...film.p);orbit.target.set(...film.target);camera.lookAt(orbit.target);
 const fov=fovFromFocal(film.focal);if(Math.abs(camera.fov-fov)>1e-6){camera.fov=fov;camera.updateProjectionMatrix()}
 if(document.activeElement!==$('camFocal'))$('camFocal').value=String(Math.round(film.focal));return true;
}
const currentView=()=>({p:camera.position.toArray(),target:orbit.target.toArray(),focal:Number($('camFocal').value)||35});
$('camFocal').onchange=()=>{const mm=Math.min(600,Math.max(8,Number($('camFocal').value)||35));$('camFocal').value=String(mm);camera.fov=fovFromFocal(mm);camera.updateProjectionMatrix()};
$('camKey').onclick=()=>{if(!app.clip)return;const t=setCameraKey(app.clip,snapped(app.time),currentView());status('Clé caméra à '+t.toFixed(2)+' s ('+app.clip.camera.length+' clé(s))');drawTimeline();save()};
$('camDelete').onclick=()=>{if(!app.clip)return;status(removeCameraKey(app.clip,snapped(app.time))?'Clé caméra retirée':'Aucune clé caméra à cet instant');drawTimeline();save()};
$('camMove').replaceChildren(...Object.entries(MOVES).map(([k,v])=>new Option(v,k)));
$('camMoveGo').onclick=()=>{if(!app.clip)return;const n=cameraMove(app.clip,$('camMove').value,currentView());$('camLook').checked=true;setTime(0);
 status('Caméra : '+$('camMove').selectedOptions[0].text+' sur '+app.clip.duration.toFixed(2)+' s ('+n+' clés)');save()};
$('camLook').onchange=()=>{if($('camLook').checked&&!app.clip?.camera?.length)status('Ce clip n’a pas encore de caméra : cadre la vue puis « Clé caméra ».');drawTimeline()};
app.camera=camera;app.orbit=orbit;app.focalFromFov=focalFromFov;
// ---- Render (WA.07): the clip seen through the film camera (or the current view), without the editing helpers ------
let before=null;
wireRender('anim',()=>app.model&&app.clip&&{name:fileBase()+'-'+app.clip.name.replace(/[^\p{L}\p{N}_-]+/gu,'-'),width:1280,height:720,fps:app.clip.fps,count:Math.max(1,Math.round(app.clip.duration*app.clip.fps)),
 prepare:()=>{app.playing=false;syncPlay();app.rendering=true;const helpers=[gizmo.getHelper(),grid,skeletonHelper].filter(Boolean);
  before={time:app.time,size:renderer.getSize(new THREE.Vector2()),ratio:renderer.getPixelRatio(),visible:helpers.map(h=>[h,h.visible])};for(const h of helpers)h.visible=false},
 draw:(canvas,i,scale)=>{const w=Math.round(1280*scale),h=Math.round(720*scale);if(renderer.domElement.width!==w||renderer.domElement.height!==h){renderer.setPixelRatio(1);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
  app.time=Math.min(app.clip.duration,i/app.clip.fps);poseAt(app.time);filmView();renderer.render(scene,camera);canvas.width=w;canvas.height=h;canvas.getContext('2d').drawImage(renderer.domElement,0,0)},
 done:()=>{if(!before)return;for(const [h,v] of before.visible)h.visible=v;renderer.setPixelRatio(before.ratio);resize();app.rendering=false;setTime(before.time);before=null}},status);

// ---- Model --------------------------------------------------------------------------------------------------------
async function loadModel(source,name){
 status('Chargement de '+name+'…');
 if(app.model)pending=projectData({model:app.modelName,clips:app.clips});
 const gltf=await new GLTFLoader().parseAsync(source,'');
 if(app.model){scene.remove(app.model);gizmo.detach();if(skeletonHelper)scene.remove(skeletonHelper)}
 const root=gltf.scene;app.model=root;app.modelName=name;app.modelBytes=source;scene.add(root);
 const bones=[];root.traverse(o=>{if(o.isBone)bones.push(o)});
 if(!bones.length){status(name+' n’a pas de squelette : choisis un modèle riggé.');}
 app.bones=bones;app.rest=new Map(bones.map(b=>[b.name,{q:b.quaternion.clone(),p:b.position.clone(),s:b.scale.clone()}]));
 skeletonHelper=new THREE.SkeletonHelper(root);skeletonHelper.visible=$('showSkeleton').checked;scene.add(skeletonHelper);
 mixer=new THREE.AnimationMixer(root);
 // Frame the model.
 const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3()),r=Math.max(size.x,size.y,size.z)||1;
 orbit.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(r*1.1,r*.6,r*1.6));camera.near=r/500;camera.far=r*100;camera.updateProjectionMatrix();
 app.clips=gltf.animations.map(a=>clipFromTracks(a.name,a.duration,a.tracks.filter(t=>bones.some(b=>t.name.startsWith(b.name+'.')))));
 app.clips.forEach((c,i)=>c.name=uniqueClipName(app.clips.slice(0,i),c.name));
 if(!app.clips.length)app.clips.push(createClip('Nouvelle animation'));
 selectClip(app.clips[0]);app.bone=null;renderBones();selectBone(bones[0]||null);
 status(name+' : '+bones.length+' os, '+gltf.animations.length+' clip(s).');syncResume();
}
const restPose=()=>{for(const b of app.bones){const r=app.rest.get(b.name);if(r){b.quaternion.copy(r.q);b.position.copy(r.p);b.scale.copy(r.s)}}};
function threeClip(clip){
 const tracks=trackDescriptors(clip).filter(t=>app.bones.some(b=>t.name.startsWith(b.name+'.'))).map(t=>t.type==='quaternion'?new THREE.QuaternionKeyframeTrack(t.name,t.times,t.values):new THREE.VectorKeyframeTrack(t.name,t.times,t.values));
 return new THREE.AnimationClip(clip.name,clip.duration,tracks);
}
// The pose of the current clip at a time: rest pose, then the clip's tracks (bones without keys stay at rest).
function poseAt(time){
 if(!mixer||!app.clip)return;
 restPose();mixer.stopAllAction();mixer.uncacheRoot(app.model);
 action=mixer.clipAction(threeClip(app.clip));action.play();action.time=Math.min(time,app.clip.duration);mixer.update(0);
 app.dirty=false;showBone();
}

// ---- Clips --------------------------------------------------------------------------------------------------------
function selectClip(clip){app.clip=clip;app.time=0;app.playing=false;syncPlay();renderClips();poseAt(0);drawTimeline();save()}
function renderClips(){
 const select=$('clipSelect');select.replaceChildren(...app.clips.map((c,i)=>new Option(c.name,String(i))));select.value=String(app.clips.indexOf(app.clip));
 $('clipName').value=app.clip?.name||'';$('clipDuration').value=String(app.clip?.duration??1);$('clipFps').value=String(app.clip?.fps??30);
 $('clipCount').textContent=app.clips.length+' clip(s)';
}
$('clipSelect').onchange=()=>selectClip(app.clips[Number($('clipSelect').value)]);
$('clipNew').onclick=()=>{const c=createClip(uniqueClipName(app.clips,'Nouvelle animation'));app.clips.push(c);selectClip(c)};
$('clipDuplicate').onclick=()=>{if(!app.clip)return;const c=structuredClone(app.clip);c.name=uniqueClipName(app.clips,app.clip.name+' copie');app.clips.push(c);selectClip(c)};
$('clipDelete').onclick=()=>{if(!app.clip||!confirm('Supprimer le clip « '+app.clip.name+' » ?'))return;app.clips.splice(app.clips.indexOf(app.clip),1);if(!app.clips.length)app.clips.push(createClip('Nouvelle animation'));selectClip(app.clips[0])};
$('clipName').onchange=()=>{if(!app.clip)return;app.clip.name=uniqueClipName(app.clips.filter(c=>c!==app.clip),$('clipName').value);renderClips();save()};
$('clipDuration').onchange=()=>{if(!app.clip)return;setDuration(app.clip,Number($('clipDuration').value));if(app.clip.camera){app.clip.camera=app.clip.camera.filter(k=>k.t<=app.clip.duration+1e-6);if(!app.clip.camera.length)delete app.clip.camera}app.time=Math.min(app.time,app.clip.duration);renderClips();poseAt(app.time);drawTimeline();save()};
$('clipFps').onchange=()=>{if(!app.clip)return;app.clip.fps=Math.max(1,Math.min(120,Math.round(Number($('clipFps').value)||30)));renderClips();drawTimeline();save()};

// ---- Bones --------------------------------------------------------------------------------------------------------
function renderBones(){
 const list=$('boneList'),filter=$('boneFilter').value.trim().toLowerCase();list.replaceChildren();
 const depth=b=>{let d=0,p=b.parent;while(p&&p.isBone){d++;p=p.parent}return d};
 for(const b of app.bones){if(filter&&!b.name.toLowerCase().includes(filter))continue;
  const row=document.createElement('button');row.type='button';row.className='bone';row.textContent=b.name;row.style.paddingLeft=(8+depth(b)*12)+'px';row.dataset.bone=b.name;
  row.setAttribute('aria-pressed',String(b===app.bone));if(app.clip?.tracks[b.name])row.classList.add('keyed');row.onclick=()=>selectBone(b);list.append(row)}
}
$('boneFilter').oninput=renderBones;
function selectBone(bone){app.bone=bone;if(bone)gizmo.attach(bone);else gizmo.detach();renderBones();showBone();drawTimeline()}
const DEG=180/Math.PI;
function showBone(){
 const b=app.bone;$('boneName').textContent=b?b.name:'Aucun os';
 const e=b?new THREE.Euler().setFromQuaternion(b.quaternion,'XYZ'):null;
 for(const [i,axis] of ['x','y','z'].entries()){const input=$('rot'+axis.toUpperCase());input.disabled=!b;if(document.activeElement!==input)input.value=e?(e[axis]*DEG).toFixed(1):''}
 $('modified').hidden=!app.dirty;
}
for(const axis of ['X','Y','Z'])$('rot'+axis).onchange=()=>{const b=app.bone;if(!b)return;const e=new THREE.Euler(...['X','Y','Z'].map(a=>Number($('rot'+a).value)/DEG),'XYZ');b.quaternion.setFromEuler(e);app.dirty=true;showBone();if($('autoKey').checked)addKey()};

// ---- Keys and timeline --------------------------------------------------------------------------------------------
function addKey(all=false){
 if(!app.clip)return;const bones=all?app.bones:app.bone?[app.bone]:[];
 for(const b of bones){setKey(app.clip,b.name,'rotation',app.time,b.quaternion.toArray());if(b===app.bones[0]||$('keyPosition').checked)setKey(app.clip,b.name,'position',app.time,b.position.toArray())}
 status(bones.length+' os enregistré(s) à '+app.time.toFixed(2)+' s');renderBones();poseAt(app.time);drawTimeline();save();
}
$('keyBone').onclick=()=>addKey(false);$('keyAll').onclick=()=>addKey(true);
$('keyDelete').onclick=()=>{if(!app.clip||!app.bone)return;const n=removeKey(app.clip,app.bone.name,snapped(app.time));status(n?'Clé supprimée':'Aucune clé à cet instant');renderBones();poseAt(app.time);drawTimeline();save()};
$('keyPrev').onclick=()=>jumpKey(-1);$('keyNext').onclick=()=>jumpKey(1);
function jumpKey(dir){const times=keyTimes(app.clip,app.bone?.name||null);const t=dir<0?[...times].reverse().find(x=>x<app.time-1e-4):times.find(x=>x>app.time+1e-4);if(t!==undefined)setTime(t)}
const snapped=t=>app.clip?Math.round(t*app.clip.fps)/app.clip.fps:t;
function setTime(t){app.time=Math.max(0,Math.min(app.clip?.duration||0,t));poseAt(app.time);drawTimeline()}
function syncPlay(){$('play').textContent=app.playing?'❚❚ Pause':'▶ Lire';$('play').setAttribute('aria-pressed',String(app.playing))}
$('play').onclick=()=>{if(!app.clip)return;app.playing=!app.playing;if(app.playing&&app.time>=app.clip.duration)app.time=0;syncPlay()};
$('loop').onchange=()=>{app.loop=$('loop').checked};
const timeline=$('timeline');let drag=null;
const timeAt=e=>{const r=timeline.getBoundingClientRect();return snapped((e.clientX-r.left-12)/(r.width-24)*(app.clip?.duration||1))};
timeline.onpointerdown=e=>{if(!app.clip)return;timeline.setPointerCapture(e.pointerId);const t=timeAt(e),key=keyTimes(app.clip,app.bone?.name||null).find(k=>Math.abs(k-t)<app.clip.duration/80);
 drag={key:e.altKey&&key!==undefined?key:null};app.playing=false;syncPlay();setTime(key!==undefined&&!e.altKey?key:t)};
timeline.onpointermove=e=>{if(!drag)return;const t=timeAt(e);if(drag.key!==null){moveKeys(app.clip,drag.key,t,app.bone?.name||null);drag.key=snapped(t);setTime(t)}else setTime(t)};
timeline.onpointerup=()=>{if(drag?.key!==null)save();drag=null};
function drawTimeline(){
 const c=timeline,g=c.getContext('2d'),w=c.width=c.clientWidth*devicePixelRatio,h=c.height=c.clientHeight*devicePixelRatio,k=devicePixelRatio,pad=12*k;
 g.fillStyle='#141922';g.fillRect(0,0,w,h);if(!app.clip)return;
 const x=t=>pad+t/app.clip.duration*(w-2*pad),frames=Math.round(app.clip.duration*app.clip.fps);
 g.strokeStyle='#2b3341';g.lineWidth=1;for(let f=0;f<=frames;f++){const xx=x(f/app.clip.fps);g.beginPath();g.moveTo(xx,h*(f%app.clip.fps===0?.15:.55));g.lineTo(xx,h);g.stroke()}
 g.fillStyle='#8a96a8';g.font=10*k+'px system-ui';for(let s=0;s<=app.clip.duration+1e-6;s+=Math.max(.5,Math.ceil(app.clip.duration/10*2)/2))g.fillText(s.toFixed(1)+' s',x(s)+3*k,11*k);
 const curves=$('curveView').checked&&drawCurves(g,w,h,x);
 if(!curves){for(const t of keyTimes(app.clip))drawKey(g,x(t),h*.68,4*k,'#566275');
 if(app.bone)for(const t of keyTimes(app.clip,app.bone.name))drawKey(g,x(t),h*.68,6*k,'#ffcf4a')}
 g.fillStyle='#4fd1ff';for(const c of app.clip.camera||[])g.fillRect(x(c.t)-4*k,h*.86,8*k,6*k);
 g.strokeStyle='#5be3a0';g.lineWidth=2*k;g.beginPath();g.moveTo(x(app.time),0);g.lineTo(x(app.time),h);g.stroke();
 showInterpolation();
 $('timeLabel').textContent=app.time.toFixed(2)+' / '+app.clip.duration.toFixed(2)+' s · image '+Math.round(app.time*app.clip.fps);
}
// ---- Curves (WA.02): how the motion leaves a key, and the rotation curves of the selected bone -----------------------
const handles=()=>['bx1','by1','bx2','by2'].map(id=>Number($(id).value));
function drawEase(){
 const c=$('easePreview'),g=c.getContext('2d'),w=c.width,h=c.height,i=$('interpolation').value,k={i,b:i==='bezier'?handles():null};
 g.fillStyle='#10141b';g.fillRect(0,0,w,h);g.strokeStyle='#2b3341';g.strokeRect(10,10,w-20,h-20);g.strokeStyle='#bbf45b';g.lineWidth=2;g.beginPath();
 for(let n=0;n<=60;n++){const u=n/60;let v;try{v=ease(k,u)}catch{v=u}const x=10+u*(w-20),y=h-10-v*(h-20);n?g.lineTo(x,y):g.moveTo(x,y)}g.stroke();
}
function showInterpolation(){
 const found=app.clip&&app.bone?interpolationAt(app.clip,app.bone.name,snapped(app.time)):null;
 $('interpolation').disabled=$('interpBone').disabled=$('interpAll').disabled=!found&&!app.clip;
 if(found&&document.activeElement!==$('interpolation')){$('interpolation').value=found.interpolation;if(found.handles)['bx1','by1','bx2','by2'].forEach((id,n)=>$(id).value=String(found.handles[n]))}
 $('bezierRow').hidden=$('interpolation').value!=='bezier';drawEase();
}
function applyInterpolation(all){
 if(!app.clip)return;const t=snapped(app.time),i=$('interpolation').value;let changed=0;
 try{for(const b of all?app.bones:app.bone?[app.bone]:[])changed+=setInterpolation(app.clip,b.name,t,i,i==='bezier'?handles():null);if(all)changed+=setCameraInterpolation(app.clip,t,i,i==='bezier'?handles():null)}catch(e){status(e.message);return}
 status(changed?changed+' clé(s) : courbe « '+$('interpolation').selectedOptions[0].text+' »':'Aucune clé à cet instant : pose d’abord une clé.');poseAt(app.time);drawTimeline();save();
}
$('interpolation').onchange=()=>{$('bezierRow').hidden=$('interpolation').value!=='bezier';drawEase()};
for(const id of ['bx1','by1','bx2','by2'])$(id).oninput=drawEase;
$('interpBone').onclick=()=>applyInterpolation(false);$('interpAll').onclick=()=>applyInterpolation(true);
$('curveView').onchange=drawTimeline;
// Euler angles of a quaternion (XYZ order), in degrees: what the curve view draws.
function eulerDeg(q){const e=new THREE.Euler().setFromQuaternion(new THREE.Quaternion(...q),'XYZ');return [e.x,e.y,e.z].map(v=>v*DEG)}
function drawCurves(g,w,h,x){
 const bone=app.bone?.name;if(!bone||!app.clip.tracks[bone]?.rotation)return false;
 const frames=Math.max(2,Math.round(app.clip.duration*app.clip.fps)),series=[[],[],[]];
 for(let f=0;f<=frames;f++){const t=f/frames*app.clip.duration,v=eulerDeg(sample(app.clip,bone,'rotation',t));v.forEach((a,n)=>series[n].push([t,a]))}
 // Unwrap ±180° jumps so a turn reads as one curve.
 for(const s of series)for(let n=1;n<s.length;n++){while(s[n][1]-s[n-1][1]>180)s[n][1]-=360;while(s[n][1]-s[n-1][1]<-180)s[n][1]+=360}
 const all=series.flat().map(p=>p[1]),lo=Math.min(...all)-5,hi=Math.max(...all)+5,y=v=>h-8-(v-lo)/(hi-lo)*(h-24);
 ['#ff6b6b','#5be3a0','#6aa7ff'].forEach((color,n)=>{g.strokeStyle=color;g.lineWidth=1.5*devicePixelRatio;g.beginPath();series[n].forEach(([t,v],i)=>i?g.lineTo(x(t),y(v)):g.moveTo(x(t),y(v)));g.stroke()});
 for(const t of keyTimes(app.clip,bone)){const v=eulerDeg(sample(app.clip,bone,'rotation',t));v.forEach((a,n)=>drawKey(g,x(t),y(series[n].reduce((best,p)=>Math.abs(p[0]-t)<Math.abs(best[0]-t)?p:best)[1]),4*devicePixelRatio,'#ffcf4a'))}
 return true;
}
function drawKey(g,x,y,r,color){g.fillStyle=color;g.beginPath();g.moveTo(x,y-r);g.lineTo(x+r,y);g.lineTo(x,y+r);g.lineTo(x-r,y);g.closePath();g.fill()}
new ResizeObserver(drawTimeline).observe(timeline);

// ---- Saving the work (autosave in the browser, project file) ------------------------------------------------------
function save(){try{localStorage.setItem(PROJECT_KEY,JSON.stringify(projectData({model:app.modelName,clips:app.clips})))}catch{}}
const download=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)};
$('projectSave').onclick=()=>download(new Blob([JSON.stringify(projectData({model:app.modelName,clips:app.clips}),null,1)],{type:'application/json'}),fileBase()+'.animated.json');
$('projectOpen').onchange=async()=>{const file=$('projectOpen').files[0];if(!file)return;try{const p=readProject(JSON.parse(await file.text()),{camera:readCamera});app.clips=p.clips.length?p.clips:[createClip('Nouvelle animation')];selectClip(app.clips[0]);renderBones();status('Projet ouvert : '+app.clips.length+' clip(s)'+(p.model&&p.model!==app.modelName?' (créé pour '+p.model+')':''))}catch(e){status(e.message)}finally{$('projectOpen').value=''}};
const fileBase=()=>(app.modelName||'animation').replace(/\.glb$/i,'').replace(/[^\p{L}\p{N}_-]+/gu,'-');

// ---- Export: GLB with every clip, and its WarLike Store entry ----------------------------------------------------
/** The GLB of the model at rest pose with all clips. Exposed for the tests. */
async function exportGlb(){
 if(!app.model)throw Error('Ouvre d’abord un modèle.');
 const time=app.time;mixer.stopAllAction();restPose();app.model.updateMatrixWorld(true);
 try{return await new GLTFExporter().parseAsync(app.model,{binary:true,animations:app.clips.map(threeClip),onlyVisible:false})}
 finally{poseAt(time)}
}
async function sha256(buffer){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))].map(b=>b.toString(16).padStart(2,'0')).join('')}
async function exportForStore(){
 const glb=await exportGlb(),fileName=fileBase()+'.glb';
 restPose();const box=new THREE.Box3().setFromObject(app.model),size=box.getSize(new THREE.Vector3());poseAt(app.time);
 let triangles=0;app.model.traverse(o=>{if(o.isMesh)triangles+=(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3});
 const entry=storeEntry({name:$('storeName').value||fileBase(),fileName,bytes:glb.byteLength,sha256:await sha256(glb),clips:app.clips.map(c=>c.name),
  normalizedSize:normalizedSize([size.x,size.y,size.z]),triangles:Math.round(triangles),author:$('storeAuthor').value,license:$('storeLicense').value,category:$('storeCategory').value});
 return {glb,fileName,entry};
}
app.exportGlb=exportGlb;app.exportForStore=exportForStore;
$('exportGlb').onclick=async()=>{try{const glb=await exportGlb();download(new Blob([glb],{type:'model/gltf-binary'}),fileBase()+'.glb');status('GLB exporté : '+app.clips.length+' clip(s)')}catch(e){status('Export impossible : '+e.message)}};
$('exportStore').onclick=async()=>{try{const {glb,fileName,entry}=await exportForStore();download(new Blob([glb],{type:'model/gltf-binary'}),fileName);download(new Blob([storeManifest([entry])],{type:'application/json'}),fileName.replace(/\.glb$/,'')+'.store.json');status('Pack Store : '+fileName+' + '+fileName.replace(/\.glb$/,'')+'.store.json')}catch(e){status('Export impossible : '+e.message)}};
$('storeCategory').replaceChildren(...STORE_CATEGORIES.map(c=>new Option(c,c)));$('storeCategory').value='Characters';

// ---- Sprites (WA.10): clips rendered from the current view (or the film camera) into a sprite sheet -----------------
let spriteBefore=null;
wireSprites('anim',()=>{if(!app.model||!app.clip)return null;const fps=Math.max(1,Math.min(60,Number($('animSpriteFps').value)||12)),clips=$('animSpriteAll').checked?app.clips:[app.clip];
 return {name:fileBase()+'-sprites',width:1280,height:720,
  prepare:({transparent})=>{app.playing=false;syncPlay();app.rendering=true;const helpers=[gizmo.getHelper(),grid,skeletonHelper].filter(Boolean);
   spriteBefore={clip:app.clip,time:app.time,background:scene.background,ratio:renderer.getPixelRatio(),visible:helpers.map(h=>[h,h.visible])};for(const h of helpers)h.visible=false;if(transparent){scene.background=null;renderer.setClearColor(0x000000,0)}},
  clips:clips.map(c=>({name:c.name,fps,loop:true,count:Math.max(1,Math.round(c.duration*fps)),
   draw:(canvas,i,scale)=>{const w=Math.round(1280*scale),h=Math.round(720*scale);if(renderer.domElement.width!==w||renderer.domElement.height!==h){renderer.setPixelRatio(1);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
    if(app.clip!==c){app.clip=c}app.time=Math.min(c.duration,i/fps);poseAt(app.time);filmView();renderer.render(scene,camera);canvas.width=w;canvas.height=h;const g=canvas.getContext('2d');g.clearRect(0,0,w,h);g.drawImage(renderer.domElement,0,0)}})),
  done:()=>{if(!spriteBefore)return;const b=spriteBefore;spriteBefore=null;for(const [h,v] of b.visible)h.visible=v;scene.background=b.background;renderer.setClearColor(0x000000,1);renderer.setPixelRatio(b.ratio);resize();app.rendering=false;app.clip=b.clip;setTime(b.time)}}},status);

// ---- Retarget (WA.09): clips of another humanoid, moved bone role by bone role onto the open model ------------------
let source=null;
function boneList(bones){return bones.map(b=>({name:b.name,parent:bones.indexOf(b.parent),rest:b.quaternion.toArray()}))}
function legLength(bones,map){const at=slot=>bones.find(b=>b.name===map[slot])?.getWorldPosition(new THREE.Vector3());
 const one=side=>{const a=at(side+'UpperLeg'),b=at(side+'LowerLeg'),c=at(side+'Foot');return a&&b?a.distanceTo(b)+(c?b.distanceTo(c):0):0};return (one('left')+one('right'))/2||1}
async function loadSource(bytes,name){
 const gltf=await new GLTFLoader().parseAsync(bytes,''),root=gltf.scene,bones=[];root.traverse(o=>{if(o.isBone)bones.push(o)});root.updateMatrixWorld(true);
 const map=mapHumanoid(bones.map(b=>b.name)),rest=boneList(bones),hips=bones.find(b=>b.name===map.hips);
 source={name,root,bones,map,rest,clips:gltf.animations,restWorld:restWorld({bones:rest,parentWorld:bones[0]?.parent?bones[0].parent.getWorldQuaternion(new THREE.Quaternion()).toArray():[0,0,0,1]}),
  hipsRest:hips?.getWorldPosition(new THREE.Vector3()),hipsRestWorld:hips?.getWorldQuaternion(new THREE.Quaternion()).toArray(),leg:legLength(bones,map),mixer:new THREE.AnimationMixer(root)};
 const target=mapHumanoid(app.bones.map(b=>b.name)),shared=Object.keys(source.map).filter(s=>target[s]),missing=[...new Set([...missingRoles(source.map),...missingRoles(target)])];
 $('retargetClips').replaceChildren(...source.clips.map((c,i)=>{const o=new Option(c.name+' ('+c.duration.toFixed(2)+' s)',String(i));o.selected=i===0;return o}));$('retargetClips').hidden=!source.clips.length;
 $('retargetGo').disabled=!source.clips.length||!app.model||!shared.includes('hips');
 $('retargetInfo').textContent='Source : '+name+' · '+source.clips.length+' clip(s) · '+shared.length+' rôle(s) d’os en commun'+(missing.length?' · manquants : '+missing.join(', '):'');
 status('Source du retarget : '+name);return source;
}
/** Bakes a source clip onto the open model, frame by frame, as a new clip. */
function retargetClip(index,{fps=30,hips=true}={}){
 if(!source||!app.model)throw Error('Ouvre un modèle et un personnage source.');
 const clipSrc=source.clips[index],map=mapHumanoid(app.bones.map(b=>b.name)),frames=Math.max(1,Math.round(clipSrc.duration*fps));
 const time=app.time;mixer.stopAllAction();restPose();app.model.updateMatrixWorld(true);
 const target={bones:boneList(app.bones),parentWorld:app.bones[0].parent?app.bones[0].parent.getWorldQuaternion(new THREE.Quaternion()).toArray():[0,0,0,1]},tgtRest=restWorld(target);
 const tHips=app.bones.find(b=>b.name===map.hips),tHipsRest=tHips?.getWorldPosition(new THREE.Vector3()),ratio=legLength(app.bones,map)/source.leg;
 const align=tHips&&source.hipsRestWorld?qmul(tgtRest[app.bones.indexOf(tHips)],qinv(source.hipsRestWorld)):[0,0,0,1];
 const clip=createClip(uniqueClipName(app.clips,clipSrc.name+' (retarget)'),{duration:clipSrc.duration,fps});
 const action=source.mixer.clipAction(clipSrc);source.mixer.stopAllAction();action.play();
 const slots=Object.entries(source.map),srcIndex=new Map(source.bones.map((b,i)=>[b.name,i]));
 for(let f=0;f<=frames;f++){
  const t=Math.min(clipSrc.duration,f/fps);action.time=t;source.mixer.update(0);source.root.updateMatrixWorld(true);
  const world={},rest={};for(const [slot,name] of slots){const b=source.bones[srcIndex.get(name)];world[slot]=b.getWorldQuaternion(new THREE.Quaternion()).toArray();rest[slot]=source.restWorld[srcIndex.get(name)]}
  const local=retargetPose(target,map,{world,restWorld:rest},tgtRest);
  for(const [slot,name] of Object.entries(map))if(source.map[slot]){const i=app.bones.findIndex(b=>b.name===name);setKey(clip,name,'rotation',t,local[i])}
  if(hips&&tHips&&source.map.hips&&source.hipsRest){
   const srcHips=source.bones[srcIndex.get(source.map.hips)].getWorldPosition(new THREE.Vector3()),offset=qrot(align,srcHips.sub(source.hipsRest).toArray().map(v=>v*ratio));
   const goal=tHipsRest.clone().add(new THREE.Vector3(...offset));setKey(clip,tHips.name,'position',t,tHips.parent.worldToLocal(goal).toArray())}
 }
 source.mixer.stopAllAction();poseAt(time);return clip;
}
$('retargetOpen').onchange=async()=>{const file=$('retargetOpen').files[0];if(!file)return;try{await loadSource(await file.arrayBuffer(),file.name)}catch(e){status('Source illisible : '+e.message)}finally{$('retargetOpen').value=''}};
$('retargetSample').onclick=async()=>{try{await loadSource(await (await fetch('./samples/alien.glb')).arrayBuffer(),'alien.glb')}catch(e){status('Exemple indisponible : '+e.message)}};
$('retargetGo').onclick=()=>{const picked=[...$('retargetClips').selectedOptions].map(o=>Number(o.value));if(!picked.length){status('Choisis au moins un clip.');return}
 try{let last=null;for(const i of picked){last=retargetClip(i,{fps:app.clip?.fps||30,hips:$('retargetHips').checked});app.clips.push(last)}selectClip(last);renderBones();status(picked.length+' clip(s) transféré(s) depuis '+source.name)}catch(e){status('Retarget impossible : '+e.message)}};
app.retargetClip=retargetClip;
// Library (WA.11): the open project as data, and back.
app.useClips=clips=>{app.clips=clips.length?clips:[createClip('Nouvelle animation')];selectClip(app.clips[0]);renderBones()};
app.projectData=()=>projectData({model:app.modelName,clips:app.clips});app.readProject=value=>readProject(value,{camera:readCamera});
app.thumb=()=>{const c=document.createElement('canvas'),src=renderer.domElement;c.width=320;c.height=Math.round(320*src.height/Math.max(1,src.width));c.getContext('2d').drawImage(src,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.75)};
import('./library-ui.js').then(m=>m.wireLibrary(app)).catch(e=>console.error(e));

// ---- Opening models -------------------------------------------------------------------------------------------------
$('modelOpen').onchange=async()=>{const file=$('modelOpen').files[0];if(!file)return;try{await loadModel(await file.arrayBuffer(),file.name)}catch(e){status('Modèle illisible : '+e.message)}finally{$('modelOpen').value=''}};
view.ondragover=e=>e.preventDefault();
view.ondrop=async e=>{e.preventDefault();const file=[...e.dataTransfer.files].find(f=>/\.glb$/i.test(f.name));if(file)try{await loadModel(await file.arrayBuffer(),file.name)}catch(err){status('Modèle illisible : '+err.message)}};
$('sample').onclick=async()=>{try{await loadModel(await (await fetch('./samples/alien.glb')).arrayBuffer(),'alien.glb')}catch(e){status('Exemple indisponible : '+e.message)}};
$('showSkeleton').onchange=()=>{if(skeletonHelper)skeletonHelper.visible=$('showSkeleton').checked};
addEventListener('keydown',e=>{if(e.target.closest('input,select,textarea')||!document.body.classList.contains('mode-3d'))return;if(e.key===' '){e.preventDefault();$('play').click()}else if(e.key==='k'||e.key==='K')addKey(e.shiftKey);else if(e.key===','||e.key==='ArrowLeft')setTime(app.time-1/(app.clip?.fps||30));else if(e.key==='.'||e.key==='ArrowRight')setTime(app.time+1/(app.clip?.fps||30))});
app.loadModel=loadModel;app.setTime=setTime;app.selectBone=name=>selectBone(app.bones.find(b=>b.name===name)||null);app.addKey=addKey;app.selectClip=i=>selectClip(app.clips[i]);app.applyInterpolation=applyInterpolation;
// The clips are saved in this browser after each change. Opening a model keeps the previous work aside:
// « Reprendre le travail enregistré » puts those clips back on the open model.
function savedWork(){try{return readProject(JSON.parse(localStorage.getItem(PROJECT_KEY)||'null'),{camera:readCamera})}catch{return null}}
let pending=savedWork();
function syncResume(){const w=pending;$('resume').hidden=!w?.clips.length||!app.model;if(w)$('resume').textContent='Reprendre le travail enregistré ('+w.clips.length+' clip(s)'+(w.model?' · '+w.model:'')+')'}
$('resume').onclick=()=>{const w=pending;if(!w||!app.model)return;app.clips=w.clips.length?w.clips:[createClip('Nouvelle animation')];pending=null;selectClip(app.clips[0]);renderBones();status('Travail repris : '+app.clips.length+' clip(s)');syncResume()};
app.resumeAvailable=()=>!$('resume').hidden;
// ---- Workspaces: 3D animation and 2D drawing (loaded on first use) -------------------------------------------------
async function setMode(mode){
 for(const [m,button] of [['3d','mode3d'],['2d','mode2d'],['cut','modeCut']]){document.body.classList.toggle('mode-'+m,mode===m);$(button).setAttribute('aria-pressed',String(mode===m))}
 if(mode==='2d'){const {openDraw2d}=await import('./draw2d.js');openDraw2d()}
 else if(mode==='cut'){const {openCutout}=await import('./cutout2d.js');openCutout()}else resize();
}
$('mode3d').onclick=()=>setMode('3d');$('mode2d').onclick=()=>setMode('2d');$('modeCut').onclick=()=>setMode('cut');app.setMode=setMode;
document.body.dataset.ready='true';status('Ouvre un modèle GLB riggé, ou charge l’exemple.');
