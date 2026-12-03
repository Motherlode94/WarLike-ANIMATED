import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createClip,uniqueClipName,setKey,removeKey,keyTimes,moveKeys,setDuration,sample,trackDescriptors,clipFromTracks,projectData,readProject,PROJECT_SCHEMA} from '../public/js/clip-model.js';
import {storeEntry,storeManifest,normalizedSize} from '../public/js/store-manifest.js';

const q=(deg,axis=2)=>{const a=deg*Math.PI/360,v=[0,0,0,Math.cos(a)];v[axis]=Math.sin(a);return v};

test('keys: set, replace, sort, remove, move, duration', () => {
 const c=createClip('Salut',{duration:2,fps:24});
 setKey(c,'Arm','rotation',1,q(90));setKey(c,'Arm','rotation',0,q(0));setKey(c,'Arm','rotation',1,q(45));
 assert.deepEqual(c.tracks.Arm.rotation.map(k=>k.t),[0,1]);assert.ok(Math.abs(c.tracks.Arm.rotation[1].v[2]-Math.sin(Math.PI/8))<1e-9,'replaced');
 setKey(c,'Root','position',5,[0,1,0]);assert.equal(c.tracks.Root.position[0].t,2,'clamped to the clip');
 assert.deepEqual(keyTimes(c),[0,1,2]);assert.deepEqual(keyTimes(c,'Arm'),[0,1]);
 assert.equal(moveKeys(c,1,1.5,'Arm'),1);assert.deepEqual(keyTimes(c,'Arm'),[0,1.5]);
 assert.equal(removeKey(c,'Arm',0),1);assert.deepEqual(keyTimes(c,'Arm'),[1.5]);
 setDuration(c,1);assert.equal(c.tracks.Arm,undefined,'keys after the end are removed');assert.equal(c.tracks.Root,undefined);
 assert.throws(()=>setKey(c,'Arm','rotation',0,[1,2]),/invalide/);assert.throws(()=>setKey(c,'Arm','color',0,[1]),/inconnue/);
 assert.equal(uniqueClipName([{name:'Marche'},{name:'Marche 2'}],'Marche'),'Marche 3');
});

test('sampling: quaternions are slerped (shortest way), vectors interpolated', () => {
 const c=createClip('T',{duration:1});setKey(c,'B','rotation',0,q(0));setKey(c,'B','rotation',1,q(90));
 const mid=sample(c,'B','rotation',.5);assert.ok(Math.abs(mid[2]-Math.sin(Math.PI/8))<1e-9&&Math.abs(mid[3]-Math.cos(Math.PI/8))<1e-9);
 setKey(c,'B','position',0,[0,0,0]);setKey(c,'B','position',1,[2,0,0]);assert.deepEqual(sample(c,'B','position',.25),[.5,0,0]);
 assert.equal(sample(c,'Other','rotation',0),null);
});

test('three.js tracks both ways; unknown properties are left out', () => {
 const c=createClip('Saut',{duration:1});setKey(c,'Hips','rotation',0,q(0));setKey(c,'Hips','rotation',1,q(30));setKey(c,'Hips','position',.5,[0,1,0]);
 const tracks=trackDescriptors(c);
 assert.deepEqual(tracks.map(t=>t.name).sort(),['Hips.position','Hips.quaternion']);
 const back=clipFromTracks('Saut',1,[...tracks,{name:'Mesh.morphTargetInfluences',times:[0],values:[1]}]);
 assert.deepEqual(back.tracks,c.tracks);
});

test('project file: round trip, invalid values dropped, duplicate names made unique', () => {
 const a=createClip('Idle'),b=createClip('Idle');setKey(a,'Spine','rotation',.5,q(10));
 const data=projectData({model:'alien.glb',clips:[a,b]});assert.equal(data.schema,PROJECT_SCHEMA);
 data.clips[0].tracks.Spine.rotation.push({t:.7,v:['x',0,0,1]});
 const p=readProject(JSON.parse(JSON.stringify(data)));
 assert.deepEqual(p.clips.map(c=>c.name),['Idle','Idle 2']);assert.equal(p.clips[0].tracks.Spine.rotation.length,1);
 assert.throws(()=>readProject({schema:'other'}),/invalide/);
});

test('WarLike Store entry: the fields of the Store manifests', () => {
 const e=storeEntry({name:'Alien dansant',fileName:'alien.glb',bytes:1234,sha256:'a'.repeat(64),clips:['Idle','Danse'],normalizedSize:normalizedSize([2,4,1]),triangles:900,author:'Moi',license:'CC0-1.0',category:'Monsters'});
 for(const key of ['id','name','category','shape','url','author','license','pack','packName','sha256','animationClips','bytes','normalizedSize'])assert.ok(key in e,key);
 assert.equal(e.id,'warlike-animated-alien-dansant');assert.equal(e.shape,'glb');assert.equal(e.url,'./alien.glb');assert.deepEqual(e.normalizedSize,[.5,1,.25]);
 assert.ok(Array.isArray(JSON.parse(storeManifest([e]))));
 assert.throws(()=>storeEntry({name:'x',fileName:'x.glb',bytes:1,sha256:'bad',clips:[],normalizedSize:[1,1,1]}),/SHA-256/);
});

test('page: language, landmarks, import map hashed in the CSP by the build', async () => {
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(html,/<html lang="fr">/);assert.match(html,/<main/);assert.match(html,/type="importmap"/);
 const build=await readFile(new URL('../scripts/build.mjs',import.meta.url),'utf8');
 assert.match(build,/sha256-/);assert.doesNotMatch(build,/unsafe-inline/);
});

import {cubicBezier,ease,setInterpolation,interpolationAt,INTERPOLATIONS} from '../public/js/clip-model.js';
test('WA.02 curves: easing presets, cubic-bezier, constant (stepped), per key', () => {
 assert.equal(cubicBezier([0,0,1,1],.3).toFixed(6),'0.300000');
 assert.ok(cubicBezier([.42,0,1,1],.5)<.5&&cubicBezier([0,0,.58,1],.5)>.5,'ease in slow at first, ease out fast');
 const c=createClip('T',{duration:2,fps:10});setKey(c,'B','position',0,[0,0,0]);setKey(c,'B','position',1,[10,0,0]);setKey(c,'B','position',2,[0,0,0]);
 assert.equal(sample(c,'B','position',.25)[0],2.5,'linear by default');
 assert.equal(setInterpolation(c,'B',0,'easeIn'),1);assert.ok(sample(c,'B','position',.25)[0]<2.5);
 setInterpolation(c,'B',0,'constant');assert.equal(sample(c,'B','position',.99)[0],0,'held until the next key');assert.equal(sample(c,'B','position',1)[0],10);
 setInterpolation(c,'B',1,'bezier',[.1,.9,.2,1]);assert.ok(sample(c,'B','position',1.2)[0]<6,'overshooting start fast');
 assert.deepEqual(interpolationAt(c,'B',1),{interpolation:'bezier',mixed:false,handles:[.1,.9,.2,1]});
 assert.throws(()=>setInterpolation(c,'B',0,'bezier',[2,0,0,1]),/Bézier/);assert.throws(()=>setInterpolation(c,'B',0,'wobble'),/inconnue/);
 assert.deepEqual(INTERPOLATIONS.slice(0,2),['linear','constant']);
});

test('WA.02 export: non-linear curves are baked per frame, the constant hold is exact', () => {
 const c=createClip('T',{duration:1,fps:10});setKey(c,'B','position',0,[0,0,0]);setKey(c,'B','position',1,[10,0,0]);
 assert.deepEqual(trackDescriptors(c)[0].times,[0,1],'linear: just the keys');
 setInterpolation(c,'B',0,'constant');const d=trackDescriptors(c)[0];
 const at=t=>d.values[d.times.findIndex(x=>Math.abs(x-t)<1e-6)*3];
 assert.equal(at(.9999),0);assert.equal(at(1),10);assert.ok(d.times.length>=11);
 const p=readProject(JSON.parse(JSON.stringify(projectData({clips:[c]}))));assert.equal(p.clips[0].tracks.B.position[0].i,'constant','kept in the project file');
});

import {createDrawing,frameCount,drawingAt,startOf,insertDrawing,deleteDrawing,setHold,moveDrawing,makeStroke,addStroke,addLayer,removeLayer,moveLayer,createHistory,commit,undo,redo,readDrawing,DRAW_SCHEMA} from '../public/js/draw-model.js';
test('WA.03 2D: drawings held for frames (on twos), insert, copy, move, delete', () => {
 const d=createDrawing({width:640,height:360,fps:24});
 assert.equal(d.schema,DRAW_SCHEMA);assert.equal(frameCount(d),1);
 const i=insertDrawing(d,0);setHold(d,0,2);setHold(d,i,2);insertDrawing(d,1,{copy:true});
 assert.equal(frameCount(d),6,'three drawings on twos');
 assert.deepEqual([0,1,2,3,4,5].map(f=>drawingAt(d,f).index),[0,0,1,1,2,2]);assert.equal(startOf(d,2),4);
 const id=d.frames[0].id;assert.equal(moveDrawing(d,0,2),2);assert.equal(d.frames[2].id,id);
 deleteDrawing(d,2);assert.equal(d.frames.length,2);
});
test('WA.03 2D: strokes, layers, lock, undo / redo, file round trip', () => {
 const d=createDrawing(),h=createHistory(d),base=d.layers[0].id;
 const s=makeStroke([[10,10,.5],[10.2,10.1,.5],[40,40,1]],{color:'#FF0000',size:8});
 assert.equal(s.points.length,2,'points under 0.75 px merged');assert.equal(s.color,'#ff0000');
 addStroke(d,0,base,s);commit(h,d);
 const top=addLayer(d,'Encrage');top.locked=true;assert.throws(()=>addStroke(d,0,top.id,s),/verrouillé/);top.locked=false;
 addStroke(d,0,top.id,makeStroke([[1,1],[50,50]],{erase:true}));commit(h,d);
 assert.equal(moveLayer(d,top.id,-1),true);assert.equal(d.layers[0].id,top.id);
 const back=undo(h);assert.equal(back.layers.length,1,'undo removes the layer and its stroke');assert.equal(redo(h).layers.length,2);
 const read=readDrawing(JSON.parse(JSON.stringify(d)));assert.equal(read.frames[0].strokes[top.id][0].erase,true);assert.equal(read.layers.length,2);
 assert.equal(removeLayer(read,top.id),true);assert.equal(removeLayer(read,read.layers[0].id),false,'at least one layer');
 assert.throws(()=>readDrawing({schema:'x'}),/invalide/);assert.throws(()=>makeStroke([]),/vide/);
});
