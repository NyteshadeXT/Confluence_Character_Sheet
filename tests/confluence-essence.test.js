const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const read=p=>readFileSync(require('node:path').join(__dirname,'..',p),'utf8');
const app=read('character/app.js'),studio=read('content-studio-confluence.js');
const section=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);assert.ok(i>=0&&j>i);return s.slice(i,j)};
test('acquisition ability remains independent of rank effects and standard defaults',()=>{
 const defs={Might:{associated_ability:'Strength'},Dominion:{essence_type:'confluence',associated_ability:'Constitution',associated_scores:['Constitution','Strength']},Alchemy:{essence_type:'confluence',associated_ability:'Intelligence',associated_scores:['Intelligence']}};
 const api=runInNewContext(section(app,'function abilityKeyFromName','function powerAttackBonus')+';({sourceEssenceAbility})',{essenceDef:n=>defs[n]});
 assert.equal(api.sourceEssenceAbility('Might'),'Str');
 assert.equal(api.sourceEssenceAbility('Alchemy'),'Int');
 assert.equal(api.sourceEssenceAbility('Dominion'),null);
 defs.Dominion.selected_ability='Strength';
 assert.equal(api.sourceEssenceAbility('Dominion'),'Str');
 defs.Dominion.rank5='Constitution';
 assert.equal(api.sourceEssenceAbility('Dominion'),'Str');
});
test('nested formation rules accept both Equilibrium pathways and reject invalid triads',()=>{
 const api=runInNewContext(section(studio,' function validRule',' function rules')+';({validRule,matchesRule})',{v:x=>x.trim()});
 const rule={mode:'all_of',rules:[{mode:'all',essences:['Balance']},{mode:'any_of',rules:[{mode:'any',essences:['Order','Shield','Stone']},{mode:'all',essences:['Light','Shadow']}]}]};
 assert.equal(api.validRule(rule),true);
 assert.equal(api.matchesRule(rule,['balance','light','shadow']),true);
 assert.equal(api.matchesRule(rule,['balance','order','force']),true);
 assert.equal(api.matchesRule(rule,['balance','light','force']),false);
 assert.equal(api.matchesRule(rule,['light','shadow','force']),false);
 assert.equal(api.validRule({mode:'any_of',rules:[]}),false);
});
