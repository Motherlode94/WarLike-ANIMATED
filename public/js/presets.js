// WarLike ANIMATED — styles and shot templates (WA.11): plain presets, nothing hidden. A style only sets the size,
// the cadence and how motion is timed; a shot template only writes shots and camera keys. Everything stays editable.
import {createDrawing} from './draw-model.js';
import {createCutout,ensureCamera,addShot,setKey,setInterpolation,addSamplePuppet,addSampleSet} from './cutout-model.js';

export const STYLES=Object.freeze({
 anime:{name:'Anime',width:1920,height:1080,fps:24,hold:2,interpolation:'constant',hint:'24 images/s dessinées « en deux » (12 dessins/s), poses tenues, cadrages de cinéma.'},
 cartoon:{name:'Cartoon',width:1920,height:1080,fps:24,hold:1,interpolation:'easeInOut',hint:'24 images/s « en un », mouvements souples qui accélèrent et ralentissent.'},
 tv:{name:'Série TV (pantin)',width:1280,height:720,fps:24,hold:2,interpolation:'easeInOut',hint:'Format HD léger, pantins animés en douceur, dessin en deux.'},
 film:{name:'Film',width:1920,height:1080,fps:24,hold:1,interpolation:'linear',hint:'Full HD 24 images/s, mouvements réguliers, à affiner à la courbe.'},
 game:{name:'Jeu (sprites)',width:512,height:512,fps:12,hold:1,interpolation:'linear',hint:'Case carrée 512, 12 images/s : prêt pour la feuille de sprites.'},
 social:{name:'Vertical (réseaux)',width:1080,height:1920,fps:30,hold:1,interpolation:'easeInOut',hint:'1080 × 1920, 30 images/s.'}
});
/** A new 2D drawing in a style (every new drawing held `hold` frames). */
export function drawingInStyle(style){const s=STYLES[style]||STYLES.cartoon,doc=createDrawing({width:s.width,height:s.height,fps:s.fps});for(const f of doc.frames)f.hold=s.hold;doc.style=style;return doc}
/** A new puppet animation in a style, with the example set and puppet when `sample`. */
export function cutoutInStyle(style,{sample=true,seconds=4}={}){
 const s=STYLES[style]||STYLES.cartoon,doc=createCutout({width:s.width,height:s.height,fps:s.fps,frames:Math.round(seconds*s.fps)});
 ensureCamera(doc);if(sample){addSampleSet(doc);addSamplePuppet(doc)}doc.style=style;return doc;
}
/** The interpolation a style gives to new keys. */
export const styleInterpolation=style=>(STYLES[style]||STYLES.cartoon).interpolation;

// ---- Shot templates (Pantin 2D): shots and camera keys, over the whole animation ---------------------------------------
export const SHOT_TEMPLATES=Object.freeze({
 reveal:{name:'Présentation du personnage',hint:'Plan large, puis la caméra s’approche doucement.'},
 dialogue:{name:'Dialogue champ / contrechamp',hint:'Trois plans : sur la gauche, sur la droite, puis plan large.'},
 chase:{name:'Poursuite',hint:'La caméra file de gauche à droite (parallaxe des décors), puis gros plan.'},
 shake:{name:'Choc (tremblement)',hint:'Plan fixe, puis la caméra tremble 10 images.'}
});
/** Replaces the shots and the camera keys of a puppet animation with a template. Returns the shots. */
export function applyShotTemplate(doc,template,{interpolation='easeInOut'}={}){
 if(!SHOT_TEMPLATES[template])throw Error('Modèle de plans inconnu : '+template);
 const cam=ensureCamera(doc),W=doc.width,H=doc.height,N=doc.frames,last=N-1,at=u=>Math.min(last,Math.round(u*last));
 doc.tracks[cam.id]={};doc.shots=[{f:0,name:'Plan 1'}];
 const key=(f,x,y,zoom,rot=0,i=interpolation)=>{for(const [p,v] of [['x',x],['y',y],['sx',zoom],['sy',zoom],['rot',rot]])setKey(doc,cam.id,p,f,v);if(i!=='linear')setInterpolation(doc,cam.id,f,i)};
 if(template==='reveal'){doc.shots[0].name='Large puis approche';key(0,W/2,H/2,1);key(at(.25),W/2,H/2,1);key(at(.9),W/2,H*.42,1.8)}
 else if(template==='dialogue'){doc.shots[0].name='Champ';key(0,W*.38,H*.45,1.6,0,'constant');addShot(doc,at(1/3),'Contrechamp');key(at(1/3),W*.62,H*.45,1.6,0,'constant');addShot(doc,at(2/3),'Plan large');key(at(2/3),W/2,H/2,1)}
 else if(template==='chase'){doc.shots[0].name='Travelling';key(0,W*.3,H/2,1.3,0,'linear');key(at(.6),W*.7,H/2,1.3);addShot(doc,at(.6),'Gros plan');key(at(.6),W/2,H*.42,2)}
 else if(template==='shake'){doc.shots[0].name='Choc';const hit=at(.4);key(0,W/2,H/2,1.1,0,'linear');key(hit,W/2,H/2,1.1,0,'linear');
  for(let k=1;k<=10&&hit+k<=last;k++){const a=(11-k)/10*18;key(hit+k,W/2+(k%2?a:-a),H/2+(k%3?-a/2:a/2),1.1,(k%2?1:-1)*a/12,'linear')}}
 return doc.shots;
}
