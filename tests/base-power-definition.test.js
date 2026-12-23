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

test('only one base editor owns power fields',()=>{
 const legacy=fs.readFileSync('content-studio-v048.js','utf8');
 assert.doesNotMatch(legacy,/powerHitText|powerMissText|oldSavePowerRecord|CONFLUENCE POWER TEXT/);
 const d={classification:{traits:['reliable'],custom:true},text:{hit:'3[W]'}};
 assert.deepEqual(patch(d,{keywords:'Martial, Weapon, Reliable',description:'Flavor'}),{...d,classification:{...d.classification,keywords:['Martial','Weapon','Reliable']},description:'Flavor'});
});
test('save feedback is adjacent to editor actions',()=>{
 assert.match(source,/savePower\.closest\('\.editor-actions'\)\.after\(powerSaveNotice\)/);
 assert.match(source,/Save could not be confirmed/);
});
