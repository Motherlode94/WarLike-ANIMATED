// WarLike ANIMATED — 2D frame-by-frame workspace (WA.03): draw with pressure, erase, layers, onion skin,
// drawings held for one or more frames, playback, undo / redo, autosave and project file.
import {createDrawing,frameCount,drawingAt,startOf,insertDrawing,deleteDrawing,setHold,moveDrawing,makeStroke,addStroke,addLayer,removeLayer,moveLayer,createHistory,commit,undo,redo,readDrawing} from './draw-model.js';
import {renderFrame,drawStroke} from './draw-render.js';
import {wireRender,wireSprites} from './render-ui.js';

const $=id=>document.getElementById(id);
const KEY='warlike.animated.draw.autosave.v1';
const d2=globalThis.warlikeDraw={doc:null,index:0,layer:null,tool:'brush',color:'#1b1b1f',size:6,opacity:1,onion:{on:true,before:1,after:1,opacity:.35},playing:false,frame:0,zoom:1,history:null};
const stage=$('drawStage'),canvas=$('drawCanvas'),wet=$('drawWet');
const status=text=>{$('drawStatus').textContent=text};

function load(doc){d2.doc=doc;d2.index=0;d2.frame=0;d2.layer=doc.layers.at(-1).id;d2.history=createHistory(doc);fit();refresh()}
function saved(){try{return readDrawing(JSON.parse(localStorage.getItem(KEY)||'null'))}catch{return null}}
function change(label){if(commit(d2.history,d2.doc)){try{localStorage.setItem(KEY,d2.history.current)}catch{}}if(label)status(label);refresh()}

// ---- View ---------------------------------------------------------------------------------------------------------
function fit(){const r=stage.getBoundingClientRect(),z=Math.min((r.width-24)/d2.doc.width,(r.height-24)/d2.doc.height);d2.zoom=Math.max(.05,Math.min(4,z||1));layout()}
function layout(){const w=d2.doc.width*d2.zoom,h=d2.doc.height*d2.zoom;for(const c of [canvas,wet]){c.style.width=w+'px';c.style.height=h+'px'}wet.width=Math.round(w*devicePixelRatio);wet.height=Math.round(h*devicePixelRatio)}
function draw(){
 const onion=d2.onion.on&&!d2.playing?d2.onion:null;
 renderFrame(canvas,d2.doc,{index:d2.index,onion,scale:Math.min(2,d2.zoom*devicePixelRatio)});
}
function refresh(){draw();renderLayers();renderStrip();
 $('drawFrameLabel').textContent='Dessin '+(d2.index+1)+' / '+d2.doc.frames.length+' · image '+(startOf(d2.doc,d2.index)+1)+' / '+frameCount(d2.doc)+' · '+(frameCount(d2.doc)/d2.doc.fps).toFixed(2)+' s';
 $('drawHold').value=String(d2.doc.frames[d2.index].hold);$('drawFps').value=String(d2.doc.fps);$('drawUndo').disabled=!d2.history.past.length;$('drawRedo').disabled=!d2.history.future.length}
new ResizeObserver(()=>{if(d2.doc&&document.body.classList.contains('mode-2d')){fit();draw()}}).observe(stage);

// ---- Drawing with the pointer -------------------------------------------------------------------------------------
let stroke=null;
const docPoint=e=>{const r=wet.getBoundingClientRect();return [(e.clientX-r.left)/r.width*d2.doc.width,(e.clientY-r.top)/r.height*d2.doc.height,e.pointerType==='pen'?e.pressure:(e.pressure&&e.pressure!==.5?e.pressure:.6)]};
wet.addEventListener('pointerdown',e=>{
 if(e.button!==0||d2.playing)return;const layer=d2.doc.layers.find(l=>l.id===d2.layer);
 if(!layer?.visible||layer.locked){status('Calque masqué ou verrouillé : choisis un autre calque.');return}
 wet.setPointerCapture(e.pointerId);stroke={points:[docPoint(e)],pointer:e.pointerId};paintWet();
});
wet.addEventListener('pointermove',e=>{if(!stroke||e.pointerId!==stroke.pointer)return;for(const c of e.getCoalescedEvents?.()||[e])stroke.points.push(docPoint(c));paintWet()});
const finish=e=>{if(!stroke||e.pointerId!==stroke.pointer)return;const points=stroke.points;stroke=null;wet.getContext('2d').clearRect(0,0,wet.width,wet.height);
 try{addStroke(d2.doc,d2.index,d2.layer,makeStroke(points,{color:d2.color,size:d2.size,erase:d2.tool==='eraser',opacity:d2.opacity}));change(d2.tool==='eraser'?'Gommé':'Trait ajouté')}catch(err){status(err.message)}};
wet.addEventListener('pointerup',finish);wet.addEventListener('pointercancel',finish);
// The stroke being drawn is shown on its own layer (instant), then joins the drawing.
function paintWet(){const g=wet.getContext('2d'),s=wet.width/d2.doc.width;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,wet.width,wet.height);g.setTransform(s,0,0,s,0,0);
 drawStroke(g,{points:stroke.points,color:d2.tool==='eraser'?'#ff3d6e':d2.color,size:d2.size,erase:false,opacity:d2.tool==='eraser'?.35:d2.opacity})}

// ---- Tools --------------------------------------------------------------------------------------------------------
for(const b of document.querySelectorAll('[data-draw-tool]'))b.onclick=()=>{d2.tool=b.dataset.drawTool;for(const x of document.querySelectorAll('[data-draw-tool]'))x.setAttribute('aria-pressed',String(x===b))};
$('drawColor').oninput=()=>{d2.color=$('drawColor').value};$('drawSize').oninput=()=>{d2.size=Number($('drawSize').value);$('drawSizeLabel').textContent=d2.size+' px'};
$('drawOpacity').oninput=()=>{d2.opacity=Number($('drawOpacity').value)};
for(const c of ['#1b1b1f','#ffffff','#e2483d','#f2a33a','#f7d84a','#5bbf5b','#3b82f6','#8b5cf6','#f06ba8','#8a5a3b'])
 {const b=document.createElement('button');b.type='button';b.className='swatch';b.style.background=c;b.title=c;b.setAttribute('aria-label','Couleur '+c);b.onclick=()=>{d2.color=c;$('drawColor').value=c};$('drawSwatches').append(b)}
$('onionOn').onchange=()=>{d2.onion.on=$('onionOn').checked;draw()};
$('onionBefore').onchange=()=>{d2.onion.before=Math.max(0,Math.min(5,Number($('onionBefore').value)||0));draw()};
$('onionAfter').onchange=()=>{d2.onion.after=Math.max(0,Math.min(5,Number($('onionAfter').value)||0));draw()};
$('onionOpacity').oninput=()=>{d2.onion.opacity=Number($('onionOpacity').value);draw()};
$('drawUndo').onclick=()=>{const doc=undo(d2.history);if(doc){d2.doc=doc;d2.index=Math.min(d2.index,doc.frames.length-1);if(!doc.layers.some(l=>l.id===d2.layer))d2.layer=doc.layers.at(-1).id;refresh();status('Annulé')}};
$('drawRedo').onclick=()=>{const doc=redo(d2.history);if(doc){d2.doc=doc;d2.index=Math.min(d2.index,doc.frames.length-1);refresh();status('Rétabli')}};

// ---- Drawings (frames) --------------------------------------------------------------------------------------------
function go(index){d2.index=Math.max(0,Math.min(d2.doc.frames.length-1,index));d2.frame=startOf(d2.doc,d2.index);refresh()}
$('drawAdd').onclick=()=>{d2.index=insertDrawing(d2.doc,d2.index);change('Dessin vide ajouté')};
$('drawCopy').onclick=()=>{d2.index=insertDrawing(d2.doc,d2.index,{copy:true});change('Dessin dupliqué')};
$('drawDelete').onclick=()=>{d2.index=deleteDrawing(d2.doc,d2.index);change('Dessin supprimé')};
$('drawPrev').onclick=()=>go(d2.index-1);$('drawNext').onclick=()=>go(d2.index+1);
$('drawLeft').onclick=()=>{d2.index=moveDrawing(d2.doc,d2.index,d2.index-1);change()};$('drawRight').onclick=()=>{d2.index=moveDrawing(d2.doc,d2.index,d2.index+1);change()};
$('drawHold').onchange=()=>{setHold(d2.doc,d2.index,$('drawHold').value);change('Exposition : '+d2.doc.frames[d2.index].hold+' image(s)')};
$('drawFps').onchange=()=>{d2.doc.fps=Math.max(1,Math.min(60,Math.round(Number($('drawFps').value)||24)));change()};
function renderStrip(){
 const strip=$('drawStrip');strip.replaceChildren();
 d2.doc.frames.forEach((f,i)=>{const b=document.createElement('button');b.type='button';b.className='thumb';b.setAttribute('aria-pressed',String(i===d2.index));b.setAttribute('aria-label','Dessin '+(i+1)+', '+f.hold+' image(s)');b.style.width=Math.max(48,f.hold*24)+'px';
  const c=document.createElement('canvas');renderFrame(c,d2.doc,{index:i,scale:44/d2.doc.height});const n=document.createElement('span');n.textContent=(i+1)+(f.hold>1?' ×'+f.hold:'');b.append(c,n);b.onclick=()=>{d2.playing=false;syncPlay();go(i)};strip.append(b)});
 strip.children[d2.index]?.scrollIntoView({block:'nearest',inline:'nearest'});
}

// ---- Layers ---------------------------------------------------------------------------------------------------------
function renderLayers(){
 const list=$('drawLayers');list.replaceChildren();
 for(const l of [...d2.doc.layers].reverse()){
  const row=document.createElement('div');row.className='layer';row.setAttribute('aria-current',String(l.id===d2.layer));
  const pick=document.createElement('button');pick.type='button';pick.className='layer-name';pick.textContent=l.name;pick.onclick=()=>{d2.layer=l.id;renderLayers()};
  pick.ondblclick=()=>{const name=prompt('Nom du calque',l.name);if(name?.trim()){l.name=name.trim().slice(0,48);change()}};
  const eye=document.createElement('button');eye.type='button';eye.textContent=l.visible?'👁':'–';eye.title='Afficher / masquer';eye.setAttribute('aria-label','Afficher '+l.name);eye.setAttribute('aria-pressed',String(l.visible));eye.onclick=()=>{l.visible=!l.visible;change()};
  const lock=document.createElement('button');lock.type='button';lock.textContent=l.locked?'🔒':'🔓';lock.title='Verrouiller';lock.setAttribute('aria-label','Verrouiller '+l.name);lock.onclick=()=>{l.locked=!l.locked;change()};
  const opacity=document.createElement('input');opacity.type='range';opacity.min='0';opacity.max='1';opacity.step='.05';opacity.value=String(l.opacity);opacity.setAttribute('aria-label','Opacité de '+l.name);opacity.onchange=()=>{l.opacity=Number(opacity.value);change()};
  row.append(eye,lock,pick,opacity);list.append(row);
 }
}
$('layerAdd').onclick=()=>{const l=addLayer(d2.doc);d2.layer=l.id;change('Calque ajouté')};
$('layerDelete').onclick=()=>{if(removeLayer(d2.doc,d2.layer)){d2.layer=d2.doc.layers.at(-1).id;change('Calque supprimé')}else status('Il faut au moins un calque.')};
$('layerUp').onclick=()=>{if(moveLayer(d2.doc,d2.layer,1))change()};$('layerDown').onclick=()=>{if(moveLayer(d2.doc,d2.layer,-1))change()};

// ---- Playback -------------------------------------------------------------------------------------------------------
let last=0;
function syncPlay(){$('drawPlay').textContent=d2.playing?'❚❚ Pause':'▶ Lire';$('drawPlay').setAttribute('aria-pressed',String(d2.playing))}
$('drawPlay').onclick=()=>{d2.playing=!d2.playing;last=performance.now();syncPlay();if(d2.playing)requestAnimationFrame(tick);else refresh()};
function tick(now){
 if(!d2.playing)return;const total=frameCount(d2.doc),step=1000/d2.doc.fps;
 if(now-last>=step){const n=Math.floor((now-last)/step);last+=n*step;d2.frame=(d2.frame+n)%total;const at=drawingAt(d2.doc,d2.frame);if(at.index!==d2.index){d2.index=at.index;draw();$('drawFrameLabel').textContent='Lecture · image '+(d2.frame+1)+' / '+total}}
 requestAnimationFrame(tick);
}

// ---- Files ----------------------------------------------------------------------------------------------------------
const download=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)};
$('drawNew').onclick=()=>{if(d2.history.past.length&&!confirm('Commencer une nouvelle animation 2D ? Le travail en cours reste dans « Ouvrir » s’il a été enregistré.'))return;
 const [w,h]=$('drawFormat').value.split('x').map(Number);load(createDrawing({width:w,height:h,fps:Number($('drawFps').value)||24}));change('Nouvelle animation '+w+' × '+h)};
$('drawSave').onclick=()=>download(new Blob([JSON.stringify(d2.doc)],{type:'application/json'}),'animation-2d.animated2d.json');
$('drawOpen').onchange=async()=>{const file=$('drawOpen').files[0];if(!file)return;try{load(readDrawing(JSON.parse(await file.text())));status('Animation ouverte : '+d2.doc.frames.length+' dessin(s)')}catch(e){status(e.message)}finally{$('drawOpen').value=''}};
$('drawPng').onclick=()=>{const c=document.createElement('canvas');renderFrame(c,d2.doc,{index:d2.index});c.toBlob(b=>download(b,'image-'+String(startOf(d2.doc,d2.index)+1).padStart(4,'0')+'.png'),'image/png')};

addEventListener('keydown',e=>{
 if(!document.body.classList.contains('mode-2d')||e.target.closest('input,select,textarea'))return;
 const k=e.key.toLowerCase();
 if((e.ctrlKey||e.metaKey)&&k==='z'){e.preventDefault();e.shiftKey?$('drawRedo').click():$('drawUndo').click()}
 else if((e.ctrlKey||e.metaKey)&&k==='y'){e.preventDefault();$('drawRedo').click()}
 else if(k===' '){e.preventDefault();$('drawPlay').click()}
 else if(k===','||k==='arrowleft')go(d2.index-1);else if(k==='.'||k==='arrowright')go(d2.index+1);
 else if(k==='b')document.querySelector('[data-draw-tool="brush"]').click();else if(k==='e')document.querySelector('[data-draw-tool="eraser"]').click();
 else if(k==='o'){$('onionOn').click()}
});
/** Opens the 2D workspace (the first time: the saved work, or a new 1280 × 720 animation). */
export function openDraw2d(){if(!d2.doc)load(saved()||createDrawing());else{fit();refresh()}}
// ---- Render (WA.07): every frame, each drawing held for its exposure ---------------------------------------------------
wireRender('draw',()=>d2.doc&&{name:'dessin-anime',width:d2.doc.width,height:d2.doc.height,fps:d2.doc.fps,count:frameCount(d2.doc),
 draw:(canvas,i,scale)=>renderFrame(canvas,d2.doc,{index:drawingAt(d2.doc,i).index,scale})},status);
// Sprites (WA.10): one cell per drawing, held for its exposure.
wireSprites('draw',()=>d2.doc&&{name:'dessin-anime',width:d2.doc.width,height:d2.doc.height,clips:[{name:'animation',fps:d2.doc.fps,loop:true,count:d2.doc.frames.length,holds:d2.doc.frames.map(f=>f.hold),
 draw:(canvas,i,scale,{transparent})=>renderFrame(canvas,d2.doc,{index:i,scale,background:!transparent})}]},status);
// Library (WA.11).
d2.load=doc=>{load(readDrawing(doc));change()};d2.thumb=()=>{const c=document.createElement('canvas');renderFrame(c,d2.doc,{index:d2.index,scale:320/d2.doc.width});return c.toDataURL('image/jpeg',.75)};
d2.open=openDraw2d;d2.go=go;d2.refresh=refresh;
