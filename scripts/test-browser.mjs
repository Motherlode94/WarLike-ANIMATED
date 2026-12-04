// WarLike ANIMATED in a real browser (Chromium), served with the production headers of dist/_headers (CSP):
//  load the example character · create a clip · pose a bone at 0 s and 1 s · the pose in between is interpolated ·
//  play · export the GLB and its WarLike Store entry · the exported GLB loads again with every clip · the project
//  file round-trips · the layout fits a phone · no page error and no CSP violation.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';

const root=path.resolve(import.meta.dirname,'..'),dist=path.join(root,'dist'),out=path.join(root,'test-results');
await mkdir(out,{recursive:true});
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.glb':'model/gltf-binary','.svg':'image/svg+xml'};
const headers=Object.fromEntries((await readFile(path.join(dist,'_headers'),'utf8')).split('\n').filter(l=>/^\s+\S+:/.test(l)).map(l=>{const i=l.indexOf(':');return [l.slice(0,i).trim(),l.slice(i+1).trim()]}));
const server=createServer(async(req,res)=>{
 let file=path.join(dist,decodeURIComponent(new URL(req.url,'http://x').pathname));if(!file.startsWith(dist)){res.writeHead(403).end();return}if(file.endsWith('/'))file+='index.html';
 try{const body=await readFile(file);res.writeHead(200,{...headers,'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(body)}catch{res.writeHead(404).end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/';
const report={result:'FAIL',checks:[],errors:[]};
// WA.10: makes a sprite sheet from a workspace and reads back its JSON and the alpha of the sheet's corner pixel.
async function sprites(page,prefix){
 await page.evaluate(()=>{globalThis.warlikeSprites=null});await page.click('#'+prefix+'SpriteSheet');
 await page.waitForFunction(()=>globalThis.warlikeSprites,null,{timeout:120000});
 return page.evaluate(async()=>{const s=globalThis.warlikeSprites,bmp=await createImageBitmap(s.pngBlob),c=new OffscreenCanvas(bmp.width,bmp.height),g=c.getContext('2d');g.drawImage(bmp,0,0);
  const px=g.getImageData(0,0,bmp.width,bmp.height).data;let clear=0;for(let i=3;i<px.length;i+=4)if(px[i]===0)clear++;const corner=Math.round(clear/(px.length/4)*100),{checkSpriteAnimation}=await import('./js/sprite-sheet.js');
  return {sheet:[bmp.width,bmp.height],cell:s.json.cell,clips:s.json.spriteAnimation2d.clips.map(c=>({name:c.name,cells:c.grid.sequence.length,frames:c.grid.durations.reduce((a,b)=>a+b,0)})),errors:checkSpriteAnimation(s.json.spriteAnimation2d),corner,zipBytes:s.blob.size}});
}
// WA.07: runs a render from a workspace's « Rendu » panel and returns what it made (bytes read back in the page).
async function render(page,prefix,kind,scale='0.25'){
 await page.evaluate(()=>{globalThis.warlikeRender=null});await page.selectOption('#'+prefix+'RenderScale',scale);
 await page.click('#'+prefix+'Render'+{webm:'Webm',gif:'Gif',png:'Png'}[kind]);
 await page.waitForFunction(()=>globalThis.warlikeRender,null,{timeout:120000});
 return page.evaluate(async()=>{const r=globalThis.warlikeRender,b=new Uint8Array(await r.blob.arrayBuffer());
  let bin='';for(let i=0;i<b.length;i+=32768)bin+=String.fromCharCode(...b.subarray(i,i+32768));
  return {data:btoa(bin),file:r.file,bytes:r.bytes,width:r.width,height:r.height,count:r.count,head:String.fromCharCode(...b.slice(0,6)),opus:new TextDecoder('latin1').decode(b.slice(0,4096)).includes('A_OPUS'),
   zipEntries:r.kind==='png'?new DataView(b.buffer).getUint16(b.length-12,true):null}}).then(async r=>{await writeFile(path.join(out,'render-'+prefix+'.'+(kind==='png'?'zip':kind)),Buffer.from(r.data,'base64'));delete r.data;return r});
}
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.WARLIKE_CHROMIUM?{executablePath:process.env.WARLIKE_CHROMIUM}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 page.on('pageerror',e=>report.errors.push('page: '+e.message));
 page.on('console',m=>{if(m.type()==='error'||/Content Security Policy/i.test(m.text()))report.errors.push('console: '+m.text().slice(0,300))});
 await page.goto(url);await page.waitForSelector('body[data-ready="true"]');
 // 1. The example character.
 await page.click('#sample');
 const loaded=await page.waitForFunction(()=>{const a=globalThis.warlikeAnimated;return a.bones.length>5&&a.clips.length?{bones:a.bones.length,clips:a.clips.map(c=>c.name)}:null},null,{timeout:30000}).then(h=>h.jsonValue());
 report.checks.push(`Example loaded: ${loaded.bones} bones, ${loaded.clips.length} clips (${loaded.clips.slice(0,4).join(', ')}…)`);
 // 2. A new clip; one bone posed at 0 s and 1 s, through the panel like a user.
 await page.click('#clipNew');
 await page.fill('#clipName','Salut');await page.dispatchEvent('#clipName','change');
 const bone=await page.evaluate(()=>{const a=globalThis.warlikeAnimated;return (a.bones.find(b=>/upperarm|arm/i.test(b.name))||a.bones[Math.min(5,a.bones.length-1)]).name});
 await page.click(`#boneList [data-bone="${bone}"]`);
 await page.fill('#rotZ','40');await page.dispatchEvent('#rotZ','change');await page.click('#keyBone');
 await page.evaluate(()=>globalThis.warlikeAnimated.setTime(1));
 await page.fill('#rotZ','-40');await page.dispatchEvent('#rotZ','change');await page.click('#keyBone');
 const keys=await page.evaluate(b=>globalThis.warlikeAnimated.clip.tracks[b].rotation.map(k=>k.t),bone);
 assert.deepEqual(keys,[0,1],'two keys on '+bone);
 const z=t=>page.evaluate(([b,t])=>{const a=globalThis.warlikeAnimated;a.setTime(t);const bn=a.bones.find(x=>x.name===b);const q=bn.quaternion;const s=Math.hypot(q.x,q.y,q.z);return Math.round(2*Math.atan2(q.z,q.w)*180/Math.PI)},[bone,t]);
 const [z0,z5,z1]=[await z(0),await z(.5),await z(1)];
 assert.ok(Math.abs(z5)<Math.abs(z0)&&Math.abs(z5)<Math.abs(z1)&&Math.sign(z0)!==Math.sign(z1),`interpolated: ${z0}° → ${z5}° → ${z1}°`);
 report.checks.push(`Clip « Salut »: ${bone} keyed at 0 s and 1 s; the pose goes ${z0}° → ${z5}° → ${z1}°`);
 // WA.02: the curve leaving the first key. Maintien (stepped) holds the pose; Accélère (ease in) starts slowly.
 await page.evaluate(()=>globalThis.warlikeAnimated.setTime(0));
 await page.selectOption('#interpolation','constant');await page.click('#interpBone');
 const held=await z(.5);assert.equal(held,z0,'stepped: the pose is held until the next key ('+held+'°)');
 await page.evaluate(()=>globalThis.warlikeAnimated.setTime(0));await page.selectOption('#interpolation','easeIn');await page.click('#interpBone');
 const eased=await z(.25);assert.ok(eased>z0/2+5,'ease in: still close to the start at a quarter ('+eased+'° vs linear '+(z0/2)+'°)');
 await page.check('#curveView');await page.evaluate(()=>globalThis.warlikeAnimated.setTime(.25));
 await page.screenshot({path:path.join(out,'curves.png')});
 report.checks.push(`Curves: « Maintien » held ${held}° at 0.5 s; « Accélère » gives ${eased}° at 0.25 s (linear ${z0/2}°); curve view drawn`);
 // 3. Play.
 await page.evaluate(()=>globalThis.warlikeAnimated.setTime(0));await page.click('#play');await page.waitForTimeout(400);
 const playing=await page.evaluate(()=>({playing:globalThis.warlikeAnimated.playing,time:globalThis.warlikeAnimated.time}));
 await page.click('#play');
 assert.ok(playing.playing&&playing.time>0.1,'plays: '+JSON.stringify(playing));
 report.checks.push('Play: the clip runs ('+playing.time.toFixed(2)+' s after 0.4 s)');
 await page.screenshot({path:path.join(out,'editor.png')});
 // 4. Export for the Store, then load the exported GLB again.
 await page.fill('#storeName','Alien qui salue');await page.fill('#storeAuthor','Test WarLike');
 const exported=await page.evaluate(async()=>{
  const a=globalThis.warlikeAnimated,{glb,entry}=await a.exportForStore();
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');const gltf=await new GLTFLoader().parseAsync(glb,'');
  const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',glb))].map(b=>b.toString(16).padStart(2,'0')).join('');
  const salut=gltf.animations.find(c=>c.name==='Salut');
  return {bytes:glb.byteLength,entry,clips:gltf.animations.map(c=>c.name),salutTracks:salut?.tracks.map(t=>t.name)||[],salutFrames:salut?.tracks[0]?.times.length||0,digest,bones:(()=>{let n=0;gltf.scene.traverse(o=>{if(o.isBone)n++});return n})()};
 });
 assert.deepEqual(exported.clips,loaded.clips.concat('Salut'),'every clip exported');
 assert.ok(exported.salutTracks.includes(bone+'.quaternion'),'the new clip carries its track: '+exported.salutTracks);
 assert.ok(exported.salutFrames>2,'the eased curve is baked into the exported track ('+exported.salutFrames+' samples)');
 assert.equal(exported.bones,loaded.bones);assert.equal(exported.entry.sha256,exported.digest);assert.equal(exported.entry.bytes,exported.bytes);
 assert.deepEqual(exported.entry.animationClips,exported.clips);assert.equal(exported.entry.shape,'glb');assert.equal(exported.entry.name,'Alien qui salue');
 await writeFile(path.join(out,'exported.glb'),Buffer.from(await page.evaluate(async()=>[...new Uint8Array((await globalThis.warlikeAnimated.exportGlb()))].join(',')).then(s=>Uint8Array.from(s.split(',').map(Number)))));
 await writeFile(path.join(out,'exported.store.json'),JSON.stringify([exported.entry],null,1));
 report.checks.push(`Export: GLB ${Math.round(exported.bytes/1024)} KB reloaded with ${exported.clips.length} clips and ${exported.bones} bones; Store entry « ${exported.entry.name} » (sha256 checked)`);
 // 5. Project file round trip.
 const project=await page.evaluate(async()=>{const {projectData,readProject}=await import('./js/clip-model.js');const a=globalThis.warlikeAnimated;const p=readProject(JSON.parse(JSON.stringify(projectData({model:a.modelName,clips:a.clips}))));
  // Same clips, keys and values (to 1e-6: quaternions are normalised again on reading).
  const diff=[];a.clips.forEach((c,i)=>{const d=p.clips[i];if(!d||d.name!==c.name||d.duration!==c.duration||d.fps!==c.fps){diff.push('clip '+c.name);return}
   for(const [bone,track] of Object.entries(c.tracks))for(const [prop,keys] of Object.entries(track)){const other=d.tracks[bone]?.[prop]||[];if(other.length!==keys.length){diff.push(c.name+'/'+bone+'.'+prop+' '+keys.length+'≠'+other.length);continue}
    keys.forEach((k,j)=>{if(Math.abs(k.t-other[j].t)>1e-9||k.v.some((v,n)=>Math.abs(v-other[j].v[n])>1e-6))diff.push(c.name+'/'+bone+'.'+prop+'@'+k.t)})}});
  return diff.slice(0,5)});
 assert.deepEqual(project,[],'project file round trip');report.checks.push('Project file: saved and read back identically');
 // 6. The work survives a page reload: « Reprendre le travail enregistré » after opening the model again.
 await page.reload();await page.waitForSelector('body[data-ready="true"]');await page.click('#sample');
 await page.waitForFunction(()=>globalThis.warlikeAnimated.bones.length>5&&globalThis.warlikeAnimated.resumeAvailable());
 await page.click('#resume');
 const resumed=await page.evaluate(b=>{const a=globalThis.warlikeAnimated,c=a.clips.find(x=>x.name==='Salut');return c?c.tracks[b]?.rotation?.length:0},bone);
 assert.equal(resumed,2,'the clip « Salut » and its keys come back after a reload');
 report.checks.push('Reload: « Reprendre le travail enregistré » brought back « Salut » and its 2 keys');
 // 6b. WA.05 — film camera in 3D: focal from the panel, a key from the view at 0 s, orbit the view with the mouse, a
 // key at the end, the view follows the camera in between, a classic move (orbit), kept after a reload.
 await page.evaluate(()=>globalThis.warlikeAnimated.setTime(0));
 await page.fill('#camFocal','50');await page.dispatchEvent('#camFocal','change');await page.click('#camKey');
 await page.evaluate(()=>globalThis.warlikeAnimated.setTime(globalThis.warlikeAnimated.clip.duration));
 const vp=await page.locator('#viewport canvas').boundingBox();
 await page.mouse.move(vp.x+vp.width*.92,vp.y+vp.height*.85);await page.mouse.down();await page.mouse.move(vp.x+vp.width*.86,vp.y+vp.height*.85,{steps:12});await page.mouse.up();
 await page.waitForTimeout(400);await page.click('#camKey');
 const film=await page.evaluate(async()=>{const a=globalThis.warlikeAnimated,{sampleCamera}=await import('./js/camera-model.js');const k=a.clip.camera;
  a.setTime(a.clip.duration/2);return {n:k.length,focal:k.map(x=>x.focal),moved:Math.hypot(...k[0].p.map((v,j)=>v-k[1].p[j])),mid:sampleCamera(a.clip,a.clip.duration/2).p}});
 assert.equal(film.n,2);assert.deepEqual(film.focal,[50,50]);assert.ok(film.moved>.3,'the mouse moved the view between the two keys: '+film.moved);
 await page.check('#camLook');await page.waitForTimeout(150);
 const through=await page.evaluate(()=>{const a=globalThis.warlikeAnimated;return {p:a.camera.position.toArray(),focal:a.focalFromFov(a.camera.fov)}});
 assert.ok(through.p.every((v,j)=>Math.abs(v-film.mid[j])<1e-6)&&Math.abs(through.focal-50)<1e-6,'the view is the film camera, halfway: '+JSON.stringify([through,film.mid]));
 await page.selectOption('#camMove','orbit');await page.click('#camMoveGo');
 const orbitKeys=await page.evaluate(()=>globalThis.warlikeAnimated.clip.camera.length);assert.equal(orbitKeys,5,'the orbit is 5 keys');
 await page.click('#play');await page.waitForTimeout(500);await page.click('#play');
 await page.screenshot({path:path.join(out,'camera3d.png')});
 const kept=await page.evaluate(()=>JSON.parse(localStorage.getItem('warlike.animated.autosave.v1')).clips.find(c=>c.camera)?.camera.length);
 assert.equal(kept,5,'the film camera is saved with the work');
 await page.uncheck('#camLook');
 const sp3d=await sprites(page,'anim');
 assert.ok(sp3d.errors.length===0&&sp3d.clips.length===1&&sp3d.cell.height===128&&sp3d.clips[0].frames>=8&&sp3d.corner>10,'3D clip to a sprite sheet: '+JSON.stringify(sp3d));
 report.checks.push('Sprites 3D: '+JSON.stringify(sp3d.clips)+' cells '+sp3d.cell.width+' × '+sp3d.cell.height+', sheet '+sp3d.sheet.join(' × ')+', '+sp3d.corner+' % transparent');
 const gif3d=await render(page,'anim','gif');
 assert.ok(gif3d.head==='GIF89a'&&gif3d.width===320&&gif3d.count>=10,'3D clip rendered to a GIF: '+JSON.stringify(gif3d));
 report.checks.push(`Rendu 3D: GIF ${gif3d.width} × ${gif3d.height}, ${gif3d.count} images, ${gif3d.bytes} octets`);
 report.checks.push(`Caméra 3D: focal 50 mm, keys from the view at 0 s and after a mouse orbit (moved ${film.moved.toFixed(2)}), view through the camera halfway, « Orbite 90° » = ${orbitKeys} keys, saved with the work`);
 // 6c. WA.09 — retarget: the example as source onto the open model (same rig): every mapped bone ends up with the
 // same world rotation as with the original clip (under 1°: baked at 30 images/s, compared between images).
 await page.click('#retargetSample');await page.waitForFunction(()=>/^Source :/.test(document.getElementById('retargetInfo').textContent));
 const info=await page.textContent('#retargetInfo');
 const runIndex=await page.evaluate(()=>[...document.getElementById('retargetClips').options].findIndex(o=>/^Run|Walk|Punch/.test(o.text)));
 await page.selectOption('#retargetClips',String(Math.max(0,runIndex)));await page.click('#retargetGo');
 const rt=await page.evaluate(async()=>{const a=globalThis.warlikeAnimated,{mapHumanoid}=await import('./js/retarget-model.js'),map=mapHumanoid(a.bones.map(b=>b.name));
  const made=a.clip,original=a.clips.find(c=>c.name===made.name.replace(' (retarget)',''));const worst={angle:0};
  const worldOf=(clip,t)=>{a.selectClip(a.clips.indexOf(clip));a.setTime(t);a.model.updateMatrixWorld(true);return Object.fromEntries(Object.values(map).map(n=>{const q=a.bones.find(b=>b.name===n).getWorldQuaternion(new a.model.quaternion.constructor());return [n,q]}))};
  for(const t of [.1,.35,.6]){const x=worldOf(made,t),y=worldOf(original,t);for(const n of Object.keys(x)){const angle=x[n].angleTo(y[n])*180/Math.PI;if(angle>worst.angle){worst.angle=angle;worst.bone=n;worst.t=t}}}
  a.selectClip(a.clips.indexOf(made));return {name:made.name,keys:Object.keys(made.tracks).length,roles:Object.keys(map).length,worst}});
 assert.ok(/\(retarget\)$/.test(rt.name)&&rt.keys>=15&&rt.worst.angle<1,'the retargeted clip moves every mapped bone like the original: '+JSON.stringify(rt)+' '+info);
 report.checks.push(`Retarget: « ${rt.name} » from the example, ${rt.roles} bone roles, ${rt.keys} bones keyed, largest world-rotation gap ${rt.worst.angle.toFixed(3)}° (${info})`);
 // 7. WA.03 — 2D frame by frame: draw with the mouse, a new drawing with onion skin, exposure, playback, undo,
 // the work back after a reload.
 await page.click('#mode2d');await page.waitForFunction(()=>globalThis.warlikeDraw?.doc);
 const sheet=await page.locator('#drawWet').boundingBox();
 const at=(fx,fy)=>({x:sheet.x+sheet.width*fx,y:sheet.y+sheet.height*fy});
 const line=async(a,b)=>{await page.mouse.move(a.x,a.y);await page.mouse.down();for(let n=1;n<=12;n++)await page.mouse.move(a.x+(b.x-a.x)*n/12,a.y+(b.y-a.y)*n/12);await page.mouse.up()};
 await page.evaluate(()=>{const d=globalThis.warlikeDraw;d.size=14});
 await line(at(.2,.5),at(.4,.5));
 const pixel=(fx,fy)=>page.evaluate(([fx,fy])=>{const c=document.getElementById('drawCanvas'),g=c.getContext('2d');return [...g.getImageData(Math.round(c.width*fx),Math.round(c.height*fy),1,1).data].slice(0,3)},[fx,fy]);
 const ink=await pixel(.3,.5);assert.ok(ink.every(v=>v<80),'the stroke is drawn: '+ink);
 await page.click('#drawAdd');
 const onion=await pixel(.3,.5);assert.ok(onion[0]>onion[1]+40&&onion[0]>150,'the previous drawing shows in red (onion skin): '+onion);
 await line(at(.5,.3),at(.7,.3));await page.fill('#drawHold','2');await page.dispatchEvent('#drawHold','change');
 const doc=await page.evaluate(()=>{const d=globalThis.warlikeDraw.doc;return {frames:d.frames.length,total:d.frames.reduce((n,f)=>n+f.hold,0),strokes:d.frames.map(f=>Object.values(f.strokes).flat().length)}});
 assert.deepEqual(doc,{frames:2,total:3,strokes:[1,1]});
 await page.screenshot({path:path.join(out,'draw2d.png')});
 await page.click('#drawPlay');await page.waitForTimeout(250);
 const seen=new Set();for(let n=0;n<8;n++){seen.add(await page.evaluate(()=>globalThis.warlikeDraw.index));await page.waitForTimeout(40)}
 await page.click('#drawPlay');assert.ok(seen.size===2,'playback shows both drawings: '+[...seen]);
 await page.keyboard.press('Control+z');
 assert.equal(await page.evaluate(()=>globalThis.warlikeDraw.doc.frames[0].hold+globalThis.warlikeDraw.doc.frames[1].hold),2,'Ctrl+Z undid the exposure');
 await page.keyboard.press('Control+y');
 await page.reload();await page.waitForSelector('body[data-ready="true"]');await page.click('#mode2d');
 const back=await page.waitForFunction(()=>{const d=globalThis.warlikeDraw?.doc;return d?{frames:d.frames.length,total:d.frames.reduce((n,f)=>n+f.hold,0)}:null}).then(h=>h.jsonValue());
 assert.deepEqual(back,{frames:2,total:3},'the 2D work is back after a reload');
 const zip2d=await render(page,'draw','png');
 assert.ok(zip2d.head.startsWith('PK')&&zip2d.zipEntries===3,'the 2D drawing rendered to 3 PNG images (exposure kept): '+JSON.stringify(zip2d));
 const sp2d=await sprites(page,'draw');
 assert.deepEqual(sp2d.clips,[{name:'animation',cells:2,frames:3}],'2D drawings: 2 cells, the second held 2 frames');assert.equal(sp2d.errors.length,0);assert.ok(sp2d.corner>80,'transparent background: '+sp2d.corner+' %');
 report.checks.push('Sprites 2D: '+JSON.stringify(sp2d.clips)+', '+sp2d.corner+' % transparent, sheet '+sp2d.sheet.join(' × '));
 report.checks.push(`Rendu 2D: zip of ${zip2d.zipEntries} PNG images (2 drawings, one held 2 frames)`);
 report.checks.push(`2D: stroke drawn (${ink}), onion skin red (${onion}), 2 drawings / 3 frames (on twos), playback, Ctrl+Z / Ctrl+Y, work back after reload`);
 // 8. WA.04 — cut-out puppet: pick an arm on the scene, turn it (auto key) at two frames, the pose in between is
 // interpolated, move the torso, lipsync from text and from a sound, undo / redo, the work back after a reload.
 await page.click('#modeCut');await page.waitForFunction(()=>globalThis.warlikeCutout?.doc);
 assert.equal(await page.evaluate(()=>globalThis.warlikeCutout.doc.parts.length),18,'the example set, puppet and camera are there');
 const cutPoint=(name,lx=0,ly=0)=>page.evaluate(async([name,lx,ly])=>{const {worldMatrices,apply}=await import('./js/cutout-model.js');const c=globalThis.warlikeCutout,p=c.doc.parts.find(p=>p.name===name);
  const [x,y]=apply(worldMatrices(c.doc,c.frame,{view:true}).get(p.id),[lx*p.w,ly*p.h]),r=document.getElementById('cutCanvas').getBoundingClientRect();return {x:r.left+x/c.doc.width*r.width,y:r.top+y/c.doc.height*r.height}},[name,lx,ly]);
 const dragCut=async(a,b)=>{await page.mouse.move(a.x,a.y);await page.mouse.down();for(let n=1;n<=10;n++)await page.mouse.move(a.x+(b.x-a.x)*n/10,a.y+(b.y-a.y)*n/10);await page.mouse.up()};
 const arm=await cutPoint('Bras droit',0,.6),pivot=await cutPoint('Bras droit');
 await page.mouse.click(arm.x,arm.y);
 assert.equal(await page.evaluate(()=>globalThis.warlikeCutout.doc.parts.find(p=>p.id===globalThis.warlikeCutout.selected)?.name),'Bras droit','a click on the scene picks the arm');
 const reach=Math.hypot(arm.x-pivot.x,arm.y-pivot.y);
 await dragCut(arm,{x:pivot.x+reach,y:pivot.y});
 for(let n=0;n<12;n++)await page.keyboard.press('ArrowRight');
 await dragCut(await cutPoint('Bras droit',0,.6),{x:pivot.x,y:pivot.y-reach});
 const turn=await page.evaluate(async()=>{const {poseOf,partById}=await import('./js/cutout-model.js');const c=globalThis.warlikeCutout,id=c.selected;
  return {frame:c.frame,keys:c.doc.tracks[id].rot.map(k=>[k.f,Math.round(k.v)]),mid:Math.round(poseOf(c.doc,id,6).rot),name:partById(c.doc,id).name}});
 assert.equal(turn.frame,12);assert.deepEqual(turn.keys.map(k=>k[0]),[0,12],'auto key on frames 1 and 13: '+JSON.stringify(turn));
 assert.ok(Math.abs(turn.keys[0][1]+90)<4&&Math.abs(turn.keys[1][1]+180)<4&&Math.abs(turn.mid+135)<4,'the arm turns and is interpolated in between: '+JSON.stringify(turn));
 const hand12=await cutPoint('Avant-bras droit',0,.5);
 await page.click('[data-cut-tool="move"]');const torso=await cutPoint('Torse',0,-.4);await dragCut(torso,{x:torso.x-40,y:torso.y});
 const moved=await page.evaluate(()=>{const c=globalThis.warlikeCutout,p=c.doc.parts.find(p=>p.name==='Torse');return Math.round(c.doc.tracks[p.id]?.x?.at(-1)?.v-p.x)});
 assert.ok(moved<-20,'the torso moved left (auto key): '+moved);
 const hand12b=await cutPoint('Avant-bras droit',0,.5);assert.ok(hand12b.x<hand12.x-15,'the arm follows the torso');
 await page.click('[data-cut-tool="rotate"]');
 // Lipsync from text, at frame 1.
 for(let n=0;n<12;n++)await page.keyboard.press('ArrowLeft');
 await page.fill('#lipText','papa');await page.click('#lipTextGo');
 const mouthKeys=await page.evaluate(()=>globalThis.warlikeCutout.doc.mouth.keys.map(k=>k.shape).join(' '));
 assert.equal(mouthKeys,'MBP A MBP A rest');
 const mouthPixel=async()=>{const m=await cutPoint('Bouche',0,-.35);return page.evaluate(([x,y])=>{const c=document.getElementById('cutCanvas'),r=c.getBoundingClientRect(),g=c.getContext('2d');
  return [...g.getImageData(Math.round((x-r.left)/r.width*c.width),Math.round((y-r.top)/r.height*c.height),1,1).data].slice(0,3)},[m.x,m.y])};
 const closed=await mouthPixel();await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');const open=await mouthPixel();
 assert.ok(open.every(v=>v>235)&&closed[2]<200,'the mouth opens on « a » (teeth show): closed '+closed+', open '+open);
 assert.equal(await page.getAttribute('#cutMouths [data-mouth="A"]','aria-pressed'),'true');
 // Lipsync from a sound: 0.5 s of silence, 0.5 s loud, 0.5 s of silence (WAV made here).
 const rate=8000,n=rate*1.5,wav=Buffer.alloc(44+n*2);wav.write('RIFF',0);wav.writeUInt32LE(36+n*2,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
 wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(n*2,40);
 for(let i=0;i<n;i++)wav.writeInt16LE(i>=rate*.5&&i<rate?Math.round(20000*Math.sin(i/3)):0,44+i*2);
 for(let k=0;k<2;k++)await page.keyboard.press('ArrowLeft');
 await page.setInputFiles('#lipAudio',{name:'voix.wav',mimeType:'audio/wav',buffer:wav});
 const sound=await page.waitForFunction(()=>/voix\.wav/.test(document.getElementById('cutStatus').textContent)&&globalThis.warlikeCutout.doc.mouth.keys.map(k=>k.f+':'+k.shape).join(' ')).then(h=>h.jsonValue());
 assert.ok(/^0:rest 12:A 24:rest/.test(sound),'the mouth opens while the sound is loud: '+sound);
 await page.screenshot({path:path.join(out,'cutout.png')});
 await page.keyboard.press('Control+z');
 assert.equal(await page.evaluate(()=>globalThis.warlikeCutout.doc.mouth.keys.map(k=>k.shape).join(' ')),'MBP A MBP A rest','Ctrl+Z gives back the text lipsync');
 await page.keyboard.press('Control+y');
 await page.reload();await page.waitForSelector('body[data-ready="true"]');await page.click('#modeCut');
 const cutBack=await page.waitForFunction(()=>{const d=globalThis.warlikeCutout?.doc;return d?{parts:d.parts.length,mouth:d.mouth.keys.length,arm:d.tracks[d.parts.find(p=>p.name==='Bras droit').id]?.rot?.length}:null}).then(h=>h.jsonValue());
 assert.deepEqual(cutBack,{parts:18,mouth:3,arm:2},'the puppet work is back after a reload');
 // WA.06 — the voice became a sound track: drag its waveform 10 frames later, it plays (bytes kept in the browser),
 // the saved file carries the audio and opens again with it.
 assert.equal(await page.evaluate(()=>globalThis.warlikeCutout.doc.sounds.map(s=>s.name+'@'+s.start).join()),'voix.wav@0','the voice is a sound track');
 const band=await page.locator('#cutTimeline').boundingBox(),fx=f=>band.x+8+(band.width-16)*f/47;
 await dragCut({x:fx(14),y:band.y+band.height*.88},{x:fx(24),y:band.y+band.height*.88});
 assert.equal(await page.evaluate(()=>globalThis.warlikeCutout.doc.sounds[0].start),10,'the waveform was dragged 10 frames later');
 await page.click('#cutPlay');await page.waitForTimeout(300);await page.click('#cutPlay');
 assert.equal(await page.evaluate(()=>globalThis.warlikeCutout.player.has(globalThis.warlikeCutout.doc.sounds[0].id)),true,'the track played from the bytes kept in the browser');
 const [dl]=await Promise.all([page.waitForEvent('download'),page.click('#cutSave')]);const savedCut=JSON.parse(await readFile(await dl.path(),'utf8'));
 assert.ok(savedCut.sounds[0].audio.startsWith('data:audio/wav;base64,'),'the saved file carries the audio');
 // A new id: the browser has no bytes for it, so a decoded sound can only come from the file.
 savedCut.sounds[0].id='sound-from-file';
 await page.setInputFiles('#cutOpen',{name:'pantin.animated-cutout.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(savedCut))});
 await page.waitForFunction(()=>/ouvert/.test(document.getElementById('cutStatus').textContent));
 const reopened=await page.evaluate(async()=>{const c=globalThis.warlikeCutout,s=c.doc.sounds[0];return {start:s.start,decoded:!!(await c.player.buffer(s.id))}});
 assert.deepEqual(reopened,{start:10,decoded:true},'the file opens with its sound');
 report.checks.push('Son: the voice is a sound track, waveform dragged to frame 11, played, saved file carries the audio and reopens with it (under a new id, so the bytes come from the file)');
 report.checks.push(`Pantin 2D: arm picked on the scene and turned (keys ${JSON.stringify(turn.keys)}, ${turn.mid}° at frame 7), torso moved and the arm follows, lipsync text « papa » (${mouthKeys}, teeth ${open}), lipsync from a WAV (${sound}), Ctrl+Z / Ctrl+Y, work back after reload`);
 // 9. WA.05 — camera: zoom from the Inspector, pan by dragging through the camera (multiplane parallax), a new shot
 // cuts the camera, the camera frame shows on the sheet.
 await page.mouse.click(5,5);await page.keyboard.press('c');
 assert.equal(await page.textContent('#cutSxLabel'),'Zoom');assert.equal(await page.isVisible('#cutParent'),false,'the camera is not attached');
 const screen=async()=>{const out={};for(const n of ['Ciel','Collines','Torse'])out[n]=await cutPoint(n);return out};
 const s0=await screen();
 await page.fill('#cutSx','2');await page.dispatchEvent('#cutSx','change');
 const s1=await screen(),stageBox=await page.locator('#cutCanvas').boundingBox(),mid={x:stageBox.x+stageBox.width/2,y:stageBox.y+stageBox.height/2};
 assert.ok(Math.abs(s1.Ciel.x-s0.Ciel.x)<1&&Math.abs((s1.Torse.y-mid.y)-2*(s0.Torse.y-mid.y))<2,'zoom 2: the scene doubles around the centre, the sky stays: '+JSON.stringify([s0.Torse,s1.Torse]));
 await page.click('[data-cut-tool="move"]');await dragCut({x:mid.x,y:mid.y+150},{x:mid.x+100,y:mid.y+150});
 const s2=await screen(),pan={sky:Math.round(s2.Ciel.x-s1.Ciel.x),hills:Math.round(s2.Collines.x-s1.Collines.x),torso:Math.round(s2.Torse.x-s1.Torse.x)};
 assert.ok(pan.sky===0&&Math.abs(pan.torso-100)<3&&pan.hills>20&&pan.hills<pan.torso,'the picture follows the hand, with parallax: '+JSON.stringify(pan));
 const camKeys=await page.evaluate(()=>{const c=globalThis.warlikeCutout,cam=c.doc.parts.find(p=>p.kind==='camera');return Object.keys(c.doc.tracks[cam.id]||{}).sort().join(',')});
 assert.equal(camKeys,'sx,x,y','the camera moves are keyed');
 for(let n=0;n<12;n++)await page.keyboard.press('ArrowRight');
 await page.click('#shotAdd');await page.fill('#shotName','Gros plan');await page.dispatchEvent('#shotName','change');
 const shots=await page.evaluate(()=>globalThis.warlikeCutout.doc.shots.map(s=>s.f+':'+s.name).join(' | '));
 assert.equal(shots,'0:Plan 1 | 12:Gros plan');
 await page.click('#cutCamView');await page.screenshot({path:path.join(out,'camera.png')});await page.click('#cutCamView');
 // 10. WA.08 — effects: fire from the effect list, a green-screen image keyed out, opacity from the Inspector.
 const canvasPixel=pt=>page.evaluate(([x,y])=>{const c=document.getElementById('cutCanvas'),r=c.getBoundingClientRect();return [...c.getContext('2d').getImageData(Math.round((x-r.left)/r.width*c.width),Math.round((y-r.top)/r.height*c.height),1,1).data].slice(0,3)},[pt.x,pt.y]);
 const tlBox=await page.locator('#cutTimeline').boundingBox();await page.mouse.click(tlBox.x+8,tlBox.y+tlBox.height*.1);
 await page.click('[data-cut-tool="rotate"]');
 await page.selectOption('#cutFxType','fire');await page.click('#cutAddFx');
 const fireName=await page.evaluate(()=>{const c=globalThis.warlikeCutout,p=c.doc.parts.find(p=>p.id===c.selected);return p.kind+':'+p.fx.type+':'+p.fx.start});
 assert.equal(fireName,'fx:fire:0');
 const flame=await cutPoint('Feu',0,-.3);await page.evaluate(()=>{const c=globalThis.warlikeCutout;c.doc.parts.find(p=>p.name==='Feu').op=0;c.refresh()});
 const without=await canvasPixel(flame);await page.evaluate(()=>{const c=globalThis.warlikeCutout;c.doc.parts.find(p=>p.name==='Feu').op=1;c.go(24)});
 const withFire=await canvasPixel(flame);
 assert.ok(withFire[0]>200&&withFire[0]>=withFire[1]&&withFire[1]>=withFire[2]&&withFire.reduce((x,y)=>x+y)>without.reduce((x,y)=>x+y)+200,'the fire glows over the scene: '+without+' → '+withFire);
 await page.screenshot({path:path.join(out,'effects.png')});
 const png=await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=200;c.height=100;const g=c.getContext('2d');g.fillStyle='#00b140';g.fillRect(0,0,100,100);g.fillStyle='#e2483d';g.fillRect(100,0,100,100);
  const b=await new Promise(r=>c.toBlob(r,'image/png'));return [...new Uint8Array(await b.arrayBuffer())]});
 await page.setInputFiles('#cutAddImage',{name:'fond-vert.png',mimeType:'image/png',buffer:Buffer.from(png)});
 await page.waitForFunction(()=>/fond-vert/.test(document.getElementById('cutStatus').textContent));await page.waitForTimeout(200);
 const greenPt=await cutPoint('fond-vert',-.25,0),redPt=await cutPoint('fond-vert',.25,0);
 const green=await canvasPixel(greenPt);assert.ok(green[1]>150&&green[0]<60,'the image shows its green screen: '+green);
 await page.check('#keyOn');await page.waitForTimeout(100);
 const keyedOut=await canvasPixel(greenPt),stillRed=await canvasPixel(redPt);
 assert.ok(!(keyedOut[1]>150&&keyedOut[0]<60)&&stillRed[0]>200&&stillRed[1]<100,'green keyed out, red kept: '+keyedOut+' / '+stillRed);
 await page.fill('#cutOp','0.3');await page.dispatchEvent('#cutOp','change');
 const faded=await canvasPixel(redPt);assert.ok(faded[1]>stillRed[1]+60,'opacity 0.3 shows the scene through: '+faded);
 const opKey=await page.evaluate(()=>{const c=globalThis.warlikeCutout;return c.doc.tracks[c.selected]?.op?.map(k=>k.f+':'+k.v).join()});
 assert.equal(opKey,'24:0.3','opacity is keyed (auto key)');
 report.checks.push(`Effets: fire added from the list (pixel ${without} → ${withFire}), green screen keyed out (${green} → ${keyedOut}, red kept ${stillRed}), opacity 0.3 keyed (${faded})`);
 const spCut=await sprites(page,'cut');
 assert.deepEqual(spCut.clips.map(c=>[c.name,c.frames]),[['Plan 1',12],['Gros plan',36]],'one animation per shot: '+JSON.stringify(spCut));assert.equal(spCut.errors.length,0);
 report.checks.push('Sprites Pantin: '+JSON.stringify(spCut.clips)+' sheet '+spCut.sheet.join(' × '));
 const video=await render(page,'cut','webm');
 assert.ok(video.head.charCodeAt(0)===0x1a&&video.width===320&&video.count===48&&video.opus&&video.bytes>2000,'the puppet rendered to a WebM with its sound: '+JSON.stringify(video));
 const gifCut=await render(page,'cut','gif','1');
 assert.ok(gifCut.head==='GIF89a'&&gifCut.width===640,'GIF capped at 640 px wide: '+JSON.stringify(gifCut));
 report.checks.push(`Rendu Pantin: WebM ${video.width} × ${video.height}, ${video.count} images with the sound (Opus), ${video.bytes} octets; GIF ${gifCut.width} × ${gifCut.height}`);
 report.checks.push(`Caméra 2D: zoom 2 from the Inspector, pan by dragging (sky ${pan.sky} px, hills ${pan.hills} px, puppet ${pan.torso} px: parallax), keys ${camKeys}, shots « ${shots} », frame shown on the sheet`);
 // 11. WA.11 — library: keep the puppet, start an anime-style puppet, lay out « dialogue » shots, open the kept one;
 // keep the 3D work and open it again after a reload (model and clips back).
 const savedParts=await page.evaluate(()=>globalThis.warlikeCutout.doc.parts.length);
 const lib=async()=>{await page.click('#libraryOpen');await page.waitForSelector('#library[open]')};
 const libSay=async re=>{await page.waitForFunction(()=>/Enregistr|impossible|Ouvert|introuvable|Ouvre d/.test(document.getElementById('libStatus').textContent));const text=await page.textContent('#libStatus');assert.match(text,new RegExp(re));await page.evaluate(()=>{document.getElementById('libStatus').textContent=''})};
 await lib();await page.fill('#libName','Mon pantin');await page.click('#libSave');await libSay('Enregistré');
 await page.waitForSelector('.lib-card');await page.screenshot({path:path.join(out,'library.png')});
 await page.selectOption('#libStyle','anime');await page.selectOption('#libKind','cut');await page.click('#libNew');await page.waitForSelector('#library:not([open])',{state:'attached'});
 const anime=await page.evaluate(()=>{const d=globalThis.warlikeCutout.doc;return [d.width,d.height,d.fps,d.style,d.parts.length]});
 assert.deepEqual(anime,[1920,1080,24,'anime',18],'a new anime-style puppet');
 await lib();await page.selectOption('#libShots','dialogue');await page.click('#libShotsGo');await page.waitForSelector('#library:not([open])',{state:'attached'});
 const dialog=await page.evaluate(()=>globalThis.warlikeCutout.doc.shots.map(s=>s.name).join(' | '));assert.equal(dialog,'Champ | Contrechamp | Plan large');
 await lib();await page.click('.lib-card:has-text("Mon pantin") >> text=Ouvrir');await page.waitForSelector('#library:not([open])',{state:'attached'});
 assert.equal(await page.evaluate(()=>globalThis.warlikeCutout.doc.parts.length),savedParts,'the kept puppet is back');
 await page.click('#mode3d');await page.click('#sample');await page.waitForFunction(()=>globalThis.warlikeAnimated.bones.length);
 await page.evaluate(()=>globalThis.warlikeAnimated.selectClip(0));await page.click('#clipDuplicate');const clips3d=await page.evaluate(()=>globalThis.warlikeAnimated.clips.length);
 await lib();await page.fill('#libName','Alien animé');await page.click('#libSave');await libSay('Enregistré');await page.click('#libClose');
 await page.reload();await page.waitForSelector('body[data-ready="true"]');
 await lib();await page.click('.lib-card:has-text("Alien animé") >> text=Ouvrir');await page.waitForFunction(()=>globalThis.warlikeAnimated.model);
 const back3d=await page.evaluate(()=>({model:globalThis.warlikeAnimated.modelName,clips:globalThis.warlikeAnimated.clips.length,bones:globalThis.warlikeAnimated.bones.length}));
 assert.deepEqual(back3d,{model:'alien.glb',clips:clips3d,bones:43},'the 3D work comes back from the library after a reload');
 report.checks.push(`Bibliothèque: puppet kept and reopened (${savedParts} parts), new « Anime » puppet ${anime.slice(0,3).join(' × ')}, shots « ${dialog} », 3D work reopened after reload (${back3d.clips} clips, ${back3d.bones} bones)`);
 await page.click('#mode3d');
 // 6. Phone layout.
 const phone=await browser.newPage({viewport:{width:390,height:844}});await phone.goto(url);await phone.waitForSelector('body[data-ready="true"]');
 assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no horizontal overflow on a phone');
 await phone.screenshot({path:path.join(out,'phone.png'),fullPage:true});report.checks.push('Phone (390 px): no horizontal overflow');
 assert.deepEqual(report.errors,[],'no page error, no CSP violation');
 report.result='PASS';
}catch(error){report.errors.push(String(error?.stack||error))}
finally{await browser?.close();server.close();await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2))}
console.log(JSON.stringify(report,null,2));
if(report.result!=='PASS')process.exitCode=1;
