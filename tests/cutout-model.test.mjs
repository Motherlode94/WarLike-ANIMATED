import test from 'node:test';
import assert from 'node:assert/strict';
import {createCutout,addPart,setParent,removePart,setKey,keyPart,keyFrames,removeKeys,setInterpolation,editProp,poseOf,worldMatrices,apply,hitTest,movePivot,
 setFrames,mouthAt,setMouth,textToMouths,lipsyncText,audioLevels,lipsyncLevels,addSamplePuppet,addSampleSet,readCutout,CUTOUT_SCHEMA,
 ensureCamera,viewMatrix,addShot,removeShot,shotAt} from '../public/js/cutout-model.js';

const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,a+' ≈ '+b);
const at=(doc,id,frame,p=[0,0])=>apply(worldMatrices(doc,frame).get(id),p);

test('cut-out: a child follows its parent turning around its pivot (2D bones)', () => {
 const d=createCutout({frames:25});
 const arm=addPart(d,{name:'Bras',w:20,h:100,pivot:[.5,0],x:100,y:100});
 const hand=addPart(d,{name:'Main',parent:arm.id,w:20,h:20,y:100});
 assert.deepEqual(at(d,hand.id,0),[100,200]);
 arm.rot=90;const [x,y]=at(d,hand.id,0);near(x,0);near(y,100);
 assert.equal(hitTest(d,0,[50,100])?.id,arm.id,'the turned arm is hit where it is drawn');
 assert.equal(hitTest(d,0,[100,150]),null);
});

test('cut-out: keys, easing, auto key or rest value, key removal', () => {
 const d=createCutout({frames:25});const p=addPart(d,{name:'P'});
 editProp(d,p.id,'rot',0,30);assert.equal(p.rot,30,'without keys and auto key, the rest value changes');
 setKey(d,p.id,'rot',0,0);setKey(d,p.id,'rot',24,90);setKey(d,p.id,'rot',24,120);
 assert.deepEqual(d.tracks[p.id].rot,[{f:0,v:0},{f:24,v:120}]);near(poseOf(d,p.id,12).rot,60);
 setInterpolation(d,p.id,0,'easeIn');assert.ok(poseOf(d,p.id,6).rot<30*.8,'easeIn starts slowly');
 setInterpolation(d,p.id,0,'constant');assert.equal(poseOf(d,p.id,23).rot,0,'constant holds the pose');
 editProp(d,p.id,'rot',6,45);assert.deepEqual(keyFrames(d,p.id),[0,6,24],'a keyed property gets a key');
 keyPart(d,p.id,12);assert.equal(Object.keys(d.tracks[p.id]).length,6);
 assert.equal(removeKeys(d,p.id,12),6);setFrames(d,10);assert.deepEqual(keyFrames(d,p.id),[0,6]);
});

test('cut-out: re-attaching and moving the pivot keep the drawing in place; no loops', () => {
 const d=createCutout();const a=addPart(d,{name:'A',x:300,y:200,rot:30,sx:1.5,sy:1.5}),b=addPart(d,{name:'B',x:500,y:100,rot:-10});
 const before=at(d,b.id,0,[5,7]);setParent(d,b.id,a.id);const after=at(d,b.id,0,[5,7]);near(after[0],before[0]);near(after[1],before[1]);
 assert.throws(()=>setParent(d,a.id,b.id),/elle-même/);
 const c=addPart(d,{name:'C',parent:b.id,x:10,y:40});const corner=at(d,b.id,0,[-50,-50]),child=at(d,c.id,0);
 movePivot(d,b.id,0,0,0);const corner2=at(d,b.id,0,[0,0]),child2=at(d,c.id,0);
 near(corner2[0],corner[0]);near(corner2[1],corner[1]);near(child2[0],child[0]);near(child2[1],child[1]);
 removePart(d,b.id);assert.equal(c.parent,a.id);const kept=at(d,c.id,0);near(kept[0],child[0]);near(kept[1],child[1]);
});

test('lipsync: text to mouth shapes, keys at the right rate, sound loudness', () => {
 assert.deepEqual(textToMouths('Bonjour !').map(u=>u.shape),['MBP','O','L','E','U','E','rest','rest']);
 assert.deepEqual(textToMouths('papa').map(u=>u.shape),['MBP','A','MBP','A']);
 const d=createCutout({fps:24,frames:100});addSamplePuppet(d);assert.ok(d.mouth.part,'the example has a mouth');
 const end=lipsyncText(d,'papa',{start:10,rate:12});
 assert.deepEqual(d.mouth.keys,[{f:10,shape:'MBP'},{f:12,shape:'A'},{f:14,shape:'MBP'},{f:16,shape:'A'},{f:18,shape:'rest'}]);assert.equal(end,18);
 assert.equal(mouthAt(d,13),'A');assert.equal(mouthAt(d,3),'rest');setMouth(d,3,'O');assert.equal(mouthAt(d,5),'O');
 const rate=48000,samples=new Float32Array(rate);for(let i=rate/4;i<rate/2;i++)samples[i]=Math.sin(i/8);for(let i=rate/2;i<rate*3/4;i++)samples[i]=.5*Math.sin(i/8);
 const levels=audioLevels(samples,rate,24);assert.equal(levels.length,24);assert.ok(levels[2]===0&&levels[8]>.6&&levels[14]>.3&&levels[14]<.4);
 const e=createCutout({fps:24,frames:48});lipsyncLevels(e,levels);
 assert.equal(mouthAt(e,3),'rest');assert.equal(mouthAt(e,9),'A');assert.equal(mouthAt(e,15),'O');assert.equal(mouthAt(e,23),'rest');
});

test('cut-out file: round trip, checked values, broken parents cut', () => {
 const d=createCutout({fps:12,frames:30});addSamplePuppet(d);const arm=d.parts.find(p=>p.name==='Bras droit');
 setKey(d,arm.id,'rot',0,0);setKey(d,arm.id,'rot',20,-80);setInterpolation(d,arm.id,0,'easeOut');lipsyncText(d,'oui');
 const back=readCutout(JSON.parse(JSON.stringify(d)));assert.deepEqual(back,d);
 assert.throws(()=>readCutout({schema:'x'}),/invalide/);
 const bad=JSON.parse(JSON.stringify(d));bad.parts[0].parent=bad.parts[1].id;bad.parts[0].kind='laser';bad.parts[1].image='javascript:alert(1)';bad.tracks[arm.id].rot[0].v='NaN';
 const r=readCutout(bad);assert.equal(r.parts.length,d.parts.length-1);assert.ok(r.parts.every(p=>!p.image));
 assert.equal(r.tracks[arm.id].rot.length,1);assert.equal(r.schema,CUTOUT_SCHEMA);
});

test('camera (WA.05): pan, zoom, roll, multiplane parallax, picking through the camera', () => {
 const d=createCutout({width:1000,height:500,frames:50});const cam=ensureCamera(d);assert.equal(ensureCamera(d),cam,'one camera');
 const near2=(a,b)=>{near(a[0],b[0]);near(a[1],b[1])};
 near2(apply(viewMatrix(d,0),[123,45]),[123,45]);
 cam.sx=2;near2(apply(viewMatrix(d,0),[500,250]),[500,250]);near2(apply(viewMatrix(d,0),[600,250]),[700,250]);
 cam.sx=1;cam.x=600;near2(apply(viewMatrix(d,0),[600,250]),[500,250]);
 near2(apply(viewMatrix(d,0,0),[600,250]),[600,250]);near2(apply(viewMatrix(d,0,.5),[600,250]),[550,250]);
 cam.x=500;cam.rot=90;near2(apply(viewMatrix(d,0),[600,250]),[500,150]);cam.rot=0;
 const sky=addPart(d,{name:'Ciel',w:100,h:100,x:100,y:100,parallax:0}),hero=addPart(d,{name:'Héros',w:100,h:100,x:100,y:100});
 cam.x=700;
 assert.equal(hitTest(d,0,[100,100],{view:true})?.id,sky.id,'the sky stays on screen');
 assert.equal(hitTest(d,0,[100,100])?.id,hero.id,'without the camera, the sheet as it is');
 assert.equal(hitTest(d,0,[-100,100],{view:true})?.id,hero.id,'the hero went left, off screen');near2(apply(worldMatrices(d,0,{view:true}).get(hero.id),[0,0]),[-100,100]);
 assert.throws(()=>setParent(d,hero.id,cam.id),/caméra/);assert.throws(()=>addPart(d,{parent:cam.id}),/caméra/);
});

test('shots (WA.05): a new shot is a cut, camera keys never cross it', () => {
 const d=createCutout({frames:48});const cam=ensureCamera(d);
 setKey(d,cam.id,'x',0,0);setKey(d,cam.id,'x',20,200);setKey(d,cam.id,'x',24,1000);setKey(d,cam.id,'x',40,1400);
 near(poseOf(d,cam.id,22).x,600,1e-9);
 addShot(d,24,'Gros plan');assert.deepEqual(d.shots.map(s=>s.f),[0,24]);assert.deepEqual(shotAt(d,30),{index:1,f:24,end:47,name:'Gros plan'});
 near(poseOf(d,cam.id,22).x,200);near(poseOf(d,cam.id,23).x,200);near(poseOf(d,cam.id,24).x,1000);near(poseOf(d,cam.id,32).x,1200);
 addShot(d,44);near(poseOf(d,cam.id,46).x,1400,1e-9);
 assert.equal(removeShot(d,0),false,'the first shot stays');assert.equal(removeShot(d,24),true);near(poseOf(d,cam.id,22).x,600);
 setFrames(d,40);assert.deepEqual(d.shots.map(s=>s.f),[0]);
});

test('cut-out file (WA.05): camera, shots and parallax round trip; WA.04 files still open', () => {
 const d=createCutout();addSampleSet(d);addSamplePuppet(d);const cam=ensureCamera(d);setKey(d,cam.id,'sx',10,1.5);addShot(d,12,'Plan 2');
 const back=readCutout(JSON.parse(JSON.stringify(d)));assert.deepEqual(back,d);
 assert.deepEqual(back.parts.filter(p=>p.parallax!==1).map(p=>[p.name,p.parallax]),[['Ciel',0],['Collines',.4],['Buisson',1.6]]);
 const old=JSON.parse(JSON.stringify(d));delete old.shots;old.parts=old.parts.filter(p=>p.kind!=='camera').map(({parallax,...p})=>p);delete old.tracks[cam.id];
 const r=readCutout(old);assert.deepEqual(r.shots,[{f:0,name:'Plan 1'}]);assert.ok(r.parts.every(p=>p.parallax===1));assert.equal(r.parts.some(p=>p.kind==='camera'),false);
 const twice=JSON.parse(JSON.stringify(d));twice.parts.push({...twice.parts.find(p=>p.kind==='camera'),id:'cam2'});twice.parts.find(p=>p.name==='Torse').parent=cam.id;
 const t=readCutout(twice);assert.equal(t.parts.filter(p=>p.kind==='camera').length,1,'one camera only');assert.equal(t.parts.find(p=>p.name==='Torse').parent,null);
});

test('sound tracks (WA.06): place, move, lipsync from the track, attack marks, file', async () => {
 const {addSound,moveSound,removeSound,soundEnd,lipsyncSound,soundMarks}=await import('../public/js/cutout-model.js');
 const d=createCutout({fps:24,frames:60});addSamplePuppet(d);
 const levels=[0,0,0,0,1,.9,.8,.1,0,0,0,0,.6,.5,0,0];
 const s=addSound(d,{name:'voix.wav',levels,start:10,volume:3});assert.equal(s.volume,2,'volume up to 200 %');assert.equal(soundEnd(d),26);
 assert.deepEqual(soundMarks(levels),[4,12]);
 lipsyncSound(d,s.id);assert.equal(mouthAt(d,9),'rest');assert.equal(mouthAt(d,14),'A');assert.equal(mouthAt(d,22),'O');
 moveSound(d,s.id,-5);assert.equal(s.start,0);moveSound(d,s.id,999);assert.equal(s.start,59);
 const back=readCutout(JSON.parse(JSON.stringify({...d,sounds:[...d.sounds,{id:'x',name:'pas de niveaux'}]})));assert.deepEqual(back.sounds,d.sounds);
 assert.equal(removeSound(d,s.id),true);assert.equal(soundEnd(d),0);
});

test('effects (WA.08): deterministic particles, lightning, opacity, blend, blur, colour key, file', async () => {
 const {particles,lightning,setFx,FX}=await import('../public/js/cutout-model.js');
 const d=createCutout({fps:24,frames:96});
 const fire=addPart(d,{kind:'fx',fx:{type:'fire',start:12},blend:'add',blur:3});
 assert.deepEqual(particles(d,fire,10),[],'nothing before its start');
 const a=particles(d,fire,48),b=particles(d,fire,48);assert.deepEqual(a,b,'same frame, same particles');assert.ok(a.length>30&&a.length<80);
 assert.ok(a.reduce((n,p)=>n+p.y,0)/a.length<-20,'fire goes up');
 setFx(fire,'end',24);assert.ok(particles(d,fire,90).length===0,'stopped emitting, all gone');
 setFx(fire,'type','sparks');assert.equal(fire.fx.speed,FX.sparks.speed);
 const late=particles(d,{...fire,fx:{...fire.fx,end:0}},60);assert.ok(late.some(p=>p.vy>0),'sparks fall');
 const rain=addPart(d,{kind:'fx',w:1000,h:600,fx:{type:'rain'}}),drops=particles(d,rain,30);
 assert.ok(Math.max(...drops.map(p=>p.x))-Math.min(...drops.map(p=>p.x))>700,'rain covers the width');
 const boom=addPart(d,{kind:'fx',fx:{type:'explosion',start:24}});assert.equal(particles(d,boom,24).length,FX.explosion.burst);assert.equal(particles(d,boom,80).length,0);
 const bolt=addPart(d,{kind:'fx',w:100,h:400,fx:{type:'lightning'}});
 const strikes=Array.from({length:96},(_,f)=>lightning(d,bolt,f));assert.ok(strikes.some(Boolean)&&strikes.some(s=>!s),'lightning flickers');
 const one=strikes.find(Boolean);assert.equal(one[0].pts.length,13);near(one[0].pts[0][1],-200);near(one[0].pts.at(-1)[1],200);
 assert.deepEqual(lightning(d,bolt,10),lightning(d,bolt,11),'a bolt holds 2 frames');
 const img=addPart(d,{kind:'image',image:'data:image/png;base64,AAAA',key:{color:'#00b140',tolerance:2},op:.5});assert.deepEqual(img.key,{color:'#00b140',tolerance:1});
 setKey(d,img.id,'op',0,0);setKey(d,img.id,'op',10,1);near(poseOf(d,img.id,5).op,.5);
 const back=readCutout(JSON.parse(JSON.stringify(d)));assert.deepEqual(back,d);
 const bad=JSON.parse(JSON.stringify(d));bad.parts[0].blend='laser';bad.parts[0].fx.type='nuke';bad.parts[0].fx.rate=1e9;
 const r=readCutout(bad).parts[0];assert.equal(r.blend,'normal');assert.equal(r.fx.type,'fire');assert.equal(r.fx.rate,2000);
});
