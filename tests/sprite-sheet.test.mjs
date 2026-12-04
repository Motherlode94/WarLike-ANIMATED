import test from 'node:test';
import assert from 'node:assert/strict';
import {gridFor,holdRuns,spriteAnimation,checkSpriteAnimation,cellAt,LIMITS} from '../public/js/sprite-sheet.js';

test('sprite sheet: grid, held frames, Engine component', () => {
 assert.deepEqual(gridFor(1),{columns:1,rows:1});assert.deepEqual(gridFor(10),{columns:4,rows:3});assert.throws(()=>gridFor(5000),/4096/);
 const frames=['a','a','b','c','c','c','a'];assert.deepEqual(holdRuns(frames.length,(i,j)=>frames[i]===frames[j]),[{frame:0,hold:2},{frame:2,hold:1},{frame:3,hold:3},{frame:6,hold:1}]);
 const grid=gridFor(7),a=spriteAnimation([{name:'idle',fps:12,holds:[2,1,3,1]},{name:'idle',fps:12,loop:false,holds:[1,1,1]}],grid);
 assert.deepEqual(a.clips.map(c=>[c.name,c.grid.sequence,c.grid.durations,c.loop]),[['idle',[0,1,2,3],[2,1,3,1],true],['idle 2',[4,5,6],[1,1,1],false]]);
 assert.equal(a.activeClip,'idle');assert.deepEqual(a.grid,a.clips[0].grid);assert.deepEqual(checkSpriteAnimation(a),[]);
 // At 12 images/s: cell 0 for 2 frames, then 1, then 2 for 3 frames, then 3; the loop starts again.
 assert.deepEqual([0,1,2,3,4,5,6,7,8].map(f=>cellAt(a.clips[0],f/12+1e-6)),[0,0,1,2,2,2,3,0,0]);
 assert.equal(cellAt(a.clips[1],10),6,'no loop: the last cell stays');
 assert.throws(()=>spriteAnimation([{name:'long',fps:24,holds:Array(LIMITS.perClip+1).fill(1)}],gridFor(300)),/256/);
 const broken=structuredClone(a);broken.clips[0].grid.durations[0]=0;broken.clips[1].grid.sequence[0]=99;assert.equal(checkSpriteAnimation(broken).length,2);
});
