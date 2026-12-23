// Local test data only. No live expenses, sessions or invoices are used.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(process.env.PLAYWRIGHT_PACKAGE||import.meta.url)('playwright');
const base='http://127.0.0.1:5187/';
const browser=await chromium.launch({channel:'msedge',headless:true});
const attachment={id:'a'.repeat(32),url:'/api/uploads.php?id='+'a'.repeat(32)};
const context={cases:[{id:'SW-2026-001',buque:'ATLAS',done:true,cliente:'Test',costs:[{id:'G1',importe:40,proveedor:'Proveedor',concepto:'Handling',invoiceNumber:'F1',source:'expense-scanner',signature:'sig1',attachment,receiptVerified:false}],estimates:[{importe:12,estimated:true,source:'fuel-estimate',concepto:'Combustible estimado'}]},{id:'SW-2026-002',buque:'BOREAL',done:true,costs:[]}],invoices:[{id:'BOR',refs:['SW-2026-001'],amount:150,currency:'EUR'}],services:[{id:'T1',caseRef:'SW-2026-001',buque:'ATLAS',day:'2026-01-24',person:'Ana'},{id:'T2',caseRef:'SW-2026-002',buque:'BOREAL',day:'2026-01-24',person:'Ana'}],vehicles:{}};
let fail=false,saves=0,uploaded='';const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 await page.route('**/api/**',async r=>{
  const u=new URL(r.request().url());let response={ok:true};
  if(u.pathname==='/api/auth/me.php')response={csrfToken:'test'};
  if(u.pathname==='/api/holded/reports.php')response=u.searchParams.get('kind')==='context'?context:{items:[],next:''};
  if(u.pathname==='/api/uploads.php')response={file:attachment};
  if(u.pathname==='/api/cost-control.php'){
   const p=r.request().postDataJSON();
   if(p.action==='review')context.cases[0].costs[0].receiptVerified=p.reviewed;
   if(p.action==='preview')response={signature:'preview',services:context.services,allocations:context.cases.map(c=>({caseRef:c.id,amount:Number(p.amount)/2}))};
   if(p.action==='daily'){
    if(fail){fail=false;return r.fulfill({status:422,json:{error:'Prueba: revisar reparto'}})}
    saves++;uploaded=p.attachmentId;for(const c of context.cases)c.costs.push({id:'MEAL-'+c.id,importe:Number(p.amount)/2,proveedor:p.supplier,concepto:p.concept,source:'expense-scanner',origin:'daily-expense',receiptVerified:false,attachment,allocation:{total:Number(p.amount),person:'Ana',caseRefs:context.cases.map(x=>x.id)}});
   }
   if(p.action==='vehicles')context.vehicles=p.vehicles;
  }
  await r.fulfill({json:response});
 });
 await page.goto(base+'oficina/holded.html');
 const cost=page.getByRole('button',{name:'52,00 € Ver gastos y facturas'});await cost.click();
 assert.match(await page.locator('#costPanel').innerText(),/Pendiente de revisión/);
 assert.equal(await page.getByRole('link',{name:'Abrir factura / justificante'}).getAttribute('href'),attachment.url);
 await page.getByRole('button',{name:'He comprobado el gasto y su justificante'}).click();await page.getByRole('button',{name:'Marcar pendiente'}).waitFor();
 assert.equal(context.cases[0].costs[0].receiptVerified,true);
 await mkdir('../outputs',{recursive:true});await page.screenshot({path:'../outputs/cost-breakdown-desktop.png'});
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.locator('#costDialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1));await page.screenshot({path:'../outputs/cost-breakdown-mobile.png'});
 await page.getByRole('button',{name:'Cerrar desglose'}).click();await page.getByRole('button',{name:'Repartir gasto del día'}).click();
 for(const [name,value] of Object.entries({day:'2026-01-24',invoiceDate:'2026-01-24',supplier:'Restaurant',number:'T1',amount:'30',concept:'Comida'}))await page.locator(`[name="${name}"]`).fill(value);
 await page.locator('[name=person]').selectOption('Ana');
 await page.locator('input[type=file]').setInputFiles({name:'ticket.pdf',mimeType:'application/pdf',buffer:Buffer.from('test')});
 await page.getByRole('button',{name:'Calcular reparto'}).click();await page.getByText('Reparto propuesto').waitFor();
 const save=page.getByRole('button',{name:'Guardar gasto repartido · pendiente de revisión'});await save.waitFor();
 await page.locator('[name=amount]').fill('40');assert.ok(await save.isDisabled());
 await page.getByRole('button',{name:'Calcular reparto'}).click();await page.waitForFunction(()=>!document.getElementById('saveDaily').disabled);
 assert.match(await page.locator('#dailyShares').innerText(),/20,00/);
 fail=true;await save.click();await page.getByText('Prueba: revisar reparto').waitFor();assert.equal(await page.locator('[name=amount]').inputValue(),'40');
 await save.click();await page.locator('#costDialog').waitFor({state:'hidden'});assert.equal(saves,1);assert.equal(uploaded,attachment.id);
 await page.reload();await page.getByRole('button',{name:'72,00 € Ver gastos y facturas'}).click();assert.match(await page.locator('#costPanel').innerText(),/Comida/);
 await page.getByRole('button',{name:'Cerrar desglose'}).click();await page.getByRole('button',{name:'Vehículos y combustible'}).click();
 await page.locator('[name=daciaConsumption]').fill('9');await page.locator('[name=daciaPrice]').fill('1.6');
 await page.getByRole('button',{name:'Guardar parámetros'}).click();await page.locator('#costDialog').waitFor({state:'hidden'});assert.equal(context.vehicles.dacia.price,'1.6');
 assert.deepEqual(errors,[]);console.log('Cost UI: desktop/mobile, evidence link, review, preview invalidation, upload, failed save recovery and reload passed');
}finally{await browser.close()}
