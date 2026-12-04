// WarLike ANIMATED — sprite sheets for 2D games (WA.10). One PNG holds every cell; the JSON next to it is the
// `spriteAnimation2d` component of WarLike Engine (js/core/sprite-animation-2d.js): a grid of columns × rows, and one
// clip per animation with the cells it plays (`sequence`) and how long each is held (`durations`, in frames).
export const SPRITES_SCHEMA='warlike.animated.sprites.v1';
export const LIMITS=Object.freeze({cells:4096,perClip:256,minDuration:.1,maxDuration:100});

/** Columns × rows for n cells: close to square, never more than 4096 cells. */
export function gridFor(n){if(n<1||n>LIMITS.cells)throw Error('Une feuille de sprites tient de 1 à '+LIMITS.cells+' cases.');const columns=Math.ceil(Math.sqrt(n));return {columns,rows:Math.ceil(n/columns)}}
/** Merges identical consecutive frames ("same" decides) into one cell held longer. Returns [{frame, hold}]. */
export function holdRuns(count,same){const out=[];for(let i=0;i<count;i++){if(out.length&&same(out.at(-1).frame,i))out.at(-1).hold++;else out.push({frame:i,hold:1})}return out}
const cleanName=(name,used)=>{let base=String(name||'clip').trim().slice(0,60)||'clip',n=base,k=2;while(used.has(n))n=base.slice(0,55)+' '+k++;used.add(n);return n};
/**
 * The Engine component for clips laid out one after the other on the sheet.
 * clips: [{name, fps, loop, holds:[frames each cell is held]}] (cells numbered in order across clips).
 */
export function spriteAnimation(clips,{columns,rows}){
 const used=new Set();let next=0;const out=[];
 for(const c of clips){
  if(!c.holds.length)continue;if(c.holds.length>LIMITS.perClip)throw Error('« '+c.name+' » a '+c.holds.length+' images : '+LIMITS.perClip+' au plus par animation.');
  const sequence=c.holds.map((_,i)=>next+i);next+=c.holds.length;
  const durations=c.holds.map(h=>Math.min(LIMITS.maxDuration,Math.max(LIMITS.minDuration,h)));
  out.push({name:cleanName(c.name,used),frames:sequence.length,fps:Math.min(120,Math.max(.1,c.fps)),loop:c.loop!==false,grid:{columns,rows,sequence,durations}});
 }
 if(!out.length)throw Error('Aucune image à mettre en sprites.');if(next>columns*rows)throw Error('Grille trop petite.');
 const first=out[0];
 return {enabled:true,frames:first.frames,fps:first.fps,loop:first.loop,grid:structuredClone(first.grid),clips:out,activeClip:first.name};
}
/** Checks a component the way the Engine draws it (same limits). Returns the problems found. */
export function checkSpriteAnimation(a){
 const errors=[];if(!a?.enabled)errors.push('désactivé');
 for(const c of a?.clips||[]){const g=c.grid;
  if(!Number.isInteger(g.columns)||!Number.isInteger(g.rows)||g.columns<1||g.rows<1||g.columns*g.rows>LIMITS.cells)errors.push(c.name+' : grille');
  if(!g.sequence.length||g.sequence.length>LIMITS.perClip||g.sequence.some(i=>!Number.isInteger(i)||i<0||i>=g.columns*g.rows))errors.push(c.name+' : séquence');
  if(g.durations.length!==c.frames||c.frames!==g.sequence.length||g.durations.some(v=>!(v>=LIMITS.minDuration&&v<=LIMITS.maxDuration)))errors.push(c.name+' : durées')}
 return errors;
}
/** Which cell plays at a time (seconds), as the Engine computes it with durations. */
export function cellAt(clip,seconds){
 const g=clip.grid,total=g.durations.reduce((a,b)=>a+b,0);let cursor=clip.loop===false?Math.min(seconds*clip.fps,total):(seconds*clip.fps)%total;
 for(let i=0;i<g.durations.length;i++){if(cursor<g.durations[i])return g.sequence[i];cursor-=g.durations[i]}return g.sequence.at(-1);
}
