// Local mode never sends questions. AI mode uses the local Codex connector.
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
 if(!/\b(crea|envia|elimina|borra|registra|modifica|cambia|edita|actualiza|emite|marca|anula|guarda|archiva|mueve|paga|cobra|corrige|cambiar|borrar|eliminar|modificar|sube|baja|quita)\b/.test(q)){
  if(/\b(ganado|ganamos|ganancias?|ganando|perdimos|perdido|gan[oae]|ganar|nos dejo|nos deja|nos reporto|rentable|rentabilidad|beneficios?|margenes?|resultado|perdidas?)\b/.test(q)&&!/mercancia|almacen|stock|bulto|pendiente de facturar|proveedor/.test(q))return 'finance'
  if(i===4&&/\b(ultimo barco|ultimo buque|barco anterior|buque anterior|ultima escala|facturamos|ventas|cuanto se facturo|cuanto hemos facturado)\b/.test(q)&&!/almacen|mercancia|stock|pendiente|bulto/.test(q))return 'finance'
  if(i===0&&/que hay hoy|que tenemos hoy|que toca hoy/.test(q))return 'agenda'
  if(i===3&&/que falta por emitir|que falta por cobrar y facturar|sin emitir|por emitir/.test(q))return 'billing'
  if(i===5&&/que nos deben|quien debe|por ingresar/.test(q))return 'collections'
 }
 if(/\b(corrige|cambiar|borrar|eliminar|modificar|sube|baja|quita)\b/.test(q))return 'write'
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
  if(/que nos deben|quien debe|por ingresar|pagos?|pagad|por cobrar|pendiente.*cobr|vencid/.test(q))return 'No puedo confirmar pagos, deudas ni saldos vencidos. Puedo consultar estados de facturas y vencimientos registrados.'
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
 if(key==='write')return {reply:'No he cambiado ningún registro. La oficina es de solo lectura. Puedo ayudarte a revisar '+specialties[i]+' antes de que hagas el cambio en Swiftport OS.'}
 const other=operations.findIndex(keys=>keys.has(key))
 const hint=other>=0?'Para eso, consulta a '+people[other][0]+'. ':key==='mixed'?'Consulta un tema cada vez. ':''
 return {reply:hint+'¿Quieres consultar '+specialties[i]+'?'+(i===4?' Puedes indicar un barco, un cliente o un periodo.':'')}
}
const answer=(i,text)=>conversation(i,text).reply
function chat(i){
 if(i===boss)return directory()
 current='chat';speaker=i;hideCargo()
 show('<canvas data-id="'+i+'" width="38" height="40"></canvas><div><h2>'+people[i][0]+'</h2><small>'+people[i][1]+' · Consultas de solo lectura</small></div>',
 (i>=2?'<a class="reportLink" href="holded.html">Ver cierre por buque y documentos de Holded →</a>':'')+(i===4?'<button class="primary wide" onclick="openFinance()">Ver rentabilidad y comparar meses →</button>':'')+aiControl(i)+'<div id="thread" role="log" aria-live="polite"></div><div class="prompts" id="suggested"></div><form id="askForm"><input required maxlength="1000" id="question" autocomplete="off" aria-label="Pregunta" placeholder="Pregunta a '+people[i][0]+'…"><button class="primary">Enviar</button></form><details class="method" id="preferences"></details>')
 paintPreferences(i)
 $('askForm').onsubmit=e=>{e.preventDefault();ask($('question').value)}
 paintChat();syncAI(i)
}
function paintChat(){
 const thread=$('thread')
 thread.innerHTML=conversations[speaker].map(([q,a,time,note,detail])=>'<div class="card mine">'+esc(q)+'</div><div class="card reply">'+(note?'<small class="aiLabel">'+esc(note)+'</small>':'')+(detail?'<p>'+esc(detail)+'</p><strong class="sourceTitle">Datos de Swiftport</strong>':'')+esc(a)+'<small>'+esc(time)+'</small></div>').join('')||'<p class="card">Hola, soy '+people[speaker][0]+'. ¿Qué quieres consultar?</p>'
 thread.scrollTop=thread.scrollHeight
}
function ask(text){
 const q=text.trim()
 if(!q||!info)return
 if(aiBusy.has(speaker))return
 if(aiEnabled[speaker]&&!/^(?:olvida|borra|restablece) (?:mis |las )?preferencias$/.test(normalize(q)))return askAI(speaker,q)
 const history=conversations[speaker]
 const result=conversation(speaker,q)
 if(result.allowed)learn(speaker,result.topic||q)
 paintPreferences(speaker)
 history.push([q,result.reply,stamp,'Modo local'])
 if(history.length>20)history.shift()
 $('question').value='';paintChat()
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
  if(saved?.dates===true)result.dates=true
  if(['brief','full'].includes(saved?.style))result.style=saved.style
  if(i===4&&['client','vessel','ref'].includes(saved?.dimension))result.dimension=saved.dimension
  result.paused=saved?.paused===true
  result.counts=result.counts.map((_,k)=>Number.isSafeInteger(saved?.counts?.[k])?Math.max(0,Math.min(9999,saved.counts[k])):0)
 }catch{}
 return localPreferences[i]=result
}
function storeCounts(i){
 if(preferenceUser)try{localStorage.setItem(preferenceKey(i),JSON.stringify(preferences(i)))}catch{}
}
function preferredDimension(){
 if(preferences(4).dimension)return preferences(4).dimension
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
 storeCounts(i);if(speaker===i&&current==='chat')paintPreferences(i)
}
function paintPreferences(i){
 const p=preferences(i)
 $('suggested').innerHTML=suggestions[i].map((s,k)=>({s,k})).sort((a,b)=>p.counts[b.k]-p.counts[a.k]).map(({s,k})=>'<button onclick="ask(suggestions[speaker]['+k+'])">'+esc(s)+'</button>').join('')
 if(i===4)$('suggested').innerHTML='<button onclick="ask(voyagePrompt())">'+(dialogue[4].day?'Barco anterior':'Último barco')+'</button>'+$('suggested').innerHTML
 if(i===4&&dialogue[i].choices?.length>1&&!dialogue[i].selected){
  $('suggested').innerHTML=dialogue[i].choices.slice(0,8).map((a,j)=>'<button onclick="ask(String('+(j+1)+'))">'+esc(join(a.name,a.ref))+'</button>').join('')+$('suggested').innerHTML
 }
 $('preferences').innerHTML='<summary>Preferencias · '+(p.paused?'Pausadas':'Activas')+'</summary><small>En este navegador se guardan contadores de temas y opciones de formato, sin texto del chat. '+(p.dates?'Fechas activadas. ':'')+' Puedes decir «prefiero respuestas breves» o «prefiero respuestas detalladas». No se guardan mensajes ni cifras de la empresa en las preferencias.</small><div class="flex"><button onclick="toggleLearning()">'+(p.paused?'Reanudar':'Pausar')+'</button><button onclick="forgetTopics()">Borrar preferencias</button></div>'
}
function toggleLearning(){
 const p=preferences(speaker);p.paused=!p.paused;storeCounts(speaker);paintPreferences(speaker)
}
function forgetTopics(){
 const p=preferences(speaker);p.counts.fill(0);delete p.style;delete p.dimension;delete p.dates;storeCounts(speaker);paintPreferences(speaker)
}

function voyagePrompt(){return dialogue[4].day?"¿Y el anterior?":"¿Cuánto hemos ganado en el último barco?"}
// Session-only context. Only enumerated presentation choices can persist.
let dialogue=people.map(()=>({}))
const specialties=['transportes activos o la agenda de hoy','existencias, buques o espacio disponible','gastos por expediente o proveedor','documentos pendientes y expedientes sin factura','beneficios, ventas y costes por buque, operación o cliente','facturas cobradas y vencimientos registrados']
function lastVoyage(q,state){
 if(!Array.isArray(groups.invoices))return 'No he podido leer Facturación. Pulsa Actualizar para volver a intentarlo.'
 const rows=operationRows(groups.cases,groups.invoices).map(row=>{
  const names=[...new Set(row.parts.map(d=>d.vessel))]
  return {...row,name:names.join(' / '),day:row.parts.map(d=>d.day).sort().at(-1)}
 })
 const dated=rows.filter(r=>r.day&&r.name!=='Sin buque').sort((a,b)=>b.day.localeCompare(a.day))
 const dates=[...new Set(dated.map(r=>r.day))]
 const previous=/anterior|penultim/.test(q)
 const index=previous?(state.day&&!/penultim/.test(q)?dates.findIndex(d=>d<state.day):1):0
 const date=dates[index]
 if(!date&&!previous){delete state.day;delete state.selected;delete state.choices;state.needVessel=true}
 if(!date)return previous?'No encuentro otro buque con una fecha anterior. Puedes buscar por nombre o expediente.':'No tengo operaciones de buques con fecha de documento. Dime el nombre del buque o el expediente para buscar su margen.'
 const options=dated.filter(r=>r.day===date)
 const fmtDay=date.split('-').reverse().join('/')
 delete state.needVessel;state.day=date;state.choices=options.map(r=>({name:r.name,ref:r.ref}))
 if(options.length>1){
  state.selected=null
  return 'Hay '+options.length+' operaciones con la misma fecha de documento ('+fmtDay+'). ¿Cuál quieres revisar?'+bullet(options.map((r,j)=>(j+1)+'. '+join(r.name,r.ref)))+'\nResponde con el número o la referencia.'
 }
 state.selected=options[0].ref
 return voyageResult(options[0],date,rows)
}
function voyageResult(row,day,rows){
 const title=join(row.name,row.ref,day.split('-').reverse().join('/'))
 const group=row.refs.length>1?' Es una factura conjunta. El resultado corresponde al grupo completo.':''
 const missing=rows.filter(r=>!r.day).length
 const caveat='\nOrden por fecha de documento, no por llegada a puerto.'+(missing?' Hay '+missing+' operaciones sin fecha.':'')+group
 if(row.rate==null)return title+'\nVentas: '+money(row.sales)+'. No puedo confirmar el beneficio. '+row.reason+'. Revisa el expediente en Swiftport OS.'+caveat
 return title+'\n'+(row.profit<0?'Pérdida':row.profit===0?'Resultado':'Beneficio')+': '+money(Math.abs(row.profit))+' · Margen: '+marginText(row.rate)+'.\nVentas: '+money(row.sales)+' · Costes: '+money(row.cost)+' · '+row.docs+' '+(row.docs===1?'documento':'documentos')+'.'+caveat
}
function recentFinance(q,state){
 const recent=/\b(ultimo|ultima|penultimo|penultima|anterior|mas reciente)\b/.test(q)
 const ship=/\b(barco|buque|navio|embarcacion|escala)\b/.test(q)
 if(recent&&(ship||state.day)&&!/mes|semana|ano|trimestre|cliente/.test(q)){
  if(/lleg|atrac|descarg|zarp|salio/.test(q))return 'En Finanzas puedo ordenar por fecha de documento. ¿Quieres el último buque facturado?'
  return lastVoyage(q,state)
 }
 if(!state.day||!state.choices)return null
 const pick=q.replace(/^(?:no |me referia al |me referia a |era |quiero |el |la |numero |opcion |buque |barco |expediente )+/g,'')
 let chosen=state.choices.filter((a,j)=>String(j+1)===pick||normalize(a.ref)===pick||normalize(a.name)===pick)
 if(!chosen.length&&/^(?:y |dame |dime |cual fue |cuanto fue |cuanto fueron |muestrame |el |los |las |su |sus |que |cuanto )*(?:margen|porcentaje|beneficio|costes?|gastos?|resultado|ventas|detalle|desglose|hemos ganado|ganamos|cliente|como lo calculaste)(?: de ese barco| de ese buque| tuvo)?$/.test(q)){
  chosen=state.choices.filter(a=>a.ref===state.selected)
  if(!chosen.length)return 'Necesito que elijas una operación por número o referencia antes de calcularlo.'
 }
 if(chosen.length>1)return 'Hay varias operaciones para ese buque. Indica el número de la lista.'
 if(!chosen.length)return null
 if(!Array.isArray(groups.invoices))return 'Facturación no disponible.'
 const rows=operationRows(groups.cases,groups.invoices)
 const row=rows.find(a=>a.ref===chosen[0].ref)
 if(!row||!row.parts.some(a=>a.day===state.day))return 'Esa operación ya no aparece. Pídeme de nuevo el último barco.'
 state.selected=row.ref
 return voyageResult({...row,name:chosen[0].name},state.day,rows)+(/cliente/.test(q)?'\nCliente: '+[...new Set(row.parts.map(d=>d.client))].join(', '):'')
}
function correction(i,q,state){
 const reset=/^(?:olvida|borra|restablece) (?:mis |las )?preferencias$/.test(q)
 const style=/\b(breve|breves|corto|cortas|resumido|resumidas|solo totales|solo el total|mas corto|sin detalle|resumelo)\b/.test(q)?'brief':/\b(detallado|detalladas|mas detalle|con detalle|con desglose|completo|completas|desglosalo)\b/.test(q)?'full':''
 const dim=i===4&&/por (cliente|buque|barco|operacion|expediente)s?\b/.test(q)?dimensionFor(q):''
 const explicit=/\b(prefiero|siempre|recuerda|a partir de ahora|por defecto|en adelante|quiero que|cambia la vista|cambia el formato)\b/.test(q)
 if(!reset&&!(style||dim&&explicit))return null
 const p=preferences(i)
 if(reset){
  p.counts.fill(0);delete p.style;delete p.dimension;delete p.dates;storeCounts(i)
  return {reply:'He borrado mis preferencias de presentación y los contadores de temas.'}
 }
 if(!explicit&&(!style||!state.last||!/^(?:mas corto|mas detalle|resumelo|desglosalo|solo el total|solo totales|con detalle|sin detalle|mas breve|mas resumido|con desglose)$/.test(q)))return null
 if(explicit&&p.paused)return {reply:'Las preferencias están pausadas. Puedes reanudarlas en Preferencias para guardar este cambio.'}
 if(explicit){
  if(style)p.style=style
  if(dim)p.dimension=dim
  storeCounts(i)
 }
 const message=explicit?'Usaré '+[style==='brief'?'respuestas breves':style?'respuestas detalladas':'',dim?({client:'la vista por cliente',vessel:'la vista por buque',ref:'la vista por operación'})[dim]:''].filter(Boolean).join(' y ')+'.':''
 return {reply:message,replay:dim?'rentabilidad por '+({client:'cliente',vessel:'buque',ref:'operacion'})[dim]:state.last,style}
}
function presentReply(i,reply,style){
 if((style||preferences(i).style)!=='brief')return reply
 if(reply.includes('Orden por fecha'))return reply.split('\n').filter(l=>!l.startsWith('Ventas: ')||l.includes('No puedo')).join('\n')
 if(reply.includes('¿Cuál quieres')||reply.includes('No puedo confirmar'))return reply
 const lines=reply.split('\n')
 return lines.length>3?lines.slice(0,2).join('\n')+'\nPuedes pedirme «más detalle».':reply
}
function conversation(i,text){
 const q=normalize(text),state=dialogue[i]
 if(!Number.isInteger(i)||!info||!state||!operations[i])return {reply:'Consulta no disponible.'}
 const greet=/^(hola|holaa+|buenas|buenos dias|buenas tardes|buenas noches|hey)(?: (marta|giani|moises|carlos|lucia|leo))?$/
 if(greet.test(q))return {reply:'¡Hola! Soy '+people[i][0]+'. ¿Revisamos '+specialties[i]+'?'+(i===4?' Puedo empezar por el beneficio del último barco.':'')}
 if(/^(gracias|muchas gracias|perfecto|vale|ok)$/.test(q))return {reply:'De acuerdo. Si quieres, seguimos con otra consulta.'}
 if(/^(?:no |eso |asi )?(?:no es eso|no era eso|esta mal|te equivocas|eso no|no lo has entendido|no has entendido|incorrecto)$/.test(q)||q==='no'){
  return {reply:'¿Qué parte corrijo? '+['Puedes indicar «del conductor …» o pedir la agenda de hoy.','Dime «del buque …» o «de la referencia …».','Dime «del proveedor …» o «del expediente …».','Puedes precisar «del cliente …» o «sin factura».','Dime «el anterior», «por cliente» o «del buque …».','Indica «facturas cobradas» o «facturas facturadas».'][i]}
 }
 if(i===4&&/^(?:que |cuanto |dime |quiero saber |y )*(?:hemos ganado|ganamos|beneficio|margen|rentabilidad|ingresos|ventas)? ?(?:el |este |del |en el )?(?:ultimo mes|mes pasado|este mes|mes anterior|mes actual)$/.test(q)){
  const now=new Date(new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(new Date())+'T00:00:00Z')
  now.setUTCDate(1)
  if(!/este mes|mes actual/.test(q))now.setUTCMonth(now.getUTCMonth()-1)
  return conversation(i,'rentabilidad en '+monthsES[now.getUTCMonth()]+' de '+now.getUTCFullYear())
 }
 const edit=correction(i,q,state)
 if(edit&&!edit.replay)return edit
 let query=edit?.replay||q
 if(i===4&&state.needVessel&&!edit&&!operation(i,q)&&!q.startsWith('no '))query='rentabilidad del buque '+q
 if(i===4&&/^(?:y |dime |dame |cuales son |en que |que |las |sus |de que )*(?:fechas?|dias?)(?: fueron| son| tenian| tienen| de esos barcos)?$/.test(query))return {reply:contextDates(i),allowed:true,topic:'rentabilidad por buque'}
 const raw=operation(i,query)
 if(raw==='write')return consult(i,query)
 if(i===4&&state.day&&/^(?:y )?(?:comparalo|compara|comparame)(?: con)? (?:el )?anterior$/.test(query)){
  const current=recentFinance('detalle',state)
  if(!state.selected||!current)return {reply:'Elige primero el buque por número o referencia.'}
  const before=lastVoyage('anterior',{...state})
  return {reply:current+'\n\nAnterior\n'+before,allowed:true,topic:'rentabilidad por buque'}
 }
 if(i===4&&['','finance','stock','costs','expenses','collections','billing'].includes(raw)&&!/almacen|mercancia|proveedor|stock|bulto|pendiente|vencimiento/.test(query)){
  const reply=recentFinance(query,state)
  if(reply!=null){
   audit.unshift([new Date().toLocaleTimeString('es-ES'),'Marta','Resultado por buque']);if(audit.length>100)audit.pop()
   if(!edit)state.last=state.selected?'detalle':query
   return {reply:[edit?.reply,presentReply(i,reply,edit?.style)].filter(Boolean).join('\n'),allowed:true,topic:'rentabilidad por buque'}
  }
 }
 if(state.last&&!edit){
  const follow=query.replace(/^(?:no |me referia a |queria |mejor |y |ahora |en vez de eso )+/,'').replace(/^(?:me referia al|al|el) (barco|buque|cliente|proveedor|conductor|expediente) /,'del $1 ')
  if(i===4&&/^(por (cliente|barco|buque|operacion)|del (buque|cliente|barco) |en (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre))/.test(follow)){
   const period=state.last.match(/\ben (?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)(?: de)?(?: 20\d\d)?\b/)?.[0]
   const oldDim=dimensionFor(state.last)
   const preserve=/^en /.test(follow)&&(state.last.match(/del (?:cliente|barco|buque) .+?(?= en |$)/)?.[0]||({client:'por cliente',vessel:'por buque',ref:'por operacion'})[oldDim])
   query='rentabilidad '+(preserve?preserve+' ':'')+follow+(period&&!monthlyQuery(follow).length?' '+period:'')
  }else if(/^(del (buque|cliente|proveedor|conductor|expediente)|de la referencia) /.test(follow)&&i!==4){
   const key=operation(i,state.last)
   if(operations[i].has(key))query=(key==='collections'?(/cobrad/.test(state.last)?'facturas cobradas':'facturas facturadas'):key==='agenda'?'agenda':labels[key])+' '+follow
  }else if(/^(y )?(en total|otra vez|actualiza la consulta|repite|recalcula)$/.test(query))query=state.last
 }
 const result=consult(i,query)
 if(result.allowed){
  state.last=query;delete state.needVessel;delete state.day;delete state.choices;delete state.selected
  result.reply=[edit?.reply,presentReply(i,result.reply,edit?.style)].filter(Boolean).join('\n')
  result.topic=query
 }
 return result
}

function contextDates(i){
 if(!Array.isArray(groups.invoices))return 'Facturación no disponible.'
 const last=conversations[i].at(-1)?.[1]||''
 const parts=operationRows(groups.cases,groups.invoices).flatMap(a=>a.parts)
 const lines=last.split('\n').filter(l=>l.includes('·'))
 const entries=new Map()
 for(const line of lines){
  const first=normalize(line.split('·')[0])
  for(const a of parts){
   if(![a.ref,a.vessel,a.client].some(v=>normalize(v)===first))continue
   const label=join(a.vessel,a.ref)
   if(!entries.has(label))entries.set(label,new Set())
   entries.get(label).add(a.day?a.day.split('-').reverse().join('/'):'Sin fecha registrada')
  }
 }
 if(!entries.size)return '¿De qué buque, cliente o expediente quieres la fecha?'
 return 'Fechas de los documentos de la consulta anterior:'+bullet([...entries].map(([label,days])=>join(label,[...days].sort().join(', '))))+'\nPueden corresponder a proformas de Holded. No indican la llegada a puerto.'
}
