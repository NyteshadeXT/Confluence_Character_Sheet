/* Optional browser regression: node tests/power-designer-browser.js (Playwright + Chromium). */
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1400,height:950}});
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.route('http://confluence.test/**',async route=>{
   const pathname=new URL(route.request().url()).pathname;
   if(['/neon-config.js','/neon-bootstrap.js','/confluence-auth.js','/confluence-api.js'].includes(pathname)){
    return route.fulfill({contentType:'application/javascript',body:pathname==='/confluence-api.js'?`
    window.testCatalog={ancestries:[],essences:[{id:'order',name:'Order',associated_ability:'Wisdom',is_active:true,definition:{}}],powers:[{id:'test-power',name:'Test Power',slot_index:3,is_active:true,definition:{id:'test-power',name:'Test Power',slot:{index:3,frequency:'Resource'},eligible_essences:['Order'],text:{attack:'Power Attack vs. Will',hit:'2d6 + your Essence ability modifier fire damage. Slide 3 squares.',effect:'**Expose:** +2 AC.'},attack_type_range:'Ranged 10',target:'One creature',rank_expressions:{Iron:[]}}}],eligibility:[{power_id:'test-power',essence_id:'order'}]};
    window.testWrites=0;
    window.confluenceApi={provider:'mock',rpc:async(name,a)=>{if(name==='is_system_gm')return {data:true};if(name==='gm_get_system_catalog')return {data:structuredClone(testCatalog)};if(name==='gm_upsert_power_definition'){testWrites++;testCatalog.powers=[{id:a.p_id,name:a.p_name,slot_index:a.p_slot_index,is_active:a.p_is_active,definition:a.p_definition}];return {data:true};}return {data:[]}}};
    window.confluenceAuth={requireSession:async()=>({user:{email:'test@example.invalid'}}),getSession:async()=>({}),signOutAndRedirect:async()=>{}};
    `:''});
   }
   const local=path.join(root,pathname);
   if(fs.existsSync(local)&&fs.statSync(local).isFile())return route.fulfill({path:local,contentType:pathname.endsWith('.js')?'application/javascript':pathname.endsWith('.css')?'text/css':'text/html'});
   return route.fulfill({status:404,body:''});
  });
  await page.goto('http://confluence.test/content-studio.html');
  await page.waitForFunction(()=>document.querySelector('#notice')?.textContent.includes('GM content library loaded'));
  await page.locator('.studio-tab[data-tab="powers"]').click();
  await page.locator('[data-power-id="test-power"]').click();
  await page.locator('#previewPowerRank').selectOption('3');
  const card=page.locator('.rank-builder-card[data-tier="Iron"][data-rank="3"]');
  const add=async(type)=>{
   await card.locator('.add-rank-effect').click();const row=card.locator('.rank-operation').last();await row.locator('.rank-effect-type').selectOption(type);return row;
  };
  let row=await add('modify_text_value');await row.locator('.rank-structured-value').nth(0).selectOption('hit');await row.locator('.rank-structured-value').nth(1).fill('3 squares');await row.locator('.rank-structured-value').nth(2).fill('5 squares');
  row=await add('change_range');await row.locator('.rank-effect-value').fill('Ranged 15');
  row=await add('modify_existing_effect');await row.locator('.rank-structured-value').nth(0).fill('Expose');await row.locator('.rank-structured-value').nth(1).fill('+2');await row.locator('.rank-structured-value').nth(2).fill('+3');
  row=await add('triggered_effect');await row.locator('.rank-structured-value').nth(0).selectOption('sustain');await row.locator('.rank-structured-value').nth(1).fill('Target moves');await row.locator('.rank-structured-value').nth(2).fill('Shift 1 square.');
  await page.waitForFunction(()=>{const s=document.querySelector('#previewPowerOutput')?.innerText;return s?.includes('5 squares')&&s.includes('Ranged 15')&&s.includes('+3 AC')&&s.includes('Target moves');});
  await page.locator('#savePower').click();
  await page.waitForFunction(()=>document.querySelector('#savePower').closest('.editor-actions').nextElementSibling.textContent.includes('Saved Power:'));
  assert.equal(await page.evaluate(()=>testWrites),1);
  assert.equal(await page.evaluate(()=>testCatalog.powers[0].definition.rank_expressions.Iron[0].operations.length),4);
  assert.equal(await card.locator('.rank-operation').count(),4);
  row=await add('modify_text_value');await row.locator('.rank-structured-value').nth(1).fill('not present');await row.locator('.rank-structured-value').nth(2).fill('replacement');
  await page.locator('#savePower').click();
  await page.waitForFunction(()=>document.querySelector('#savePower').closest('.editor-actions').nextElementSibling.textContent.includes('Replacement text was not found'));
  assert.equal(await page.evaluate(()=>testWrites),1);
  assert.deepEqual(errors,[]);
  console.log('PASS: actual GM editor scripts loaded, structured fields, preview, save/reload, unmatched replacement blocked; zero page errors.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
