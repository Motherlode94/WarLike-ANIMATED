import test from 'node:test';
import assert from 'node:assert/strict';
import {STYLES,SHOT_TEMPLATES,drawingInStyle,cutoutInStyle,applyShotTemplate,styleInterpolation} from '../public/js/presets.js';
import {poseOf,cameraOf,shotAt,readCutout} from '../public/js/cutout-model.js';
import {readDrawing,insertDrawing} from '../public/js/draw-model.js';

test('styles: size, cadence, drawings on twos for anime', () => {
 const anime=drawingInStyle('anime');assert.deepEqual([anime.width,anime.height,anime.fps,anime.frames[0].hold],[1920,1080,24,2]);
 insertDrawing(anime,0);assert.equal(anime.frames[1].hold,2,'a new drawing stays on twos');readDrawing(JSON.parse(JSON.stringify(anime)));
 const game=cutoutInStyle('game',{seconds:2});assert.deepEqual([game.width,game.height,game.fps,game.frames],[512,512,12,24]);assert.ok(cameraOf(game));
 assert.equal(styleInterpolation('anime'),'constant');assert.equal(styleInterpolation('nope'),'easeInOut');
 for(const s of Object.values(STYLES))assert.ok(s.name&&s.hint&&s.fps>0);
});

test('shot templates: shots and camera keys, cuts and moves, file round trip', () => {
 for(const t of Object.keys(SHOT_TEMPLATES)){const d=cutoutInStyle('cartoon');applyShotTemplate(d,t);assert.deepEqual(readCutout(JSON.parse(JSON.stringify(d))),d,t)}
 const d=cutoutInStyle('cartoon',{sample:false,seconds:4}),cam=cameraOf(d);
 assert.deepEqual(applyShotTemplate(d,'dialogue').map(s=>[s.f,s.name]),[[0,'Champ'],[32,'Contrechamp'],[63,'Plan large']]);
 assert.ok(poseOf(d,cam.id,20).x<d.width/2&&poseOf(d,cam.id,40).x>d.width/2,'shot / reverse shot');assert.equal(poseOf(d,cam.id,80).sx,1);assert.equal(shotAt(d,70).name,'Plan large');
 applyShotTemplate(d,'reveal');assert.equal(d.shots.length,1);assert.ok(poseOf(d,cam.id,95).sx>1.7&&poseOf(d,cam.id,10).sx===1,'the camera comes closer');
 applyShotTemplate(d,'shake');const xs=[38,39,40,41,42,43].map(f=>Math.round(poseOf(d,cam.id,f).x));assert.ok(new Set(xs).size>3,'the camera shakes: '+xs);
 assert.throws(()=>applyShotTemplate(d,'boom'),/inconnu/);
});
