// Drawing a 2D animation frame on a canvas: layers in order, each on its own buffer so the eraser only cuts its
// own layer, then composited with the layer's opacity. Strokes follow the pen pressure and are smoothed
// (quadratic curves through the midpoints).

const buffers=new Map();
function buffer(key,w,h){let c=buffers.get(key);if(!c){c=document.createElement('canvas');buffers.set(key,c)}if(c.width!==w||c.height!==h){c.width=w;c.height=h}return c}

/** One stroke on a 2D context (already in document coordinates). */
export function drawStroke(g,s){
 const pts=s.points;g.save();g.globalCompositeOperation=s.erase?'destination-out':'source-over';g.globalAlpha=s.opacity??1;
 g.strokeStyle=g.fillStyle=s.erase?'#000':s.color;g.lineCap='round';g.lineJoin='round';
 const width=p=>Math.max(.4,s.size*(.25+.75*(p?.[2]??.5)));
 if(pts.length===1){g.beginPath();g.arc(pts[0][0],pts[0][1],width(pts[0])/2,0,Math.PI*2);g.fill();g.restore();return}
 for(let i=1;i<pts.length;i++){
  const a=pts[i-1],b=pts[i],m0=i>1?[(pts[i-2][0]+a[0])/2,(pts[i-2][1]+a[1])/2]:a,m1=[(a[0]+b[0])/2,(a[1]+b[1])/2];
  g.lineWidth=width(a);g.beginPath();g.moveTo(m0[0],m0[1]);g.quadraticCurveTo(a[0],a[1],m1[0],m1[1]);if(i===pts.length-1)g.lineTo(b[0],b[1]);g.stroke();
 }
 g.restore();
}
/** A drawing (all visible layers) on `g`, scaled to the canvas. `tint` recolours it (onion skin). */
export function drawDrawing(g,doc,frame,{alpha=1,tint=null,scale=1,key='main'}={}){
 const w=Math.round(doc.width*scale),h=Math.round(doc.height*scale);
 for(const layer of doc.layers){
  if(!layer.visible||!frame.strokes[layer.id]?.length)continue;
  const c=buffer(key+':'+layer.id,w,h),b=c.getContext('2d');b.setTransform(1,0,0,1,0,0);b.clearRect(0,0,w,h);b.setTransform(scale,0,0,scale,0,0);
  for(const s of frame.strokes[layer.id])drawStroke(b,s);
  if(tint){b.setTransform(1,0,0,1,0,0);b.globalCompositeOperation='source-in';b.fillStyle=tint;b.fillRect(0,0,w,h);b.globalCompositeOperation='source-over'}
  g.save();g.globalAlpha=alpha*layer.opacity;g.drawImage(c,0,0);g.restore();
 }
}
/**
 * A full frame: background, onion skins (earlier drawings in red, later in green, fading), then the drawing.
 * @param {{index:number,onion?:{before:number,after:number,opacity:number}|null,scale?:number,background?:boolean}} options
 */
export function renderFrame(canvas,doc,{index,onion=null,scale=1,background=true}){
 const g=canvas.getContext('2d'),w=Math.round(doc.width*scale),h=Math.round(doc.height*scale);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,w,h);if(background){g.fillStyle=doc.background;g.fillRect(0,0,w,h)}
 if(onion){
  for(let n=onion.before;n>=1;n--){const f=doc.frames[index-n];if(f)drawDrawing(g,doc,f,{alpha:onion.opacity*(1-(n-1)/(onion.before+1)),tint:'#e2483d',scale,key:'onion-b'+n})}
  for(let n=onion.after;n>=1;n--){const f=doc.frames[index+n];if(f)drawDrawing(g,doc,f,{alpha:onion.opacity*(1-(n-1)/(onion.after+1)),tint:'#2f9e5b',scale,key:'onion-a'+n})}
 }
 drawDrawing(g,doc,doc.frames[index],{scale});
}
