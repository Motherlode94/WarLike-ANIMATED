// WarLike ANIMATED — 2D cut-out workspace (WA.04): a puppet made of parts that turn around their pivots, keys on
// frames, playback, and a mouth that speaks (lipsync from text, from a sound, or by hand).
// WA.05: a camera (pan, zoom, roll) seen through or outlined on the sheet, multiplane parallax, shots (cuts).
import {createCutout,addPart,partById,removePart,setParent,isDescendant,editProp,keyPart,removeKeys,keyFrames,setInterpolation,interpolationAt,setFrames,movePivot,
 poseOf,worldMatrices,invert,apply,hitTest,mouthAt,setMouth,lipsyncText,audioLevels,lipsyncLevels,addSamplePuppet,addSampleSet,readCutout,MOUTHS,
 ensureCamera,cameraOf,shotAt,FX,setFx,addShot,removeShot,viewMatrix,addSound,soundById,removeSound,moveSound,soundEnd,lipsyncSound,soundMarks} from './cutout-model.js';
import {renderCutout,drawMouth,preloadImages} from './cutout-render.js';
import {wireRender,wireSprites} from './render-ui.js';
import {createHistory,commit,undo,redo} from './draw-model.js';
import {putAudio,getAudio,decodeAudio,mono,toDataUrl,fromDataUrl,createPlayer} from './audio-store.js';

const $=id=>document.getElementById(id);
const KEY='warlike.animated.cutout.autosave.v1';
const cut=globalThis.warlikeCutout={doc:null,frame:0,selected:null,tool:'rotate',autoKey:true,playing:false,view:true,sound:null,zoom:1,history:null};
const stage=$('cutStage'),canvas=$('cutCanvas');
const status=text=>{$('cutStatus').textContent=text};
const active=()=>document.body.classList.contains('mode-cut');

function load(doc){ensureCamera(doc);cut.doc=doc;cut.frame=0;cut.selected=doc.parts.find(p=>p.kind!=='mouth'&&p.kind!=='camera'&&p.parallax===1)?.id||null;cut.history=createHistory(doc);fit();refresh()}
function saved(){try{return readCutout(JSON.parse(localStorage.getItem(KEY)||'null'))}catch{return null}}
function change(label){if(commit(cut.history,cut.doc)){try{localStorage.setItem(KEY,cut.history.current)}catch{status('Enregistrement automatique impossible (stockage du navigateur plein).');return refresh()}}if(label)status(label);refresh()}

// ---- View ---------------------------------------------------------------------------------------------------------
function fit(){const r=stage.getBoundingClientRect();cut.zoom=Math.max(.05,Math.min(4,Math.min((r.width-24)/cut.doc.width,(r.height-24)/cut.doc.height)||1));
 canvas.style.width=cut.doc.width*cut.zoom+'px';canvas.style.height=cut.doc.height*cut.zoom+'px'}
function draw(){renderCutout(canvas,cut.doc,{frame:cut.frame,scale:Math.min(2,cut.zoom*devicePixelRatio),selected:cut.playing?null:cut.selected,onload:draw,view:cut.view,outline:!cut.playing})}
function refresh(){draw();renderParts();renderInspector();renderMouths();renderSounds();drawTimeline();
 $('cutFrameLabel').textContent='Image '+(cut.frame+1)+' / '+cut.doc.frames+' · '+(cut.frame/cut.doc.fps).toFixed(2)+' s';
 $('cutFps').value=String(cut.doc.fps);if(document.activeElement!==$('shotName'))$('shotName').value=shotAt(cut.doc,cut.frame).name;$('shotDelete').disabled=shotAt(cut.doc,cut.frame).f===0;$('cutFrames').value=String(cut.doc.frames);$('cutUndo').disabled=!cut.history.past.length;$('cutRedo').disabled=!cut.history.future.length}
new ResizeObserver(()=>{if(cut.doc&&active()){fit();draw();drawTimeline()}}).observe(stage);
function go(frame){cut.frame=Math.max(0,Math.min(cut.doc.frames-1,Math.round(frame)));refresh()}

// ---- Parts list ------------------------------------------------------------------------------------------------------
const depth=p=>{let n=0,q=p;while(q?.parent&&n<50){q=partById(cut.doc,q.parent);n++}return n};
function ordered(){const out=[],walk=parent=>{for(const p of cut.doc.parts.filter(p=>p.parent===parent).sort((a,b)=>(b.kind==='camera')-(a.kind==='camera'))){out.push(p);walk(p.id)}};walk(null);return out}
function renderParts(){
 const list=$('cutParts');list.replaceChildren();
 for(const p of ordered()){const b=document.createElement('button');b.type='button';b.setAttribute('role','option');b.setAttribute('aria-selected',String(p.id===cut.selected));
  b.style.paddingLeft=6+depth(p)*14+'px';b.textContent=({rect:'▭ ',ellipse:'◯ ',image:'🖼 ',mouth:'👄 ',camera:'🎥 ',fx:'✨ '}[p.kind])+p.name+(keyFrames(cut.doc,p.id).length?' ◆':'');
  b.onclick=()=>select(p.id);list.append(b)}
}
function select(id){cut.selected=id;refresh()}
function add(options,label){
 const parent=options.kind==='mouth'&&partById(cut.doc,cut.selected)?.kind!=='camera'?cut.selected:null;
 const at=parent?{x:0,y:0}:{x:cut.doc.width/2,y:cut.doc.height/2};
 const part=addPart(cut.doc,{...at,parent,z:Math.max(0,...cut.doc.parts.map(p=>p.z))+1,...options});cut.selected=part.id;change(label)}
$('cutAddRect').onclick=()=>add({kind:'rect',w:120,h:160,color:'#3b82f6'},'Rectangle ajouté');
$('cutAddEllipse').onclick=()=>add({kind:'ellipse',w:140,h:140,color:'#f6c89f'},'Ellipse ajoutée');
$('cutAddMouth').onclick=()=>add({kind:'mouth',name:'Bouche',w:60,h:40,color:'#7a1f2b'},'Bouche ajoutée (attachée à la pièce choisie)');
const readImage=file=>new Promise((resolve,reject)=>{if(file.size>4e6){reject(Error('Image trop lourde (4 Mo au plus).'));return}
 const r=new FileReader();r.onload=()=>{const img=new Image();img.onload=()=>resolve({src:r.result,w:img.naturalWidth||100,h:img.naturalHeight||100});img.onerror=()=>reject(Error('Image illisible.'));img.src=r.result};r.onerror=()=>reject(Error('Image illisible.'));r.readAsDataURL(file)});
$('cutAddImage').onchange=async()=>{const file=$('cutAddImage').files[0];if(!file)return;
 try{const {src,w,h}=await readImage(file),k=Math.min(1,cut.doc.height*.6/h);add({kind:'image',image:src,name:file.name.replace(/\.[^.]+$/,'').slice(0,48),w:w*k,h:h*k},'Image ajoutée : '+file.name)}catch(e){status(e.message)}finally{$('cutAddImage').value=''}};
$('cutAddDecor').onchange=async()=>{const file=$('cutAddDecor').files[0];if(!file)return;
 try{const {src,w,h}=await readImage(file),k=Math.max(cut.doc.width/w,cut.doc.height/h)*1.2,z=Math.min(0,...cut.doc.parts.filter(p=>p.kind!=='camera').map(p=>p.z))-1;
  const part=addPart(cut.doc,{kind:'image',image:src,name:'Décor '+file.name.replace(/\.[^.]+$/,'').slice(0,40),w:w*k,h:h*k,x:cut.doc.width/2,y:cut.doc.height/2,z,parallax:.5});cut.selected=part.id;change('Décor ajouté derrière, en multiplan 0,5')}
 catch(e){status(e.message)}finally{$('cutAddDecor').value=''}};
$('cutSampleSet').onclick=()=>{cut.selected=addSampleSet(cut.doc).id;change('Décor exemple : ciel fixe, collines lointaines, sol, buisson au premier plan')};
$('cutDelete').onclick=()=>{if(!cut.selected)return;if(partById(cut.doc,cut.selected).kind==='camera'){status('La caméra reste : retire plutôt ses clés.');return}const name=partById(cut.doc,cut.selected).name;removePart(cut.doc,cut.selected,cut.frame);cut.selected=cut.doc.parts[0]?.id||null;change('Pièce supprimée : '+name)};
$('cutDuplicate').onclick=()=>{const p=partById(cut.doc,cut.selected);if(!p||p.kind==='camera')return;const copy=addPart(cut.doc,{...structuredClone(p),name:p.name+' (copie)',x:p.x+20,y:p.y+20});
 if(p.images)copy.images=structuredClone(p.images);if(cut.doc.tracks[p.id])cut.doc.tracks[copy.id]=structuredClone(cut.doc.tracks[p.id]);cut.selected=copy.id;change('Pièce dupliquée')};

// ---- Inspector ------------------------------------------------------------------------------------------------------
const FIELDS={cutX:'x',cutY:'y',cutRot:'rot',cutSx:'sx',cutSy:'sy',cutOp:'op'};
const round=v=>String(Math.round(v*100)/100);
function renderInspector(){
 const p=partById(cut.doc,cut.selected);$('cutNone').hidden=!!p;$('cutFields').hidden=!p;if(!p)return;
 const pose=poseOf(cut.doc,p.id,cut.frame),keyed=keyFrames(cut.doc,p.id).includes(cut.frame),camera=p.kind==='camera';
 $('cutFields').classList.toggle('camera',camera);$('cutFields').classList.toggle('fx',p.kind==='fx');$('cutFields').classList.toggle('image',p.kind==='image');
 $('cutBlend').value=p.blend||'normal';$('cutBlur').value=String(p.blur||0);
 if(p.fx){$('fxType').value=p.fx.type;for(const [id,f] of [['fxRate','rate'],['fxSize','size'],['fxSpeed','speed'],['fxSeed','seed']])if(document.activeElement!==$(id))$(id).value=String(p.fx[f]);
  $('fxColor').value=p.fx.color;$('fxColor2').value=p.fx.color2;$('fxStart').value=String(p.fx.start+1);$('fxEnd').value=String(p.fx.end?p.fx.end+1:0)}
 if(p.kind==='image'){$('keyOn').checked=!!p.key;if(p.key){$('keyColor').value=p.key.color;$('keyTolerance').value=String(p.key.tolerance)}}$('cutSxLabel').textContent=camera?'Zoom':'Échelle X';
 $('cutParallaxRow').hidden=camera||!!p.parent;if(document.activeElement!==$('cutParallax'))$('cutParallax').value=round(p.parallax??1);
 for(const [id,prop] of Object.entries(FIELDS)){if(document.activeElement!==$(id))$(id).value=round(pose[prop]);$(id).classList.toggle('keyed',!!cut.doc.tracks[p.id]?.[prop]?.length)}
 if(document.activeElement!==$('cutName'))$('cutName').value=p.name;
 $('cutW').value=round(p.w);$('cutH').value=round(p.h);$('cutPx').value=round(p.pivot[0]);$('cutPy').value=round(p.pivot[1]);$('cutColor').value=p.color;$('cutZ').value=String(p.z);
 const parent=$('cutParent');parent.replaceChildren(new Option('(rien, la scène)',''));
 for(const q of cut.doc.parts)if(q.id!==p.id&&q.kind!=='camera'&&!isDescendant(cut.doc,q.id,p.id))parent.append(new Option(q.name,q.id));parent.value=p.parent||'';
 $('cutUnkey').disabled=!keyed;$('cutInterp').disabled=!keyed;$('cutInterp').value=interpolationAt(cut.doc,p.id,cut.frame)||'linear';
}
for(const [id,prop] of Object.entries(FIELDS))$(id).onchange=()=>{if(!cut.selected)return;const v=Number($(id).value);if(!Number.isFinite(v))return refresh();
 if(prop==='sx'&&partById(cut.doc,cut.selected).kind==='camera'&&v<=0)return refresh();editProp(cut.doc,cut.selected,prop,cut.frame,v,{autoKey:cut.autoKey});change()};
// ---- Effects (WA.08) ---------------------------------------------------------------------------------------------------
for(const sel of [$('cutFxType'),$('fxType')])sel.replaceChildren(...Object.entries(FX).map(([k,v])=>new Option(v.name,k)));
$('cutAddFx').onclick=()=>{const type=$('cutFxType').value,base=FX[type];const area=base.area,light=base.lightning;
 const part=addPart(cut.doc,{kind:'fx',name:base.name,w:area?cut.doc.width*1.3:light?160:120,h:area?cut.doc.height*1.2:light?cut.doc.height*.8:120,x:cut.doc.width/2,y:area||light?cut.doc.height/2:cut.doc.height*.7,
  z:Math.max(0,...cut.doc.parts.filter(p=>p.kind!=='camera').map(p=>p.z))+1,blend:base.blend||'normal',fx:{type,start:cut.frame}});cut.selected=part.id;change('Effet ajouté : '+base.name+' (à partir de l’image '+(cut.frame+1)+')')};
const fxField=(id,field,read=v=>v)=>$(id).onchange=()=>{const p=partById(cut.doc,cut.selected);if(!p?.fx)return;try{setFx(p,field,read($(id).value));change()}catch(e){status(e.message);refresh()}};
fxField('fxType','type');fxField('fxRate','rate',Number);fxField('fxSize','size',Number);fxField('fxSpeed','speed',Number);fxField('fxSeed','seed',Number);
fxField('fxColor','color');fxField('fxColor2','color2');fxField('fxStart','start',v=>Math.max(0,Number(v)-1));fxField('fxEnd','end',v=>Math.max(0,Number(v)-1));
$('cutBlend').onchange=()=>{const p=partById(cut.doc,cut.selected);if(p){p.blend=$('cutBlend').value;change('Mélange : '+$('cutBlend').selectedOptions[0].text)}};
$('cutBlur').onchange=()=>{const p=partById(cut.doc,cut.selected),v=Number($('cutBlur').value);if(p&&Number.isFinite(v)){p.blur=Math.max(0,Math.min(50,v));change('Flou : '+p.blur+' px')}else refresh()};
const keyEdit=()=>{const p=partById(cut.doc,cut.selected);if(p?.kind!=='image')return;if($('keyOn').checked)p.key={color:$('keyColor').value,tolerance:Number($('keyTolerance').value)};else delete p.key;change($('keyOn').checked?'Incrustation : couleur retirée':'Incrustation retirée')};
$('keyOn').onchange=keyEdit;$('keyColor').onchange=keyEdit;$('keyTolerance').onchange=keyEdit;
$('cutParallax').onchange=()=>{const p=partById(cut.doc,cut.selected),v=Number($('cutParallax').value);if(p&&Number.isFinite(v)){p.parallax=Math.max(0,Math.min(5,v));change('Multiplan : '+p.parallax)}else refresh()};
$('cutName').onchange=()=>{const p=partById(cut.doc,cut.selected),name=$('cutName').value.trim();if(p&&name){p.name=name.slice(0,48);change()}};
$('cutParent').onchange=()=>{try{setParent(cut.doc,cut.selected,$('cutParent').value||null,cut.frame);change('Pièce attachée')}catch(e){status(e.message);refresh()}};
const shape=(id,set)=>$(id).onchange=()=>{const p=partById(cut.doc,cut.selected),v=Number($(id).value);if(p&&Number.isFinite(v)){set(p,v);change()}else refresh()};
shape('cutW',(p,v)=>{p.w=Math.max(1,v)});shape('cutH',(p,v)=>{p.h=Math.max(1,v)});shape('cutZ',(p,v)=>{p.z=Math.round(v)});
shape('cutPx',(p,v)=>movePivot(cut.doc,p.id,cut.frame,v,p.pivot[1]));shape('cutPy',(p,v)=>movePivot(cut.doc,p.id,cut.frame,p.pivot[0],v));
$('cutColor').onchange=()=>{const p=partById(cut.doc,cut.selected);if(p){p.color=$('cutColor').value;change()}};
$('cutAutoKey').onchange=()=>{cut.autoKey=$('cutAutoKey').checked};
$('cutKey').onclick=()=>{if(!cut.selected)return;keyPart(cut.doc,cut.selected,cut.frame);change('Clé posée sur l’image '+(cut.frame+1))};
$('cutUnkey').onclick=()=>{if(cut.selected&&removeKeys(cut.doc,cut.selected,cut.frame))change('Clé retirée')};
$('cutInterp').onchange=()=>{if(setInterpolation(cut.doc,cut.selected,cut.frame,$('cutInterp').value))change('Mouvement : '+$('cutInterp').selectedOptions[0].text)};
// ---- Scene: pick, move, turn, pivot ---------------------------------------------------------------------------------
for(const b of document.querySelectorAll('[data-cut-tool]'))b.onclick=()=>{cut.tool=b.dataset.cutTool;for(const x of document.querySelectorAll('[data-cut-tool]'))x.setAttribute('aria-pressed',String(x===b))};
const sheetPoint=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)/r.width*cut.doc.width,(e.clientY-r.top)/r.height*cut.doc.height]};
let drag=null;
canvas.addEventListener('pointerdown',e=>{
 if(e.button!==0||cut.playing)return;const point=sheetPoint(e),view={view:cut.view};
 const hit=hitTest(cut.doc,cut.frame,point,view),camera=partById(cut.doc,cut.selected)?.kind==='camera';
 // With the camera picked, a drag moves the camera (a plain click still picks the part under the pointer).
 // Otherwise: click a part to pick it; with « Tourner », dragging off the part still turns the picked one.
 if(!camera){
  if(hit&&hit.id!==cut.selected){cut.selected=hit.id;refresh()}
  else if(!hit&&!(cut.tool==='rotate'&&cut.selected)){cut.selected=null;refresh();return}
 }
 const p=partById(cut.doc,cut.selected),world=worldMatrices(cut.doc,cut.frame,view),m=camera?[1,0,0,1,p.x,p.y]:world.get(p.id),pose=poseOf(cut.doc,p.id,cut.frame);
 drag={pointer:e.pointerId,start:point,pose,pivot:[...p.pivot],parentInv:invert(p.parent?world.get(p.parent):cut.view&&!camera?viewMatrix(cut.doc,cut.frame,p.parallax??1):[1,0,0,1,0,0]),centre:camera&&!cut.view?[pose.x,pose.y]:camera?[cut.doc.width/2,cut.doc.height/2]:[m[4],m[5]],inv:invert(m),moved:false,camera,hit};
 canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
 if(!drag||e.pointerId!==drag.pointer)return;const p=partById(cut.doc,cut.selected),point=sheetPoint(e);
 if(!drag.moved&&Math.hypot(point[0]-drag.start[0],point[1]-drag.start[1])<2)return;drag.moved=true;
 if(drag.camera&&cut.tool!=='rotate'){let dx=point[0]-drag.start[0],dy=point[1]-drag.start[1];
  // Through the camera the picture follows the hand: the camera goes the other way, divided by the zoom.
  if(cut.view){const r=drag.pose.rot*Math.PI/180,z=drag.pose.sx||1;[dx,dy]=[-(dx*Math.cos(r)-dy*Math.sin(r))/z,-(dx*Math.sin(r)+dy*Math.cos(r))/z]}
  setLive(p,'x',drag.pose.x+dx);setLive(p,'y',drag.pose.y+dy)}
 else if(cut.tool==='move'){const [ax,ay]=apply(drag.parentInv,drag.start),[bx,by]=apply(drag.parentInv,point);
  setLive(p,'x',drag.pose.x+bx-ax);setLive(p,'y',drag.pose.y+by-ay)}
 else if(cut.tool==='rotate'){const a=Math.atan2(drag.start[1]-drag.centre[1],drag.start[0]-drag.centre[0]),b=Math.atan2(point[1]-drag.centre[1],point[0]-drag.centre[0]);
  let d=(b-a)*180/Math.PI;d=((d+540)%360)-180;if(e.shiftKey)d=Math.round(d/15)*15;setLive(p,'rot',drag.pose.rot+(drag.camera&&cut.view?-d:d))}
 else if(cut.tool==='pivot'){const [lx,ly]=apply(drag.inv,point);movePivotLive(p,drag.pivot[0]+lx/p.w,drag.pivot[1]+ly/p.h)}
 draw();renderInspector();
});
// During the drag the value changes without a history entry; the drop records one step.
function setLive(p,prop,v){editProp(cut.doc,p.id,prop,cut.frame,v,{autoKey:cut.autoKey})}
function movePivotLive(p,u,v){const [u0,v0]=p.pivot;if(Math.abs(u-u0)+Math.abs(v-v0)>1e-6)movePivot(cut.doc,p.id,cut.frame,u,v)}
const drop=e=>{if(!drag||e.pointerId!==drag.pointer)return;const {moved,camera,hit}=drag;drag=null;
 if(moved)change(camera?'Caméra '+(cut.tool==='rotate'?'tournée':'déplacée'):{move:'Pièce déplacée',rotate:'Pièce tournée',pivot:'Pivot placé'}[cut.tool]);
 else if(camera&&hit){cut.selected=hit.id;refresh()}};
canvas.addEventListener('pointerup',drop);canvas.addEventListener('pointercancel',drop);

// ---- Mouth (lipsync) ------------------------------------------------------------------------------------------------
const MOUTH_NAMES={rest:'Repos',MBP:'M B P',A:'A',E:'E I',O:'O',U:'OU U',FV:'F V',L:'L T D'};
for(const m of MOUTHS){const b=document.createElement('button');b.type='button';b.dataset.mouth=m;b.title=MOUTH_NAMES[m];b.setAttribute('aria-label','Bouche '+MOUTH_NAMES[m]);
 const c=document.createElement('canvas');c.width=80;c.height=52;const g=c.getContext('2d');g.translate(40,26);drawMouth(g,m,56,38,'#7a1f2b');
 const t=document.createElement('span');t.textContent=MOUTH_NAMES[m];b.append(c,t);b.onclick=()=>{setMouth(cut.doc,cut.frame,m);change('Bouche « '+MOUTH_NAMES[m]+' » sur l’image '+(cut.frame+1))};$('cutMouths').append(b)}
function renderMouths(){const now=mouthAt(cut.doc,cut.frame);for(const b of $('cutMouths').children)b.setAttribute('aria-pressed',String(b.dataset.mouth===now))}
$('lipTextGo').onclick=()=>{const text=$('lipText').value.trim();if(!text){status('Écris le texte que dit le personnage.');return}
 if(!cut.doc.mouth.part)status('Ajoute d’abord une bouche au personnage (ou le pantin exemple).');
 const end=lipsyncText(cut.doc,text,{start:cut.frame,rate:Number($('lipRate').value)||12});change('Lipsync du texte : images '+(cut.frame+1)+' à '+(end+1)+(end>=cut.doc.frames-1?' (allonge la durée pour tout dire)':''))};
// A voice file becomes a sound track placed at the current frame, and the mouth follows it.
$('lipAudio').onchange=async()=>{const file=$('lipAudio').files[0];if(!file)return;
 try{const sound=await importSound(file);lipsyncSound(cut.doc,sound.id);change('Lipsync du son « '+file.name+' » : '+(sound.levels.length/cut.doc.fps).toFixed(2)+' s, en piste son')}
 catch(e){status('Son illisible : '+(e?.message||e))}finally{$('lipAudio').value=''}};
$('lipClear').onclick=()=>{cut.doc.mouth.keys=[];change('Bouche effacée')};
$('mouthImage').onchange=async()=>{const file=$('mouthImage').files[0],p=partById(cut.doc,cut.doc.mouth.part);if(!file)return;
 try{if(!p)throw Error('Ajoute d’abord une bouche.');const {src}=await readImage(file),m=mouthAt(cut.doc,cut.frame);p.images[m]=src;change('Image de la bouche « '+MOUTH_NAMES[m]+' »')}catch(e){status(e.message)}finally{$('mouthImage').value=''}};

// ---- Sound tracks (WA.06) -----------------------------------------------------------------------------------------------
const player=createPlayer();
/** Reads an audio file, keeps its bytes in this browser and places it on the timeline at the current frame. */
async function importSound(file){
 if(file.size>40e6)throw Error('Son trop lourd (40 Mo au plus).');
 const bytes=await file.arrayBuffer(),buffer=await decodeAudio(bytes),levels=audioLevels(mono(buffer),buffer.sampleRate,cut.doc.fps),peak=Math.max(...levels,1e-9);
 const sound=addSound(cut.doc,{name:file.name,levels:levels.map(v=>v/peak),start:cut.frame});await putAudio(sound.id,bytes,file.type||'audio/wav');player.forget(sound.id);
 if(soundEnd(cut.doc)>cut.doc.frames)setFrames(cut.doc,soundEnd(cut.doc));cut.sound=sound.id;return sound;
}
$('soundAdd').onchange=async()=>{const file=$('soundAdd').files[0];if(!file)return;
 try{const s=await importSound(file);change('Piste son « '+s.name+' » : '+(s.levels.length/cut.doc.fps).toFixed(2)+' s à partir de l’image '+(s.start+1))}
 catch(e){status('Son illisible : '+(e?.message||e))}finally{$('soundAdd').value=''}};
function renderSounds(){
 const sel=$('soundSelect');if(!soundById(cut.doc,cut.sound))cut.sound=cut.doc.sounds[0]?.id||null;
 sel.replaceChildren(...(cut.doc.sounds.length?cut.doc.sounds.map(s=>new Option('🔊 '+s.name,s.id)):[new Option('(aucune piste son)','')]));sel.value=cut.sound||'';
 const s=soundById(cut.doc,cut.sound);for(const id of ['soundVolume','soundMute','soundLipsync','soundDelete'])$(id).disabled=!s;
 if(s){$('soundVolume').value=String(s.volume);$('soundMute').checked=s.muted}
}
$('soundSelect').onchange=()=>{cut.sound=$('soundSelect').value||null;refresh()};
$('soundVolume').onchange=()=>{const s=soundById(cut.doc,cut.sound);if(s){s.volume=Number($('soundVolume').value);change('Volume : '+Math.round(s.volume*100)+' %')}};
$('soundMute').onchange=()=>{const s=soundById(cut.doc,cut.sound);if(s){s.muted=$('soundMute').checked;change(s.muted?'Piste muette':'Piste audible')}};
$('soundLipsync').onclick=()=>{const s=soundById(cut.doc,cut.sound);if(!s)return;if(!cut.doc.mouth.part)status('Ajoute d’abord une bouche au personnage.');lipsyncSound(cut.doc,s.id);change('Lipsync depuis « '+s.name+' »')};
$('soundDelete').onclick=()=>{const s=soundById(cut.doc,cut.sound);if(s&&removeSound(cut.doc,s.id)){cut.sound=null;change('Piste retirée : '+s.name)}};

// ---- Timeline -------------------------------------------------------------------------------------------------------
const tl=$('cutTimeline');
function drawTimeline(){
 const r=tl.getBoundingClientRect();if(!r.width)return;const w=Math.round(r.width*devicePixelRatio),h=Math.round(r.height*devicePixelRatio);if(tl.width!==w)tl.width=w;if(tl.height!==h)tl.height=h;
 const g=tl.getContext('2d'),n=cut.doc.frames,x=f=>8*devicePixelRatio+(w-16*devicePixelRatio)*(n>1?f/(n-1):0),row=h/4;
 g.clearRect(0,0,w,h);g.fillStyle='#10141b';g.fillRect(0,0,w,h);g.fillStyle='#9aa6b8';g.font=(10*devicePixelRatio)+'px system-ui';
 const every=Math.max(1,Math.ceil(n/(w/(40*devicePixelRatio))));for(let f=0;f<n;f+=every){g.fillRect(x(f),0,1,row*.4);g.fillText(String(f+1),x(f)+2,row*.8)}
 cut.doc.shots.forEach((s,i)=>{const end=(cut.doc.shots[i+1]?.f??n)-1,a=x(s.f)-4*devicePixelRatio,b=x(end)+4*devicePixelRatio;
  g.fillStyle=i%2?'#1d2a3d':'#2a2238';g.fillRect(a,row*.85,b-a,row*.35);g.fillStyle='#d9e2f0';g.fillText('🎥 '+s.name,a+4,row*1.12)});
 g.fillStyle='#bbf45b';for(const f of cut.selected?keyFrames(cut.doc,cut.selected):[]){const cx=x(f),cy=row*1.5,s=5*devicePixelRatio;g.beginPath();g.moveTo(cx,cy-s);g.lineTo(cx+s,cy);g.lineTo(cx,cy+s);g.lineTo(cx-s,cy);g.fill()}
 g.fillStyle='#f06ba8';for(const k of cut.doc.mouth.keys){g.fillRect(x(k.f)-1,row*2.2,2*devicePixelRatio,row*.6);g.fillText(k.shape,x(k.f)+3,row*2.75)}
 // Sound tracks: waveform (loudness per frame), the picked one brighter; ▼ where it gets suddenly louder.
 for(const s of cut.doc.sounds){const mine=s.id===cut.sound,mid=row*3.5;g.fillStyle=s.muted?'#3a4250':mine?'#4fd1ff':'#2f6f86';
  s.levels.forEach((v,i)=>{const f=s.start+i;if(f<n){const hh=Math.max(1,v*row*.45);g.fillRect(x(f),mid-hh,Math.max(1,(w-16*devicePixelRatio)/Math.max(1,n-1)),hh*2)}});
  if(mine){g.fillStyle='#d9e2f0';g.fillText('🔊 '+s.name,x(s.start)+3,row*3.12);g.fillStyle='#ffcf4a';for(const f of soundMarks(s.levels)){const cx=x(s.start+f);g.beginPath();g.moveTo(cx-4,row*3.02);g.lineTo(cx+4,row*3.02);g.lineTo(cx,row*3.2);g.fill()}}}
 g.fillStyle='#ff3d6e';g.fillRect(x(cut.frame)-1,0,2*devicePixelRatio,h);
}
$('cutCamView').onchange=()=>{cut.view=$('cutCamView').checked;draw()};
$('shotAdd').onclick=()=>{if(cut.frame===0){status('Le plan 1 commence à la première image : avance d’abord dans le temps.');return}const s=addShot(cut.doc,cut.frame);change('Nouveau plan « '+s.name+' » à l’image '+(cut.frame+1)+' (la caméra coupe net)')};
$('shotDelete').onclick=()=>{const s=shotAt(cut.doc,cut.frame);if(removeShot(cut.doc,s.f))change('Plan supprimé : '+s.name)};
$('shotName').onchange=()=>{const s=cut.doc.shots[shotAt(cut.doc,cut.frame).index],name=$('shotName').value.trim();if(name){s.name=name.slice(0,48);change()}else refresh()};
const frameAt=e=>{const r=tl.getBoundingClientRect();return Math.round((e.clientX-r.left-8)/(r.width-16)*(cut.doc.frames-1))};
// The bottom band holds the sounds: dragging there moves the picked sound (the one under the pointer, if any).
let slide=null;
tl.addEventListener('pointerdown',e=>{tl.setPointerCapture(e.pointerId);if(cut.playing){cut.playing=false;syncPlay();player.stop()}
 const r=tl.getBoundingClientRect(),f=frameAt(e);
 if(e.clientY-r.top>r.height*.75&&cut.doc.sounds.length){const under=cut.doc.sounds.find(s=>f>=s.start&&f<s.start+s.levels.length)||soundById(cut.doc,cut.sound);
  if(under){cut.sound=under.id;slide={sound:under.id,from:f,start:under.start,moved:false};renderSounds();drawTimeline();return}}
 go(f)});
tl.addEventListener('pointermove',e=>{if(!tl.hasPointerCapture(e.pointerId))return;
 if(slide){const f=frameAt(e);moveSound(cut.doc,slide.sound,slide.start+f-slide.from);slide.moved=true;drawTimeline();return}go(frameAt(e))});
tl.addEventListener('pointerup',()=>{if(slide?.moved){const s=soundById(cut.doc,slide.sound);change('Piste « '+s.name+' » à l’image '+(s.start+1))}slide=null});

// ---- Playback ---------------------------------------------------------------------------------------------------------
let last=0;
function syncPlay(){$('cutPlay').textContent=cut.playing?'❚❚ Pause':'▶ Lire';$('cutPlay').setAttribute('aria-pressed',String(cut.playing))}
$('cutPlay').onclick=()=>{cut.playing=!cut.playing;last=performance.now();syncPlay();if(cut.playing){player.play(cut.doc,cut.frame).catch(()=>{});requestAnimationFrame(tick)}else{player.stop();refresh()}};
function tick(now){if(!cut.playing||!active()){cut.playing=false;player.stop();syncPlay();return}const step=1000/cut.doc.fps;
 if(now-last>=step){const n=Math.floor((now-last)/step);last+=n*step;const next=(cut.frame+n)%cut.doc.frames;if(next<cut.frame)player.play(cut.doc,next).catch(()=>{});cut.frame=next;draw();drawTimeline();renderMouths();$('cutFrameLabel').textContent='Lecture · image '+(cut.frame+1)+' / '+cut.doc.frames}
 requestAnimationFrame(tick)}
$('cutPrev').onclick=()=>go(cut.frame-1);$('cutNext').onclick=()=>go(cut.frame+1);
$('cutFps').onchange=()=>{cut.doc.fps=Math.max(1,Math.min(60,Math.round(Number($('cutFps').value)||24)));change()};
$('cutFrames').onchange=()=>{setFrames(cut.doc,$('cutFrames').value);cut.frame=Math.min(cut.frame,cut.doc.frames-1);change('Durée : '+cut.doc.frames+' images')};

// ---- Files, history ----------------------------------------------------------------------------------------------------
const download=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)};
$('cutNew').onclick=()=>{if(cut.history.past.length&&!confirm('Commencer une nouvelle animation de pantin ? Le travail en cours reste dans « Ouvrir » s’il a été enregistré.'))return;
 const [w,h]=$('cutFormat').value.split('x').map(Number);load(createCutout({width:w,height:h,fps:cut.doc.fps}));change('Nouvelle animation '+w+' × '+h)};
$('cutSample').onclick=()=>{const torso=addSamplePuppet(cut.doc);cut.selected=torso.id;change('Pantin exemple ajouté : choisis un bras et tourne-le')};
// The saved file carries the sounds' bytes (data: URLs), so it opens anywhere with its voice and music.
$('cutSave').onclick=async()=>{const file=structuredClone(cut.doc);for(const s of file.sounds){const a=await getAudio(s.id).catch(()=>null);if(a)s.audio=toDataUrl(a.bytes,a.type)}
 download(new Blob([JSON.stringify(file)],{type:'application/json'}),'pantin.animated-cutout.json')};
$('cutOpen').onchange=async()=>{const file=$('cutOpen').files[0];if(!file)return;try{const raw=JSON.parse(await file.text());for(const s of Array.isArray(raw?.sounds)?raw.sounds:[]){const a=typeof s?.id==='string'&&fromDataUrl(s.audio);if(a){await putAudio(s.id.slice(0,64),a.bytes,a.type);player.forget(s.id.slice(0,64))}}
 load(readCutout(raw));status('Pantin ouvert : '+cut.doc.parts.length+' pièce(s)')}catch(e){status(e.message)}finally{$('cutOpen').value=''}};
$('cutPng').onclick=()=>{const c=document.createElement('canvas');renderCutout(c,cut.doc,{frame:cut.frame,view:true});c.toBlob(b=>download(b,'pantin-'+String(cut.frame+1).padStart(4,'0')+'.png'),'image/png')};
function restore(doc,label){if(!doc)return;cut.doc=doc;if(!partById(doc,cut.selected))cut.selected=doc.parts[0]?.id||null;cut.frame=Math.min(cut.frame,doc.frames-1);refresh();status(label)}
$('cutUndo').onclick=()=>restore(undo(cut.history),'Annulé');$('cutRedo').onclick=()=>restore(redo(cut.history),'Rétabli');

addEventListener('keydown',e=>{
 if(!active()||e.target.closest('input,select,textarea'))return;const k=e.key.toLowerCase();
 if((e.ctrlKey||e.metaKey)&&k==='z'){e.preventDefault();e.shiftKey?$('cutRedo').click():$('cutUndo').click()}
 else if((e.ctrlKey||e.metaKey)&&k==='y'){e.preventDefault();$('cutRedo').click()}
 else if(e.ctrlKey||e.metaKey||e.altKey)return;
 else if(k===' '){e.preventDefault();$('cutPlay').click()}
 else if(k===','||k==='arrowleft')go(cut.frame-1);else if(k==='.'||k==='arrowright')go(cut.frame+1);
 else if(k==='k')$('cutKey').click();
 else if(k==='c'){const cam=cameraOf(cut.doc);if(cam)select(cam.id)}
 else if(k==='v'||k==='r'||k==='p')document.querySelector('[data-cut-tool="'+{v:'move',r:'rotate',p:'pivot'}[k]+'"]').click();
 else if(k==='delete')$('cutDelete').click();
});
/** Opens the cut-out workspace (the first time: the saved work, or the example puppet on a new sheet). */
export function openCutout(){if(!cut.doc){const doc=saved();if(doc)load(doc);else{const fresh=createCutout();addSampleSet(fresh);addSamplePuppet(fresh);load(fresh)}}else{fit();refresh()}}
// ---- Render (WA.07): through the camera, with the sound tracks --------------------------------------------------------
wireRender('cut',()=>cut.doc&&{name:'pantin',width:cut.doc.width,height:cut.doc.height,fps:cut.doc.fps,count:cut.doc.frames,
 prepare:()=>{if(cut.playing)$('cutPlay').click();return preloadImages(cut.doc)},
 draw:(canvas,i,scale)=>renderCutout(canvas,cut.doc,{frame:i,scale,view:true}),
 audio:async(context,destination,delay)=>{for(const s of cut.doc.sounds){if(s.muted||!s.volume)continue;const saved=await getAudio(s.id).catch(()=>null);if(!saved)continue;
  const buffer=await decodeAudio(saved.bytes,context).catch(()=>null);if(!buffer)continue;const src=context.createBufferSource(),gain=context.createGain();
  src.buffer=buffer;gain.gain.value=s.volume;src.connect(gain).connect(destination);src.start(context.currentTime+delay+s.start/cut.doc.fps)}}},status);
// Sprites (WA.10): one animation per shot, through the camera.
wireSprites('cut',()=>cut.doc&&{name:'pantin',width:cut.doc.width,height:cut.doc.height,prepare:()=>preloadImages(cut.doc),
 clips:cut.doc.shots.map((s,i)=>{const end=(cut.doc.shots[i+1]?.f??cut.doc.frames)-1;return {name:s.name,fps:cut.doc.fps,loop:true,count:end-s.f+1,
  draw:(canvas,k,scale,{transparent})=>renderCutout(canvas,cut.doc,{frame:s.f+k,scale,view:true,background:!transparent})}})},status);
// Library (WA.11).
cut.load=doc=>{load(readCutout(doc));change()};cut.change=change;cut.thumb=()=>{const c=document.createElement('canvas');renderCutout(c,cut.doc,{frame:cut.frame,scale:320/cut.doc.width,view:true});return c.toDataURL('image/jpeg',.75)};
cut.player=player;cut.open=openCutout;cut.go=go;cut.refresh=refresh;cut.select=select;
