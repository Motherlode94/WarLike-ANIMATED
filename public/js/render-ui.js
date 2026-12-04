// WarLike ANIMATED — the « Rendu » panel shared by the three workspaces (WA.07). Each workspace gives a source:
// {name, width, height, fps, count, prepare?(), draw(canvas, index, scale), audio?(context, destination, delay), done?()}.
import {pngZip,gifBlob,webm,zip} from './render-export.js';
import {gridFor,holdRuns,spriteAnimation,checkSpriteAnimation,SPRITES_SCHEMA} from './sprite-sheet.js';

const $=id=>document.getElementById(id);
const download=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};
/** Wires the buttons `<prefix>RenderWebm|Gif|Png`, the `<prefix>RenderScale` select and `<prefix>RenderProgress`. */
export function wireRender(prefix,source,status){
 const bar=$(prefix+'RenderProgress'),buttons=['Webm','Gif','Png'].map(k=>$(prefix+'Render'+k));let busy=false;
 async function run(kind){
  if(busy)return;const s=source();if(!s){status('Rien à rendre pour le moment.');return}
  busy=true;for(const b of buttons)b.disabled=true;bar.hidden=false;bar.value=0;
  let scale=Number($(prefix+'RenderScale').value)||1;if(kind==='gif')scale=Math.min(scale,640/s.width);
  const width=Math.max(2,Math.round(s.width*scale/2)*2),height=Math.max(2,Math.round(s.height*scale/2)*2);
  // Each workspace draws on its own canvas (any size); the picture is then scaled into the output frame.
  const own=document.createElement('canvas');
  const job={count:s.count,width,height,fps:s.fps,draw:async(canvas,i)=>{await s.draw(own,i,width/s.width);const g=canvas.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,width,height);g.drawImage(own,0,0,width,height)},progress:(i,n)=>{bar.value=i/n;status('Rendu '+kind.toUpperCase()+' : image '+i+' / '+n)}};
  const started=performance.now();
  try{await s.prepare?.();
   const blob=kind==='webm'?await webm({...job,audio:s.audio}):kind==='gif'?await gifBlob(job):await pngZip({...job,prefix:s.name});
   const file=s.name+(kind==='webm'?'.webm':kind==='gif'?'.gif':'-images.zip');download(blob,file);
   globalThis.warlikeRender={kind,file,bytes:blob.size,width,height,count:s.count,blob};
   status('Rendu terminé : '+file+' ('+width+' × '+height+', '+s.count+' images, '+(blob.size/1024/1024).toFixed(2)+' Mo, '+((performance.now()-started)/1000).toFixed(1)+' s)')}
  catch(e){status('Rendu impossible : '+(e?.message||e))}
  finally{await s.done?.();busy=false;for(const b of buttons)b.disabled=false;bar.hidden=true}
 }
 buttons[0].onclick=()=>run('webm');buttons[1].onclick=()=>run('gif');buttons[2].onclick=()=>run('png');
}

// ---- Sprite sheets (WA.10) ------------------------------------------------------------------------------------------
/** Wires `<prefix>SpriteSheet` (with `<prefix>SpriteHeight`, `<prefix>SpriteClear`). The source gives
 *  {name, width, height, clips:[{name, fps, loop, count, holds?, draw(canvas, i, scale, {transparent})}]}. */
export function wireSprites(prefix,source,status){
 const button=$(prefix+'SpriteSheet');
 button.onclick=async()=>{
  const s=await source();if(!s){status('Rien à mettre en sprites pour le moment.');return}button.disabled=true;
  try{
   const transparent=$(prefix+'SpriteClear').checked,cellH=Number($(prefix+'SpriteHeight').value)||128,cellW=Math.max(1,Math.round(cellH*s.width/s.height)),scale=cellH/s.height;
   const own=document.createElement('canvas'),cell=document.createElement('canvas');cell.width=cellW;cell.height=cellH;const g=cell.getContext('2d',{willReadFrequently:true});
   const cells=[],clips=[];let done=0;const total=s.clips.reduce((n,c)=>n+c.count,0);
   await s.prepare?.({transparent});
   for(const c of s.clips){
    const images=[];
    for(let i=0;i<c.count;i++){await c.draw(own,i,scale,{transparent});g.clearRect(0,0,cellW,cellH);g.drawImage(own,0,0,cellW,cellH);images.push(g.getImageData(0,0,cellW,cellH));
     status('Sprites : image '+(++done)+' / '+total);if(done%16===0)await new Promise(r=>setTimeout(r))}
    const same=(a,b)=>{const x=new Uint32Array(images[a].data.buffer),y=new Uint32Array(images[b].data.buffer);for(let k=0;k<x.length;k++)if(x[k]!==y[k])return false;return true};
    const runs=c.holds?c.holds.map((hold,frame)=>({frame,hold})):holdRuns(images.length,same);
    for(const r of runs)cells.push(images[r.frame]);clips.push({name:c.name,fps:c.fps,loop:c.loop,holds:runs.map(r=>r.hold)});
   }
   const grid=gridFor(cells.length),component=spriteAnimation(clips,grid),errors=checkSpriteAnimation(component);if(errors.length)throw Error(errors.join(', '));
   const sheet=document.createElement('canvas');sheet.width=grid.columns*cellW;sheet.height=grid.rows*cellH;const sg=sheet.getContext('2d');
   cells.forEach((img,i)=>sg.putImageData(img,(i%grid.columns)*cellW,Math.floor(i/grid.columns)*cellH));
   const png=new Uint8Array(await (await new Promise(r=>sheet.toBlob(r,'image/png'))).arrayBuffer());
   const json={schema:SPRITES_SCHEMA,image:s.name+'.png',cell:{width:cellW,height:cellH},transparent,spriteAnimation2d:component};
   const blob=new Blob([zip([{name:s.name+'.png',bytes:png},{name:s.name+'.sprites.json',bytes:new TextEncoder().encode(JSON.stringify(json,null,1))}])],{type:'application/zip'});
   download(blob,s.name+'-sprites.zip');globalThis.warlikeSprites={json,png:png.length,sheet:[sheet.width,sheet.height],blob,pngBlob:new Blob([png],{type:'image/png'})};
   status('Feuille de sprites : '+cells.length+' case(s) '+cellW+' × '+cellH+', '+component.clips.length+' animation(s) ('+component.clips.map(c=>c.name).join(', ')+')');
  }catch(e){status('Sprites impossibles : '+(e?.message||e))}
  finally{await s.done?.();button.disabled=false}
 };
}
