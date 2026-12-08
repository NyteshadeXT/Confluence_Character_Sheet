const assert=require('node:assert/strict');
const fs=require('node:fs');
const {test}=require('node:test');
const app=fs.readFileSync(require('node:path').join(__dirname,'../character/app.js'),'utf8');
const profile=app.slice(app.indexOf('let savedRuntimeFields='),app.indexOf('function runtimeFields'));
const queue=app.slice(app.indexOf('let backendEditRevision='),app.indexOf('function applyAccessMode'));

test('partial saves preserve profile fields changed by another session',async()=>{
 const exercise=new Function('assert',`
   const state={training:{},equipment:[],loadout:{},essenceChoices:{},combat:{conditions:[],modifiers:[]}};
   const CONNECTED_BACKEND={connected:true,syncing:false};
   const document={getElementById:()=>null};
   const clone=structuredClone;
   const sameConditions=()=>true;
   const runtimeFields=()=>({current_hp:state.hp,modifiers_json:[]});
   const toast=message=>assert.fail(message);
   let savedConditions=[],savedConditionsRaw=[];
   const calls=[];
   const remote={loadout_json:{Core:'another session'}};
   const backendRequest=async(action,{body})=>{
     calls.push(action);
     if(action==='profile'){
       for(const [key,value] of Object.entries(body))if(value!==null)remote[key]=value;
     }
     return {};
   };
   ${profile}
   ${queue}
   return (async()=>{
     savedProfileFields=profileFields();
     savedRuntimeFields=runtimeFields();
     state.hp=7;
     backendEditRevision++;
     await syncStateToBackend();
     assert.deepEqual(calls,['runtime']);
     state.training['Heavy Shield']={status:'Trained',rating:1};
     backendEditRevision++;
     await syncStateToBackend();
     assert.deepEqual(calls,['runtime','runtime','profile']);
     assert.deepEqual(remote,{
       loadout_json:{Core:'another session'},
       training_json:{'Heavy Shield':{status:'Trained',rating:1}}
     });
   })();
 `);
 await exercise(assert);
});
