// WarLike ANIMATED — the « Rendu » panel shared by the three workspaces (WA.07). Each workspace gives a source:
// {name, width, height, fps, count, prepare?(), draw(canvas, index, scale), audio?(context, destination, delay), done?()}.
import {pngZip,gifBlob,webm} from './render-export.js';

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
