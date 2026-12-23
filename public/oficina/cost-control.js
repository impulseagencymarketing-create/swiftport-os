'use strict'
const costOrigins={'expense-scanner':'Factura registrada en Swiftport','supply-order':'Productos del pedido Supply','shared-trip':'Coste del viaje compartido','transport-cancellation':'Cancelación de transporte',holded:'Compra de Holded','billing-summary':'Coste agregado de facturación','fuel-estimate':'Estimación de combustible'}
const costDialog=el('costDialog'),costPanel=el('costPanel')
let costBusy=false,costCaseId='',dailyPreview=null
function openCostPanel(title,body){el('costTitle').textContent=title;costPanel.innerHTML=body;el('costError').textContent='';if(!costDialog.open)costDialog.showModal()}
el('closeCost').onclick=()=>{if(!costBusy)costDialog.close()}
costDialog.addEventListener('cancel',e=>{if(costBusy)e.preventDefault()})
function safeEvidence(g){
 const links=[];const url=g.attachment?.url||''
 if(/^\/api\/uploads\.php\?id=[a-f0-9]{32}$/.test(url))links.push('<a target="_blank" rel="noopener" href="'+html(url)+'">Abrir factura / justificante</a>')
 const d=g.linkedDocument
 if(g.holdedId||d?.id){
  const kind=d?.kind==='refund'?'purchaserefund':d?.kind==='receipt'?'receipt':'purchase'
  const target='https://app.holded.com/expenses/list#open:'+kind+'-'+encodeURIComponent(g.holdedId||d.id)
  links.push('<a target="_blank" rel="noopener" href="'+html(target)+'">Abrir factura en Holded</a><small>Documento '+html(g.invoiceNumber||d?.number||g.holdedId||d?.id)+' · Original en Archivos</small>')
 }
 return links.join(' · ')||'<span class="pending">Sin factura adjunta</span>'
}
function showCaseCosts(id){
 const c=reportCache?.cases.find(c=>c.id===id);if(!c)return;costCaseId=id
 const cards=c.costs.map((g,i)=>{
  const a=g.allocation,status=g.estimated?'Estimado · no verificado':g.receiptVerified?'Justificante revisado':'Pendiente de revisión'
  return '<article class="expense-card"><div class="expense-heading"><h3>'+html(g.concepto||'Gasto sin concepto')+'</h3><b>'+eur(hNumber(g.importe??g.amount))+'</b></div><p class="'+(g.receiptVerified&&!g.estimated?'gain':'pending')+'">'+status+'</p><p>'+lines(g.fecha,g.proveedor,g.invoiceNumber)+'</p><small>Origen: '+html(g.origin==='daily-expense'?'Gasto diario repartido':costOrigins[g.source]||'Registro manual en Swiftport')+'</small>'+
   (a?'<p>Reparto: '+html(a.person||'')+' · '+html(a.day||g.fecha)+' · Total '+eur(hNumber(a.total))+'<br>'+html((a.caseRefs||[]).join(' · '))+'</p>':'')+
   (g.nota?'<p>'+html(g.nota)+'</p>':'')+(g.estimated?'':safeEvidence(g))+
   (g.review?.reviewed?'<small>Revisado por '+html(g.review.by)+' · '+html(g.review.at)+'</small>':'')+
   (!g.estimated&&g.signature?'<label>Adjuntar o sustituir justificante<input class="attach-cost" data-index="'+i+'" type="file" accept="application/pdf,image/jpeg,image/png,image/webp"></label><button class="review-cost" data-index="'+i+'">'+(g.receiptVerified?'Marcar pendiente':'He comprobado el gasto y su justificante')+'</button>':!g.estimated&&g.linkedDocument?.signature?'<button class="review-cost" data-index="'+i+'">'+(g.receiptVerified?'Marcar pendiente':'He comprobado el gasto y su justificante')+'</button>':'')+'</article>'
 }).join('')
 openCostPanel(c.buque+' · '+c.id,'<p>Costes registrados: <b>'+eur(c.realCost)+'</b> · Combustible estimado: <b>'+eur(c.estimatedCost)+'</b> · Total conocido: <b>'+eur(c.cost)+'</b></p><p>Resultado provisional: '+gain(c.profit)+'. No es un cierre definitivo: puede faltar combustible u otros gastos.</p><p class="pending">'+html(c.reason)+' '+(c.pendingFuel?c.pendingFuel+' viaje(s) con combustible pendiente de calcular.':'')+'</p>'+cards+(!cards?'<p>No hay gastos desglosados para este expediente.</p>':'')+'<p>Los importes se contrastan con Holded; una diferencia requiere revisión. Cambiar el justificante deja el gasto pendiente de revisión.</p>')
 costPanel.querySelectorAll('.attach-cost').forEach(input=>input.onchange=()=>runCostAction(async()=>{
  if(!input.files[0])return;const g=c.costs[Number(input.dataset.index)],file=await uploadCostFile(input.files[0]);
  await costPost({action:'attach',caseRef:c.id,expenseId:g.id,signature:g.signature,attachmentId:file.id});await reloadCostContext();showCaseCosts(c.id)
 }))
 costPanel.querySelectorAll('.review-cost').forEach(button=>button.onclick=()=>runCostAction(async()=>{
  const g=c.costs[Number(button.dataset.index)]
  await costPost(g.signature?{action:'review',caseRef:c.id,expenseId:g.id,signature:g.signature,reviewed:!g.receiptVerified}:{action:'reviewHolded',caseRef:c.id,documentId:g.linkedDocument.id,kind:g.linkedDocument.kind,signature:g.linkedDocument.signature,reviewed:!g.receiptVerified})
  await reloadCostContext();showCaseCosts(c.id)
 }))
}
async function costToken(){const r=await fetch('/api/auth/me.php',{credentials:'same-origin',cache:'no-store'});const d=await r.json();if(!r.ok||!d.csrfToken)throw Error('Inicia sesión con Finanzas o Administración.');return d.csrfToken}
async function uploadCostFile(file){
 const f=new FormData();f.append('file',file);const r=await fetch('/api/uploads.php',{method:'POST',credentials:'same-origin',headers:{'X-CSRF-Token':await costToken()},body:f});const d=await r.json();if(!r.ok||!d.file?.id)throw Error(d.error||'No se pudo subir el archivo');return d.file
}
async function costPost(data){const r=await fetch('/api/cost-control.php',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':await costToken()},body:JSON.stringify(data)});const d=await r.json();if(!r.ok)throw Error(d.error||'No se pudo guardar.');return d}
async function runCostAction(fn){
 if(costBusy)return;costBusy=true;el('closeCost').disabled=true;el('costError').textContent='';costPanel.querySelectorAll('button').forEach(b=>b.disabled=true)
 try{await fn()}catch(e){el('costError').textContent=e.message}
 finally{costBusy=false;el('closeCost').disabled=false;costPanel.querySelectorAll('button').forEach(b=>b.disabled=false);const save=el('saveDaily');if(save)save.disabled=!dailyPreview}
}
async function reloadCostContext(){
 const r=await fetch('/api/holded/reports.php?kind=context',{credentials:'same-origin',cache:'no-store'});const c=await r.json();if(!r.ok)throw Error(c.error||'Guardado. No se pudo actualizar la vista; pulsa Actualizar Holded.')
 const old=reportCache;reportCache={...old,...matchReports(c,old.docs,old.errors),time:Date.now()};displayReport()
}
const costInput=(name,label,type='text',extra='')=>'<label>'+label+'<input name="'+name+'" type="'+type+'" '+extra+'></label>'
function showFuelSettings(){
 const vehicles=reportCache?.context?.vehicles||{}
 openCostPanel('Consumo y precio del combustible','<form id="fuelForm"><p>No se inventan precios ni consumos. Usa valores de tus vehículos y actualízalos cuando cambien. Los kilómetros totales se introducen al editar cada transporte, junto al conductor. Estos parámetros recalculan las estimaciones pendientes, nunca los gastos reales.</p>'+[['dacia','Dacia · Gasolina'],['truck','Camión · Gasóleo']].map(([id,name])=>'<fieldset><legend>'+name+'</legend><div class="cost-fields">'+costInput(id+'Consumption','Consumo · l/100 km','number','min="0.1" max="60" step="0.1" value="'+html(vehicles[id]?.consumption??'')+'"')+costInput(id+'Price','Precio · €/litro','number','min="0.001" max="10" step="0.001" value="'+html(vehicles[id]?.price??'')+'"')+'</div></fieldset>').join('')+'<button>Guardar parámetros</button></form>')
 el('fuelForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);runCostAction(async()=>{await costPost({action:'vehicles',vehicles:Object.fromEntries(['dacia','truck'].map(id=>[id,{consumption:f.get(id+'Consumption'),price:f.get(id+'Price')}]))});await reloadCostContext();costDialog.close()})}
}
function showDailyExpense(){
 if(!reportCache)return;dailyPreview=null
 const people=[...new Set((reportCache.context.services||[]).map(s=>s.person).filter(p=>p&&p!=='Sin asignar'))].sort()
 const linkedIds=new Set(reportCache.cases.flatMap(c=>c.costs.map(g=>g.holdedId||g.linkedDocument?.id).filter(Boolean)))
 const available=reportCache.docs.filter(d=>['received','receipt'].includes(d.kind)&&!d.void&&!linkedIds.has(d.id)&&!d.refs.length)
 openCostPanel('Repartir gasto del día','<form id="dailyForm"><p>Una sola factura, repartida a partes iguales entre los expedientes atendidos ese día por la misma persona. Cada expediente cuenta una vez. No se cambian las ventas ni se factura al cliente este gasto.</p><label>Compra sin asignar en Holded (opcional)<select name="document"><option value="">Introducir factura / ticket</option>'+available.map(d=>'<option value="'+html(d.id)+'">'+html(d.day+' · '+d.party+' · '+d.number+' · '+eur(d.amount))+'</option>').join('')+'</select></label><div class="cost-fields">'+costInput('day','Fecha del servicio','date','required')+'<label>Persona<select name="person" aria-label="Persona" required><option value="">Seleccionar</option>'+people.map(p=>'<option>'+html(p)+'</option>').join('')+'</select></label><label>Tipo de gasto<select name="category"><option>Comida</option><option>Peajes</option><option>Aparcamiento</option><option>Combustible</option><option>Otros</option></select></label><label>Vehículo (obligatorio para combustible)<select name="vehicleId"><option value="">Todos los de esta persona</option><option value="dacia">Dacia · Gasolina</option><option value="truck">Camión · Gasóleo</option></select></label>'+costInput('supplier','Proveedor','text','required maxlength="500"')+costInput('number','Número factura / referencia ticket','text','required maxlength="500"')+costInput('invoiceDate','Fecha del justificante','date','required')+costInput('amount','Coste imputable EUR · sin IVA recuperable','number','required step="0.01"')+costInput('concept','Concepto','text','required maxlength="500"')+costInput('attachment','Adjuntar factura / ticket','file','accept="application/pdf,image/jpeg,image/png,image/webp"')+'</div><p class="pending">En combustible, introduce solo el coste consumido por estos servicios: un repostaje puede durar varios días. Sustituirá la estimación de esos viajes. No se suma además de ella. Si el mismo gasto ya está en Swiftport, revísalo allí para no duplicarlo.</p><button id="previewDaily" type="button">Calcular reparto</button><div id="dailyShares" aria-live="polite"></div><button id="saveDaily" disabled>Guardar gasto repartido · pendiente de revisión</button></form>')
 const form=el('dailyForm');let attachment=null
 form.elements.document.onchange=()=>{const d=available.find(d=>d.id===form.elements.document.value);if(d){for(const [k,v] of Object.entries({supplier:d.party,number:d.number,invoiceDate:d.day,day:d.day,amount:d.amount??'',concept:'Gasto '+d.number}))form.elements[k].value=v}}
 form.oninput=()=>{dailyPreview=null;el('saveDaily').disabled=true;el('dailyShares').textContent=''}
 const payload=()=>{const f=new FormData(form);return Object.fromEntries([...f.entries()].filter(([k])=>!['attachment','document'].includes(k)))}
 el('previewDaily').onclick=()=>{if(!form.reportValidity())return;runCostAction(async()=>{
  dailyPreview=await costPost({...payload(),action:'preview'})
  el('dailyShares').innerHTML='<h3>Reparto propuesto</h3>'+dailyPreview.allocations.map(a=>'<p>'+html(a.caseRef+' · '+(dailyPreview.services.find(s=>s.caseRef===a.caseRef)?.buque||''))+' <b>'+eur(a.amount)+'</b></p>').join('')+'<small>'+dailyPreview.services.length+' servicios realizados. Revisa los destinatarios antes de guardar.</small>'
 })}
 form.onsubmit=e=>{e.preventDefault();if(!dailyPreview)return;runCostAction(async()=>{
  const file=form.elements.attachment.files[0]
  if(file&&(!attachment||attachment.file!==file)){
   const f=new FormData();f.append('file',file);const r=await fetch('/api/uploads.php',{method:'POST',credentials:'same-origin',headers:{'X-CSRF-Token':await costToken()},body:f});const d=await r.json();if(!r.ok||!d.file?.id)throw Error(d.error||'No se pudo subir el archivo');attachment={file,data:d.file}
  }
  await costPost({...payload(),action:'daily',signature:dailyPreview.signature,attachmentId:attachment?.data?.id||'',holdedId:form.elements.document.value})
  // Disable repeat submissions even if the following refresh fails.
  dailyPreview=null;form.reset();await reloadCostContext();costDialog.close()
 })}
}
el('dailyExpense').onclick=showDailyExpense
el('fuelSettings').onclick=showFuelSettings
el('body').addEventListener('click',e=>{const b=e.target.closest('[data-cost-case]');if(b)showCaseCosts(b.dataset.costCase)})
window.addEventListener('report-ready',()=>{if(location.hash.startsWith('#case=')){const id=decodeURIComponent(location.hash.slice(6));if(reportCache?.cases.some(c=>c.id===id)){history.replaceState(null,'',location.pathname);showCaseCosts(id)}}})
