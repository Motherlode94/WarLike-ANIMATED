// WarLike ANIMATED — retarget a clip from one humanoid to another (WA.09), pure math on [x,y,z,w] quaternions.
// Bone roles and name aliases are those of WarLike Engine (js/core/humanoid-avatar.js, schema warlike.avatar.v1),
// so a clip moved here plays on the same avatars there; a few aliases are added for Quaternius-style rigs.
export const BODY=Object.freeze(['hips','spine','chest','upperChest','neck','head','leftShoulder','leftUpperArm','leftLowerArm','leftHand','rightShoulder','rightUpperArm','rightLowerArm','rightHand','leftUpperLeg','leftLowerLeg','leftFoot','rightUpperLeg','rightLowerLeg','rightFoot']);
const FINGERS=['Thumb','Index','Middle','Ring','Little'],SEGMENTS=['Proximal','Intermediate','Distal'];
export const SLOTS=Object.freeze([...BODY,...['left','right'].flatMap(s=>FINGERS.flatMap(f=>SEGMENTS.map(g=>s+f+g))),'leftToes','rightToes','leftEye','rightEye','jaw']);
/** Without these, a retarget would not read as the same motion. */
export const REQUIRED=Object.freeze(['hips','head','leftUpperArm','leftLowerArm','rightUpperArm','rightLowerArm','leftUpperLeg','leftLowerLeg','rightUpperLeg','rightLowerLeg']);
const ALIASES={hips:['hips','pelvis','hip'],spine:['spine','spine01','spine1','abdomen'],chest:['chest','spine1','spine01','spine2','spine02','upperchest','torso'],upperChest:['upperchest','spine3','spine03'],
 neck:['neck','neck1','neck01'],head:['head'],leftShoulder:['leftshoulder','shoulderl','lshoulder','claviclel'],rightShoulder:['rightshoulder','shoulderr','rshoulder','clavicler'],
 leftUpperArm:['leftupperarm','leftarm','upperarml','arml','lupperarm'],rightUpperArm:['rightupperarm','rightarm','upperarmr','armr','rupperarm'],
 leftLowerArm:['leftlowerarm','leftforearm','forearml','lowerarml','lforearm'],rightLowerArm:['rightlowerarm','rightforearm','forearmr','lowerarmr','rforearm'],
 leftHand:['lefthand','handl','lhand','wristl'],rightHand:['righthand','handr','rhand','wristr'],leftUpperLeg:['leftupperleg','leftupleg','leftthigh','thighl','upperlegl'],rightUpperLeg:['rightupperleg','rightupleg','rightthigh','thighr','upperlegr'],
 leftLowerLeg:['leftlowerleg','leftleg','leftcalf','shinl','calfl','lowerlegl'],rightLowerLeg:['rightlowerleg','rightleg','rightcalf','shinr','calfr','lowerlegr'],leftFoot:['leftfoot','footl','lfoot'],rightFoot:['rightfoot','footr','rfoot'],
 leftToes:['lefttoebase','lefttoes','balll','toel'],rightToes:['righttoebase','righttoes','ballr','toer'],leftEye:['lefteye','eyel'],rightEye:['righteye','eyer'],jaw:['jaw','lowerjaw']};
for(const side of ['left','right'])for(const finger of FINGERS)for(const [i,segment] of SEGMENTS.entries()){
 const p=side==='left'?'l':'r',names=finger==='Little'?['little','pinky']:[finger.toLowerCase()],slot=side+finger+segment;
 ALIASES[slot]=[slot.toLowerCase(),...names.flatMap(n=>[side+'hand'+n+(i+1),n+'0'+(i+1)+p,n+(i+1)+p])];
}
export const boneKey=name=>String(name||'').toLowerCase().replace(/^(?:(?:mixamorig|armature|skeleton)[.:_\s-]*|rig[.:_\s-]+)+/,'').replace(/[^a-z0-9]/g,'');
/** Which bone plays each role (first unambiguous alias match, never a bone twice). */
export function mapHumanoid(names){
 const out={},used=new Set();
 for(const slot of SLOTS)for(const alias of ALIASES[slot]||[]){const hits=names.filter(n=>boneKey(n)===alias&&!used.has(n));if(hits.length===1){out[slot]=hits[0];used.add(hits[0]);break}if(hits.length>1)break}
 return out;
}
export const missingRoles=map=>REQUIRED.filter(s=>!map[s]);

// ---- Quaternions [x,y,z,w] -------------------------------------------------------------------------------------------
export const qmul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
export const qinv=q=>{const n=q[0]**2+q[1]**2+q[2]**2+q[3]**2||1;return [-q[0]/n,-q[1]/n,-q[2]/n,q[3]/n]};
export const qnorm=q=>{const n=Math.hypot(...q)||1;return q.map(v=>v/n)};
export const qrot=(q,v)=>{const t=[2*(q[1]*v[2]-q[2]*v[1]),2*(q[2]*v[0]-q[0]*v[2]),2*(q[0]*v[1]-q[1]*v[0])];return [v[0]+q[3]*t[0]+q[1]*t[2]-q[2]*t[1],v[1]+q[3]*t[1]+q[2]*t[0]-q[0]*t[2],v[2]+q[3]*t[2]+q[0]*t[1]-q[1]*t[0]]};

/**
 * One frame. Each mapped target bone takes the source bone's change of WORLD rotation since its rest pose:
 *   targetWorld = sourceWorld · sourceRestWorld⁻¹ · targetRestWorld
 * then goes back to its parent's space. Unmapped target bones keep their rest rotation.
 * target: {bones:[{name, parent (index or -1), rest (local quaternion)}], parentWorld (quaternion above the root bones)}
 * restWorld: target rest world rotations (by index). source: {world, restWorld} by role.
 * Returns the target local rotations (by index).
 */
export function retargetPose(target,map,source,restWorld){
 const byName=new Map(Object.entries(map).map(([slot,name])=>[name,slot])),world=[],local=[];
 const visit=i=>{if(world[i])return world[i];const b=target.bones[i],up=b.parent>=0?visit(b.parent):target.parentWorld||[0,0,0,1],slot=byName.get(b.name);
  if(slot&&source.world[slot]&&source.restWorld[slot]){world[i]=qnorm(qmul(qmul(source.world[slot],qinv(source.restWorld[slot])),restWorld[i]));local[i]=qnorm(qmul(qinv(up),world[i]))}
  else{local[i]=b.rest;world[i]=qnorm(qmul(up,b.rest))}
  return world[i]};
 target.bones.forEach((_,i)=>visit(i));return local;
}
/** World rest rotations of a bone list. */
export function restWorld(target){const out=[];const visit=i=>out[i]??=qnorm(qmul(target.bones[i].parent>=0?visit(target.bones[i].parent):target.parentWorld||[0,0,0,1],target.bones[i].rest));target.bones.forEach((_,i)=>visit(i));return out}
/** Hips movement: the source's world offset from rest, scaled by the leg length ratio, turned into the target's frame. */
export function hipsOffset(sourceOffset,legRatio,align=[0,0,0,1]){return qrot(align,sourceOffset.map(v=>v*legRatio))}
