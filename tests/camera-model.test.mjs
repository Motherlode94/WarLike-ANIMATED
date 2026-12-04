import test from 'node:test';
import assert from 'node:assert/strict';
import {createClip,projectData,readProject} from '../public/js/clip-model.js';
import {setCameraKey,removeCameraKey,setCameraInterpolation,sampleCamera,cameraMove,readCamera,fovFromFocal,focalFromFov,MOVES} from '../public/js/camera-model.js';

const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,a+' ≈ '+b);

test('film camera: focal ↔ field of view, keys, easing', () => {
 near(fovFromFocal(50),26.9915,1e-3);near(focalFromFov(fovFromFocal(85)),85);assert.ok(fovFromFocal(24)>fovFromFocal(200));
 const c=createClip('Plan',{duration:2});assert.equal(sampleCamera(c,1),null);
 setCameraKey(c,0,{p:[0,1,5],target:[0,1,0],focal:35});setCameraKey(c,2,{p:[4,1,5],target:[0,1,0],focal:70});setCameraKey(c,2,{p:[2,1,5],target:[0,1,0],focal:70});
 assert.equal(c.camera.length,2);const m=sampleCamera(c,1);near(m.p[0],1);near(m.focal,52.5);
 setCameraInterpolation(c,0,'easeIn');assert.ok(sampleCamera(c,.5).p[0]<.5*.6);
 setCameraInterpolation(c,0,'constant');near(sampleCamera(c,1.9).p[0],0);
 assert.throws(()=>setCameraKey(c,1,{p:[0,0],target:[0,0,0]}),/invalide/);
 assert.equal(removeCameraKey(c,2),1);assert.equal(removeCameraKey(c,0),1);assert.equal(c.camera,undefined);
});

test('film camera: classic moves start from the current view', () => {
 const c=createClip('Plan',{duration:4}),view={p:[0,2,10],target:[0,2,0],focal:35};
 for(const kind of Object.keys(MOVES)){cameraMove(c,kind,view);const a=sampleCamera(c,0),b=sampleCamera(c,4);assert.deepEqual(a,{...view,p:[...view.p],target:[...view.target]},kind+' starts from the view');
  assert.notDeepEqual(b,a,kind+' moves')}
 cameraMove(c,'dolly',view);near(sampleCamera(c,4).p[2],5.5);
 cameraMove(c,'orbit',view);const end=sampleCamera(c,4).p;near(end[0],10,1e-9);near(end[2],0,1e-9);
 const half=sampleCamera(c,2).p;near(Math.hypot(half[0],half[2]),10,1e-9);
 cameraMove(c,'zoom',view);near(sampleCamera(c,4).focal,70);
 cameraMove(c,'crane',view);near(sampleCamera(c,4).p[1],8);
 cameraMove(c,'truck',view);near(sampleCamera(c,4).p[0],sampleCamera(c,4).target[0]);assert.ok(Math.abs(sampleCamera(c,4).p[0])>3);
});

test('film camera: kept in the project file, checked on reading, dropped without the reader', () => {
 const c=createClip('Plan',{duration:3});cameraMove(c,'dolly',{p:[0,1,6],target:[0,1,0],focal:50});
 const saved=JSON.parse(JSON.stringify(projectData({model:'alien.glb',clips:[c]})));
 assert.deepEqual(readProject(saved,{camera:readCamera}).clips[0].camera,c.camera);
 assert.equal(readProject(saved).clips[0].camera,undefined);
 saved.clips[0].camera.push({t:'x',p:[1,2],target:[0,0,0],focal:-3},{t:9,p:[1,2,3],target:[0,0,0],focal:50});
 const back=readProject(saved,{camera:readCamera}).clips[0].camera;assert.equal(back.length,2);assert.equal(back[1].t,3,'clamped to the clip');
 assert.equal(readCamera('nope',2),undefined);
});
