// Read-only management view. No accounting detail is forwarded to the optional connector.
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
  if(!buckets.has(key))buckets.set(key,{refs,sales:0,docs:0,fallback:0})
  const b=buckets.get(key)
  for(const ref of refs){
   if(owners.has(ref)&&owners.get(ref)!==b){b.overlap=true;owners.get(ref).overlap=true}
   owners.set(ref,b)
  }
  b.sales+=booked(a);b.docs++
  b.fallback+=euros(a.coste)||0
 }
 return Array.from(buckets.values(),b=>{
  const records=b.refs.map(ref=>byRef.get(ref))
  const expenses=records.flatMap(a=>a?.gastos||a?.expenses||[]).map(g=>euros(g.importe??g.amount))
  const sales=roundMoney(b.sales)
  let reason=''
  if(!records.length||records.some(a=>!a))reason='Sin expediente vinculado'
  else if(b.overlap)reason='Costes compartidos entre facturas'
  else if(expenses.includes(null))reason='Revisar gastos'
  else if(!expenses.length&&!(records.length===1&&b.docs===1&&b.fallback>0))reason='Sin costes registrados'
  if(!reason&&expenses.length&&expenses.every(v=>v===0))reason='Confirmar costes a cero'
  if(!reason&&records.length>1&&records.some(a=>!(a.gastos||a.expenses||[]).length))reason='Costes de grupo incompletos'
  const cost=reason?null:roundMoney(expenses.length?expenses.reduce((s,n)=>s+n,0):b.fallback)
  const profit=reason?null:roundMoney(sales-cost)
  return {refs:b.refs,ref:b.refs.join(' + ')||'Sin referencia',docs:b.docs,sales,cost,profit,rate:!reason&&sales>0?100*profit/sales:null,reason:reason||(sales<=0?'Ventas no positivas':'')}
 })
}
function figures(rows){
 const valid=rows.filter(a=>a.rate!=null)
 const sum=(list,k)=>roundMoney(list.reduce((s,a)=>s+a[k],0))
 const base=sum(valid,'sales'),profit=sum(valid,'profit')
 return {base,sales:sum(rows,'sales'),cost:sum(valid,'cost'),profit,rate:base?profit/base*100:null,valid:valid.length,loss:valid.filter(a=>a.profit<0).length}
}
function financeReply(q){
 if(!Array.isArray(groups.invoices))return 'Facturación no disponible.'
 const rows=operationRows(groups.cases,groups.invoices)
 const ref=q.match(/\b(?:expediente|operacion) (.+)$/)?.[1]||q.match(/\bsw \d[\d ]*/)?.[0]?.trim()
 const list=ref?rows.filter(a=>a.refs.some(r=>normalize(r)===ref)):rows
 if(!list.length)return 'No encuentro operaciones facturadas o cobradas para esta consulta.'
 const f=figures(list)
 const loss=/perdidas|negativ/.test(q)
 const sorted=list.filter(a=>a.rate!=null&&(!loss||a.profit<0)).sort((a,b)=>loss?a.rate-b.rate:b.rate-a.rate)
 return 'Ventas facturadas: '+money(f.sales)+'. Ventas con costes: '+money(f.base)+'. Margen sobre ventas: '+marginText(f.rate)+'.\nCostes: '+(f.valid?money(f.cost):'—')+' · Resultado: '+(f.valid?money(f.profit):'—')+'.\nCon margen calculable: '+f.valid+' de '+list.length+' fichas. En pérdidas: '+f.loss+'.'+
 (sorted.length?'\n'+(loss?'Mayores pérdidas':'Mejores márgenes')+bullet(sorted.slice(0,5).map(a=>join(a.ref,money(a.profit),marginText(a.rate)))):'')+
 (ref?bullet(list.filter(a=>a.reason).map(a=>join(a.ref,a.reason))):'')+'\nSolo se calcula el margen con ventas positivas y costes disponibles. Abre el panel para ver el detalle.'
}
let financeRows=[]
function openFinance(){
 current='performance'
 audit.unshift([new Date().toLocaleTimeString('es-ES'),'Marta','Panel de rentabilidad'])
 if(audit.length>100)audit.pop()
 show('<div><small>FINANZAS · MARTA</small><h2>Rentabilidad por operación</h2></div>',
 '<small id="asof"></small><div class="filters"><input id="findRef" type="search" aria-label="Buscar expediente" placeholder="Buscar expediente"><select id="sortKpi" aria-label="Ordenar o filtrar"><option value="best">Mayor margen</option><option value="low">Menor margen</option><option value="sales">Mayor venta</option><option value="loss">En pérdidas</option><option value="missing">Por revisar</option></select></div><div id="kpi"></div><div id="ranking"></div><details class="method"><summary>Cómo se calcula</summary><p>Histórico de documentos facturados o cobrados. Se usa el importe verificado en Holded cuando está confirmado. Los expedientes agrupados se muestran juntos. Cada gasto se cuenta una vez. Si falta el gasto de un expediente con una sola factura, se usa su coste registrado si es positivo.</p><p>Margen = (ventas − costes) / ventas × 100. Las ventas totales incluyen todas las fichas filtradas. Los costes, el resultado y el margen ponderado solo usan fichas con costes conocidos y ventas positivas. No incluye gastos generales sin asignar ni representa el saldo bancario.</p></details><button class="wide primary" onclick="chat(4)">Preguntar a Marta</button>')
 $('findRef').oninput=$('sortKpi').onchange=renderFinance
 refreshFinance()
}
function refreshFinance(){
 financeRows=Array.isArray(groups.invoices)?operationRows(groups.cases,groups.invoices):[]
 renderFinance()
}
function renderFinance(){
 const q=normalize($('findRef').value),sort=$('sortKpi').value
 const list=financeRows.filter(a=>normalize(a.ref).includes(q)&&(sort==='missing'?a.rate==null:sort==='loss'?a.rate!=null&&a.profit<0:true))
 list.sort((a,b)=>sort==='sales'?b.sales-a.sales:a.rate==null||b.rate==null?(a.rate==null)-(b.rate==null):sort==='low'||sort==='loss'?a.rate-b.rate:b.rate-a.rate)
 const f=figures(list),ok=Array.isArray(groups.invoices)
 $('asof').textContent=stamp+' · Histórico · Facturado y cobrado'
 $('kpi').innerHTML=!ok?'':list.length?'<div class="tiles">'+[['Ventas con coste',f.valid?money(f.base):'—'],['Costes',f.valid?money(f.cost):'—'],['Resultado',f.valid?money(f.profit):'—'],['Margen',marginText(f.rate)]].map(([label,v])=>'<div><small>'+label+'</small><strong>'+v+'</strong></div>').join('')+'</div><small>Ventas totales: '+money(f.sales)+' · '+f.valid+' de '+list.length+' fichas con margen · '+f.loss+' en pérdidas · '+(list.length-f.valid)+' por revisar</small>':''
 $('ranking').innerHTML=!ok?'<p>Facturación no disponible.</p>':!list.length?'<p>Sin operaciones para esta selección.</p>':list.map(a=>'<details class="metric '+(a.rate==null?'pending':a.rate<0?'negative':'')+'"><summary><span>'+esc(a.ref)+'</span><b>'+marginText(a.rate)+'</b></summary><div class="meter"><div style="width:'+Math.min(100,Math.abs(a.rate||0))+'%"></div></div><p>'+esc(join(a.docs+' doc.',money(a.sales)+' en ventas',a.reason||money(a.profit)+' de resultado'))+'</p><small>'+(a.cost==null?'Margen no calculable':'Coste '+money(a.cost))+'</small></details>').join('')
}

