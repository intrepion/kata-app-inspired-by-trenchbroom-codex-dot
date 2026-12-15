const fs=require('node:fs'),vm=require('node:vm'),A=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const ts=require('typescript'),{createInstrumenter}=require('istanbul-lib-instrument'),{createFileCoverage}=require('istanbul-lib-coverage');
process.chdir(path.resolve(__dirname,'..'));
const head=require('node:child_process').execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
A.match(head,/^[a-f0-9]{40}$/);
const html=fs.readFileSync('index.html','utf8');A.match(html,/<script[^>]+src="(?:\.\/)?src\/app.js"/);
const names=['src/app.ts','src/model.ts','src/renderer.ts','src/solid-renderer.ts','scripts/dev.mjs'],codes={},maps={};
for(const name of names){const i=createInstrumenter({esModules:true,coverageGlobalScope:'globalThis',coverageGlobalScopeFunc:false,parserPlugins:name.endsWith('.ts')?['typescript']:[]});
 const ins=i.instrumentSync(fs.readFileSync(name,'utf8'),name);maps[name]=i.lastFileCoverage();codes[name.replace(/\.ts$/,'.js')]=name.endsWith('.ts')?ts.transpileModule(ins,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText:ins;}
const snapshots=[];
async function makeRealm(globals){
 const c=vm.createContext({console:{log(){}},structuredClone,URL,URLSearchParams,Blob,...globals}),modules=new Map;
 const processModule=async id=>{
  if(modules.has(id))return modules.get(id);
  let m;
  if(id.startsWith('node:')){const fake=id==='node:http'||id==='node:fs';A.ok(fake?Object.hasOwn(globals.modules??{},id):['node:fs/promises','node:path'].includes(id),id);const exports=fake?globals.modules[id]:require(id);const ks=[...new Set([...Object.keys(exports),'default'])];m=new vm.SyntheticModule(ks,function(){for(const k of ks)this.setExport(k,k==='default'?exports:exports[k]);},{context:c,identifier:id});}
  else{A.ok(codes[id],id);m=new vm.SourceTextModule(codes[id],{context:c,identifier:id,initializeImportMeta(meta){meta.url=pathToFileURL(path.resolve(id)).href;}});}
  modules.set(id,m);return m;
 };
 return {c,namespace:id=>modules.get(id).namespace,async start(id){const m=await processModule(id);await m.link((name,ref)=>processModule(name.startsWith('node:')?name:path.posix.normalize(path.posix.join(path.posix.dirname(ref.identifier),name))));await m.evaluate({timeout:40000});return m.namespace;},capture:()=>snapshots.push(c.__coverage__)};
}
function graphics(mode){
 let next=1;const draws=[],uploads=[];
 const gl={drawArrays:(...a)=>draws.push(a),bufferData:(t,b)=>{A.ok(b.every(Number.isFinite));uploads.push(b.length);},getShaderParameter:()=>mode!=='compile-fail',getProgramParameter:()=>mode!=='link-fail',getAttribLocation:(_,n)=>n==='position'?0:1};
 for(const name of 'VERTEX_SHADER FRAGMENT_SHADER COMPILE_STATUS LINK_STATUS COLOR_BUFFER_BIT DEPTH_BUFFER_BIT DEPTH_TEST LEQUAL ARRAY_BUFFER FLOAT DYNAMIC_DRAW TRIANGLES LINES'.split(' '))gl[name]=next++;
 for(const name of 'createShader createProgram createBuffer'.split(' '))gl[name]=()=>({});
 for(const name of 'shaderSource compileShader attachShader linkProgram deleteShader viewport clearColor clearDepth clear enable depthFunc useProgram bindBuffer enableVertexAttribArray vertexAttribPointer'.split(' '))gl[name]=()=>{};
 return {gl,draws,uploads};
}
async function app(opts={}){
 const ids=new Map, hits=new Map, g=graphics(opts.gl), downloads=[];
 let saved=opts.saved??null,blob,writable=opts.writable!==false,stamp=0;
 let canvasOps=0;
 const ctx=Object.fromEntries('beginPath closePath drawImage fill fillRect fillText lineTo moveTo setLineDash setTransform stroke strokeRect'.split(' ').map(n=>[n,()=>{canvasOps++;}]));
 const attrs=s=>Object.fromEntries([...s.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)].map(m=>[m[1],m[2]??'']));
 class E{
 constructor(tag,a={}){this.tagName=tag.toUpperCase();this.dataset={};this.style={};this.attrs={...a};this.value=a.value||'';this.checked='checked' in a;this.files=[];this.children=[];this.textContent='';this.classes=new Set;
  this.classList={toggle:(k,p)=>p?this.classes.add(k):this.classes.delete(k)};this.events=new Map;this.hidden='hidden' in a;
  for(const [k,v] of Object.entries(a))if(k.startsWith('data-'))this.dataset[k.slice(5)]=v;}
 setAttribute(k,v){this.attrs[k]=String(v);}
 click(){if(this.tagName==='A'){downloads.push({name:this.download,blob});return;}return this.onclick?.();}
 focus(){doc.activeElement=this;}
 append(...kids){this.children.push(...kids);}
 replaceChildren(...kids){this.children=[...kids];}
 remove(){} setPointerCapture(){}
 showModal(){this.open=true;} close(){if(this.open){this.open=false;this.events.get('close')?.({target:this});}}
 querySelector(s){A.equal(s,':first-child');return this.children[0];}
 get lastElementChild(){return this.children.at(-1);}
 closest(sel){return sel.toUpperCase()===this.tagName?this:null;}
 addEventListener(n,f){A.ok(!this.events.has(n));this.events.set(n,f);}
 fire(n,e={}){let stop=false;const f=this.events.get(n);A.ok(f,'missing '+n);f({target:this,preventDefault(){stop=true},...e});return stop;}
 getContext(t){if(t==='webgl')return opts.gl==='off'?null:g.gl;A.equal(t,'2d');return ctx;}
 getBoundingClientRect(){return {left:0,top:0,width:800,height:600};}
 }
 const all=[...html.matchAll(/<([\w-]+)([^>]+)>/g)].map(m=>{const a=attrs(m[2]),e=new E(m[1],a);if(a.id)ids.set(a.id,e);return e;});
 const doc=new E('document');Object.assign(doc,{getElementById:n=>ids.get(n),createElement:t=>new E(t),createTextNode:t=>({textContent:t}),activeElement:new E('body'),body:new E('body'),
 querySelector(s){A.equal(s,'dialog[open]');return all.find(e=>e.tagName==='DIALOG'&&e.open)??null;},querySelectorAll:s=>{A.equal(s,'[data-close]');return all.filter(e=>'close'in e.dataset);}});
 ids.get('selected-material').append(new E('span'),new E('span'));
 const realm=await makeRealm({document:doc,window:{devicePixelRatio:opts.ratio??2},Element:E,HTMLElement:E,crypto:{randomUUID:()=>String(++stamp).padStart(12,'0')},
 localStorage:{getItem(){if(opts.readFailure)throw Error('storage');return saved;},setItem(k,v){if(!writable)throw Error('storage');saved=v;}},
 ResizeObserver:class{constructor(cb){this.cb=cb;}observe(){}},URL:class extends URL{static createObjectURL(b){blob=b;return 'blob:fixture';}static revokeObjectURL(){}},setTimeout:f=>f()});
 await realm.start('src/app.js');
 const el=n=>{A.ok(ids.has(n),n);return ids.get(n);};
 const click=n=>el(n).click();const status=re=>A.match(el('status').textContent,re);
 const press=(key,x={})=>doc.fire('keydown',{key,...x});
 const change=(n,value)=>{const eln=el(n);eln.value=String(value);return eln.onchange?.({target:eln});};
 const pointer=(id,n,x,y,extra={})=>el(id).fire(n,{pointerId:1,button:0,clientX:x,clientY:y,...extra});
 return {el,click,status,press,change,pointer,doc,realm,downloads,snap:()=>JSON.parse(saved),raw:()=>saved,capture:realm.capture,gl:g,draws:()=>canvasOps};
}
(async()=>{
 const base=await app({gl:'ok'});A.ok(base.draws()>100);A.ok(base.gl.draws.some(x=>x[0]===base.gl.gl.TRIANGLES&&x[2]>0));
 const initial=base.snap();A.ok(initial.objects.length>1);
 base.change('project-name','Harbor Draft');A.equal(base.snap().name,'Harbor Draft');
 base.change('grid-select',32);A.match(base.el('status').textContent,/32 units/);
 base.change('brush-height',3);A.equal(base.el('brush-height').value,'96');base.change('brush-height',136);
 base.click('add-brush');base.click('add-spawn');base.click('add-light');A.equal(base.snap().objects.length,initial.objects.length+3);
 base.click('duplicate-button');A.match(base.snap().objects.at(-1).name,/copy/);
 base.click('delete-button');A.equal(base.snap().objects.length,initial.objects.length+3);
 base.click('undo-button');A.equal(base.snap().objects.length,initial.objects.length+4);
 base.click('redo-button');A.equal(base.snap().objects.length,initial.objects.length+3);
 base.click('focus-button');base.status(/Centered/);base.click('home-button');base.status(/reset/);
 base.click('open-button');base.el('import-text').value='not json';base.click('paste-import');A.ok(base.el('import-error').textContent);
 base.el('import-text').value=JSON.stringify({...initial,name:'Disallowed'});base.click('paste-import');A.ok(base.el('confirm-dialog').open);base.el('confirm-dialog').close();
 A.equal(base.snap().name,'Harbor Draft');
 base.click('open-button');base.el('import-text').value=JSON.stringify({...initial,name:'Accepted'});base.click('paste-import');
 base.click('confirm-replace');A.equal(base.snap().name,'Accepted');
 base.el('file-input').files=[{size:2100000}];await base.el('file-input').onchange({target:base.el('file-input')});A.match(base.el('import-error').textContent,/smaller/);
 base.el('file-input').files=[{size:120,text:async()=>{throw Error('file');}}];await base.el('file-input').onchange({target:base.el('file-input')});A.match(base.el('import-error').textContent,/Could not read/);
 for(const n of ['download-json','download-map','download-obj'])base.click(n);
 const texts=await Promise.all(base.downloads.map(async x=>({name:x.name,text:await x.blob.text()})));
 A.equal(JSON.parse(texts[0].text).name,'Accepted');A.match(texts[1].text,/worldspawn/);A.match(texts[2].text,/^v /m);
 base.click('draw-tool');const before=base.snap().objects.length;
 base.pointer('viewtop','pointerdown',300,250);base.pointer('viewtop','pointermove',380,330);base.pointer('viewtop','pointerup',380,330);A.equal(base.snap().objects.length,before+1);
 base.pointer('viewtop','pointerdown',300,250);base.pointer('viewtop','pointermove',360,300);base.press('Escape');base.status(/cancelled/);A.equal(base.snap().objects.length,before+1);
 base.pointer('view3d','pointerdown',400,300);base.pointer('view3d','pointermove',450,340);base.pointer('view3d','pointerup',450,340);A.equal(base.snap().objects.length,before+1);
 base.pointer('viewtop','wheel',400,300,{deltaY:-100});
 base.click('new-button');base.click('confirm-replace');A.equal(base.snap().objects.length,0);
 base.click('demo-button');base.click('confirm-replace');A.equal(base.snap().objects.length,initial.objects.length);
 base.capture();
 const broken=await app({saved:'invalid',gl:'compile-fail'});broken.status(/preserved/);A.equal(broken.raw(),'invalid');A.equal(broken.gl.draws.length,0);broken.click('new-button');broken.click('confirm-replace');A.equal(broken.snap().objects.length,0);broken.capture();
 const denied=await app({writable:false,gl:'link-fail'});denied.click('add-brush');denied.status(/Autosave unavailable/);A.equal(denied.gl.draws.length,0);denied.capture();
 const fallback=await app({saved:JSON.stringify(initial),gl:'off'});fallback.status(/Restored/);A.equal(fallback.snap().name,initial.name);fallback.capture();
 const preview=async(args,wanted)=>{
  const realm=await makeRealm({process:{cwd:()=>process.cwd(),argv:['node','scripts/dev.mjs',...args]},modules:{
   'node:http':{createServer(handler){this.handler=handler;return{listen(p,h,cb){A.deepEqual([p,h],wanted);cb();}};}},
   'node:fs':{createReadStream:(p)=>({pipe(res){res.end(fs.readFileSync(p));}})}
  }});
  await realm.start('scripts/dev.mjs');
  const get=async(url)=>new Promise(resolve=>{let code,headers;realm.c.modules['node:http'].handler({url},{
   writeHead(n,next){code=n;headers=next;},end(body){resolve({code,headers,body});}
  });});
  for(const [url,status] of [['/',200],['/style.css',200],['/icon.svg',200],['/missing',404],['/src',404],['/.gitignore',403]])A.equal((await get(url)).code,status);
  const license=await get('/LICENSE');A.equal(license.code,200);
  A.equal(license.headers['Content-Type'],'application/octet-stream');A.match(license.body.toString(),/MIT License/);
  realm.capture();
 };
 await preview(['--port','0','--host','127.0.0.1'],[0,'127.0.0.1']);
 await preview([],[4173,'127.0.0.1']);
 const ui=await app({gl:'off'});
 const baseCount=ui.snap().objects.length;
 ui.change('object-name','Renamed block');A.ok(ui.snap().objects.some(x=>x.name==='Renamed block'));
 ui.change('pos-x','64');A.equal(ui.snap().objects.find(x=>x.name==='Renamed block').x,64);
 ui.change('dim-h','');A.match(ui.el('status').textContent,/finite|number|valid/i);A.ok(ui.snap().objects.find(x=>x.name==='Renamed block').h>0);
 ui.change('dim-h',-1);A.ok(ui.snap().objects.find(x=>x.name==='Renamed block').h>0);
 const clay=ui.el('materials').children.find(e=>e.dataset.material==='clay');A.ok(clay);clay.click();A.equal(ui.snap().objects.find(x=>x.name==='Renamed block').material,'clay');
 ui.click('add-spawn');A.equal(ui.el('selection-type').textContent,'SPAWN');clay.click();ui.status(/New brushes/);
 for(const [key,field,delta] of [['ArrowLeft','x',-16],['ArrowRight','x',16],['ArrowUp','y',-16],['ArrowDown','y',16]]){
   const before=ui.snap().objects.at(-1)[field];A.ok(ui.press(key));A.equal(ui.snap().objects.at(-1)[field],before+delta);
 }
 A.equal(ui.press('Delete',{target:ui.el('project-name')}),false);A.equal(ui.snap().objects.length,baseCount+1);
 A.equal(ui.press('d',{metaKey:true}),true);A.equal(ui.snap().objects.length,baseCount+2);
 A.equal(ui.press('z',{ctrlKey:true}),true);A.equal(ui.snap().objects.length,baseCount+1);
 A.equal(ui.press('z',{ctrlKey:true,shiftKey:true}),true);A.equal(ui.snap().objects.length,baseCount+2);
 A.equal(ui.press('z',{ctrlKey:true}),true);A.equal(ui.press('y',{ctrlKey:true}),true);
 A.equal(ui.press('s',{ctrlKey:true}),true);A.equal(JSON.parse(await ui.downloads.at(-1).blob.text()).objects.length,baseCount+2);
 A.equal(ui.press('Backspace'),true);A.equal(ui.snap().objects.length,baseCount+1);
 ui.press('+');A.equal(ui.snap().objects.length,baseCount+2);ui.press('f');ui.status(/Centered/);
 ui.press('b');A.match(ui.el('top-mode').textContent,/DRAW/);ui.press('v');A.match(ui.el('top-mode').textContent,/SELECT/);
 ui.click('help-button');A.ok(ui.el('help-dialog').open);ui.press('+');A.equal(ui.snap().objects.length,baseCount+2);ui.el('help-dialog').close();
 ui.click('about-button');A.ok(ui.el('about-dialog').open);ui.el('about-dialog').close();
 ui.pointer('viewtop','pointerdown',140,135,{button:2});A.equal(ui.snap().objects.length,baseCount+2);
 ui.pointer('viewtop','pointerdown',400,300,{button:1});ui.pointer('viewtop','pointermove',460,345);ui.pointer('viewtop','pointerup',460,345);A.equal(ui.snap().objects.length,baseCount+2);
 ui.pointer('viewtop','pointerdown',400,300);ui.pointer('viewtop','pointermove',460,345,{pointerId:2});ui.pointer('viewtop','lostpointercapture',460,345);ui.status(/cancelled/);
 const beforeFile=ui.snap();ui.el('file-input').files=[];await ui.el('file-input').onchange({target:ui.el('file-input')});A.deepEqual(ui.snap(),beforeFile);
 ui.el('file-input').files=[{size:150,text:async()=>JSON.stringify({...initial,name:'File scene'})}];await ui.el('file-input').onchange({target:ui.el('file-input')});ui.click('confirm-replace');A.equal(ui.snap().name,'File scene');

 // Empty scenes keep the inspector and keyboard operations inert; canceled replacement
 // retains the current editor and Undo can recover a confirmed replacement.
 ui.click('new-button');ui.el('confirm-dialog').close();
 A.equal(ui.snap().name,'File scene');
 ui.click('new-button');ui.click('confirm-replace');
 const empty=ui.snap();A.deepEqual(empty.objects,[]);
 ui.change('object-name','Ignored');ui.change('pos-x',64);
 ui.click('duplicate-button');ui.click('delete-button');ui.click('focus-button');
 A.equal(ui.press('ArrowLeft'),false);
 A.deepEqual(ui.snap(),empty);
 ui.click('undo-button');A.equal(ui.snap().name,'File scene');
 ui.click('redo-button');A.deepEqual(ui.snap(),empty);

 ui.capture();

 // Small imported scenes make the selected-object and viewport assertions exact.
 const single={...initial,name:'One brush',objects:[{...initial.objects.find(x=>x.type==='brush'),id:'single',name:'Only block',x:-48,y:-48,z:0,w:96,d:96,h:96}]};
 const one=await app({saved:JSON.stringify(single),ratio:0,gl:'ok'});
 A.equal(one.el('scene-count').textContent,'1 object');
 A.equal(one.el('view3d').width,800);
 A.equal(one.el('selection-type').textContent,'BRUSH');
 const beforeMove=one.snap();
 one.click('undo-button');one.click('redo-button');
 one.change('project-name',beforeMove.name);
 A.deepEqual(one.snap(),beforeMove);
 one.change('object-name','   ');one.status(/Object names must/);
 A.deepEqual(one.snap(),beforeMove);
 one.click('confirm-replace');A.deepEqual(one.snap(),beforeMove);
 one.doc.fire('pointerdown');
 one.pointer('viewtop','pointerdown',400,300);
 one.doc.fire('pointerdown',{target:one.el('viewtop')});
 one.pointer('viewtop','pointermove',401,301);
 one.press('Delete');A.equal(one.snap().objects.length,1);
 one.pointer('viewtop','pointerup',460,340,{pointerId:2});
 one.pointer('viewtop','pointermove',460,340);
 one.pointer('viewtop','pointerup',460,340);
 one.status(/Object moved on the grid/);
 A.notEqual(one.snap().objects[0].x,beforeMove.objects[0].x);
 one.pointer('viewtop','pointerdown',15,15);
 one.pointer('viewtop','pointermove',30,30);
 one.doc.fire('pointerdown',{target:one.el('project-name')});one.status(/cancelled/);
 one.pointer('viewtop','lostpointercapture',30,30);
 one.pointer('view3d','pointerdown',10,10);
 one.pointer('view3d','pointermove',11,11);
 one.pointer('view3d','pointerup',11,11);one.status(/Selection cleared/);
 one.el('brush-height').value='0';
 one.click('add-brush');A.equal(one.snap().objects.at(-1).h,96);
 one.click('delete-button');
 one.click('undo-button');
 one.change('grid-select',64);one.change('brush-height',16);
 A.equal(one.el('brush-height').value,'64');

 const spawn={id:'start',type:'spawn',name:'Start here',x:0,y:0,z:0};
 const marker=await app({saved:JSON.stringify({...single,objects:[spawn]}),gl:'off'});
 marker.pointer('view3d','pointerdown',400,376);
 marker.pointer('view3d','pointerup',400,376);marker.status(/Selected Start here/);
 marker.capture();
 const emptyBoot=await app({saved:JSON.stringify({...single,objects:[]}),gl:'off'});
 A.equal(emptyBoot.el('selection-type').textContent,'NONE');
 emptyBoot.click('add-spawn');emptyBoot.click('undo-button');A.equal(emptyBoot.el('selection-type').textContent,'NONE');
 emptyBoot.capture();
 const atEdge=await app({saved:JSON.stringify({...single,objects:[{...single.objects[0],x:4000}]}),gl:'off'});
 atEdge.click('duplicate-button');atEdge.status(/world boundary/);
 A.equal(atEdge.snap().objects.length,1);A.equal(atEdge.el('selection-type').textContent,'BRUSH');atEdge.capture();
 const full={...single,objects:Array.from({length:400},(_,i)=>({...spawn,id:'entity-'+i,x:i%32,y:Math.floor(i/32)}))};
 const limit=await app({saved:JSON.stringify(full),gl:'off'});
 limit.click('add-brush');limit.status(/limited to 400/);
 A.deepEqual(limit.snap(),full);limit.capture();

 // Exercise renderer public defaults and pre-layout events, not hardware output.
 const Viewport=one.realm.namespace('src/renderer.js').Viewport;
 const v=new Viewport(one.el('view3d'));
 A.equal(v.mode,'3d');
 v.draw();v.set(single,'single');A.equal(v.grid,16);
 const canvas=v.canvas,getRect=canvas.getBoundingClientRect.bind(canvas);
 canvas.getBoundingClientRect=()=>({width:0,height:0});v.draw();A.equal(v.width,0);
 canvas.getBoundingClientRect=getRect;v.draw();
 v.line([[0,0],[20,20]],'#ffffff');v.polygon([{x:0,y:0},{x:10,y:0},{x:0,y:10}],'#000000','#ffffff');
 // Two cuboids overlap in projection; the front cuboid must win even
 // when the farther one is visited last.
 v.yaw=0;
 const front={...single.objects[0],id:'front'};
 const rear={...front,id:'rear',y:front.y-200*Math.cos(v.pitch),z:front.z-200*Math.sin(v.pitch)};
 v.set({...single,objects:[front,rear]},null);
 const face=v.polygons.find(p=>p.id==='front');
 const middle=face.points.reduce((sum,p)=>[sum[0]+p.x/face.points.length,sum[1]+p.y/face.points.length],[0,0]);
 A.equal(v.hit(...middle),'front');
 one.capture();

 const tests=fs.readFileSync('tests/tests.js','utf8'), beforePixel=tests.indexOf('const renderCanvas=');
 A.ok(beforePixel>0);A.equal((tests.slice(0,beforePixel).match(/^test\(/gm)||[]).length,39);
 codes['tests/tests.js']=tests.slice(0,beforePixel)+'\nexport {passed,failed};\n';
 const lists=new Map;
 const modelRealm=await makeRealm({crypto:{randomUUID:(()=>{let n=0;return()=>String(++n).padStart(12,'0');})()},document:{createElement:()=>({}),getElementById(id){if(!lists.has(id))lists.set(id,{dataset:{},append(x){if(x.className==='fail')console.error(x.textContent);}});return lists.get(id);}}});
 const rs=await modelRealm.start('tests/tests.js');A.equal(rs.passed,39);A.equal(rs.failed,0);
 const model=modelRealm.namespace('src/model.js');
 A.equal(model.snap(19),16);
 A.equal(model.rectangleBrush({x:0,y:0},{x:32,y:32}).w,32);
 const h=new model.History(single);
 A.equal(h.undo(),false);
 delete modelRealm.c.crypto;
 A.match(model.uid(),/^b-/);
 modelRealm.capture();

 const raw=structuredClone(maps);for(const r of Object.values(raw))A.ok([...Object.values(r.s),...Object.values(r.f),...Object.values(r.b).flat()].every(v=>v===0),'expected zero seeds');for(const realm of snapshots)for(const [n,t] of Object.entries(realm)){
  const r=raw[n];for(const k of ['statementMap','fnMap','branchMap'])A.deepEqual(r[k],structuredClone(t[k]));
  for(const k of ['s','f'])for(const id of Object.keys(r[k]))r[k][id]+=t[k][id];
  for(const id of Object.keys(r.b))r.b[id]=r.b[id].map((v,j)=>v+t.b[id][j]);
 }
 const totals={lines:{covered:0,total:0},branches:{covered:0,total:0}},files={};
 for(const [n,r] of Object.entries(raw)){const sum=createFileCoverage(r).toSummary().data;files[n]={lines:sum.lines,branches:sum.branches};for(const k of Object.keys(totals))for(const a of ['covered','total'])totals[k][a]+=sum[k][a];}
 if(process.argv[2])fs.writeFileSync(path.resolve(process.argv[2]),JSON.stringify(raw));
 console.log(JSON.stringify({head,files,totals},null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
