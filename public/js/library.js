// WarLike ANIMATED — the project library (WA.11): every animation kept in this browser (IndexedDB), with a thumbnail.
// {id, name, kind: 'draw' | 'cut' | '3d', updated, thumb (data: URL), data (the document), model?/modelName? (3D)}.
const DB='warlike-animated-library',STORE='projects';
let db=null;
const open=()=>db??=new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
async function run(mode,fn){const d=await open();return new Promise((resolve,reject)=>{const t=d.transaction(STORE,mode),r=fn(t.objectStore(STORE));t.oncomplete=()=>resolve(r?.result);t.onerror=()=>reject(t.error)})}
export const KINDS=Object.freeze({draw:'Dessin 2D',cut:'Pantin 2D','3d':'Animation 3D'});
export async function saveProject(p){
 if(!KINDS[p.kind])throw Error('Type de projet inconnu.');const item={...p,id:p.id||'project-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7),name:String(p.name||'Sans titre').trim().slice(0,80)||'Sans titre',updated:Date.now()};
 await run('readwrite',s=>s.put(item));return item;
}
export const getProject=id=>run('readonly',s=>s.get(id));
export const removeProject=id=>run('readwrite',s=>s.delete(id));
/** Every project, most recently changed first (without the heavy data). */
export async function listProjects(){const all=await run('readonly',s=>s.getAll());return all.sort((a,b)=>b.updated-a.updated).map(({data,model,...rest})=>rest)}
export async function duplicateProject(id){const p=await getProject(id);if(!p)throw Error('Projet introuvable.');const {id:_,...copy}=p;return saveProject({...copy,name:p.name+' (copie)'})}
