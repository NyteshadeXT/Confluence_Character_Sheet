(()=>{'use strict';
const anchor=document.querySelector('.power-resolved-preview');
if(!anchor||!window.confluencePowerSandboxSource)return;
const tiers=window.ConfluencePowerProgression.TIERS, abilities=['Strength','Dexterity','Constitution','Intelligence','Wisdom','Charisma'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const opts=(values)=>values.map(v=>'<option>'+esc(v)+'</option>').join('');
const num=(name,label,value,min,max)=>'<label>'+label+'<input data-profile="'+name+'" type="number" min="'+min+'" max="'+max+'" step="1" value="'+value+'" required></label>';
const select=(name,label,values)=>'<label>'+label+'<select data-profile="'+name+'">'+opts(values)+'</select></label>';
const rank=(name,label)=>num(name,label,6,0,9);
const section=document.createElement('details');section.className='subpanel power-testing-sandbox';
section.innerHTML=`<summary><b>Power Testing Sandbox</b></summary><p class="muted">Test the current draft, even if it has not been saved. No character, Essence assignment or rank-up purchases are needed. All activation and resource changes are disposable.</p>
<div class="form-grid"><label>Test profile<select id="sandboxPreset"><option value="default">Balanced Iron 6</option><option value="bronze">Bronze breakthrough</option><option value="depleted">Resource depleted</option></select></label><label>Profile name<input id="sandboxProfileName" maxlength="80" placeholder="Name a reusable profile"></label><div><button type="button" id="sandboxSaveProfile">Save test profile</button> <button type="button" id="sandboxDeleteProfile">Delete profile</button></div></div>
<div class="form-grid">
${select('powerTier','Power tier',tiers)}${rank('powerRank','Power rank')}${select('characterTier','Character tier',tiers)}${rank('characterRank','Character rank')}${select('essenceTier','Source Essence tier',tiers)}${rank('essenceRank','Source Essence rank')}
<label>Source Essence<select data-profile="source" id="sandboxSource"><option value="">Synthetic Test Essence</option></select></label>
${select('sourceAbility','Source ability (test selection)',abilities)}${select('chosenAbility','Power ability',['Automatic',...abilities])}
</div><details><summary>Ability scores, equipment and resources</summary><div class="form-grid">
${abilities.map((a,i)=>num(['Str','Dex','Con','Int','Wis','Cha'][i],a,16,1,40)).join('')}
<label>Weapon damage dice<input data-profile="weaponDice" value="1d8" pattern="[1-9][0-9]*d[1-9][0-9]*" required></label>
${num('weaponBonus','Weapon damage bonus',0,-100,100)}${num('attackBonus','Equipment attack bonus',0,-100,100)}
${num('mana','Maximum Mana',10,0,999)}${num('stamina','Maximum Stamina',10,0,999)}${num('surges','Maximum Healing Surges',3,0,99)}
${num('startMana','Starting Mana',10,0,999)}${num('startStamina','Starting Stamina',10,0,999)}${num('startSurges','Starting Healing Surges',3,0,99)}
</div></details>
<div class="sandbox-studio-actions"><button type="button" id="sandboxRefreshSources">Refresh Essence choices</button> <button type="button" class="primary" id="sandboxRun">Test current draft</button><span id="sandboxStudioStatus" role="status"></span></div>
<div id="sandboxFrameHost"></div>`;
anchor.after(section);
const $=id=>section.querySelector('#'+id), fields=[...section.querySelectorAll('[data-profile]')],profileKey='confluence-studio-test-profiles-v1';
const defaults=Object.fromEntries(fields.map(f=>[f.dataset.profile,f.type==='number'?Number(f.value):f.value]));
let profiles={};try{profiles=JSON.parse(localStorage.getItem(profileKey)||'{}')||{};}catch{}
function profileOptions(){const sel=$('sandboxPreset');for(const o of [...sel.options])if(o.value.startsWith('custom:'))o.remove();for(const name of Object.keys(profiles))sel.add(new Option(name,'custom:'+name));}
profileOptions();
const status=m=>{$('sandboxStudioStatus').textContent=m;};
function choices(source){const select=$('sandboxSource'),previous=select.value;select.replaceChildren(new Option('Synthetic Test Essence',''));for(const e of source.essences)select.add(new Option(e.name,e.name));if([...select.options].some(o=>o.value===previous))select.value=previous;else if(source.essences.length){select.value=source.essences[0].name;select.dispatchEvent(new Event('change'));}}
$('sandboxSource').addEventListener('change',()=>{try{const e=window.confluencePowerSandboxSource().essences.find(e=>e.name===$('sandboxSource').value);const a=e?.associated_ability||e?.associated_scores?.[0];if(abilities.includes(a))section.querySelector('[data-profile="sourceAbility"]').value=a;}catch{}});
function read(){for(const f of fields)if(!f.checkValidity()){f.reportValidity();throw Error('Check '+f.closest('label').textContent.trim());}const p=Object.fromEntries(fields.map(f=>[f.dataset.profile,f.type==='number'?Number(f.value):f.value]));if(p.startMana>p.mana||p.startStamina>p.stamina||p.startSurges>p.surges)throw Error('Starting resources cannot exceed their maximum.');if(p.powerTier==='Iron'&&p.powerRank===0)throw Error('Iron Powers start at rank 1.');return p;}
function set(p){for(const f of fields)if(p[f.dataset.profile]!=null)f.value=p[f.dataset.profile];}
$('sandboxPreset').addEventListener('change',()=>{const v=$('sandboxPreset').value;set(v.startsWith('custom:')?{...defaults,...profiles[v.slice(7)]}:v==='bronze'?{...defaults,powerTier:'Bronze',powerRank:0,characterTier:'Bronze',characterRank:0,essenceTier:'Bronze',essenceRank:0}:v==='depleted'?{...defaults,startMana:0,startStamina:0,startSurges:0}:defaults);status('Profile loaded. Test to apply.');});
$('sandboxSaveProfile').onclick=()=>{try{const name=$('sandboxProfileName').value.trim();if(!name||['__proto__','constructor','prototype'].includes(name))throw Error('Enter a valid profile name.');profiles={...profiles,[name]:read()};localStorage.setItem(profileKey,JSON.stringify(profiles));profileOptions();$('sandboxPreset').value='custom:'+name;status('Test profile saved in this browser.');}catch(e){status(e.message);}};
$('sandboxDeleteProfile').onclick=()=>{const v=$('sandboxPreset').value;if(!v.startsWith('custom:'))return status('Select a custom profile to delete.');delete profiles[v.slice(7)];try{localStorage.setItem(profileKey,JSON.stringify(profiles));profileOptions();$('sandboxPreset').value='default';status('Test profile deleted.');}catch(e){status(e.message);}};
$('sandboxRefreshSources').onclick=()=>{try{choices(window.confluencePowerSandboxSource());status('Source choices refreshed from the current draft.');}catch(e){status(e.message);}};
let iframe,pending;
section.addEventListener('toggle',()=>{if(section.open&&!iframe)$('sandboxRefreshSources').click();});
$('sandboxRun').onclick=()=>{try{
 const source=window.confluencePowerSandboxSource();choices(source);const profile=read();
 pending={type:'confluence-sandbox-run',draft:source.draft,saved:source.saved,essence:source.essences.find(e=>e.name===profile.source)||null,profile};
 if(!iframe){iframe=document.createElement('iframe');iframe.title='Isolated Power Testing Sandbox';iframe.className='sandbox-frame';iframe.setAttribute('sandbox','allow-scripts');iframe.referrerPolicy='origin';iframe.src='/character/power-sandbox.html?v=encounter-frequency1';iframe.style.cssText='width:100%;height:500px;border:1px solid #455265;border-radius:8px;margin-top:12px';$('sandboxFrameHost').append(iframe);status('Loading isolated runtime…');}else{iframe.contentWindow.postMessage(pending,'*');status('Testing current draft…');}
 }catch(e){status(e.message);}};
window.addEventListener('message',e=>{if(!iframe||e.source!==iframe.contentWindow||e.origin!=='null')return;const m=e.data;if(m?.type==='confluence-sandbox-ready'&&pending)iframe.contentWindow.postMessage(pending,'*');if(m?.type==='confluence-sandbox-size'&&Number.isFinite(m.height))iframe.style.height=Math.min(18000,Math.max(320,m.height+12))+'px';if(m?.type==='confluence-sandbox-result')status(m.ok?'Test loaded — changes below are simulated.':String(m.error||'Test failed.'));});
fields.forEach(f=>f.addEventListener('change',()=>{if(iframe)status('Profile changed — Test current draft to apply.');}));
document.addEventListener('input',e=>{if(iframe&&!section.contains(e.target)&&e.target.closest('#powersTab'))status('Editor changed — Test current draft to refresh the simulation.');});
document.addEventListener('click',e=>{if(iframe&&e.target.closest('[data-power-id],#newPower')){iframe.remove();iframe=null;pending=null;status('Power changed — run a new test.');try{choices(window.confluencePowerSandboxSource());}catch{}}});
})();
