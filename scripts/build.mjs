// Builds dist/: the site, three.js (MIT) and the few three.js add-ons it uses, and Cloudflare Pages headers.
// The import map is an inline script: its SHA-256 goes into the Content-Security-Policy (no inline script allowed otherwise).
import {cp,rm,mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const three='node_modules/three/';
await rm('dist',{recursive:true,force:true});
await cp('public','dist',{recursive:true});
await mkdir('dist/vendor/three/build',{recursive:true});
for(const file of ['three.module.js','three.core.js'])await cp(three+'build/'+file,'dist/vendor/three/build/'+file);
for(const file of ['loaders/GLTFLoader.js','exporters/GLTFExporter.js','controls/OrbitControls.js','controls/TransformControls.js','utils/BufferGeometryUtils.js','utils/SkeletonUtils.js'])
 await cp(three+'examples/jsm/'+file,'dist/vendor/three/examples/jsm/'+file,{recursive:true});
await cp(three+'LICENSE','dist/vendor/three/LICENSE');
const html=await readFile('dist/index.html','utf8');
const importMap=html.match(/<script type="importmap">([\s\S]*?)<\/script>/)?.[1];
if(!importMap)throw Error('index.html : import map introuvable');
const hash=createHash('sha256').update(importMap).digest('base64');
const csp=["default-src 'self'","script-src 'self' 'sha256-"+hash+"'","style-src 'self'","img-src 'self' data: blob:","connect-src 'self' blob: data:","worker-src 'self' blob:","object-src 'none'","base-uri 'none'","frame-ancestors 'none'","form-action 'self'"].join('; ');
await writeFile('dist/_headers',['/*','  X-Content-Type-Options: nosniff','  Referrer-Policy: strict-origin-when-cross-origin','  X-Frame-Options: DENY','  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()','  Content-Security-Policy: '+csp,''].join('\n'));
console.log('WarLike ANIMATED : dist prêt (CSP import map sha256-'+hash+')');
