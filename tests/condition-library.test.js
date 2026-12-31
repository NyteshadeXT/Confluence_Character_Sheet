const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const studio=fs.readFileSync('content-studio.js','utf8');
const conditions=fs.readFileSync('content-studio-v048.js','utf8');
const catalog=studio.slice(studio.indexOf('let libraryLoadGeneration'),studio.indexOf('function renderAncestryList'));
const loader=conditions.slice(conditions.indexOf('let conditionLoadState'),conditions.indexOf('function newConditionEditor'));
const bind=conditions.slice(conditions.indexOf('function bindConditionStudio'),conditions.indexOf('installV048Studio();',conditions.indexOf('function bindConditionStudio')));
const startup=studio.slice(studio.lastIndexOf('(async()=>{'));
const entry=(id,active=true)=>({id,name:id[0].toUpperCase()+id.slice(1),is_active:active,definition:{}});
const wait=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {resolve,promise};};
const el=()=>({value:'',checked:true,innerHTML:'',querySelectorAll:()=>[],querySelector:()=>({})});
function setup({auth=Promise.resolve(),rpc,late=false}={}){
 const calls=[],lists={};
 const ctx=vm.createContext({
  window:{},confluenceApi:{rpc:(name)=>{calls.push(name);return rpc?rpc(name):Promise.resolve({data:{conditions:[entry('blinded'),entry('marked',false)]}})}},
  requireGm:()=>auth,identity:el(),show(){},esc:s=>String(s).replace(/</g,'&lt;').replace(/>/g,'&gt;'),
  renderAncestryList(){},renderEssenceList(){},renderPowerList(){},renderEligibility(){},
  editingAncestryId:null,editingEssenceId:null,editingPowerId:null,
  newAncestryEditor(){},newEssenceEditor(){},newPowerEditor(){},
  newConditionEditor(){ctx.renderConditionList()},saveConditionRecord(){},
  conditionSearch:el(),showInactiveConditions:el(),conditionList:el(),newCondition:el(),saveCondition:el(),duplicateCondition:el()
 });
 vm.runInContext('let ancestryRows=[],essenceRows=[],powerRows=[],eligibilityRows=[],conditionRows=[],editingConditionId=null;',ctx);
 vm.runInContext(catalog,ctx);
 const install=()=>vm.runInContext(loader+'\n'+bind+'\nbindConditionStudio();',ctx);
 if(!late)install();
 return {ctx,calls,install,start:()=>vm.runInContext(startup,ctx)};
}
test('startup waits for GM authentication and requests the master catalog exactly once',async()=>{
 const auth=wait(),{ctx,calls,start}=setup({auth:auth.promise});
 assert.match(ctx.conditionList.innerHTML,/Loading Conditions/);assert.deepEqual(calls,[]);
 const initial=start();assert.deepEqual(calls,[]);
 auth.resolve();await initial;
 assert.deepEqual(calls,['gm_get_system_catalog']);
 assert.match(ctx.conditionList.innerHTML,/Blinded/);assert.match(ctx.conditionList.innerHTML,/Marked/);
 ctx.showInactiveConditions.checked=false;ctx.renderConditionList();
 assert.match(ctx.conditionList.innerHTML,/Blinded/);assert.doesNotMatch(ctx.conditionList.innerHTML,/Marked/);
});
test('late condition script hydrates the already loaded master catalog without another request',async()=>{
 const {ctx,calls,start,install}=setup({late:true});
 await start();install();
 assert.deepEqual(calls,['gm_get_system_catalog']);assert.match(ctx.conditionList.innerHTML,/Blinded/);
});
test('catalog refresh updates conditions without resetting an open editor',async()=>{
 let next=[entry('blinded')];
 const {ctx,start}=setup({rpc:async()=>({data:{conditions:next}})});
 await start();vm.runInContext("editingConditionId='blinded'",ctx);
 next=[entry('blinded'),entry('slowed')];await ctx.loadLibrary(false);
 assert.match(ctx.conditionList.innerHTML,/Slowed/);
 assert.match(ctx.conditionList.innerHTML,/library-item selected/);
});
test('failure gets a persistent local error, retry performs authenticated catalog reload',async()=>{
 let fail=true;
 const {ctx,calls,start}=setup({rpc:async()=>fail?{error:new Error('Authentication required')}:{data:{conditions:[entry('blinded')]}}});
 await start();assert.match(ctx.conditionList.innerHTML,/Unable to load Conditions: Authentication required/);
 assert.match(ctx.conditionList.innerHTML,/Retry/);assert.doesNotMatch(ctx.conditionList.innerHTML,/No Conditions match/);
 fail=false;await ctx.retryConditionCatalog();
 assert.match(ctx.conditionList.innerHTML,/Blinded/);assert.deepEqual(calls,['gm_get_system_catalog','gm_get_system_catalog']);
});
test('missing condition payload is an error, an actual empty/filter result is not',async()=>{
 let result={data:{}};
 const {ctx,start}=setup({rpc:async()=>result});
 await start();assert.match(ctx.conditionList.innerHTML,/did not include condition definitions/);
 result={data:{conditions:[]}};await ctx.loadLibrary(false);assert.match(ctx.conditionList.innerHTML,/No Conditions match/);
 result={data:{conditions:[entry('blinded')]}};await ctx.loadLibrary(false);
 ctx.conditionSearch.value='not present';ctx.renderConditionList();assert.match(ctx.conditionList.innerHTML,/No Conditions match/);
});
test('older responses cannot overwrite a newer catalog or error state',async()=>{
 const calls=[];
 const {ctx}=setup({rpc:()=>{const d=wait();calls.push(d);return d.promise}});
 const a=ctx.loadLibrary(false),b=ctx.loadLibrary(false);
 calls[1].resolve({data:{conditions:[entry('slowed')]}});await b;
 calls[0].resolve({error:new Error('outdated')});await a;
 assert.match(ctx.conditionList.innerHTML,/Slowed/);assert.doesNotMatch(ctx.conditionList.innerHTML,/outdated/);
});
test('authentication failure is displayed even if the condition tab loads afterward',async()=>{
 const auth=wait(),{ctx,start,install,calls}=setup({late:true,auth:auth.promise});
 const initial=start();auth.resolve(Promise.reject(new Error('GM access required')));await initial;install();
 assert.deepEqual(calls,[]);assert.match(ctx.conditionList.innerHTML,/GM access required/);
});
test('condition save refreshes through common catalog; changed scripts are cache-busted together',()=>{
 assert.match(conditions,/await loadLibrary\(false\);if\(conditionLoadState!==[\s\S]*?loadCondition\(id\)/);
 assert.doesNotMatch(conditions,/confluenceApi\.rpc\('gm_get_system_catalog'/);
 const html=fs.readFileSync('content-studio.html','utf8');
 assert.match(html,/content-studio\.js\?v=condition-catalog1/);
 assert.match(html,/content-studio-v048\.js\?v=condition-catalog1/);
});
