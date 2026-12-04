// WarLike ANIMATED — the « Bibliothèque » window (WA.11): keep the work in progress, reopen, duplicate, delete;
// start a new animation in a style; lay out shots from a template.
import {saveProject,getProject,removeProject,listProjects,duplicateProject,KINDS} from './library.js';
import {STYLES,SHOT_TEMPLATES,drawingInStyle,cutoutInStyle,applyShotTemplate,styleInterpolation} from './presets.js';

const $=id=>document.getElementById(id);
const mode=()=>document.body.classList.contains('mode-2d')?'draw':document.body.classList.contains('mode-cut')?'cut':'3d';
const workspace=kind=>kind==='draw'?globalThis.warlikeDraw:kind==='cut'?globalThis.warlikeCutout:null;
export function wireLibrary(app){
 const dialog=$('library'),say=text=>{$('libStatus').textContent=text};let current={};
 $('libStyle').replaceChildren(...Object.entries(STYLES).map(([k,v])=>new Option(v.name,k)));$('libShots').replaceChildren(...Object.entries(SHOT_TEMPLATES).map(([k,v])=>new Option(v.name,k)));
 const hints=()=>{$('libStyleHint').textContent=STYLES[$('libStyle').value].hint;$('libShotsHint').textContent=SHOT_TEMPLATES[$('libShots').value].hint};$('libStyle').onchange=$('libShots').onchange=hints;hints();
 async function renderList(){
  const list=$('libList'),items=await listProjects();list.replaceChildren();
  if(!items.length){const p=document.createElement('p');p.className='hint';p.textContent='Aucun projet enregistré pour l’instant.';list.append(p);return}
  for(const it of items){const card=document.createElement('article');card.className='lib-card';card.dataset.id=it.id;
   const img=document.createElement('img');img.alt='';if(it.thumb?.startsWith('data:image/'))img.src=it.thumb;
   const name=document.createElement('strong');name.textContent=it.name;const meta=document.createElement('small');meta.textContent=KINDS[it.kind]+' · '+new Date(it.updated).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'});
   const row=document.createElement('div');row.className='row';const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;row.append(b);return b};
   button('Ouvrir',()=>openItem(it.id)).className='primary';button('Dupliquer',async()=>{await duplicateProject(it.id);say('Dupliqué : '+it.name);renderList()});
   button('Supprimer',async()=>{if(!confirm('Supprimer « '+it.name+' » de la bibliothèque ?'))return;await removeProject(it.id);say('Supprimé : '+it.name);renderList()});
   card.append(img,name,meta,row);list.append(card)}
 }
 async function openItem(id){
  const p=await getProject(id);if(!p)return say('Projet introuvable.');
  try{
   if(p.kind==='3d'){await app.setMode('3d');if(p.model)await app.loadModel(p.model.slice(0),p.modelName||'modèle.glb');app.useClips(app.readProject(p.data).clips)}
   else{await app.setMode(p.kind);workspace(p.kind).load(p.data)}
   current={id:p.id,kind:p.kind,name:p.name};$('libName').value=p.name;say('Ouvert : '+p.name);dialog.close();
  }catch(e){say('Ouverture impossible : '+e.message)}
 }
 $('libSave').onclick=async()=>{
  const kind=mode(),name=$('libName').value.trim()||current.name||'Sans titre';let item;
  try{
   if(kind==='3d'){if(!app.model)return say('Ouvre d’abord un modèle 3D.');item={kind,name,data:app.projectData(),model:app.modelBytes,modelName:app.modelName,thumb:app.thumb()}}
   else{const w=workspace(kind);if(!w?.doc)return say('Rien à enregistrer.');item={kind,name,data:JSON.parse(JSON.stringify(w.doc)),thumb:w.thumb()}}
   const same=current.kind===kind&&current.name===name?current.id:undefined;const saved=await saveProject({...item,id:same});current={id:saved.id,kind,name:saved.name};say('Enregistré dans la bibliothèque : '+saved.name);renderList();
  }catch(e){say('Enregistrement impossible : '+e.message)}
 };
 $('libNew').onclick=async()=>{const style=$('libStyle').value,kind=$('libKind').value;await app.setMode(kind);
  workspace(kind).load(kind==='draw'?drawingInStyle(style):cutoutInStyle(style));if(kind==='cut')globalThis.warlikeCutout.styleInterpolation=styleInterpolation(style);
  current={};$('libName').value='';say('Nouveau '+KINDS[kind]+' « '+STYLES[style].name+' »');dialog.close()};
 $('libShotsGo').onclick=async()=>{if(mode()!=='cut')await app.setMode('cut');const cut=globalThis.warlikeCutout;
  try{const shots=applyShotTemplate(cut.doc,$('libShots').value,{interpolation:cut.styleInterpolation||'easeInOut'});cut.change('Plans : '+shots.map(s=>s.name).join(', '));say('Plans appliqués : '+shots.map(s=>s.name).join(', '));dialog.close()}
  catch(e){say(e.message)}};
 $('libraryOpen').onclick=()=>{$('libCurrent').textContent='Atelier ouvert : '+KINDS[mode()];renderList();dialog.showModal()};
 $('libClose').onclick=()=>dialog.close();
 app.library={renderList,openItem};
}
