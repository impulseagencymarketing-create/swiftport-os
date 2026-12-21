const {test}=require('node:test')
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
function office(){
 const noop=()=>{},ctx=new Proxy({},{get:()=>noop}),elements={}
 const elem=()=>({style:{},value:'',getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0}),querySelectorAll:()=>[],append:noop,showModal:noop,close:noop,clientWidth:1250,clientHeight:612})
 const document={getElementById:id=>elements[id]??=elem(),createElement:elem,addEventListener:noop}
 const sandbox={document,window:{addEventListener:noop},AbortSignal,performance,setTimeout,clearTimeout,AbortController,setInterval:noop,clearInterval:noop,fetch:()=>new Promise(()=>{})}
 vm.createContext(sandbox)
 const run=s=>vm.runInContext(s,sandbox)
 for(const name of ['metrics','office','yard','controls','cargo','team','chat','live'])run(fs.readFileSync(__dirname+'/../public/oficina/'+name+'.js','utf8'))
 return run
}
test('Moises responde con existencias activas y buque por expediente',()=>{
 const run=office()
 run(`groups={cases:[{id:'SW-1',buque:'Atlas'}],transports:[]}
 info=inventory({cases:groups.cases,warehouseEntries:[{ref:'AC',expediente:'SW-1',bultos:2,zona:'B-4',mercancias:[{tipo:'CAJA',cantidad:2}]},{ref:'EX',buque:'Fuera',estado:'Expedido'}]})
 mapCargo(info.stock,groups.cases);depot();layout();chat(1);ask('¿Qué mercancía tenemos en el almacén?')`)
 const reply=run("conversations[1][0][1]")
 assert.match(reply,/Atlas/);assert.match(reply,/2 CAJAS/);assert.match(reply,/B-4/);assert.doesNotMatch(reply,/Fuera/)
 assert.equal(run('slots'),1)
 assert.equal(run("answer(1,'Mercancía del buque Europa').includes('Atlas')"),false)
 assert.equal(run("cargoAt({clientX:cargoHits[0].x+242,clientY:cargoHits[0].y}).batch[0].ref"),'AC')
 run("hoverCargo({clientX:cargoHits[0].x+242,clientY:cargoHits[0].y});")
 assert.match(run("$('cargoTip').innerHTML"),/Atlas/)
})
test('Lucía separa pendientes, enviados, agrupados y expedientes sin factura',()=>{
 const run=office()
 run(`groups={cases:[{id:'A',operationalFlow:{pod:true}},{id:'B',progreso:40},{id:'C',estado:'Completado',buque:'Vega'},{id:'D',billingAdjustments:[{id:'cancel-1',price:30}]}],invoices:[
 {id:'F1',expediente:'A',importe:80},{id:'F2',expediente:'B',importe:200},
 {id:'F3',holdedId:'x'},{id:'F4',groupedInto:'F1'},{id:'F5',estado:'Facturado'},
 {id:'F6',estado:'Archivado'},{id:'F7',estado:'Cobrado'},{id:'F8',estado:'Enviado a Holded'},
 {id:'F9',lines:[{price:10,units:2}]}]};info={};chat(3);ask('¿Qué tenemos pendiente de facturar?')`)
 const reply=run('conversations[3][0][1]')
 assert.match(reply,/pendientes de facturar: 2 por 100/);assert.match(reply,/sin factura: 2/);assert.match(reply,/Vega/);assert.doesNotMatch(reply,/F[2-8]/)
 run('delete groups.invoices')
 assert.match(run("answer(3,'Pendientes de facturar')"),/No he podido/)
})
test('Identificación con zoom y todas las entradas en caso de desbordamiento',()=>{
 const run=office()
 run(`mapCargo(Array.from({length:42},(_,i)=>({buque:'Buque '+i,ref:i})),[]);depot();focusZone(1)`)
 assert.equal(run('cargoHits.length'),31)
 assert.equal(run('new Set(cargoHits.flatMap(h=>h.batch.map(e=>e.ref))).size'),42)
 assert.equal(run('cargoHits.every(h=>cargoAt({clientX:(h.x+242)*scale,clientY:h.y*scale})===h)'),true)
 run('mapCargo([],[])')
 assert.equal(run('cargoHits.length'),0)
})
test('OpenCode solo comparte una respuesta tras activarlo, con revisión y sin credenciales',async()=>{
 const run=office()
 run(`info={};let sent;let record=['¿Qué queda?','2 palés','12:00'];fetch=async (url,options)=>{sent=options;return {ok:true,json:async()=>({model:'opencode/deepseek-v4.1-flash-free',reviewed:true,answer:'2 palés'})}}`)
 await run("requestTeam(1,record)")
 assert.equal(run("sent"),undefined)
 run("useTeam=true")
 await run("requestTeam(1,record)")
 assert.equal(run('record[4]'),'2 palés')
 assert.equal(run("sent.credentials"),'omit')
 assert.equal(run('JSON.parse(sent.body).agent'),'moises')
 run("fetch=async()=>({ok:false,json:async()=>({error:'quota'})})")
 await run('requestTeam(1,record)')
 assert.match(run('record[3]'),/agotada/)
 assert.equal(run('record[1]'),'2 palés')
})
test('La oficina muestra el modelo de cada etapa y rechaza modelos no autorizados',async()=>{
 const run=office()
 run(`info={};useTeam=true;let record=['Consulta','5 cajas','12:00'];let model='opencode/hy4-flash-free';fetch=async()=>({ok:true,json:async()=>({model,reviewModel:'opencode/deepseek-v4.1-flash-free',reviewed:true,answer:'5 cajas'})})`)
 await run("requestTeam(1,record)")
 assert.match(run('record[3]'),/Hy4.*DeepSeek/)
 run("model='opencode/subq-savant-1.4-free'")
 await run('requestTeam(1,record)')
 assert.equal(run('record[4]'),'')
 run('allowRetention=true')
 await run('requestTeam(1,record)')
 assert.match(run('record[3]'),/SubQ/)
 run("model='otro/modelo-de-pago'")
 await run('requestTeam(1,record)')
 assert.equal(run('record[4]'),'')
})
