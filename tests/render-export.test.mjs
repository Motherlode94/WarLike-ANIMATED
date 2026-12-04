import test from 'node:test';
import assert from 'node:assert/strict';
import {crc32,zip,gif,gifPalette} from '../public/js/render-export.js';

test('zip: stored files with the right CRC, readable directory', () => {
 assert.equal(crc32(new TextEncoder().encode('123456789')),0xcbf43926);
 const a=new Uint8Array([1,2,3]),b=new TextEncoder().encode('bonjour'),z=zip([{name:'a.png',bytes:a},{name:'dossier/b.txt',bytes:b}]),v=new DataView(z.buffer);
 assert.equal(v.getUint32(0,true),0x04034b50);const end=z.length-22;assert.equal(v.getUint32(end,true),0x06054b50);assert.equal(v.getUint16(end+10,true),2);
 const dir=v.getUint32(end+16,true);assert.equal(v.getUint32(dir,true),0x02014b50);assert.equal(v.getUint32(dir+16,true),crc32(a));
 assert.deepEqual([...z.subarray(30+5,30+5+3)],[1,2,3]);
});

// A minimal GIF reader (enough to check what gif() writes).
function readGif(bytes){
 const d=new DataView(bytes.buffer),w=d.getUint16(6,true),h=d.getUint16(8,true),palette=[];let p=13;
 for(let i=0;i<256;i++,p+=3)palette.push([bytes[p],bytes[p+1],bytes[p+2]]);
 const frames=[],delays=[];let loop=false;
 while(bytes[p]!==0x3b){
  if(bytes[p]===0x21){const label=bytes[p+1];if(label===0xf9)delays.push(d.getUint16(p+4,true));if(label===0xff)loop=true;p+=2;while(bytes[p]){p+=bytes[p]+1}p++;continue}
  if(bytes[p]!==0x2c)throw Error('bad block '+bytes[p]);p+=10;const min=bytes[p++],data=[];while(bytes[p]){data.push(...bytes.subarray(p+1,p+1+bytes[p]));p+=bytes[p]+1}p++;
  let size=min+1,bits=0,acc=0,i=0,dict=[],prev=null;const out=[],clear=1<<min,reset=()=>{dict=Array.from({length:clear+2},(_,k)=>[k]);size=min+1;prev=null};reset();
  for(;;){while(bits<size){acc|=(data[i++]??0)<<bits;bits+=8}const code=acc&((1<<size)-1);acc>>>=size;bits-=size;
   if(code===clear){reset();continue}if(code===clear+1)break;
   const entry=code<dict.length?dict[code]:[...prev,prev[0]];out.push(...entry);if(prev)dict.push([...prev,entry[0]]);prev=entry;if(dict.length===1<<size&&size<12)size++}
  frames.push(out.map(k=>palette[k]));
 }
 return {w,h,frames,delays,loop};
}
test('gif: palette, LZW and timing read back exactly', () => {
 const W=97,H=61,frame=k=>{const data=new Uint8ClampedArray(W*H*4);for(let i=0;i<W*H;i++){const x=i%W,y=i/W|0,c=((x>>3)+(y>>3)+k)%3;data.set(c===0?[248,64,32,255]:c===1?[24,96,200,255]:[255,255,255,255],i*4)}return {data,width:W,height:H}};
 const frames=[0,1,2,3,4,5].map(frame),out=readGif(gif(frames,24));
 assert.equal(out.w,W);assert.equal(out.h,H);assert.equal(out.loop,true);assert.equal(out.frames.length,6);
 assert.equal(out.delays.reduce((a,b)=>a+b),25,'24 images/s: 6 images = 0.25 s');
 for(let k=0;k<6;k++)for(let i=0;i<W*H;i+=37){const want=frames[k].data.subarray(i*4,i*4+3),got=out.frames[k][i];assert.ok(got.every((v,j)=>Math.abs(v-want[j])<9),'pixel '+i+' frame '+k)}
 // A noisy picture with many colours keeps the LZW table full (clear codes) and still reads back.
 const noise={width:200,height:150,data:new Uint8ClampedArray(200*150*4).map((_,i)=>i%4===3?255:(i*2654435761>>>((i%3)*7))&255)};
 const pal=gifPalette([noise]),back=readGif(gif([noise],10,{palette:pal}));assert.equal(back.frames[0].length,200*150);
});
