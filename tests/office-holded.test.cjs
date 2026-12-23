const {test}=require('node:test')
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const sandbox={}
vm.runInNewContext(fs.readFileSync(__dirname+'/../public/oficina/holded.js','utf8'),sandbox)
const ref='SW-2026-001'
const record={id:ref,done:true,buque:'Atlas',cliente:'Norte',costs:[{importe:40}]}
const ctx={cases:[record],invoices:[{id:'D1',amount:125,refs:[ref],currency:'EUR',proforma:'P'}]}
const doc=(kind,id,amount,extra={})=>({kind,id,amount,currency:'EUR',refs:[],party:'Norte',...extra})
const result=(docs,c=ctx,issues=[])=>sandbox.matchReports(c,docs,issues).cases[0]
test('Cost drill-down reconciles every source and never infers verification from amount',()=>{
 const r=result([doc('received','PURCHASE',20,{refs:[ref]})]);
 assert.equal(r.costs.reduce((s,g)=>s+g.importe,0),r.cost);
 assert.equal(r.unreviewed,2);assert.equal(r.reviewState,'Pendiente de revisión');
 assert.equal(r.costs[1].linkedDocument.id,'PURCHASE');
 const fuel={...ctx,cases:[{...record,estimates:[{importe:12,estimated:true},{importe:null,estimated:true}]}]};
 const f=result([],fuel);assert.equal(f.cost,52);assert.equal(f.profit,73);assert.equal(f.pendingFuel,1);assert.equal(f.estimatedCost,12);
});
test('Shared purchase allocations reconcile globally without counting invoice twice',()=>{
 const cost=n=>({importe:n,proveedor:'Restaurant',invoiceNumber:'F1',holdedId:'MEAL'});
 const c={cases:[{...record,costs:[cost(10)]},{...record,id:'SW-2026-002',costs:[cost(20)]}],invoices:ctx.invoices};
 const meal=doc('received','MEAL',30,{party:'Restaurant',number:'F1'});
 let r=result([meal],c);assert.equal(r.cost,10);assert.equal(r.costs[0].linkedDocument.id,'MEAL');assert.equal(r.profit,115);
 r=result([{...meal,amount:35}],c);assert.equal(r.profit,null);assert.match(r.reason,/Diferencia entre compra y reparto/);
});
test('Terminado sin factura, prioridad de venta y vinculación por origen',()=>{
 const pro=doc('proforma','P',150),draft=doc('draft','D',100,{refs:[ref]})
 assert.equal(result([]).profit,85)
 assert.equal(result([draft]).profit,60)
 assert.equal(result([draft,pro]).profit,110)
 assert.equal(result([pro]).phase,'Terminado pendiente')
 const final=doc('issued','A',200,{source:'P'})
 const r=result([final,pro,draft,final])
 assert.equal(r.profit,160);assert.equal(r.rate,80);assert.equal(r.phase,'Facturado')
 assert.equal(result([final,doc('credit','AB',-15,{source:'A',refs:[ref]})]).profit,145)
})
test('Compras sin duplicar, diferencias y abonos de proveedor',()=>{
 const context={...ctx,cases:[{...record,costs:[{importe:40,proveedor:'SUR',invoiceNumber:'7'}]}]}
 const purchase=doc('received','A',40,{party:'Sur',number:'7'})
 assert.equal(result([purchase],context).cost,40)
 assert.equal(result([{...purchase,amount:42}],context).profit,null)
 assert.equal(result([purchase,doc('refund','B',-10,{refs:[ref]})],context).cost,30)
 assert.equal(result([doc('received','B',20,{refs:[ref]})]).cost,60)
})
test('No se asignan por nombre ni se calcula un margen con lecturas parciales o ambiguas',()=>{
 assert.equal(result([doc('issued','A',999,{party:'Atlas'})]).profit,85)
 assert.equal(result([doc('issued','A',999,{refs:[ref,'SW-2']})]).profit,null)
 assert.equal(result([],ctx,['recibidas']).profit,null)
 assert.equal(result([doc('proforma','P',150,{currency:'USD'})]).profit,null)
 assert.equal(result([],{...ctx,cases:[{...record,done:false}]}).profit,null)
 assert.equal(result([],{...ctx,cases:[{...record,costs:[]}]}).profit,null)
 assert.equal(result([doc('purchaseDraft','C',32,{refs:[ref]})]).profit,null)
 assert.equal(result([],{...ctx,invoices:[]}).profit,null)
})

test('Una proforma convertida no se cuenta como pendiente ni acredita el importe final',()=>{
 const r=result([doc('proforma','P',150,{status:'billed'})])
 assert.equal(r.phase,'Facturado');assert.equal(r.profit,null);assert.equal(r.sales,null)
})
