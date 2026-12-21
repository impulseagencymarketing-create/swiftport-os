const fmt=n=>n.toLocaleString('es-ES',{maximumFractionDigits:2})
const names={stock:'Mercancía',history:'Expediciones',routes:'Transportes activos',transports:'Transportes',cases:'Expedientes',calendarEvents:'Calendario',vessels:'Buques',providers:'Transportistas',customs:'Aduanas',clients:'Clientes',invoices:'Facturación',expenses:'Gastos'}
let groups={},info=null,loading=false,animation=null,current='',limit=40,stamp='',generation=0
const busy=i=>true
const profile=i=>chat(i)
const docks=()=>browse('routes')
tags.forEach((b,i)=>{b.textContent=people[i][0];b.title=people[i][1]+' · '+(i===boss?'Resumen general':'Solo lectura')})
const join=(...items)=>items.filter(x=>x!=null&&x!==''&&typeof x!=='object').join(' · ')
const money=n=>typeof n==='number'?n.toLocaleString('es-ES',{style:'currency',currency:'EUR'}):''
function row(key,a){
 if(key==='stock'||key==='history')return [join(shipOf(a),a.ref)||'Sin referencia',join(a.expediente,a.zona,a.estado),warehouseEntryCargoSummary(a),join(a.entrada||a.fechaRecepcion,a.peso,fmt(warehouseFloorArea(a))+' m² computables'),...(a.mercancias||[]).map(l=>join(l.descripcion,l.seguimiento,l.observaciones)),a.observaciones]
 return [join(a.titulo||a.ruta||a.buque||a.nombre||a.name||a.cliente||a.concepto,a.numero||a.id||a.ref),join(a.expediente,a.estado||a.status,a.puerto,a.fecha,a.inicio||a.hora,a.asignado||a.conductor,a.vehiculo),join(a.tipoServicio,a.eta,a.concepto,a.vencimiento,money(a.importe),a.imo,a.mmsi,a.zona),join(a.cliente,a.proveedor,a.descripcion,a.destino,a.origen)]
}
function totals(){
 let free=WAREHOUSE_OPERATIONAL_M2-info.area
 return '<div class="card"><b>'+fmt(info.percent)+' % ocupado</b> · '+fmt(info.packages)+' bultos<progress max="100" value="'+info.percent+'"></progress><p>'+fmt(info.pallets)+' palés · '+fmt(info.long)+' m² de material largo</p><small>'+fmt(info.area)+' de '+fmt(WAREHOUSE_OPERATIONAL_M2)+' m² operativos · '+fmt(Math.abs(free))+(free<0?' m² de exceso':' m² libres')+'</small><small>75 m² totales · 30 plazas de europalé. Las cajas y los paquetes sin plaza declarada no suman superficie.</small></div>'
}
function directory(){
 current='all'
 show('<h2>Resumen de Swiftport OS</h2>','<small>'+stamp+'</small>'+totals()+'<div class="counts">'+Object.keys(names).map(k=>'<button onclick="browse(\''+k+'\')">'+names[k]+' <b>'+(groups[k]?.length??'—')+'</b></button>').join('')+'</div><p style="margin-top:16px"><a href="/">Abrir todas las secciones de Swiftport OS</a></p><details><summary>Consultas de esta sesión · '+audit.length+'</summary><small>Últimas 100 acciones. Se borran al ocultar la oficina.</small>'+audit.map(entry=>'<div class="card">'+esc(entry.join(" · "))+"</div>").join("")+'</details>')
}
function browse(k){
 current=k;limit=40
 show('<h2>'+names[k]+'</h2>',(k==='stock'?totals():'')+'<input type="search" id="query" placeholder="Buscar por referencia, nombre o estado" aria-label="Buscar"><small id="found"></small><div id="list"></div><button class="wide" onclick="directory()">Resumen general</button>')
 $('query').oninput=()=>{limit=40;listRows()};listRows()
}
function listRows(){
 if(!groups[current]){$('found').textContent='Datos no disponibles para esta consulta.';$('list').innerHTML='';return}
 const clean=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 let q=clean($('query').value.trim()),items=groups[current].map((a,index)=>({fields:row(current,a),index})).filter(({fields:a})=>clean(a.join(' ')).includes(q))
 $('found').textContent=items.length+' registros · '+stamp
 $('list').innerHTML=items.slice(0,limit).map(({fields:[title,meta,...rest],index})=>'<article class="card"><b>'+esc(title||'Sin nombre')+'</b><small>'+esc(meta)+'</small>'+rest.filter(Boolean).map(s=>'<p>'+esc(s)+'</p>').join('')+(['stock','history'].includes(current)?photoButton(groups[current][index],current,index):'')+'</article>').join('')+(items.length>limit?'<button onclick="limit+=40;listRows()">Mostrar más</button>':'')
}
function clearView(message){
 for(const controller of runningTeam)controller.abort();useTeam=false;clearPhotos();preferenceUser="";localPreferences={};dialogue=people.map(()=>({}));financeRows=[];audit.length=0;conversations=people.map(()=>[]);mapCargo([],[]);hideCargo();$('cargoTip').innerHTML='';clearInterval(animation);animation=null;groups={};routes=[];info=null
 if(panel.open)panel.close();panel.innerHTML='';$('dashboard').hidden=true;$('gate').hidden=false
 $('gate').innerHTML=esc(message)+'<a href="/">Abrir Swiftport OS e iniciar sesión</a><button onclick="refresh()">Volver a comprobar</button>'
}
async function request(path){
 let response=await fetch('/api/'+path+'.php',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(18000)})
 if(!response.ok)throw Error(String(response.status))
 return response.json()
}
async function refresh(){
 if(loading)return
 const token=++generation;loading=true;$('refresh').disabled=true
 try{
  const me=await request('auth/me')
  if(!me.authenticated||!(me.user.roles||[me.user.role]).includes('admin'))throw Error('403')
  const [op,finance]=await Promise.all([request('operational'),request('finance').catch(e=>{if(e.message==='401'||e.message==='403')throw e;return null})])
  if(token!==generation)return
  const uid=String(me.user.id??'')
  if(uid!==preferenceUser){clearView('Actualizando usuario…');preferenceUser=uid}
  let data=op.data
  info=inventory(data)
  groups={stock:info.stock,history:info.history,routes:info.routes}
  for(let key of ['cases','transports','vessels','calendarEvents','providers','customs'])if(Array.isArray(data[key]))groups[key]=data[key]
  if(finance){groups.invoices=finance.invoices;groups.clients=finance.clients}
  groups.expenses=data.cases.flatMap(a=>(a.gastos||a.expenses||[]).map(b=>({...b,expediente:a.id})))
  stamp='Consulta '+new Date().toLocaleTimeString('es-ES')
  $('sync').textContent=stamp+' · cada 45 s'
  $('capacity').innerHTML='<b>'+fmt(info.percent)+' %</b>Ocupación<progress max="100" value="'+info.percent+'"></progress><small>'+fmt(info.pallets)+' palés · '+fmt(info.packages)+' bultos · '+info.stock.length+' entradas</small>'
  routes=info.routes.slice(0,2);mapCargo(info.stock,data.cases)
  c=bg.getContext('2d');c.clearRect(-242,0,1282,620);room();c=ctx;depot()
  $('gate').hidden=true;$('dashboard').hidden=false;layout();render()
  if(!animation)animation=setInterval(render,60)
  if(panel.open&&current==='cargo'){if($('viewer').open)$('viewer').onclose=()=>{if(current==='cargo')panel.close()};else panel.close()}
  if(panel.open&&current==='performance'){refreshFinance();return}
  if(panel.open&&current!=='chat'&&current!=='team'){if(current==='all')directory();else{let q=$('query').value,scroll=$('list').scrollTop,focus=document.activeElement===$('query'),saved=limit;browse(current);limit=saved;$('query').value=q;listRows();$('list').scrollTop=scroll;if(focus)$('query').focus()}}
 }catch(e){if(token===generation)clearView(e.message==='401'?'Inicia sesión en Swiftport OS para consultar la oficina.':e.message==='403'?'Esta vista de dirección requiere una cuenta de administrador.':'No se han podido consultar los datos. No se muestran cifras de ejemplo.')}
 finally{if(token===generation){loading=false;$('refresh').disabled=false}}
}
window.onresize=layout
document.addEventListener('visibilitychange',()=>{if(document.hidden){generation++;loading=false;clearView('Vista en pausa.')}else refresh()})
window.addEventListener('pageshow',()=>{if(!document.hidden)refresh()})
setInterval(()=>{if(!document.hidden)refresh()},45000)
refresh()
