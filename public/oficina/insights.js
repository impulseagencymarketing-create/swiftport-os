// Management figures are calculated in Swiftport before any optional AI analysis.
function euros(value){
 let s=String(value??'').replace(/[€\s]/g,'')
 if(s.includes(','))s=s.replace(/\./g,'').replace(',','.')
 return s&&Number.isFinite(Number(s))?Number(s):null
}
const roundMoney=n=>Math.round(n*100)/100
const marginText=n=>n==null?'—':n.toLocaleString('es-ES',{maximumFractionDigits:1,minimumFractionDigits:1})+' %'
function operationRows(cases,invoices){
 const byRef=new Map(cases.map(a=>[a.id,a]))
 const buckets=new Map(),owners=new Map()
 for(const a of invoices){
  if(a.groupedInto||!['Facturado','Cobrado'].includes(a.estado))continue
  const refs=[...new Set((a.sourceInvoiceIds?.length>1?a.expedientes||[]:[a.expediente]).filter(Boolean))].sort()
  const key=refs.length?JSON.stringify(refs):Symbol()
  if(!buckets.has(key))buckets.set(key,{refs,sales:0,docs:0,fallback:0,documents:[]})
  const b=buckets.get(key)
  for(const ref of refs){
   if(owners.has(ref)&&owners.get(ref)!==b){b.overlap=true;owners.get(ref).overlap=true}
   owners.set(ref,b)
  }
  const linked=refs.map(ref=>byRef.get(ref))
  const client=oneName(a.cliente?[a.cliente]:linked.map(r=>r?.cliente),'Sin cliente','Varios clientes')
  const boats=refs.map(ref=>a.groupSources?.find(d=>d.expediente===ref)?.buque||byRef.get(ref)?.buque)
  const vessel=refs.length>1&&boats.some(v=>!v)?'Grupo sin atribuir':oneName(refs.length<=1&&a.buque?[a.buque]:boats,'Sin buque','Varios buques')
  const sales=roundMoney(booked(a))
  b.documents.push({day:invoiceDay(a),client,vessel,sales})
  b.sales+=sales;b.docs++
  b.fallback+=euros(a.coste)||0
 }
 return Array.from(buckets.values(),b=>{
  const records=b.refs.map(ref=>byRef.get(ref))
  const expenses=records.flatMap(a=>a?.gastos||a?.expenses||[]).map(g=>euros(g.importe??g.amount))
  const sales=roundMoney(b.sales)
  let reason=''
  if(!records.length||records.some(a=>!a))reason='Sin expediente vinculado'
  else if(b.docs>1&&b.documents.some(a=>a.sales<=0))reason='Revisar abonos o ventas a cero'
  else if(b.overlap)reason='Costes compartidos entre facturas'
  else if(expenses.includes(null))reason='Revisar gastos'
  else if(!expenses.length&&!(records.length===1&&b.docs===1&&b.fallback>0))reason='Sin costes registrados'
  if(!reason&&expenses.length&&expenses.every(v=>v===0))reason='Confirmar costes a cero'
  if(!reason&&records.length>1&&records.some(a=>!(a.gastos||a.expenses||[]).length))reason='Costes de grupo incompletos'
  const cost=reason?null:roundMoney(expenses.length?expenses.reduce((s,n)=>s+n,0):b.fallback)
  const profit=reason?null:roundMoney(sales-cost)
  const row={refs:b.refs,ref:b.refs.join(' + ')||'Sin referencia',docs:b.docs,sales,cost,profit,rate:!reason&&sales>0?100*profit/sales:null,reason:reason||(sales<=0?'Ventas no positivas':'')}
  row.parts=partsFor(row,b.documents)
  return row
 })
}
function figures(rows){
 const valid=rows.filter(a=>a.rate!=null)
 const sum=(list,k)=>roundMoney(list.reduce((s,a)=>s+a[k],0))
 const base=sum(valid,'sales'),profit=sum(valid,'profit')
 return {base,sales:sum(rows,'sales'),cost:sum(valid,'cost'),profit,rate:base?profit/base*100:null,valid:valid.length,loss:valid.filter(a=>a.profit<0).length}
}
function invoiceDay(a){
 for(const raw of [a.fechaFactura,a.invoiceDate,a.fechaEmision,a.holdedIssueDate,a.fecha]){
  let s=String(raw||'').trim().split('T')[0].replace(/^(\d\d)\/(\d\d)\/(\d{4})$/,'$3-$2-$1')
  if(/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s)return s
 }
 return ''
}
function oneName(names,missing,multiple){
 const cleaned=names.map(n=>String(n||'').trim().replace(/\s+/g,' ')).filter(Boolean)
 if(!cleaned.length)return missing
 return new Set(cleaned.map(n=>n.toUpperCase())).size===1?cleaned[0]:multiple
}
function partsFor(row,documents){
 let accrued=0,allocated=0
 return documents.map((d,i)=>{
  accrued+=d.sales
  const cumulative=i===documents.length-1?row.cost:roundMoney(row.cost*accrued/row.sales)
  const cost=row.rate==null?null:roundMoney(cumulative-allocated)
  allocated=cumulative
  const profit=cost==null?null:roundMoney(d.sales-cost)
  return {...d,docs:1,refs:row.refs,ref:row.ref,cost,profit,rate:cost==null||d.sales<=0?null:100*profit/d.sales,reason:row.reason}
 })
}
function breakdown(rows,dimension){
 const map=new Map()
 for(const a of rows){
  const name=a[dimension],k=name.toUpperCase()
  if(!map.has(k))map.set(k,{name,items:[]})
  map.get(k).items.push(a)
 }
 return Array.from(map.values(),({name,items})=>{
  const f=figures(items)
  return {...f,ref:name,docs:items.length,items,reason:f.valid===items.length?'':(items.length-f.valid)+' sin margen'}
 })
}
const monthsES='enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ')
const monthName=m=>m?monthsES[Number(m.slice(5))-1]+' '+m.slice(0,4):'Sin fecha'
const periodRows=(parts,start,end)=>parts.filter(a=>(!start&&!end)||a.day&&(!start||a.day>=start)&&(!end||a.day<=end))
const monthRows=(parts,m)=>parts.filter(a=>m&&a.day.slice(0,7)===m)
function compareText(parts,months){
 return months.map(m=>{
  const rows=monthRows(parts,m),f=figures(rows)
  return monthName(m)+' · '+(!rows.length?'Sin datos':money(f.sales)+' en ventas · '+(f.valid?money(f.profit)+' de resultado · '+marginText(f.rate):'Sin margen calculable'))
 }).join('\n')
}
function dimensionFor(q){
 return /buque|barco/.test(q)?'vessel':/cliente/.test(q)?'client':/expediente|operacion/.test(q)?'ref':''
}
function monthlyQuery(q){
 const re=new RegExp('\\b('+monthsES.join('|')+')(?: (?:de )?(20\\d\\d))?\\b','g')
 const hits=[...q.matchAll(re)],year=hits.find(a=>a[2])?.[2]||new Date().getFullYear()
 return hits.map(a=>(a[2]||year)+'-'+String(monthsES.indexOf(a[1])+1).padStart(2,'0'))
}
function financeReply(q){
 if(!Array.isArray(groups.invoices))return 'Facturación no disponible.'
 let parts=operationRows(groups.cases,groups.invoices).flatMap(a=>a.parts)
 const dim=dimensionFor(q)||preferredDimension()
 const dates=[...q.matchAll(/\b(20\d\d) (\d\d) (\d\d)\b|\b(\d\d) (\d\d) (20\d\d)\b/g)].map(m=>invoiceDay({fecha:m[1]?[m[1],m[2],m[3]].join('-'):[m[6],m[5],m[4]].join('-')}))
 if(dates.length){
  if(dates.includes('')||dates[0]>dates[1])return 'Revisa las fechas. Usa DD/MM/AAAA.'
  parts=periodRows(parts,dates[0],dates[1]||dates[0])
 }
 const ref=q.match(/\bsw \d+(?: \d+)*/)?.[0]
 if(ref)parts=parts.filter(a=>a.refs.some(r=>normalize(r)===ref))
 const named=q.match(/\b(?:del|para el|de el|en el|con el|el) (cliente|buque|barco) (.+?)(?= en | entre | desde | durante |$)/)
 if(!named&&/\b(?:en|con|del|de) (?:el )?(?:buque|barco|cliente)$/.test(q))return '¿Qué nombre de buque o cliente quieres consultar?'
 if(named)parts=parts.filter(a=>normalize(a[named[1]==='cliente'?'client':'vessel'])===named[2])
 const months=monthlyQuery(q)
 if(months.length>1||/compar|meses|mensual/.test(q)){
  const chosen=months.length?months:[...new Set(parts.filter(a=>a.day).map(a=>a.day.slice(0,7)))].sort().slice(-2)
  if(!chosen.length)return 'Sin documentos fechados para comparar.'
  const selected=parts.filter(a=>chosen.includes(a.day.slice(0,7)))
  const by=dimensionFor(q)
  const detail=by&&!named?breakdown(selected,by).sort((a,b)=>b.sales-a.sales).slice(0,5).map(a=>a.ref+'\n'+compareText(a.items,chosen)).join('\n\n'):''
  return compareText(parts,chosen)+(detail?'\n\n'+detail:'')+'\nPor fecha de documento. Abre Finanzas para comparar con gráficas.'
 }
 if(months.length)parts=monthRows(parts,months[0])
 if(!parts.length)return 'No encuentro documentos facturados o cobrados para esta consulta.'
 const f=figures(parts),loss=/perdidas|negativ/.test(q)
 const list=breakdown(parts,dim).filter(a=>dim!=='ref'||a.valid||ref).filter(a=>!loss||a.rate!=null&&a.profit<0).sort((a,b)=>a.rate==null||b.rate==null?(a.rate==null)-(b.rate==null):loss?a.rate-b.rate:b.rate-a.rate)
 return (months.length?monthName(months[0])+' · ':'')+'Ventas totales: '+money(f.sales)+'. Ventas con coste: '+money(f.base)+'.\nCostes: '+(f.valid?money(f.cost):'—')+' · Resultado: '+(f.valid?money(f.profit):'—')+' · Margen: '+marginText(f.rate)+'.\n'+f.valid+' de '+parts.length+' documentos con margen.\n'+({client:'Por cliente',vessel:'Por buque',ref:'Por operación'})[dim]+(loss?' · '+list.length+' en pérdidas':'')+bullet(list.slice(0,6).map(a=>join(a.ref,a.valid?money(a.profit):'',marginText(a.rate),a.reason)))+'\nConsulta el detalle en Finanzas.'
}
let financeRows=[]
function openFinance(){
 current='performance'
 audit.unshift([new Date().toLocaleTimeString('es-ES'),'Marta','Panel de rentabilidad'])
 if(audit.length>100)audit.pop()
 show('<div><small>FINANZAS · MARTA</small><h2>Rentabilidad</h2></div>',
 '<a class="reportLink" href="holded.html">Holded · Cierre por buque y previsiones →</a><small id="asof"></small><div class="filters"><select id="dimension" aria-label="Agrupar resultados"><option value="ref">Por operación</option><option value="client">Por cliente</option><option value="vessel">Por buque</option></select><input id="findRef" type="search" aria-label="Buscar por cliente, buque o expediente" placeholder="Cliente, buque o expediente"></div><div class="dates"><label>Desde<input type="date" id="fromDay"></label><label>Hasta<input type="date" id="toDay"></label><button onclick="resetDates()">Todo el histórico</button></div><div id="kpi"></div><details class="monthly" open><summary>Comparar meses</summary><small>Meses completos según la búsqueda, independientes del intervalo y el orden del listado.</small><div id="comparison"></div></details><select id="sortKpi" aria-label="Ordenar o filtrar"><option value="best">Mayor margen</option><option value="low">Menor margen</option><option value="sales">Mayor venta</option><option value="loss">En pérdidas</option><option value="missing">Por revisar</option></select><div id="ranking"></div><details class="method"><summary>Cómo se calcula</summary><p>Fecha de emisión registrada o fecha del documento de Holded (puede ser proforma). Sin fecha solo figura en el histórico. Cuando hay varias facturas de una operación, se reparte el coste según las ventas de cada una. Las conjuntas de varios buques quedan en un grupo propio. Histórico de documentos facturados o cobrados. Se usa el importe verificado en Holded cuando está confirmado. Los expedientes agrupados se muestran juntos. Cada gasto se cuenta una vez. Si falta el gasto de un expediente con una sola factura, se usa su coste registrado si es positivo.</p><p>Margen = (ventas − costes) / ventas × 100. Las ventas totales incluyen todas las fichas filtradas. Los costes, el resultado y el margen ponderado solo usan fichas con costes conocidos y ventas positivas. No incluye gastos generales sin asignar ni representa el saldo bancario.</p></details><button class="wide primary" onclick="chat(4)">Preguntar a Marta</button>')
 $('dimension').value=preferredDimension()
 $('dimension').onchange=$('fromDay').onchange=$('toDay').onchange=$('findRef').oninput=$('sortKpi').onchange=renderFinance
 refreshFinance()
}
function refreshFinance(){
 financeRows=Array.isArray(groups.invoices)?operationRows(groups.cases,groups.invoices).flatMap(a=>a.parts):[]
 renderFinance()
}
function resetDates(){$('fromDay').value=$('toDay').value='';renderFinance()}
function chartFinance(parts){
 const dates=[...new Set(parts.filter(a=>a.day).map(a=>a.day.slice(0,7)))].sort()
 if(!dates.length){$('comparison').innerHTML='<small>No hay documentos fechados para comparar.</small>';return}
 const latest=dates.at(-1),prior=new Date(latest+'-01');prior.setUTCMonth(prior.getUTCMonth()-1)
 const a=$('monthA')?.value||dates.at(-2)||prior.toISOString().slice(0,7),b=$('monthB')?.value||latest
 const selector=(id,title,m)=>'<label>'+title+'<input type="month" id="'+id+'" value="'+m+'" onchange="drawComparison()"></label>'
 $('comparison').innerHTML='<div class="pair">'+selector('monthA','Mes A',a)+selector('monthB','Mes B',b)+'</div><div id="chartData"></div>'
 drawComparison()
}
function drawComparison(){
 const parts=matchingParts(),months=[$('monthA').value,$('monthB').value]
 if(months.some(m=>!/^\d{4}-(0[1-9]|1[0-2])$/.test(m))){$('chartData').textContent='Selecciona dos meses.';return}
 const data=months.map(m=>{const rows=monthRows(parts,m);return {...figures(rows),count:rows.length}})
 const series=[['sales','Ventas totales'],['profit','Resultado'],['rate','Margen']]
 const output=series.map(([key,title])=>{
  const values=data.map(f=>!f.count||key!=='sales'&&!f.valid?null:f[key])
  const max=Math.max(...values.map(v=>Math.abs(v)),0.01)
  const diff=values.includes(null)?null:values[1]-values[0]
  const delta=diff==null?'—':(diff>0?'+':'')+(key==='rate'?fmt(diff)+' pp':money(diff))
  return '<section><div class="axis"><strong>'+title+'</strong><span>'+delta+'</span></div>'+values.map((v,i)=>'<div class="bar"><small>'+(i?'B':'A')+'</small><div><i style="width:'+Math.abs(v)/max*100+'%;background:'+(v<0?'#ff958b':i?'#42d7cc':'#529eff')+'"></i></div><span>'+(v==null?'Sin datos':key==='rate'?marginText(v):money(v))+'</span></div>').join('')+'</section>'
 }).join('')
 $('chartData').innerHTML=output+'<small>Variación B − A · pp = puntos porcentuales. Documentos con margen: '+data.map((f,i)=>(i?'B ':'A ')+f.valid+'/'+f.count).join(' · ')+'.</small>'
}
function matchingParts(){
 const q=normalize($('findRef').value)
 return financeRows.filter(a=>!q||[a.ref,a.client,a.vessel].some(v=>normalize(v).includes(q)))
}
function renderFinance(){
 const start=$('fromDay').value,end=$('toDay').value,sort=$('sortKpi').value
 const all=matchingParts(),ok=Array.isArray(groups.invoices)
 const parts=periodRows(all,start,end),dim=$('dimension').value||'ref'
 const list=breakdown(parts,dim).filter(a=>sort==='missing'?a.reason:sort==='loss'?a.rate!=null&&a.profit<0:true)
 list.sort((a,b)=>sort==='sales'?b.sales-a.sales:a.rate==null||b.rate==null?(a.rate==null)-(b.rate==null):sort==='low'?a.rate-b.rate:b.rate-a.rate)
 const f=figures(list.flatMap(a=>a.items))
 $('asof').textContent=stamp+' · Facturado y cobrado · '+all.filter(a=>!a.day).length+' sin fecha'+(start||end?' (excluidos)':'')
 $('kpi').innerHTML=!ok||!list.length?'':'<div class="tiles">'+[['Ventas con coste',f.valid?money(f.base):'—'],['Costes',f.valid?money(f.cost):'—'],['Resultado',f.valid?money(f.profit):'—'],['Margen',marginText(f.rate)]].map(([label,v])=>'<div><small>'+label+'</small><strong>'+v+'</strong></div>').join('')+'</div><small>Ventas totales: '+money(f.sales)+' · '+f.valid+' documentos con margen · '+list.length+(list.length===1?' grupo · ':' grupos · ')+list.filter(a=>a.rate!=null&&a.profit<0).length+' en pérdidas</small>'
 $('ranking').innerHTML=!ok?'<p>Facturación no disponible.</p>':start&&end&&start>end?'<p>La fecha inicial debe ser anterior o igual a la final.</p>':!list.length?'<p>Sin operaciones para esta selección.</p>':list.map(a=>'<details class="metric '+(a.rate==null?'pending':a.rate<0?'negative':'')+'"><summary><span>'+esc(a.ref)+'</span><b>'+marginText(a.rate)+'</b></summary><div class="meter"><div style="width:'+Math.min(100,Math.abs(a.rate||0))+'%"></div></div><p>'+esc(join(a.docs+' doc.',money(a.sales)+' en ventas',a.valid?money(a.profit)+' de resultado':'',a.reason))+'</p><small>'+esc(join('Costes con margen calculable',a.valid?money(a.cost):'—'))+'</small>'+a.items.map(d=>'<p>'+esc(join(d.day||'Sin fecha',d.ref,d.client,d.vessel,money(d.sales),marginText(d.rate),d.reason))+'</p>').join('')+'</details>').join('')
 chartFinance(all)
}
