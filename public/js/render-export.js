// WarLike ANIMATED — render an animation to files (WA.07): PNG image sequence (zip), animated GIF, WebM video
// (with its sound). The encoders are plain code (no library): the GIF and zip parts are pure and tested in Node.

// ---- ZIP (stored, no compression: PNG is already compressed) -------------------------------------------------------
const CRC=new Uint32Array(256).map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
export function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=CRC[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0}
/** A zip archive of {name, bytes (Uint8Array)} files. */
export function zip(files){
 const enc=new TextEncoder(),parts=[],central=[];let offset=0;
 for(const f of files){
  const name=enc.encode(f.name),crc=crc32(f.bytes),size=f.bytes.length,head=new DataView(new ArrayBuffer(30));
  head.setUint32(0,0x04034b50,true);head.setUint16(4,20,true);head.setUint16(8,0,true);head.setUint32(14,crc,true);head.setUint32(18,size,true);head.setUint32(22,size,true);head.setUint16(26,name.length,true);
  parts.push(new Uint8Array(head.buffer),name,f.bytes);
  const dir=new DataView(new ArrayBuffer(46));dir.setUint32(0,0x02014b50,true);dir.setUint16(4,20,true);dir.setUint16(6,20,true);dir.setUint32(16,crc,true);dir.setUint32(20,size,true);dir.setUint32(24,size,true);
  dir.setUint16(28,name.length,true);dir.setUint32(42,offset,true);central.push(new Uint8Array(dir.buffer),name);
  offset+=30+name.length+size;
 }
 const size=central.reduce((n,p)=>n+p.length,0),end=new DataView(new ArrayBuffer(22));
 end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,size,true);end.setUint32(16,offset,true);
 return concat([...parts,...central,new Uint8Array(end.buffer)]);
}
function concat(parts){const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let i=0;for(const p of parts){out.set(p,i);i+=p.length}return out}

// ---- GIF ------------------------------------------------------------------------------------------------------------
/** A palette of up to 256 colours: the most used colours of the frames (5 bits per channel). */
export function gifPalette(frames){
 const count=new Map();
 for(const f of frames){const d=f.data,step=Math.max(1,Math.floor(d.length/4/60000));for(let i=0;i<d.length;i+=4*step){const k=(d[i]>>3)<<10|(d[i+1]>>3)<<5|d[i+2]>>3;count.set(k,(count.get(k)||0)+1)}}
 const top=[...count].sort((a,b)=>b[1]-a[1]).slice(0,256).map(([k])=>[(k>>10&31)*255/31|0,(k>>5&31)*255/31|0,(k&31)*255/31|0]);
 while(top.length<256)top.push([0,0,0]);return top;
}
function indexer(palette){
 const cache=new Int16Array(32768).fill(-1);
 return (r,g,b)=>{const k=(r>>3)<<10|(g>>3)<<5|b>>3;let i=cache[k];if(i>=0)return i;let best=1e9;
  for(let n=0;n<palette.length;n++){const p=palette[n],d=(p[0]-r)**2+(p[1]-g)**2+(p[2]-b)**2;if(d<best){best=d;i=n}}cache[k]=i;return i};
}
function lzw(indices){
 const out=[];let bits=0,acc=0,size=9,next=258,dict=new Map();
 const put=code=>{acc|=code<<bits;bits+=size;while(bits>=8){out.push(acc&255);acc>>>=8;bits-=8}};
 put(256);let prefix=indices[0];
 for(let i=1;i<indices.length;i++){const k=indices[i],key=prefix*256+k,hit=dict.get(key);
  if(hit!==undefined){prefix=hit;continue}
  put(prefix);
  if(next<4096){dict.set(key,next++);if(next>1<<size&&size<12)size++}
  else{put(256);dict=new Map();next=258;size=9}
  prefix=k}
 put(prefix);put(257);if(bits>0)out.push(acc&255);
 return out;
}
/** An animated GIF (looping) of RGBA frames {data,width,height}, at `fps`. */
export function gif(frames,fps,{palette=gifPalette(frames)}={}){
 const {width,height}=frames[0],bytes=[],w16=v=>bytes.push(v&255,v>>8&255),str=s=>{for(const c of s)bytes.push(c.charCodeAt(0))};
 str('GIF89a');w16(width);w16(height);bytes.push(0xf7,0,0);for(const c of palette)bytes.push(...c);
 bytes.push(0x21,0xff,11);str('NETSCAPE2.0');bytes.push(3,1,0,0,0);
 const pick=indexer(palette);let clock=0;
 for(const f of frames){
  const delay=Math.round((clock+1)*100/fps)-Math.round(clock*100/fps);clock++;
  bytes.push(0x21,0xf9,4,0,delay&255,delay>>8,0,0);
  bytes.push(0x2c);w16(0);w16(0);w16(width);w16(height);bytes.push(0);
  const idx=new Uint8Array(width*height);for(let i=0,p=0;i<idx.length;i++,p+=4)idx[i]=pick(f.data[p],f.data[p+1],f.data[p+2]);
  const data=lzw(idx);bytes.push(8);for(let i=0;i<data.length;i+=255){const n=Math.min(255,data.length-i);bytes.push(n);for(let j=0;j<n;j++)bytes.push(data[i+j])}bytes.push(0);
 }
 bytes.push(0x3b);return new Uint8Array(bytes);
}

// ---- Browser renderers ------------------------------------------------------------------------------------------------
/** Renders `count` frames with `draw(canvas, index)` into a canvas of width × height, and encodes them. */
export async function renderFrames({count,width,height,draw,progress=()=>{}}){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const frames=[];for(let i=0;i<count;i++){await draw(canvas,i);frames.push(canvas.getContext('2d').getImageData(0,0,width,height));progress(i+1,count);if(i%8===7)await new Promise(r=>setTimeout(r))}
 return frames;
}
export async function pngZip({count,width,height,draw,progress=()=>{},prefix='image'}){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const files=[];
 for(let i=0;i<count;i++){await draw(canvas,i);const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));files.push({name:prefix+'-'+String(i+1).padStart(4,'0')+'.png',bytes:new Uint8Array(await blob.arrayBuffer())});progress(i+1,count)}
 return new Blob([zip(files)],{type:'application/zip'});
}
export async function gifBlob({count,width,height,fps,draw,progress=()=>{}}){
 const frames=await renderFrames({count,width,height,draw,progress});return new Blob([gif(frames,fps)],{type:'image/gif'});
}
/** WebM video recorded frame by frame at the animation's pace; `audio(context, destination, startDelay)` may add
 *  the sound tracks (they then play in step with the frames). */
export async function webm({count,width,height,fps,draw,audio=null,progress=()=>{}}){
 if(typeof MediaRecorder==='undefined')throw Error('Ce navigateur ne sait pas enregistrer de vidéo.');
 const type=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));if(!type)throw Error('WebM non pris en charge par ce navigateur.');
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;await draw(canvas,0);
 const stream=canvas.captureStream(0),track=stream.getVideoTracks()[0];let context=null;
 if(audio){context=new AudioContext();const dest=context.createMediaStreamDestination();await audio(context,dest,.05);for(const t of dest.stream.getAudioTracks())stream.addTrack(t)}
 const recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:Math.min(12e6,width*height*fps*.12)}),chunks=[];
 recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};const done=new Promise(r=>recorder.onstop=r);
 recorder.start();const start=performance.now()+50;
 for(let i=0;i<count;i++){const at=start+i*1000/fps-performance.now();if(at>0)await new Promise(r=>setTimeout(r,at));await draw(canvas,i);track.requestFrame?.();progress(i+1,count)}
 await new Promise(r=>setTimeout(r,1000/fps));recorder.stop();await done;context?.close();
 return new Blob(chunks,{type:'video/webm'});
}
