'use strict'
const holdedTypes={issued:'Emitidas',draft:'Borradores de venta',received:'Recibidas',purchaseDraft:'Borradores de compra',proforma:'Proformas',receipt:'Tickets de gasto',credit:'Abonos de venta',refund:'Abonos de compra'}
const salesKinds=['issued','draft','proforma','credit']
const hKey=v=>String(v??'').trim().toUpperCase()
const hRound=n=>Math.round(n*100)/100
const hNumber=v=>{
 const s=String(v??'').replace(/[€\s]/g,'')
 const n=Number(s.includes(',')?s.replace(/\./g,'').replace(',','.'):s)
 return s&&Number.isFinite(n)?n:null
}
function matchReports(context,documents,errors=[]){
 const byCase=new Map(context.cases.map(c=>[hKey(c.id),{...c,costs:(c.costs||[]).map(g=>({...g})),docs:[],local:[],issues:new Set()}]))
 const index=new Map(),add=(k,ref)=>{if(!k||k.endsWith(':'))return;if(!index.has(k))index.set(k,new Set());index.get(k).add(hKey(ref))}
 const keyExpense=(number,party)=>number&&party?'expense:'+hKey(party)+'|'+hKey(number):''
 const seen=new Map()
 for(const d of documents){
  const k=(salesKinds.includes(d.kind)?'sale:':'cost:')+d.id
  if(!seen.has(k)||['issued','received'].includes(d.kind))seen.set(k,d)
 }
 for(const a of context.invoices)for(const ref of a.refs){
  const c=byCase.get(hKey(ref))
  if(!c)continue
  c.local.push(a)
  if(a.refs.length>1)c.issues.add('Factura conjunta sin reparto validado')
  add('sale:'+hKey(a.proforma),ref);add('sale:'+hKey(a.finalId),ref);add('number:'+hKey(a.number),ref)
 }
 for(const c of byCase.values())for(const g of c.costs){
  add(keyExpense(g.invoiceNumber,g.proveedor),c.id);add('cost:'+hKey(g.holdedId),c.id)
 }
 for(const d of seen.values())if(!d.void)for(const ref of d.refs||[])add((salesKinds.includes(d.kind)?"sale:":"cost:")+hKey(d.id),ref)
 const docs=[]
 for(const raw of seen.values()){
  const d={...raw},sale=salesKinds.includes(d.kind)
  const keys=sale?['sale:'+hKey(d.id),'sale:'+hKey(d.source),'number:'+hKey(d.number)]:['cost:'+hKey(d.id),'cost:'+hKey(d.source),keyExpense(d.number,d.party)]
  const refs=new Set([...(d.refs||[]).map(hKey),...keys.flatMap(k=>Array.from(index.get(k)||[]))])
  d.refs=[...refs];docs.push(d)
  if(d.void)continue
  for(const ref of refs){
   const c=byCase.get(ref)
   if(!c)continue
   if(refs.size>1){
    const matches=g=>g.holdedId===d.id||keyExpense(g.invoiceNumber,g.proveedor)&&keyExpense(g.invoiceNumber,g.proveedor)===keyExpense(d.number,d.party)
    const allocated=!sale&&c.costs.some(matches)
    if(allocated){
     for(const g of c.costs.filter(matches))g.linkedDocument=d
     const all=[...byCase.values()].flatMap(x=>x.costs.filter(matches))
     if(hKey(d.currency)!=='EUR'||hNumber(d.amount)==null||hRound(all.reduce((sum,g)=>sum+(hNumber(g.importe??g.amount)||0),0))!==hNumber(d.amount))c.issues.add('Diferencia entre compra y reparto')
    }
    if(!allocated)c.issues.add('Documento con varios expedientes')
    continue
   }
   c.docs.push(d)
  }
 }
 const cases=Array.from(byCase.values(),c=>{
  const of=(...k)=>c.docs.filter(d=>k.includes(d.kind))
  const finals=of('issued'),proformas=of('proforma'),drafts=of('draft')
  const invoiced=c.local.filter(a=>a.issued)
  const converted=proformas.some(d=>['converted','billed','invoiced'].includes(d.status))
  const confirmed=finals.length||invoiced.length||converted
  const sales=finals.length?finals:invoiced.length?invoiced:proformas.length?proformas:drafts.length?drafts:c.local
  const source=finals.length?'Emitida Holded':invoiced.length?'Facturada Swiftport':proformas.length?'Proforma Holded':drafts.length?'Borrador Holded':c.local.length?'Previsión Swiftport':'Sin precio'
  if(!confirmed&&sales.length>1)c.issues.add('Varias previsiones para el mismo expediente')
  if(converted&&!finals.length&&!invoiced.length)c.issues.add('Conversión confirmada, falta vincular la factura definitiva')
  if(finals.length&&invoiced.some(a=>!finals.some(d=>d.id===a.finalId||a.proforma&&d.source===a.proforma||a.number&&a.number===d.number))&&invoiced.length>1)c.issues.add('Revisar ventas no conciliadas')
  const amount=d=>{
   if(hKey(d.currency)!=='EUR'||hNumber(d.amount)==null){c.issues.add('Divisa o base sin verificar');return 0}
   return hNumber(d.amount)
  }
  const revenue=hRound([...sales,...of('credit')].reduce((s,d)=>s+amount(d),0))
  const ledger=c.costs.map(g=>({...g}));
  const costs=ledger.map(g=>hNumber(g.importe??g.amount))
  if(costs.includes(null)||c.costs.some(g=>g.currency&&hKey(g.currency)!=='EUR'))c.issues.add('Gasto local sin verificar')
  const purchase=of('received','receipt','refund')
  const billKeys=new Set()
  for(const d of [...finals,...purchase]){
   const key=keyExpense(d.number,d.party)
   if(key&&billKeys.has(d.kind+key))c.issues.add('Número de documento duplicado')
   if(key)billKeys.add(d.kind+key)
  }
  for(const d of purchase){
   const n=amount(d)
   const linked=ledger.filter(g=>g.holdedId===d.id||keyExpense(d.number,d.party)&&keyExpense(g.invoiceNumber,g.proveedor)===keyExpense(d.number,d.party))
   if(linked.length){
    for(const g of linked)g.linkedDocument=d
    if(hRound(linked.reduce((s,g)=>s+(hNumber(g.importe??g.amount)||0),0))!==n)c.issues.add('Diferencia entre compra y gasto')
    continue
   }
   if(c.costs.some(g=>!g.invoiceNumber&&(!g.proveedor||hKey(g.proveedor)===hKey(d.party))&&hNumber(g.importe??g.amount)===n)){
    c.issues.add('Posible gasto duplicado');continue
   }
   const review=context.documentReviews?.['holded-review:'+d.id],reviewed=Boolean(review&&review.signature===d.signature&&review.reviewed)
   costs.push(n);ledger.push({id:"HOLDED-"+d.id,source:"holded",holdedId:d.id,invoiceNumber:d.number,proveedor:d.party,fecha:d.day,importe:hNumber(d.amount),currency:d.currency,concepto:holdedTypes[d.kind],receiptVerified:reviewed,review:reviewed?review:null,linkedDocument:d})
  }
  if(!costs.length&&c.local.length===1&&hNumber(c.local[0].cost)>0){const n=hNumber(c.local[0].cost);costs.push(n);ledger.push({id:'BILLING-'+c.local[0].id,source:'billing-summary',importe:n,concepto:'Coste agregado del borrador · Falta desglose y justificante',receiptVerified:false})}
  const realCost=hRound(costs.reduce((s,n)=>s+(n||0),0))
  const estimates=c.estimates||[],estimatedCost=hRound(estimates.reduce((s,g)=>s+(hNumber(g.importe)||0),0)),pendingFuel=estimates.filter(g=>hNumber(g.importe)==null).length
  const cost=hRound(realCost+estimatedCost)
  const unreviewed=ledger.filter(g=>g.receiptVerified!==true).length
  if((!costs.length||costs.every(n=>n===0))&&!estimatedCost)c.issues.add('Sin costes registrados')
  if(!sales.length||revenue<=0)c.issues.add('Sin venta valorada')
  if(of('purchaseDraft').length)c.issues.add('Compra pendiente de aprobar')
  if(errors.length)c.issues.add('Lectura parcial de Holded')
  const profit=c.issues.size||!c.done&&!confirmed?null:hRound(revenue-cost)
  return {id:c.id,buque:c.buque,cliente:c.cliente,done:c.done,phase:confirmed?'Facturado':c.done?'Terminado pendiente':'En curso',source,
   sales:!(converted&&!finals.length&&!invoiced.length)&&sales.length&&sales.every(d=>hKey(d.currency)==='EUR'&&hNumber(d.amount)!=null)?revenue:null,cost:(costs.length||estimatedCost>0)&&!costs.includes(null)&&!c.issues.has('Divisa o base sin verificar')&&!c.issues.has('Gasto local sin verificar')?cost:null,profit:c.done||confirmed?profit:null,rate:profit==null||!c.done&&!confirmed?null:hRound(100*profit/revenue),
   day:sales.map(d=>d.day).filter(Boolean).sort().at(-1)||'',reason:[...c.issues].join(' · '),costs:[...ledger,...estimates],realCost,estimatedCost,pendingFuel,unreviewed,reviewState:!ledger.length?'Sin gastos registrados':unreviewed?'Pendiente de revisión':c.issues.size?'Revisado con incidencias':'Justificantes revisados'}
 })
 return {cases,docs,errors,context,at:new Date().toLocaleTimeString('es-ES')}
}
let reportCache=null,reportJob=null,reportAbort=null
function forgetReports(){reportAbort?.abort();reportAbort=null;reportCache=null;reportJob=null}
async function loadReports(force=false){
 if(reportJob)return reportJob
 if(!force&&reportCache&&Date.now()-reportCache.time<300000)return reportCache
 const ctrl=new AbortController();reportAbort=ctrl
 let legacy=false
 const get=async(kind,cursor='')=>{
  const r=await fetch('/api/holded/reports.php?kind='+kind+'&cursor='+encodeURIComponent(cursor)+(legacy?'&legacy=1':''),{credentials:'same-origin',cache:'no-store',signal:ctrl.signal,redirect:'error'})
  if([401,403].includes(r.status)){forgetReports();throw Error('Sesión de Finanzas o Administración requerida')}
  const data=await r.json()
  if(!r.ok)throw Error(data.error||'No disponible')
  return data
 }
 reportJob=(async()=>{
  const context=await get('context'),docs=[],errors=[]
  let queue=Object.keys(holdedTypes).filter(k=>k!=='issued')
  try{
   const first=await get('issued')
   legacy=first.legacy===true
   docs.push(...first.items)
   if(legacy)queue=['received','proforma','credit','refund']
   let cursor=first.next,n=1
   while(cursor){if(n++>=40)throw Error('Consulta truncada');const page=await get('issued',cursor);docs.push(...page.items);cursor=page.next}
  }catch(e){if(ctrl.signal.aborted)throw e;errors.push('Emitidas: '+e.message)}
  async function worker(){
   while(queue.length&&!ctrl.signal.aborted){
    const kind=queue.shift()
    try{
     let cursor='',pages=0
     do{
      const data=await get(kind,cursor)
      docs.push(...data.items);cursor=data.next
      if(++pages>=40&&cursor)throw Error('Consulta truncada')
     }while(cursor)
    }catch(e){if(ctrl.signal.aborted)throw e;errors.push(holdedTypes[kind]+': '+e.message)}
   }
  }
  await Promise.all([worker(),worker()])
  if(ctrl.signal.aborted)throw Error('Consulta cancelada')
  reportCache={...matchReports(context,docs,errors),legacy,time:Date.now()}
  return reportCache
 })()
 try{return await reportJob}finally{if(ctrl===reportAbort)reportJob=null}
}
