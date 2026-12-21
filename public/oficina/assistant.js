// Local Codex bridge. The model selects a read-only report, never a URL, query or script.
let aiEnabled=Array(6).fill(true)
const aiBusy=new Map()
const reports=[['rutas','agenda'],['mercancia','capacidad'],['gastos','compras'],['pendientes','ventasHolded'],['rentabilidad','cierre','terminados','ventasHolded','compras'],['cobros','documentosHolded']]
const textField=value=>typeof value==='string'||typeof value==='number'?String(value).trim().slice(0,115):''
function officeFacts(i,plan,ledger){
 const tool=plan.tool
 if(!Number.isInteger(i)||!reports[i]?.includes(tool)||!info)throw Error('scope')
 const terms=plan.terms.slice(0,8).map(normalize).filter(Boolean)
 const start=plan.start,end=plan.end
 if([start,end].some(v=>v&&invoiceDay({fecha:v})!==v)||start&&end&&start>end)throw Error('period')
 let rows=[],available=true
 const day=v=>invoiceDay({fecha:v})
 if(['cierre','terminados','ventasHolded','compras','documentosHolded'].includes(tool)){
  if(!ledger)throw Error('holded')
  if(tool==='cierre'||tool==='terminados'){
   rows=ledger.cases.filter(c=>c.done&&(tool==='cierre'||c.phase==='Terminado pendiente')).map(c=>({fecha:c.day,expediente:c.id,cliente:c.cliente,buque:c.buque,ventas:c.sales,costes:c.cost,resultado:c.profit,margen:c.rate,motivo:c.reason,estado:c.phase,origen:c.source}))
  }else{
   const cases=new Map(ledger.cases.map(c=>[hKey(c.id),c]))
   rows=ledger.docs.filter(d=>!d.void&&(tool==='documentosHolded'?['received','issued','credit','refund'].includes(d.kind):salesKinds.includes(d.kind)===(tool==='ventasHolded'))).map(d=>{
    const c=d.refs.length===1?cases.get(d.refs[0]):null
    const common={fecha:d.day,documento:d.number,importe:d.amount,divisa:d.currency,estado:holdedTypes[d.kind]}
    if(i===5)return {...common,tercero:d.party}
    if(i===2)return {...common,proveedor:d.party,expediente:d.refs.join(' + ')}
    return {...common,expediente:d.refs.join(' + '),buque:c?.buque,tercero:d.party}
   })
  }
 }else if(tool==='rutas'||tool==='agenda'){
  const agenda=tool==='agenda'
  available=Array.isArray(agenda?groups.calendarEvents:groups.transports)
  const source=agenda?(groups.calendarEvents||[]).filter(a=>/^transporte/i.test(a.tipoServicio)||a.transporte):groups.routes||[]
  rows=source.map(a=>({fecha:day(a.fecha),hora:a.hora||a.inicio,ruta:a.ruta,conductor:a.conductor||a.asignado,vehiculo:a.vehiculo,estado:a.estado,referencia:a.id,servicio:a.tipoServicio}))
 }else if(tool==='capacidad'){
  rows=[{ocupacion:info.percent,palets:info.pallets,superficie:info.area,libre:WAREHOUSE_OPERATIONAL_M2-info.area}]
 }else if(tool==='mercancia'){
  rows=info.stock.map(a=>({fecha:day(a.fechaRecepcion||a.entrada),buque:shipOf(a),referencia:a.ref,zona:a.zona,estado:a.estado,bultos:numeric(a.bultos),tipo:(Array.isArray(a.mercancias)?a.mercancias:[]).map(l=>join(l?.cantidad,l?.tipo)).join(', ')}))
 }else if(tool==='gastos'){
  rows=groups.expenses.map(a=>({fecha:day(a.fecha),expediente:a.expediente,proveedor:a.proveedor,concepto:a.concepto,importe:expenseValue(a)}))
 }else if(!Array.isArray(groups.invoices)){available=false}
 else if(tool==='pendientes'){
  const b=billingSnapshot(groups.cases,groups.invoices)
  rows=b.pending.map(a=>({fecha:invoiceDay(a),expediente:a.expediente,buque:a.buque||associated(a)?.buque,cliente:a.cliente,documento:a.numero||a.id,estado:'Pendiente',importe:revenue(a)})).concat(b.without.map(a=>({fecha:'',expediente:a.id,buque:a.buque,cliente:a.cliente,estado:'Listo sin factura',importe:null})))
 }else if(tool==='cobros'){
  rows=groups.invoices.filter(a=>!a.groupedInto&&['Facturado','Cobrado'].includes(a.estado)).map(a=>({fecha:day(a.vencimiento),cliente:a.cliente,documento:a.numero||a.id,estado:a.estado,importe:booked(a)}))
 }else if(tool==='rentabilidad'){
  rows=operationRows(groups.cases,groups.invoices).flatMap(a=>a.parts.map(d=>({fecha:d.day,expediente:d.ref,cliente:d.client,buque:d.vessel,ventas:d.sales,costes:d.cost,resultado:d.profit,margen:d.rate,motivo:d.reason})))
 }
 rows=rows.map(a=>Object.fromEntries(Object.entries(a).map(([k,v])=>[k,v===null||typeof v==='number'?v:textField(v)])))
 const index=a=>terms.findIndex(t=>Object.values(a).some(v=>typeof v==='string'&&(' '+normalize(v)+' ').includes(' '+t+' ')))
 if(terms.length&&tool!=='capacidad')rows=rows.filter(a=>index(a)>=0).sort((a,b)=>index(a)-index(b))
 const undated=rows.filter(a=>a.fecha==='').length
 if(start||end)rows=rows.filter(a=>a.fecha&&(!start||a.fecha>=start)&&(!end||a.fecha<=end))
 if(['ultimo','anterior'].includes(plan.orden)){
  const dates=[...new Set(rows.map(a=>a.fecha).filter(Boolean))].sort().reverse()
  const date=dates[plan.orden==='ultimo'?0:1]
  rows=rows.filter(a=>date&&a.fecha===date)
 }
 if(tool==='rentabilidad'&&['buque','cliente','expediente','mes'].includes(plan.grupo)){
  const key=plan.grupo==='mes'?'fecha':plan.grupo
  const by=new Map()
  for(const a of rows){
   const label=key==='fecha'?a.fecha.slice(0,7):a[key],k=label.toUpperCase()
   if(!by.has(k))by.set(k,{label,parts:[]})
   by.get(k).parts.push({sales:a.ventas,cost:a.costes,profit:a.resultado,rate:a.margen})
  }
  rows=Array.from(by.values(),({label,parts})=>{
   const f=figures(parts)
   return {[key]:label,ventas:f.sales,base:f.base,costes:f.valid?f.cost:null,resultado:f.valid?f.profit:null,margen:f.rate,documentos:parts.length,calculables:f.valid}
  })
 }
 if(plan.orden==='perdidas'&&i===4)rows=rows.filter(a=>a.resultado<0)
 const metric=a=>a.resultado??a.importe??a.bultos??0
 if(['mayor','menor'].includes(plan.orden))rows.sort((a,b)=>(plan.orden==='mayor'?-1:1)*(metric(a)-metric(b)))
 else if(!terms.length)rows.sort((a,b)=>(b.fecha||'').localeCompare(a.fecha||''))
 if(['cierre','terminados'].includes(tool)&&plan.orden==='normal'&&!terms.length)rows.sort((a,b)=>Number(a.resultado==null)-Number(b.resultado==null))
 const selected=rows.slice(0,40)
 while(JSON.stringify(selected).length>11500)selected.pop()
 return {tool,rows:selected,available,undated,omitted:rows.length-selected.length}
}
function aiControl(i){
 return '<label class="teamSwitch"><input type="checkbox" '+(aiEnabled[i]?'checked':'')+' onchange="setAI('+i+',this.checked)">Codex con ChatGPT · '+people[i][0]+'</label><small>Usa la cuota de Codex de este PC. Envía a OpenAI tu pregunta, hasta seis intercambios recientes de este chat y los datos necesarios del área. Solo lectura. Evita incluir secretos.</small>'
}
function setAI(i,on){
 aiEnabled[i]=on
 if(!on)aiBusy.get(i)?.abort()
}
function resetAI(){
 for(const c of aiBusy.values())c.abort()
 aiBusy.clear()
}
function syncAI(i){
 if(speaker!==i||current!=='chat')return
 const busy=aiBusy.has(i)
 $('question').disabled=busy
 $('askForm').querySelectorAll('button').forEach(b=>b.disabled=busy)
 $('suggested').querySelectorAll('button').forEach(b=>b.disabled=busy)
}
async function askAI(i,q){
 if(aiBusy.has(i)||!info)return
 const c=new AbortController(),history=conversations[i],prefs=preferences(i)
 const payload={dates:prefs.dates===true,worker:i,question:q,history:history.slice(-6).map(([u,a])=>[u.slice(0,420),a.slice(0,980)]),style:prefs.style||'normal',view:i===4?preferredDimension():'ref'}
 const record=[q,'Estoy revisando tu consulta…',stamp,'Codex · ChatGPT']
 history.push(record);if(history.length>20)history.shift()
 aiBusy.set(i,c);$('question').value='';paintChat();syncAI(i)
 const post=async data=>{
  const response=await fetch('http://127.0.0.1:39148/swiftport-v1',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',signal:c.signal,headers:{'Content-Type':'application/json','X-Swiftport':'codex-v1'},body:JSON.stringify(data)})
  const parsed=await response.json()
  if(!response.ok||!parsed.result)throw Error(parsed.error||'provider')
  if(c.signal.aborted||history!==conversations[i])throw Error('cancel')
  return parsed.result
 }
 try{
  const ready=await post({check:'ready'})
  if(ready.service!=='swiftport-codex-1')throw Error('connection')
  const plan=await post(payload)
  let result=plan
  if(plan.tool!=='conversar'){
   const extra=reports[i].indexOf(plan.tool)>0&&i>=2
   if(extra){record[1]='Estoy cotejando expedientes y documentos de Holded…';if(speaker===i&&current==='chat')paintChat()}
   const ledger=extra?await loadReports():null
   if(c.signal.aborted||history!==conversations[i])return
   const facts=officeFacts(i,plan,ledger)
   if(ledger?.errors.length)facts.partial=true
   record[1]='Estoy contrastando la respuesta con Swiftport…'
   if(speaker===i&&current==='chat')paintChat()
   result=await post({...payload,facts})
   record[3]='Codex · Swiftport · '+plan.tool+(facts.partial?' · Holded incompleto':facts.omitted?' · muestra parcial':'')
  }
  if(!result.answer?.trim())throw Error('empty')
  record[1]=result.answer.trim()
  if(!prefs.paused&&prefs===localPreferences[i]){
   if(['brief','full'].includes(plan.estilo))prefs.style=plan.estilo
   if(plan.fechas==='si')prefs.dates=true
   if(plan.fechas==='no')delete prefs.dates
   if(i===4&&['client','vessel','ref'].includes(plan.vista))prefs.dimension=plan.vista
   storeCounts(i)
   if(plan.estilo!=='igual'||plan.vista!=='igual'||['si','no'].includes(plan.fechas))record[3]+=' · Preferencia aplicada'
   const op=reports[i].indexOf(plan.tool)
   if(op>=0){
    const topic=[['transportes','agenda'],['mercancia','capacidad'],['gastos'],['pendiente de facturar'],['rentabilidad por '+plan.grupo],['facturas cobradas']][i][op]
    if(topic)learn(i,topic)
   }
  }
  audit.unshift([new Date().toLocaleTimeString('es-ES'),people[i][0],'IA · '+plan.tool]);if(audit.length>100)audit.pop()
 }catch(e){
  if(history!==conversations[i])return
  record[3]=c.signal.aborted?'Consulta cancelada':({busy:'Codex está atendiendo otra consulta',auth:'Inicia sesión con ChatGPT en Codex',limit:'Límite de uso alcanzado',quota:'Cuota de Codex agotada',input:'Consulta no enviada por seguridad',holded:'No se pudo consultar Holded',period:'Revisa las fechas'})[e.message]||'IA no disponible'
  record[1]='Comprueba el conector en este PC y vuelve a intentarlo. También puedes desactivar Codex y consultar el área en modo local.'
 }finally{
  if(aiBusy.get(i)===c)aiBusy.delete(i)
  if(current==='chat'&&speaker===i&&history===conversations[i]){paintPreferences(i);paintChat();syncAI(i);$('question').focus?.()}
 }
}
