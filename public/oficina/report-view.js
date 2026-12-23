const el=id=>document.getElementById(id)
const html=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const num=n=>n==null?'—':n.toLocaleString('es-ES',{maximumFractionDigits:2,minimumFractionDigits:2})
const eur=n=>n==null?'—':num(n)+' €'
const lines=(...v)=>v.map(html).join('<br>')
const costButton=c=>'<button class="cost-button" data-cost-case="'+html(c.id)+'">'+eur(c.cost)+'<small>Ver gastos y facturas</small></button>'
const gain=n=>n==null?'—':'<span class="'+(n<0?'loss':'gain')+'">'+eur(n)+'</span>'
const keys=Object.keys(holdedTypes)
for(const k of keys)el('kind').add(new Option('Holded · '+holdedTypes[k],k))
let page=0
function clearReport(){
 page=0;el('pages').style.display='none'
 for(const id of ['head','body','totals','warning','count','state'])el(id).textContent=''
}
function displayReport(){
 const data=reportCache
 if(!data)return
 const k=el('kind').value,q=hKey(el('search').value)
 const includes=values=>values.some(v=>hKey(v).includes(q))
 const match=new Map(data.cases.map(c=>[hKey(c.id),c]))
 const linked=d=>d.refs.length===1&&match.get(d.refs[0])
 const unknown=data.docs.filter(d=>!d.void&&!linked(d))
 el('state').textContent='Consulta de las '+data.at+' · '+data.docs.length+' documentos de Holded · '+data.cases.length+' expedientes de Swiftport · '+unknown.length+' sin asignación única'
 el('state').textContent+=' · '+data.docs.filter(d=>d.kind==='proforma'&&['converted','billed','invoiced'].includes(d.status)).length+' proformas marcadas como facturadas'
 if(data.legacy)el('state').textContent+=' · API clásica. Borradores según disponibilidad de Holded. Tickets independientes no incluidos. Costes de Swiftport y facturas de compra.'
 el('warning').textContent=data.errors.length?'Consulta incompleta. Márgenes suspendidos. '+data.errors.join(' · '):''
 let columns=[],rows=[]
 el('totals').textContent=''
 if(k==='receipt'&&data.legacy)el('warning').textContent='La conexión clásica no ofrece tickets por separado. Consulta las compras y los gastos de expedientes.'
 if(keys.includes(k)||k==='unlinked'){
  columns=['Documento','Fecha','Tercero','Tipo','Base','Expediente','Estado']
  rows=(k==='unlinked'?unknown:data.docs.filter(d=>d.kind===k)).filter(d=>includes([d.number,d.party,...d.refs,linked(d)?.buque])).map(d=>[html(d.number||'Sin número'),html(d.day),html(d.party),holdedTypes[d.kind],lines(num(d.amount),d.currency),lines(d.refs.join(' + ')||'Sin vincular',linked(d)?.buque),html(d.void?'Excluido':d.status||'—')])
 }else if(k==='costs'){
  columns=['Expediente','Buque','Proveedor','Número','Fecha','Coste','Concepto / revisión']
  rows=data.cases.flatMap(c=>c.costs.filter(g=>includes([c.id,c.buque,g.proveedor,g.invoiceNumber,g.concepto])).map(g=>[html(c.id),html(c.buque),html(g.proveedor),html(g.invoiceNumber),html(g.fecha),'<button class="cost-button" data-cost-case="'+html(c.id)+'">'+eur(hNumber(g.importe??g.amount))+'</button>',lines(g.concepto,g.estimated?'Estimado':g.receiptVerified?'Justificante revisado':'Pendiente de revisión')]))
 }else{
  const list=data.cases.filter(c=>(k==='all'||c.done&&c.phase===(k==='pending'?'Terminado pendiente':'Facturado'))&&includes([c.buque,c.cliente,c.id,c.source]))
  const valid=list.filter(c=>c.profit!=null),sum=key=>valid.reduce((s,c)=>s+c[key],0)
  if(k!=='all'&&valid.length)el('totals').innerHTML=[[k==='pending'?'Ventas previstas':'Ventas facturadas',eur(sum('sales'))],['Costes + estimaciones',eur(sum('cost'))],['Resultado provisional',eur(sum('profit'))],['Margen provisional',num(sum('profit')*100/sum('sales'))+' %']].map(([l,v])=>'<article><small>'+l+'</small><b>'+v+'</b></article>').join('')
  columns=['Buque','Expediente','Cliente y origen','Venta','Coste','Resultado provisional','Margen provisional','Revisión']
  list.sort((a,b)=>Number(a.profit==null)-Number(b.profit==null)||b.day.localeCompare(a.day))
  rows=list.map(c=>[html(c.buque||'Sin buque'),lines(c.id,c.day),lines(c.cliente,c.source,c.phase),eur(c.sales),costButton(c),gain(c.profit),c.rate==null?'—':num(c.rate)+' %',lines(c.reviewState,c.reason,c.pendingFuel?c.pendingFuel+' viaje(s) sin combustible calculado':c.estimatedCost?'Incluye combustible estimado':'')])
  el('count').textContent=list.length+' expedientes · '+valid.length+' con resultado provisional · '+list.filter(c=>c.unreviewed).length+' con gastos pendientes de revisión · '+list.filter(c=>c.reason.includes('Sin costes registrados')).length+' sin gastos registrados · '+list.filter(c=>c.reason.includes('Sin venta valorada')).length+' sin venta valorada'
 }
 if(keys.includes(k)||['unlinked','costs'].includes(k))el('count').textContent=rows.length+' registros'
 el('head').innerHTML='<tr>'+columns.map(t=>'<th>'+t+'</th>').join('')+'</tr>'
 const size=20,max=Math.max(0,Math.ceil(rows.length/size)-1)
 page=Math.min(max,page);el('pages').style.display=max?'flex':'none'
 el('position').textContent='Página '+(page+1)+' de '+(max+1);el('prev').disabled=!page;el('next').disabled=page===max
 el('body').innerHTML=rows.length?rows.slice(page*size,(page+1)*size).map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+columns.length+'">Sin registros para esta selección.</td></tr>'
}
let epoch=0
async function refreshReport(){
 const id=++epoch
 forgetReports();clearReport()
 el('refreshReport').disabled=true;el('state').textContent='Consultando Swiftport y Holded…'
 try{await loadReports(true);if(id===epoch){displayReport();window.dispatchEvent(new Event('report-ready'))}}
 catch(e){if(id===epoch)el('state').textContent='Consulta no disponible. '+e.message}
 finally{if(id===epoch)el('refreshReport').disabled=false}
}
el('kind').onchange=el('search').oninput=()=>{page=0;displayReport()}
el('prev').onclick=()=>{page--;displayReport()}
el('next').onclick=()=>{page++;displayReport()}
el('refreshReport').onclick=refreshReport
function lockReport(){epoch++;forgetReports();clearReport();el('search').value=''}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!document.getElementById('costDialog')?.open)refreshReport()})
window.addEventListener('pagehide',lockReport)
window.addEventListener('pageshow',e=>{if(e.persisted)refreshReport()})
refreshReport()
