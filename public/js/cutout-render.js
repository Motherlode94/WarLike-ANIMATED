// WarLike ANIMATED — draws a 2D cut-out puppet at a frame (WA.04).
import {worldMatrices,drawOrder,mouthAt,cameraOf,viewMatrix,invert,apply,shotAt,poseOf,partById,particles,lightning,FX} from './cutout-model.js';

const images=new Map();
/** The loaded image of a data URL (null until it has loaded; `onload` redraws). */
export function imageOf(src,onload){
 if(!src)return null;let img=images.get(src);
 if(!img){img=new Image();img.onload=()=>onload?.();img.src=src;images.set(src,img)}
 return img.complete&&img.naturalWidth?img:null;
}
/** Waits until every image of the animation (parts, mouth shapes) has loaded. */
export function preloadImages(doc){
 const sources=doc.parts.flatMap(p=>[p.image,...Object.values(p.images||{})]).filter(Boolean);
 return Promise.all(sources.map(src=>{imageOf(src);const img=images.get(src);return img.decode?.().catch(()=>{})}));
}
// An image without its key colour (green / blue screen), cached per image and key.
const keyed=new Map();
function keyedImage(img,src,key){
 const id=src.length+':'+src.slice(-64)+key.color+key.tolerance;let c=keyed.get(id);if(c)return c;
 c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const g=c.getContext('2d');g.drawImage(img,0,0);
 const d=g.getImageData(0,0,c.width,c.height),k=[1,3,5].map(i=>parseInt(key.color.slice(i,i+2),16)),limit=key.tolerance*441.7,soft=44;
 for(let i=0;i<d.data.length;i+=4){const dist=Math.hypot(d.data[i]-k[0],d.data[i+1]-k[1],d.data[i+2]-k[2]);if(dist<limit+soft)d.data[i+3]*=Math.max(0,(dist-limit)/soft)}
 g.putImageData(d,0,0);keyed.set(id,c);return c;
}
const COMPOSITE={add:'lighter',screen:'screen',multiply:'multiply'};
function drawFx(g,doc,part,frame,scale){
 const base=FX[part.fx.type],px=1/scale;
 if(base.lightning){const bolts=lightning(doc,part,frame);if(!bolts)return;g.lineCap='round';g.lineJoin='round';g.shadowColor=part.fx.color2;g.shadowBlur=24;
  for(const b of bolts){g.strokeStyle=part.fx.color;g.lineWidth=Math.max(px,part.fx.size*(b.depth?.45:1));g.beginPath();b.pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke()}g.shadowBlur=0;return}
 for(const p of particles(doc,part,frame)){
  if(p.alpha<=.003)continue;const a=g.globalAlpha;g.globalAlpha=a*p.alpha;
  if(base.streak){g.strokeStyle=p.color;g.lineWidth=Math.max(px,p.size);g.lineCap='round';g.beginPath();g.moveTo(p.x,p.y);g.lineTo(p.x-p.vx*.035,p.y-p.vy*.035);g.stroke()}
  else{const r=Math.max(px,p.size/2),gr=g.createRadialGradient(p.x,p.y,0,p.x,p.y,r);gr.addColorStop(0,p.color);gr.addColorStop(.45,p.color+'cc');gr.addColorStop(1,p.color+'00');g.fillStyle=gr;g.fillRect(p.x-r,p.y-r,r*2,r*2)}
  g.globalAlpha=a;
 }
}
function roundRect(g,x,y,w,h,r){r=Math.min(r,w/2,h/2);g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
/** A mouth shape drawn in a w × h box centred on 0, 0. */
export function drawMouth(g,shape,w,h,color){
 const hw=w/2,hh=h/2;g.lineCap='round';g.lineJoin='round';g.strokeStyle=color;g.fillStyle=color;g.lineWidth=Math.max(2,h*.1);
 const open=(rx,ry,teeth=false,tongue=false)=>{g.beginPath();g.ellipse(0,0,rx,ry,0,0,Math.PI*2);g.fill();
  if(tongue){g.fillStyle='#e86a7a';g.beginPath();g.ellipse(0,ry*.45,rx*.6,ry*.4,0,0,Math.PI*2);g.fill()}
  if(teeth){g.fillStyle='#ffffff';g.fillRect(-rx*.7,-ry,rx*1.4,ry*.45)}};
 switch(shape){
  case 'MBP':g.beginPath();g.moveTo(-hw*.8,0);g.lineTo(hw*.8,0);g.lineWidth=Math.max(3,h*.16);g.stroke();break;
  case 'A':open(hw*.85,hh*.95,true,true);break;
  case 'E':open(hw*.9,hh*.45,true);break;
  case 'O':open(hw*.55,hh*.8,false,true);break;
  case 'U':open(hw*.32,hh*.45);break;
  case 'FV':open(hw*.75,hh*.35);g.fillStyle='#ffffff';g.fillRect(-hw*.5,-hh*.35,hw,hh*.3);break;
  case 'L':open(hw*.7,hh*.65);g.fillStyle='#e86a7a';g.beginPath();g.ellipse(0,-hh*.25,hw*.3,hh*.25,0,0,Math.PI*2);g.fill();break;
  default:g.beginPath();g.moveTo(-hw*.7,-hh*.1);g.quadraticCurveTo(0,hh*.35,hw*.7,-hh*.1);g.stroke();
 }
}
/** Draws the puppet at `frame` on `canvas` (resized to the sheet × scale), through the camera when `view` is true (else
 *  the camera frame is outlined). `selected` gets an outline and its pivot. */
export function renderCutout(canvas,doc,{frame=0,scale=1,selected=null,onload=null,background=true,view=false,outline=false}={}){
 const w=Math.max(1,Math.round(doc.width*scale)),h=Math.max(1,Math.round(doc.height*scale));
 if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
 const g=canvas.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,w,h);
 if(background){g.fillStyle=doc.background;g.fillRect(0,0,w,h)}
 const world=worldMatrices(doc,frame,{view}),mouth=mouthAt(doc,frame),alpha=new Map();
 const opacity=(part,depth=0)=>{if(alpha.has(part.id))return alpha.get(part.id);const own=Math.min(1,Math.max(0,poseOf(doc,part.id,frame).op??1)),up=part.parent&&depth<500?opacity(partById(doc,part.parent),depth+1):1;alpha.set(part.id,own*up);return own*up};
 for(const part of drawOrder(doc)){if(part.kind==='camera')continue;
  const op=opacity(part);if(op<=0)continue;g.save();g.globalAlpha=op;g.globalCompositeOperation=COMPOSITE[part.blend]||'source-over';if(part.blur>0)g.filter='blur('+(part.blur*scale).toFixed(2)+'px)';
  const m=world.get(part.id);g.setTransform(m[0]*scale,m[1]*scale,m[2]*scale,m[3]*scale,m[4]*scale,m[5]*scale);
  const x=-part.pivot[0]*part.w,y=-part.pivot[1]*part.h;
  if(part.kind==='rect'){g.fillStyle=part.color;roundRect(g,x,y,part.w,part.h,part.radius*Math.min(part.w,part.h));g.fill()}
  else if(part.kind==='ellipse'){g.fillStyle=part.color;g.beginPath();g.ellipse(x+part.w/2,y+part.h/2,part.w/2,part.h/2,0,0,Math.PI*2);g.fill()}
  else if(part.kind==='image'){const img=imageOf(part.image,onload);if(img)g.drawImage(part.key?keyedImage(img,part.image,part.key):img,x,y,part.w,part.h);else{g.strokeStyle='#9aa6b8';g.setLineDash([6,4]);g.strokeRect(x,y,part.w,part.h);g.setLineDash([])}}
  else if(part.kind==='mouth'){const img=imageOf(part.images?.[mouth],onload);if(img)g.drawImage(img,x,y,part.w,part.h);else{g.save();g.translate(x+part.w/2,y+part.h/2);drawMouth(g,mouth,part.w,part.h,part.color);g.restore()}}
  else if(part.kind==='fx')drawFx(g,doc,part,frame,Math.hypot(m[0],m[1])*scale);
  g.restore();
 }
 const cam=cameraOf(doc);
 if(cam&&!view&&outline){
  const corners=[[0,0],[doc.width,0],[doc.width,doc.height],[0,doc.height]].map(c=>apply(invert(viewMatrix(doc,frame,1)),c));
  g.setTransform(scale,0,0,scale,0,0);g.lineWidth=(selected===cam.id?3:2)/scale;g.strokeStyle=selected===cam.id?'#bbf45b':'#f2a33a';g.setLineDash([10/scale,6/scale]);
  g.beginPath();corners.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.stroke();g.setLineDash([]);
  g.fillStyle=g.strokeStyle;g.font=14*(globalThis.devicePixelRatio||1)/scale+'px system-ui';g.fillText('🎥 '+shotAt(doc,frame).name,corners[0][0]+8/scale,corners[0][1]+20*(globalThis.devicePixelRatio||1)/scale);
 }
 const part=selected&&selected!==cam?.id&&doc.parts.find(p=>p.id===selected);
 if(part){
  const m=world.get(part.id);g.setTransform(m[0]*scale,m[1]*scale,m[2]*scale,m[3]*scale,m[4]*scale,m[5]*scale);
  const px=Math.hypot(m[0],m[1])*scale||1;g.lineWidth=2/px;g.strokeStyle='#bbf45b';g.setLineDash([6/px,4/px]);
  g.strokeRect(-part.pivot[0]*part.w,-part.pivot[1]*part.h,part.w,part.h);g.setLineDash([]);
  g.setTransform(1,0,0,1,0,0);const cx=m[4]*scale,cy=m[5]*scale;
  g.fillStyle='#bbf45b';g.strokeStyle='#11150a';g.lineWidth=2;g.beginPath();g.arc(cx,cy,6,0,Math.PI*2);g.fill();g.stroke();
 }
 return canvas;
}
