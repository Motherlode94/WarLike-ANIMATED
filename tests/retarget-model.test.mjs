import test from 'node:test';
import assert from 'node:assert/strict';
import {mapHumanoid,missingRoles,retargetPose,restWorld,qmul,qinv,qnorm,qrot,hipsOffset,boneKey} from '../public/js/retarget-model.js';

const axis=(deg,[x,y,z])=>{const a=deg*Math.PI/360,s=Math.sin(a);return [x*s,y*s,z*s,Math.cos(a)]};
const same=(a,b)=>{const d=Math.abs(a.reduce((n,v,i)=>n+v*b[i],0));assert.ok(Math.abs(d-1)<1e-9,JSON.stringify([a,b]))};

test('roles: Engine aliases, Mixamo and Quaternius names, nothing used twice', () => {
 const alien=['Root','FootL','Body','Hips','Abdomen','Torso','Neck','Head','ShoulderL','UpperArmL','LowerArmL','ShoulderR','UpperArmR','LowerArmR','UpperLegL','LowerLegL','UpperLegR','LowerLegR','FootR','Pinky1L'];
 const a=mapHumanoid(alien);assert.equal(a.spine,'Abdomen');assert.equal(a.chest,'Torso');assert.equal(a.leftUpperArm,'UpperArmL');assert.equal(a.leftLittleProximal,'Pinky1L');assert.deepEqual(missingRoles(a),[]);
 const mixamo=['mixamorig:Hips','mixamorig:Spine','mixamorig:Spine1','mixamorig:Spine2','mixamorig:Neck','mixamorig:Head','mixamorig:LeftArm','mixamorig:LeftForeArm','mixamorig:LeftHand','mixamorig:RightArm','mixamorig:RightForeArm','mixamorig:LeftUpLeg','mixamorig:LeftLeg','mixamorig:RightUpLeg','mixamorig:RightLeg'];
 const m=mapHumanoid(mixamo);assert.equal(m.leftUpperArm,'mixamorig:LeftArm');assert.equal(m.chest,'mixamorig:Spine1');assert.equal(m.upperChest,undefined,'as in the Engine: Spine2 has no role');assert.equal(boneKey('mixamorig:LeftForeArm'),'leftforearm');
 assert.deepEqual(missingRoles(m),[]);
 assert.deepEqual(missingRoles(mapHumanoid(['Bone','Bone001'])).length,10);
});

test('retarget: same world motion on a skeleton with other rest orientations; unmapped bones stay at rest', () => {
 const src={bones:[{name:'Hips',parent:-1,rest:[0,0,0,1]},{name:'UpperArmL',parent:0,rest:axis(20,[0,1,0])},{name:'LowerArmL',parent:1,rest:[0,0,0,1]}]};
 const tgt={parentWorld:axis(90,[1,0,0]),bones:[{name:'mixamorig:Hips',parent:-1,rest:axis(-90,[1,0,0])},{name:'Helper',parent:0,rest:axis(33,[0,0,1])},{name:'mixamorig:LeftArm',parent:1,rest:axis(90,[0,0,1])},{name:'mixamorig:LeftForeArm',parent:2,rest:axis(-40,[1,0,0])}]};
 const srcRest=restWorld(src),tgtRest=restWorld(tgt),srcMap=mapHumanoid(src.bones.map(b=>b.name)),tgtMap=mapHumanoid(tgt.bones.map(b=>b.name));
 // Source pose: hips turn 30° around Y, the upper arm 45° around X, the forearm 60° around Z (local changes).
 const pose=[qmul(src.bones[0].rest,axis(30,[0,1,0])),qmul(src.bones[1].rest,axis(45,[1,0,0])),qmul(src.bones[2].rest,axis(60,[0,0,1]))];
 const srcWorld=restWorld({bones:src.bones.map((b,i)=>({...b,rest:pose[i]}))});
 const bySlot=values=>Object.fromEntries(Object.entries(srcMap).map(([slot,name])=>[slot,values[src.bones.findIndex(b=>b.name===name)]]));
 const local=retargetPose(tgt,tgtMap,{world:bySlot(srcWorld),restWorld:bySlot(srcRest)},tgtRest);
 const tgtWorld=restWorld({...tgt,bones:tgt.bones.map((b,i)=>({...b,rest:local[i]}))});
 for(const [slot,name] of Object.entries(tgtMap)){const i=tgt.bones.findIndex(b=>b.name===name),j=src.bones.findIndex(b=>b.name===srcMap[slot]);
  same(qnorm(qmul(tgtWorld[i],qinv(tgtRest[i]))),qnorm(qmul(srcWorld[j],qinv(srcRest[j]))))}
 same(local[1],tgt.bones[1].rest);
 // A bone direction defined at rest points where the source's does.
 const dirSrc=qrot(qmul(srcWorld[1],qinv(srcRest[1])),[1,0,0]),dirTgt=qrot(qmul(tgtWorld[2],qinv(tgtRest[2])),[1,0,0]);dirSrc.forEach((v,k)=>assert.ok(Math.abs(v-dirTgt[k])<1e-9));
 const h=hipsOffset([0,.1,0],2,axis(90,[0,0,1]));assert.ok(Math.abs(h[0]+.2)<1e-9&&Math.abs(h[1])<1e-9);
});
