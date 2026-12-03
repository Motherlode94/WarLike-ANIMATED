// The WarLike Store entry of an exported model: the same fields as the Store's model manifests
// (WarLike Engine assets/free/*/models.json), so the Store lists it, shows its clips and installs its GLB.

const slug=text=>String(text).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60)||'animation';
export const STORE_CATEGORIES=Object.freeze(['Characters','Monsters','Animals','Vehicles','Props','Weapons','Animations']);

/**
 * One manifest entry. `url` is relative to the manifest file, which sits next to the GLB.
 * @param {{name:string,fileName:string,bytes:number,sha256:string,clips:string[],normalizedSize:number[],triangles?:number,
 *  author?:string,license?:string,category?:string,sourceUrl?:string}} model
 */
export function storeEntry(model){
 if(!model?.name||!model.fileName?.endsWith('.glb'))throw Error('Nom et fichier .glb requis.');
 if(!/^[0-9a-f]{64}$/.test(model.sha256||''))throw Error('Empreinte SHA-256 invalide.');
 if(!(model.bytes>0))throw Error('Taille du fichier invalide.');
 const category=STORE_CATEGORIES.includes(model.category)?model.category:'Animations';
 return {
  id:'warlike-animated-'+slug(model.name),name:String(model.name).slice(0,80),category,shape:'glb',url:'./'+model.fileName,
  author:String(model.author||'Auteur non renseigné').slice(0,80),license:String(model.license||'Licence à préciser').slice(0,80),
  pack:'warlike-animated',packName:'WarLike ANIMATED',collection:'Créé avec WarLike ANIMATED',
  ...(model.sourceUrl?{sourceUrl:String(model.sourceUrl)}:{}),
  sha256:model.sha256,animationClips:[...model.clips],bytes:model.bytes,
  normalizedSize:model.normalizedSize.map(v=>Math.round(v*1e6)/1e6),
  ...(Number.isFinite(model.triangles)?{triangles:model.triangles}:{}),
  createdWith:'WarLike ANIMATED'
 };
}
/** The manifest file: a list, as the Store's manifests. */
export const storeManifest=entries=>JSON.stringify(entries,null,1)+'\n';
/** Box size normalised so that the largest side is 1, as the Store's `normalizedSize`. */
export function normalizedSize(size){const m=Math.max(...size);return m>0?size.map(v=>v/m):[1,1,1]}
