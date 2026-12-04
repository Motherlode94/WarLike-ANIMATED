// WarLike ANIMATED — sound files kept in this browser (IndexedDB), decoded and played with Web Audio (WA.06).
// The animation documents only hold each sound's id, place and loudness; the bytes live here, or inside a saved file.
const DB='warlike-animated-audio',STORE='audio';
let db=null;
function open(){
 if(db)return db;
 db=new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
 return db;
}
async function run(mode,fn){const d=await open();return new Promise((resolve,reject)=>{const t=d.transaction(STORE,mode),r=fn(t.objectStore(STORE));t.oncomplete=()=>resolve(r?.result);t.onerror=()=>reject(t.error)})}
export const putAudio=(id,bytes,type)=>run('readwrite',s=>s.put({bytes,type},id));
export const getAudio=id=>run('readonly',s=>s.get(id));
/** Decodes audio bytes (any format the browser reads) into an AudioBuffer. */
export function decodeAudio(bytes,context=new OfflineAudioContext(1,1,44100)){return context.decodeAudioData(bytes.slice(0))}
/** One mono channel (average of the channels). */
export function mono(buffer){const out=new Float32Array(buffer.length);for(let c=0;c<buffer.numberOfChannels;c++){const ch=buffer.getChannelData(c);for(let i=0;i<ch.length;i++)out[i]+=ch[i]/buffer.numberOfChannels}return out}
export function toDataUrl(bytes,type){let s='';const a=new Uint8Array(bytes);for(let i=0;i<a.length;i+=32768)s+=String.fromCharCode(...a.subarray(i,i+32768));return 'data:'+(type||'audio/wav')+';base64,'+btoa(s)}
export function fromDataUrl(url){const m=/^data:(audio\/[\w.+-]+);base64,(.*)$/s.exec(String(url));if(!m)return null;const bin=atob(m[2]),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return {bytes:a.buffer,type:m[1]}}

/** Plays the sound tracks of an animation from a frame, in step with the picture; `stop()` silences them. */
export function createPlayer(){
 let ctx=null,playing=[];const buffers=new Map();
 const context=()=>ctx??=new AudioContext();
 async function buffer(id){if(buffers.has(id))return buffers.get(id);const saved=await getAudio(id).catch(()=>null);const b=saved?await decodeAudio(saved.bytes,context()).catch(()=>null):null;buffers.set(id,b);return b}
 function stop(){for(const s of playing)try{s.stop()}catch{}playing=[]}
 async function play(doc,frame){
  stop();const c=context();if(c.state==='suspended')await c.resume();const token=playing=[];
  for(const s of doc.sounds){if(s.muted||!s.volume)continue;const b=await buffer(s.id);if(!b||playing!==token)continue;
   const offset=(frame-s.start)/doc.fps;if(offset>=b.duration)continue;
   const src=c.createBufferSource(),gain=c.createGain();src.buffer=b;gain.gain.value=s.volume;src.connect(gain).connect(c.destination);
   src.start(c.currentTime+Math.max(0,-offset),Math.max(0,offset));token.push(src)}
 }
 return {play,stop,forget:id=>buffers.delete(id),has:id=>!!buffers.get(id),buffer};
}
