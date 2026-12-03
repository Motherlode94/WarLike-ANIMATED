import test from 'node:test';
import assert from 'node:assert/strict';
import {createCutout,addPart,setParent,removePart,setKey,keyPart,keyFrames,removeKeys,setInterpolation,editProp,poseOf,worldMatrices,apply,hitTest,movePivot,
 setFrames,mouthAt,setMouth,textToMouths,lipsyncText,audioLevels,lipsyncLevels,addSamplePuppet,readCutout,CUTOUT_SCHEMA} from '../public/js/cutout-model.js';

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
 keyPart(d,p.id,12);assert.equal(Object.keys(d.tracks[p.id]).length,5);
 assert.equal(removeKeys(d,p.id,12),5);setFrames(d,10);assert.deepEqual(keyFrames(d,p.id),[0,6]);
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
