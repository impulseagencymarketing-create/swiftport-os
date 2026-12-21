// Queries run against the current authenticated snapshot. No messages leave the page.
const suggestions=[
 ['¿Qué transportes tenemos activos?','¿Qué hay en el calendario hoy?'],
 ['¿Qué mercancía tenemos en el almacén?','¿Cuánto espacio queda?','¿Qué buques tenemos?'],
 ['¿Qué gastos tenemos?','¿Qué proveedores figuran en los gastos?'],
 ['¿Qué tenemos pendiente de facturar?','¿Qué expedientes están sin factura?'],
 ['¿Qué rentabilidad tenemos por operación?','¿Hay operaciones con pérdidas?','¿Qué gastos totales hay?','Rentabilidad por cliente','Rentabilidad por buque','Comparar meses'],
 ['¿Qué facturas figuran como cobradas?','¿Qué facturas figuran como facturadas?','¿Qué vencimientos hay?']
]
let conversations=people.map(()=>[]),speaker=0
const normalize=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const numeric=v=>Number.isFinite(Number(v))?Number(v):0
function revenue(a){
 return numeric(a.importe)||Object.values(a.lines||{}).flat().reduce((n,l)=>n+numeric(l?.price)*numeric(l?.units),0)
}
// Same readiness and exclusion rules as Facturacion in src/main.jsx.
function billingSnapshot(cases,invoices){
 const byId=new Map(cases.map(a=>[a.id,a]))
 const ready=a=>{
  const f=a.operationalFlow
  return Boolean((f?f.billingReady||f.delivery||f.pod:a.estado==='Completado'||a.progreso>=100)||
   (a.billingAdjustments||[]).some(l=>String(l?.id||'').startsWith('cancel-')&&Number(l.price)>0))
 }
 const pending=invoices.filter(a=>{
  if(a.groupedInto||['Archivado','Enviado a Holded','Facturado','Cobrado'].includes(a.estado)||a.holdedId||a.holdedNumber||a.holdedAt||a.holdedStatus)return false
  const related=byId.get(a.expediente)
  return !related||ready(related)||related.estado==='Completado'||related.progreso>=100
 })
 const refs=new Set(invoices.map(a=>a.expediente))
 return {pending,without:cases.filter(a=>ready(a)&&!refs.has(a.id))}
}
function scopeOf(q,rows,fields){
 const padded=' '+q+' '
 const explicit=q.match(/(?:^| )(?:para el buque|del buque|de la nave|del proveedor|del conductor|del cliente|del expediente|de la referencia|buscar|busca) (.+)$/)?.[1]
 const match=(a,s)=>fields(a).some(v=>normalize(v).includes(s))
 if(explicit)return rows.filter(a=>match(a,explicit))
 const terms=[...new Set(rows.flatMap(fields).map(normalize).filter(s=>s.length>2&&padded.includes(' '+s+' ')))]
 if(terms.length)return rows.filter(a=>fields(a).some(v=>terms.includes(normalize(v))))
 if(/\b(sw|alm|tr|fac) \d/.test(q))return []
 return rows
}
const bullet=lines=>lines.length?'\n'+lines.map(s=>'• '+s).join('\n'):''
const associated=a=>caseIndex.get(refKey(a.expediente))
// The director's page owns the snapshot. Each operation selects its own fields.
// No agent receives the snapshot, session, user text or resulting records.
const audit=[]
const operations=[
 ['routes','agenda'],['stock','capacity'],['expenses'],['billing'],['finance','costs'],['collections']
].map(keys=>new Set(keys))
const labels={routes:'Transportes',agenda:'Agenda de tráfico',stock:'Mercancía',capacity:'Capacidad',expenses:'Gastos',billing:'Pendientes de facturar',finance:'Resumen financiero',costs:'Gastos totales',collections:'Cobros y vencimientos'}
function operation(i,q){
 if(/\b(crea|crear|envia|enviar|elimina|borra|registra|modifica|cambia|edita|actualiza|emite|haz una|marca|cobra|paga|anula|guarda|archiva|factura el|mueve)\b/.test(q))return 'write'
 const matches=[]
 if(/capacidad|ocupacion|espacio|huecos|plazas|sitio queda/.test(q))matches.push('capacity')
 else if(/mercancia|almacen|stock|bulto|palets?\b|pales?\b|caja|recepcion|zona|ubicacion|\balm \d/.test(q))matches.push('stock')
 if(/calendario|agenda|eventos/.test(q))matches.push('agenda')
 else if(/transporte|ruta|camion|conductor|viaje/.test(q))matches.push('routes')
 if(/cobrad|cobrar|vencim|vencid|cobros|pagos?|pagad|facturad[oa]s?\b/.test(q)&&!/sin factur|no factur|pendiente.*facturar/.test(q))matches.push('collections')
 else if(/factur|holded|borrador/.test(q))matches.push('billing')
 if(/rentab|compar.*mes|compar.*con|mensual|kpi|perdidas|benefici|finanz|financier|ingresos|margen|balance/.test(q))matches.push('finance')
 if(/gasto|coste|proveedor/.test(q)&&!matches.includes('finance')&&!matches.includes('collections'))matches.push(i===4&&!/proveedor|detalle|desglose|expediente|cliente/.test(q)?'costs':'expenses')
 if(i===4&&!matches.length&&/^compar/.test(q))return 'finance'
 if(matches.length>1)return 'mixed'
 if(matches.length)return matches[0]
 if(/buque|barco/.test(q)||i===1&&/que hay|que tenemos|que queda|donde esta/.test(q))return 'stock'
 if(i===3&&/pendiente/.test(q))return 'billing'
 return ''
}
const booked=a=>a.holdedBilledVerified===true&&a.holdedPriceVerified===true&&a.holdedInvoicedAmount!=null?numeric(a.holdedInvoicedAmount):revenue(a)
const expenseValue=a=>euros(a.importe??a.amount)||0
function readDepartment(i,key,q){
 if(!Number.isInteger(i)||!operations[i]?.has(key))return null
 switch(key){
 case 'capacity':{
  const free=WAREHOUSE_OPERATIONAL_M2-info.area
  return 'El almacén está al '+fmt(info.percent)+' %. '+(free>=0?'Quedan '+fmt(free)+' m² operativos libres.':'Se supera el límite en '+fmt(-free)+' m².')+' Hay '+fmt(info.pallets)+' palés y '+fmt(info.long)+' m² de material largo.'
 }
 case 'stock':{
  const stock=info.stock.map(a=>({ref:a.ref,buque:shipOf(a),zona:a.zona,estado:a.estado,bultos:a.bultos,peso:a.peso,
   mercancias:Array.isArray(a.mercancias)?a.mercancias.filter(Boolean).map(({tipo,cantidad,peso})=>({tipo,cantidad,peso})):[]}))
  const items=scopeOf(q,stock,a=>[a.ref,a.buque,a.zona])
  if(!items.length)return stock.length?'No encuentro entradas activas para esa búsqueda.':'Ahora mismo no hay entradas activas en el almacén.'
  const boats=new Map()
  for(const a of items){
   if(!boats.has(a.buque))boats.set(a.buque,[])
   boats.get(a.buque).push(a)
  }
  return 'Hay '+items.length+' entradas con '+fmt(items.reduce((s,a)=>s+numeric(a.bultos),0))+' bultos en total.\n'+Array.from(boats,([name,batch])=>'\n'+name+bullet(batch.map(a=>join(a.ref,a.zona,warehouseEntryCargoSummary(a),a.estado)))).join('\n')
 }
 case 'agenda':{
  if(!groups.calendarEvents)return 'No hay datos del calendario disponibles.'
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(new Date())
  const events=groups.calendarEvents.filter(a=>(/^transporte/i.test(a.tipoServicio)||a.transporte)&&(!q.includes('hoy')||a.fecha===today))
  return 'Transportes en agenda'+(q.includes('hoy')?' hoy':'')+': '+events.length+'.'+bullet(events.map(a=>join(a.fecha,a.inicio,a.tipoServicio,a.asignado,a.estado)))
 }
 case 'routes':{
  if(!groups.transports)return 'No hay datos de transporte disponibles.'
  const items=scopeOf(q,groups.routes,a=>[a.id,a.ruta,a.conductor,a.vehiculo])
  return 'Transportes activos: '+items.length+'.'+bullet(items.map(a=>join(a.id,a.ruta,a.hora,a.conductor,a.vehiculo,a.estado)))
 }
 case 'expenses':{
  const items=scopeOf(q,groups.expenses,a=>[a.expediente,a.proveedor])
  if(/proveedor/.test(q))return 'Proveedores con gastos registrados'+bullet([...new Set(items.map(a=>a.proveedor).filter(Boolean))])
  return 'Gastos registrados: '+items.length+' por '+money(items.reduce((s,a)=>s+expenseValue(a),0))+'.'+bullet(items.map(a=>join(a.expediente,a.proveedor,a.concepto,a.fecha,money(expenseValue(a)))))
 }
 case 'finance':return financeReply(q)
 case 'costs':{
  return 'Gastos registrados: '+money(groups.expenses.reduce((s,a)=>s+expenseValue(a),0))+'.'
 }
 case 'collections':{
  if(!Array.isArray(groups.invoices))return 'No he podido consultar los cobros.'
  if(/pagos?|pagad|por cobrar|pendiente.*cobr|vencid/.test(q))return 'No puedo confirmar pagos, deudas ni saldos vencidos. Puedo consultar estados de facturas y vencimientos registrados.'
  const due=/vencim|vencid/.test(q)
  const state=/cobrad/.test(q)?'Cobrado':'Facturado'
  const items=scopeOf(q,groups.invoices.filter(a=>!a.groupedInto&&a.estado===state&&(!due||a.vencimiento)),a=>[a.numero||a.id,a.cliente])
  return items.length+' documentos con estado «'+state+'»'+(due?' y vencimiento registrado':'')+' por '+money(items.reduce((n,a)=>n+booked(a),0))+'.'+bullet(items.map(a=>join(a.numero||a.id,a.cliente,money(booked(a)),a.vencimiento)))+'\nEl estado no confirma el saldo pendiente ni los pagos a proveedores.'
 }
 case 'billing':{
  if(!Array.isArray(groups.invoices))return 'No he podido consultar Facturación. No puedo confirmar los importes ni los pendientes.'
  const b=billingSnapshot(groups.cases,groups.invoices)
  const selected=new Set(scopeOf(q,[...b.pending,...b.without],a=>[a.numero,a.id,a.expediente,a.cliente,a.buque||associated(a)?.buque]))
  const pending=b.pending.filter(a=>selected.has(a)),without=b.without.filter(a=>selected.has(a))
  const ready='Expedientes listos sin factura: '+without.length+'.'+bullet(without.map(a=>join(a.id,a.buque,a.cliente)))
  if(/sin factura|sin documento/.test(q))return ready
  return 'Documentos pendientes de facturar: '+pending.length+' por '+money(pending.reduce((n,a)=>n+revenue(a),0))+'.'+bullet(pending.map(a=>join(a.numero||a.id,a.cliente,a.expediente,a.buque||associated(a)?.buque,money(revenue(a)),a.estado)))+'\n\n'+ready+(without.length?'\nEstos expedientes no están incluidos en el importe.':'')
 }
 }
}
function consult(i,text){
 const q=normalize(text)
 if(!info||!Number.isInteger(i)||!operations[i])return {reply:'Consulta no disponible.'}
 const key=operation(i,q)
 const reply=readDepartment(i,key,q)
 const allowed=reply!=null
 audit.unshift([new Date().toLocaleTimeString('es-ES'),people[i][0],allowed?labels[key]:key==='write'?'Cambio bloqueado':key?'Fuera del área':'Sin consulta'])
 audit.length=Math.min(100,audit.length)
 if(allowed)return {reply,allowed}
 if(key==='write')return {reply:'Solo tengo acceso de consulta. No he cambiado ningún registro.'}
 const other=operations.findIndex(keys=>keys.has(key))
 const hint=other>=0?'Para eso, consulta a '+people[other][0]+'. ':key==='mixed'?'Consulta un tema cada vez. ':''
 return {reply:hint+'Soy '+people[i][0]+' y solo consulto '+people[i][1]+'. Prueba con «'+suggestions[i][0]+'».'}
}
const answer=(i,text)=>consult(i,text).reply
function chat(i){
 if(i===boss)return directory()
 current='chat';speaker=i;hideCargo()
 show('<canvas data-id="'+i+'" width="38" height="40"></canvas><div><h2>'+people[i][0]+'</h2><small>'+people[i][1]+' · Consultas de solo lectura</small></div>',
 (i===4?'<button class="primary wide" onclick="openFinance()">Ver rentabilidad y comparar meses →</button>':'')+teamControl()+'<div id="thread" role="log" aria-live="polite"></div><div class="prompts" id="suggested"></div><form id="askForm"><input required maxlength="250" id="question" autocomplete="off" aria-label="Pregunta" placeholder="Pregunta a '+people[i][0]+'…"><button class="primary">Enviar</button></form><details class="method" id="preferences"></details>')
 paintPreferences(i)
 $('askForm').onsubmit=e=>{e.preventDefault();ask($('question').value)}
 paintChat()
}
function paintChat(){
 const thread=$('thread')
 thread.innerHTML=conversations[speaker].map(([q,a,time,note,detail])=>'<div class="card mine">'+esc(q)+'</div><div class="card reply">'+(note?'<small class="aiLabel">'+esc(note)+'</small>':'')+(detail?'<p>'+esc(detail)+'</p><strong class="sourceTitle">Datos de Swiftport</strong>':'')+esc(a)+'<small>'+esc(time)+'</small></div>').join('')||'<p class="card">Hola, soy '+people[speaker][0]+'. ¿Qué quieres consultar?</p>'
 thread.scrollTop=thread.scrollHeight
}
function ask(text){
 const q=text.trim()
 if(!q||!info)return
 const history=conversations[speaker]
 const result=consult(speaker,q)
 if(result.allowed)learn(speaker,q)
 history.push([q,result.reply,stamp])
 if(history.length>20)history.shift()
 $('question').value='';paintChat();if(result.allowed)requestTeam(speaker,history[history.length-1])
 const replies=$('thread').querySelectorAll('.reply')
 if(replies.length)$('thread').scrollTop+=replies[replies.length-1].getBoundingClientRect().top-$('thread').getBoundingClientRect().top-10
}
function teamChat(){
 current='team'
 show('<h2>Hablar con el equipo</h2>',people.slice(0,boss).map(([name,role],i)=>'<button class="person" onclick="chat('+i+')"><canvas data-id="'+i+'" width="38" height="40"></canvas><div class="grow">'+name+'<small>'+role+'</small></div></button>').join(''))
}

let preferenceUser='',localPreferences={}
function preferenceKey(i){return 'swiftport.office.v1.'+preferenceUser+'.'+i}
function preferences(i){
 if(localPreferences[i])return localPreferences[i]
 const result={paused:false,counts:suggestions[i].map(()=>0)}
 if(preferenceUser)try{
  const saved=JSON.parse(localStorage.getItem(preferenceKey(i)))
  result.paused=saved?.paused===true
  result.counts=result.counts.map((_,k)=>Number.isSafeInteger(saved?.counts?.[k])?Math.max(0,Math.min(9999,saved.counts[k])):0)
 }catch{}
 return localPreferences[i]=result
}
function storeCounts(i){
 if(preferenceUser)try{localStorage.setItem(preferenceKey(i),JSON.stringify(preferences(i)))}catch{}
}
function preferredDimension(){
 const c=preferences(4).counts
 return c[3]>Math.max(c[0],c[4])?'client':c[4]>c[0]&&c[4]>=c[3]?'vessel':'ref'
}
function learn(i,text){
 const p=preferences(i)
 if(p.paused)return
 const q=normalize(text),op=operation(i,q)
 if(!operations[i]?.has(op))return
 const k=[op==='agenda'?1:0,op==='capacity'?1:/buque|barco/.test(q)?2:0,/proveedor/.test(q)?1:0,/sin factur|sin documento/.test(q)?1:0,op==='costs'?2:/compar|mensual|meses/.test(q)?5:/buque|barco/.test(q)?4:/cliente/.test(q)?3:/perdidas/.test(q)?1:0,/vencim/.test(q)?2:/cobrad/.test(q)?0:1][i]
 p.counts[k]=Math.min(9999,p.counts[k]+1)
 storeCounts(i);paintPreferences(i)
}
function paintPreferences(i){
 const p=preferences(i)
 $('suggested').innerHTML=suggestions[i].map((s,k)=>({s,k})).sort((a,b)=>p.counts[b.k]-p.counts[a.k]).map(({s,k})=>'<button onclick="ask(suggestions[speaker]['+k+'])">'+esc(s)+'</button>').join('')
 $('preferences').innerHTML='<summary>Preferencias · '+(p.paused?'Pausadas':'Activas')+'</summary><small>Solo se cuentan temas de consulta en este navegador. No se guardan mensajes ni cifras de la empresa en las preferencias.</small><div class="flex"><button onclick="toggleLearning()">'+(p.paused?'Reanudar':'Pausar')+'</button><button onclick="forgetTopics()">Borrar preferencias</button></div>'
}
function toggleLearning(){
 const p=preferences(speaker);p.paused=!p.paused;storeCounts(speaker);paintPreferences(speaker)
}
function forgetTopics(){
 const p=preferences(speaker);p.counts.fill(0);storeCounts(speaker);paintPreferences(speaker)
}
