// Run with Node: node tests/equipment-modifiers.test.js
require('../character/modifier-resolver.js');
require('../character/equipment-modifiers.js');
const assert=(actual,expected,label)=>{if(actual!==expected)throw Error(label+': '+actual+' expected '+expected);return label};
const r=globalThis.ConfluenceEquipmentModifiers.resolve;
const m=(target,type,value,condition)=>({target,type,value,condition});
const i=(id,slot,mods,ench=[])=>({id,equipped_slot:slot,equipment:{name:id,definition:{modifiers:mods}},enchantment:{name:'enchant',definition:{modifiers:ench}}});
const cases=[
['same type', [i('a','feet',[m('ac','item',1)]),i('b','hands',[m('ac','item',2)])],'ac',null,2],
['different types',[i('a','feet',[m('ac','item',1),m('ac','enhancement',2)])],'ac',null,3],
['untyped',[i('a','feet',[m('ac','untyped',1),m('ac','untyped',2)])],'ac',null,3],
['negative',[i('a','feet',[m('ac','item',-1),m('ac','item',-3),m('ac','item',2)])],'ac',null,-1],
['unequipped',[i('a',null,[m('ac','item',9)])],'ac',null,0],
['conditional',[i('a','feet',[m('ac','power',9,'on hit')])],'ac',null,0],
['enchantment',[i('a','armor',[],[m('ac','enhancement',1)])],'ac',null,1],
['weapon scope',[i('a','main_hand',[],[m('weapon.attack','enhancement',1)]),i('b','off_hand',[],[m('weapon.attack','enhancement',2)])],'weapon.attack','a',1],
['weapon damage',[i('a','main_hand',[],[m('weapon.damage','enhancement',1)])],'weapon.damage','a',1],
['skill isolation',[i('a','feet',[m('skill.acrobatics','item',1)])],'skill.thievery',null,0],
['resource',[i('a','feet',[m('max.hp','item',5)])],'max.hp',null,5],
['power attack',[i('a','feet',[m('power.attack','item',1)])],'power.attack',null,1],
['invalid type',[i('a','feet',[m('ac','unknown',9)])],'ac',null,0],
['armor shield enhancement',[i('a','armor',[],[m('ac','enhancement',1)]),i('b','arms',[],[m('ac','enhancement',1)])],'ac',null,2],
['empty',[],'ac',null,0]];
for(const [label,items,target,id,expected] of cases)assert(r(items,target,id).total,expected,label);
console.log(cases.length+' modifier tests passed');