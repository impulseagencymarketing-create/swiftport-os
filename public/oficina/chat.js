// Queries run against the current authenticated snapshot. No messages leave the page.
const suggestions=[
 ['¿Qué transportes tenemos activos?','¿Qué hay en el calendario hoy?'],
 ['¿Qué mercancía tenemos en el almacén?','¿Cuánto espacio queda?','¿Qué buques tenemos?'],
 ['¿Qué gastos tenemos?','¿Qué hay pendiente de facturar?'],
 ['¿Qué tenemos pendiente de facturar?','¿Qué expedientes están sin factura?'],
 ['¿Cuánto queda por facturar?','¿Qué gastos hay?'],
 ['¿Qué facturas figuran como cobradas?','¿Qué facturas figuran como facturadas?']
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
 const explicit=q.match(/(?:^| )(?:para el buque|del buque|de la nave|del cliente|del expediente|de la referencia|buscar|busca) (.+)$/)?.[1]
 const match=(a,s)=>fields(a).some(v=>normalize(v).includes(s))
 if(explicit)return rows.filter(a=>match(a,explicit))
 const terms=[...new Set(rows.flatMap(fields).map(normalize).filter(s=>s.length>2&&padded.includes(' '+s+' ')))]
 if(terms.length)return rows.filter(a=>fields(a).some(v=>terms.includes(normalize(v))))
 if(/\b(sw|alm|tr|fac) \d/.test(q))return []
 return rows
}
const bullet=lines=>lines.length?'\n'+lines.map(s=>'• '+s).join('\n'):''
const associated=a=>caseIndex.get(refKey(a.expediente))
const identity=a=>[a.id,a.ref,a.buque,a.expediente,a.cliente,a.zona,a.conductor,a.vehiculo,associated(a)?.buque,associated(a)?.cliente]
function answer(i,text){
 const q=normalize(text),suggest=()=> 'Puedo consultar los datos de Swiftport. Prueba con «'+suggestions[i][0]+'» o usa los botones del chat.'
 if(!q||!info)return 'No hay una consulta actualizada. Pulsa Actualizar.'
 if(/\b(hola|buenos dias|buenas)\b/.test(q)&&q.split(' ').length<=3)return 'Hola, soy '+people[i][0]+'. '+suggest()
 if(/\b(crea|envia|elimina|borra|registra|modifica|emite|haz una|marca como)\b/.test(q))return 'Solo tengo acceso de consulta. No he cambiado ningún registro.'
 if(/capacidad|ocupacion|espacio|huecos|plazas|sitio queda/.test(q)){
  const free=WAREHOUSE_OPERATIONAL_M2-info.area
  return 'El almacén está al '+fmt(info.percent)+' %. '+(free>=0?'Quedan '+fmt(free)+' m² operativos libres.':'Se supera el límite en '+fmt(-free)+' m².')+' Hay '+fmt(info.pallets)+' palés y '+fmt(info.long)+' m² de material largo. El límite equivale a 30 europalés.'
 }
 if(/factur|cobrad|cobrar|vencim|holded|cobros|pendiente de pago/.test(q)||i===3&&/pendiente|borrador/.test(q)){
  if(!Array.isArray(groups.invoices))return 'No he podido consultar Facturación. No puedo confirmar los importes ni los pendientes.'
  if(/por cobrar|pendiente.*cobr|pendiente de pago|vencid|vencim|cobros/.test(q))return 'El estado de una factura no confirma el saldo bancario. Puedo listar las que figuran como facturadas o cobradas.'
  const line=a=>join(a.numero||a.id,a.cliente,a.expediente,associated(a)?.buque,money(revenue(a)),a.estado)
  const state=/cobrad/.test(q)?'Cobrado':/facturad[oa]s?\b/.test(q)&&!/sin factur|no factur|pendiente/.test(q)?'Facturado':/enviad.*holded/.test(q)?'Enviado a Holded':''
  if(state){
   const items=scopeOf(q,groups.invoices.filter(a=>!a.groupedInto&&a.estado===state),identity)
   return items.length+' documentos con estado «'+state+'» por '+money(items.reduce((n,a)=>n+revenue(a),0))+'.'+bullet(items.map(line))
  }
  const b=billingSnapshot(groups.cases,groups.invoices)
  const selected=new Set(scopeOf(q,[...b.pending,...b.without],identity))
  const pending=b.pending.filter(a=>selected.has(a)),without=b.without.filter(a=>selected.has(a))
  const ready='Expedientes listos sin factura: '+without.length+'.'+bullet(without.map(a=>join(a.id,a.buque,a.cliente)))
  if(/sin factura|sin documento/.test(q))return ready
  return 'Documentos pendientes de facturar: '+pending.length+' por '+money(pending.reduce((n,a)=>n+revenue(a),0))+'.'+bullet(pending.map(line))+'\n\n'+ready+(without.length?'\nEstos expedientes no están incluidos en el importe.':'')
 }
 if(/gasto|coste|proveedor/.test(q)){
  const items=scopeOf(q,groups.expenses,identity)
  return 'Gastos registrados: '+items.length+' por '+money(items.reduce((s,a)=>s+numeric(a.importe??a.amount),0))+'.'+bullet(items.map(a=>join(a.expediente,a.proveedor,a.concepto,a.fecha,money(numeric(a.importe??a.amount)))))
 }
 if(/calendario|agenda|eventos/.test(q)){
  if(!groups.calendarEvents)return 'No hay datos del calendario disponibles.'
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(new Date())
  const events=groups.calendarEvents.filter(a=>!q.includes('hoy')||a.fecha===today)
  return 'Eventos '+(q.includes('hoy')?'de hoy':'registrados')+': '+events.length+'.'+bullet(events.map(a=>join(a.fecha,a.inicio,a.titulo,a.asignado,a.estado)))
 }
 if(/transporte|ruta|camion|conductor|viaje/.test(q)){
  if(!groups.transports)return 'No hay datos de transporte disponibles.'
  const items=scopeOf(q,groups.routes,identity)
  return 'Transportes activos: '+items.length+'.'+bullet(items.map(a=>join(a.id,a.ruta,a.hora,a.conductor,a.vehiculo,a.estado)))
 }
 if(/mercancia|almacen|stock|bulto|pale[t]?s?\b|caja|buque|barco|recepcion|zona|ubicacion|\balm \d/.test(q)||i===1&&/que hay|que tenemos|que queda|donde esta/.test(q)){
  const items=scopeOf(q,info.stock,identity)
  if(!items.length)return info.stock.length?'No encuentro entradas activas para esa búsqueda.':'Ahora mismo no hay entradas activas en el almacén.'
  const boats=new Map()
  for(const a of items){
   const key=shipOf(a)
   if(!boats.has(key))boats.set(key,[])
   boats.get(key).push(a)
  }
  const total=items.reduce((s,a)=>s+numeric(a.bultos),0)
  return 'Hay '+items.length+' entradas con '+fmt(total)+' bultos en total.\n'+Array.from(boats,([name,batch])=>'\n'+name+bullet(batch.map(a=>join(a.ref,a.zona,warehouseEntryCargoSummary(a),a.estado)))).join('\n')
 }
 return suggest()
}
function chat(i){
 if(i===boss)return directory()
 current='chat';speaker=i;hideCargo()
 show('<canvas data-id="'+i+'" width="38" height="40"></canvas><div><h2>'+people[i][0]+'</h2><small>'+people[i][1]+' · Consultas de solo lectura</small></div>',
 teamControl()+'<div id="thread" role="log" aria-live="polite"></div><div class="prompts">'+suggestions[i].map((s,k)=>'<button onclick="ask(suggestions[speaker]['+k+'])">'+s+'</button>').join('')+'</div><form id="askForm"><input required maxlength="250" id="question" autocomplete="off" aria-label="Pregunta" placeholder="Pregunta a '+people[i][0]+'…"><button class="primary">Enviar</button></form><button class="wide" onclick="browse(areas[speaker])">Ver '+names[areas[i]].toLowerCase()+'</button>')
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
 history.push([q,answer(speaker,q),stamp])
 if(history.length>20)history.shift()
 $('question').value='';paintChat();requestTeam(speaker,history[history.length-1])
 const replies=$('thread').querySelectorAll('.reply')
 if(replies.length)$('thread').scrollTop+=replies[replies.length-1].getBoundingClientRect().top-$('thread').getBoundingClientRect().top-10
}
function teamChat(){
 current='team'
 show('<h2>Hablar con el equipo</h2>',people.slice(0,boss).map(([name,role],i)=>'<button class="person" onclick="chat('+i+')"><canvas data-id="'+i+'" width="38" height="40"></canvas><div class="grow">'+name+'<small>'+role+'</small></div></button>').join(''))
}
