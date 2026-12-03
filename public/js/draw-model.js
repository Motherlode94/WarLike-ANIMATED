// 2D frame-by-frame animation as data (WA.03): a canvas size, layers, and drawings made of vector strokes.
// Each drawing is held for a number of frames (its exposure: 1 = « on ones », 2 = « on twos », as in anime).
// Pure module (no DOM): the editor draws it on a canvas; tests check it directly.

export const DRAW_SCHEMA='warlike.animated.draw.v1';
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
let serial=0;
export const newId=prefix=>prefix+'-'+Date.now().toString(36)+'-'+(serial++).toString(36);
const color=c=>/^#[0-9a-f]{6}$/i.test(String(c||''))?String(c).toLowerCase():'#111111';

/** A new 2D animation: one layer, one empty drawing. */
export function createDrawing({width=1280,height=720,fps=24,background='#ffffff'}={}){
 const layer={id:newId('layer'),name:'Calque 1',visible:true,opacity:1,locked:false};
 return {schema:DRAW_SCHEMA,width:clamp(Math.round(width),16,4096),height:clamp(Math.round(height),16,4096),fps:clamp(Math.round(fps),1,60),background:color(background),
  layers:[layer],frames:[{id:newId('frame'),hold:1,strokes:{[layer.id]:[]}}]};
}
/** Total length in frames (each drawing counts its exposure). */
export const frameCount=doc=>doc.frames.reduce((n,f)=>n+f.hold,0);
/** The drawing shown at a frame number (0-based), with its index. */
export function drawingAt(doc,frame){
 let n=Math.max(0,Math.floor(frame));for(let i=0;i<doc.frames.length;i++){if(n<doc.frames[i].hold)return {index:i,frame:doc.frames[i]};n-=doc.frames[i].hold}
 return {index:doc.frames.length-1,frame:doc.frames.at(-1)};
}
/** First frame number of a drawing. */
export const startOf=(doc,index)=>doc.frames.slice(0,index).reduce((n,f)=>n+f.hold,0);

// ---- Drawings -----------------------------------------------------------------------------------------------------
const emptyStrokes=doc=>Object.fromEntries(doc.layers.map(l=>[l.id,[]]));
/** Inserts a blank drawing after `index` (or a copy of it). Returns the new index. */
export function insertDrawing(doc,index,{copy=false}={}){
 const source=doc.frames[index];
 const frame={id:newId('frame'),hold:source?.hold||1,strokes:copy&&source?structuredClone(source.strokes):emptyStrokes(doc)};
 doc.frames.splice(index+1,0,frame);return index+1;
}
export function deleteDrawing(doc,index){if(doc.frames.length<=1){doc.frames[0].strokes=emptyStrokes(doc);return 0}doc.frames.splice(index,1);return Math.min(index,doc.frames.length-1)}
export function setHold(doc,index,hold){const f=doc.frames[index];if(f)f.hold=clamp(Math.round(Number(hold)||1),1,240);return f?.hold}
export function moveDrawing(doc,from,to){if(from===to||!doc.frames[from])return from;const [f]=doc.frames.splice(from,1);const i=clamp(to,0,doc.frames.length);doc.frames.splice(i,0,f);return i}

// ---- Strokes ------------------------------------------------------------------------------------------------------
/**
 * A stroke from pointer samples [x, y, pressure]; points closer than 0.75 px are merged.
 * `erase` strokes cut what is under them on their layer (destination-out).
 */
export function makeStroke(points,{color:c='#111111',size=4,erase=false,opacity=1}={}){
 const out=[];
 for(const p of points){if(!Array.isArray(p)||!finite(p[0])||!finite(p[1]))continue;const q=[Math.round(p[0]*100)/100,Math.round(p[1]*100)/100,clamp(finite(p[2])?p[2]:.5,0,1)];const last=out.at(-1);if(last&&Math.hypot(q[0]-last[0],q[1]-last[1])<.75)continue;out.push(q)}
 if(!out.length)throw Error('Trait vide.');
 return {color:color(c),size:clamp(Number(size)||4,.5,400),erase:!!erase,opacity:clamp(Number(opacity)||1,.05,1),points:out};
}
export function addStroke(doc,index,layerId,stroke){
 const layer=doc.layers.find(l=>l.id===layerId);if(!layer)throw Error('Calque introuvable.');if(layer.locked)throw Error('Calque verrouillé.');
 const frame=doc.frames[index];(frame.strokes[layerId]??=[]).push(stroke);return frame.strokes[layerId].length;
}

// ---- Layers -------------------------------------------------------------------------------------------------------
export function addLayer(doc,name){const layer={id:newId('layer'),name:String(name||'Calque '+(doc.layers.length+1)).slice(0,48),visible:true,opacity:1,locked:false};doc.layers.push(layer);for(const f of doc.frames)f.strokes[layer.id]=[];return layer}
export function removeLayer(doc,id){if(doc.layers.length<=1)return false;doc.layers=doc.layers.filter(l=>l.id!==id);for(const f of doc.frames)delete f.strokes[id];return true}
export function moveLayer(doc,id,delta){const i=doc.layers.findIndex(l=>l.id===id),j=clamp(i+delta,0,doc.layers.length-1);if(i<0||i===j)return false;const [l]=doc.layers.splice(i,1);doc.layers.splice(j,0,l);return true}

// ---- History (undo / redo), whole-document snapshots --------------------------------------------------------------
export function createHistory(doc,limit=80){return {past:[],future:[],limit,current:JSON.stringify(doc)}}
export function commit(history,doc){const now=JSON.stringify(doc);if(now===history.current)return false;history.past.push(history.current);if(history.past.length>history.limit)history.past.shift();history.future=[];history.current=now;return true}
export function undo(history){if(!history.past.length)return null;history.future.push(history.current);history.current=history.past.pop();return JSON.parse(history.current)}
export function redo(history){if(!history.future.length)return null;history.past.push(history.current);history.current=history.future.pop();return JSON.parse(history.current)}

// ---- File -----------------------------------------------------------------------------------------------------------
/** Reads a saved 2D animation, checking every value; unknown fields are dropped. */
export function readDrawing(value){
 if(!value||value.schema!==DRAW_SCHEMA||!Array.isArray(value.layers)||!Array.isArray(value.frames))throw Error('Animation 2D invalide.');
 const doc=createDrawing(value);doc.layers=[];doc.frames=[];
 for(const l of value.layers.slice(0,64))if(l&&typeof l.id==='string')doc.layers.push({id:l.id.slice(0,64),name:String(l.name||'Calque').slice(0,48),visible:l.visible!==false,opacity:clamp(Number(l.opacity??1),0,1),locked:l.locked===true});
 if(!doc.layers.length)throw Error('Animation 2D sans calque.');
 for(const f of value.frames.slice(0,5000)){
  const frame={id:typeof f?.id==='string'?f.id.slice(0,64):newId('frame'),hold:clamp(Math.round(Number(f?.hold)||1),1,240),strokes:{}};
  for(const l of doc.layers){frame.strokes[l.id]=[];for(const s of (f?.strokes?.[l.id]||[]).slice(0,20000))try{frame.strokes[l.id].push(makeStroke(s.points,s))}catch{}}
  doc.frames.push(frame);
 }
 if(!doc.frames.length)doc.frames.push({id:newId('frame'),hold:1,strokes:Object.fromEntries(doc.layers.map(l=>[l.id,[]]))});
 return doc;
}
