const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('content-studio-base-power.js','utf8');
const ctx=vm.createContext({structuredClone});
vm.runInContext(source.split('const basePowerHost=')[0],ctx);
const patch=(d,e)=>JSON.parse(JSON.stringify(ctx.basePowerPatch(d,e)));
test('new power base text and activation',()=>{
 const d=patch({}, {action:'Single Action',hit:'3[W] + your Essence ability modifier damage.',miss:'Half damage (round down). If this power misses, it is not expended.',requirements:'One\nTwo'});
 assert.equal(d.text.hit,'3[W] + your Essence ability modifier damage.');
 assert.match(d.text.miss,/not expended/);
 assert.deepEqual(d.activation,{action_type:'Single Action',requirements:['One','Two']});
});
test('existing power unchanged when no edits',()=>{
 const d={text:{hit:'3[W]',custom:{a:1}},activation:{requirements:[{kind:'custom'}]},rank_expressions:{Iron:[{rank:3}]},costs:[{resource:'stamina',amount:2}]};
 assert.deepEqual(patch(d,{}),d);
 const changed=patch(d,{hit:'4[W]'});
 assert.deepEqual(changed,{...d,text:{...d.text,hit:'4[W]'}});
 assert.equal(d.text.hit,'3[W]');
});
test('clearing a field and non-attack power',()=>{
 assert.deepEqual(patch({text:{hit:'old'}},{hit:'',effect:'Heal 5 HP'}),{text:{hit:'',effect:'Heal 5 HP'}});
});
test('structured requirements protected',()=>assert.throws(()=>patch({activation:{requirements:[{kind:'custom'}]}},{requirements:'replacement'})));

test('Studio integration loads base editor and no obsolete ability controls',()=>{
 const html=fs.readFileSync('content-studio.html','utf8');
 const attack=fs.readFileSync('content-studio-v04100.js','utf8');
 assert.match(html,/content-studio-v04100\.js[\s\S]*content-studio-base-power\.js[\s\S]*content-studio-v04110\.js/);
 for(const id of ['powerDefense'])assert.ok(html.includes('id="'+id+'"'));
 assert.doesNotMatch(attack,/getElementById\('powerAbilityMode'\)/);
 assert.match(source,/newPower\.onclick=\(\)=>newPowerEditor\(\)/);
});

test('legacy save wrapper preserves new base fields through actual save pipeline',async()=>{
 const legacy=fs.readFileSync('content-studio-v048.js','utf8');
 const start=legacy.indexOf('const oldSavePowerRecord=savePowerRecord;');
 const end=legacy.indexOf('function parseConditionModifiers',start);
 const d={text:{hit:'3[W] + your Essence ability modifier damage.',miss:'Half damage'},activation:{action_type:'Single Action'},target:'One creature'};
 const field=value=>({value});
 const sandbox={powerDefinitionJson:field(JSON.stringify(d)),parseJsonField:f=>JSON.parse(f.value),pretty:JSON.stringify,document:{getElementById:()=>({})},powerType:field('Attack'),powerDescription:field(''),powerFrequency:field('Daily'),powerKeywords:field('Martial, Weapon'),powerResonance:field('Neutral'),savePowerRecord:async()=>JSON.parse(sandbox.powerDefinitionJson.value)};
 vm.createContext(sandbox);vm.runInContext(legacy.slice(start,end),sandbox);
 const saved=await sandbox.savePowerRecord();
 assert.deepEqual(saved.text,d.text);assert.deepEqual(saved.activation,d.activation);assert.equal(saved.target,d.target);
});
test('save feedback is adjacent to editor actions',()=>{
 assert.match(source,/savePower\.closest\('\.editor-actions'\)\.after\(powerSaveNotice\)/);
 assert.match(source,/Save could not be confirmed/);
});
