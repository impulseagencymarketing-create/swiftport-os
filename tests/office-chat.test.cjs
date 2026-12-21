const {test}=require('node:test')
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
function office(){
 const noop=()=>{},ctx=new Proxy({},{get:()=>noop}),elements={}
 const elem=()=>({style:{},value:'',getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0}),querySelectorAll:()=>[],append:noop,showModal:noop,close:noop,clientWidth:1250,clientHeight:612})
 const document={getElementById:id=>elements[id]??=elem(),createElement:elem,addEventListener:noop}
 const sandbox={URL,document,window:{addEventListener:noop},AbortSignal,performance,setTimeout,clearTimeout,AbortController,setInterval:noop,clearInterval:noop,fetch:()=>new Promise(()=>{})}
 vm.createContext(sandbox)
 const run=s=>vm.runInContext(s,sandbox)
 for(const name of ['metrics','office','yard','controls','cargo','holded','assistant','insights','chat','live'])run(fs.readFileSync(__dirname+'/../public/oficina/'+name+'.js','utf8'))
 run('aiEnabled.fill(false)')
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
test('Cada operación solo admite el perfil asignado, antes de leer los datos',()=>{
 const run=office()
 run("info={};groups=new Proxy({},{get(){throw Error('lectura indebida')}})")
 const keys=[['routes','agenda'],['stock','capacity'],['expenses'],['billing'],['finance','costs'],['collections']]
 for(const [owner,list] of keys.entries())for(const key of list)for(let i=0;i<7;i++){
  if(i!==owner)assert.equal(run("readDepartment("+i+",'"+key+"','')"),null)
 }
 for(let i=0;i<6;i++)assert.equal(run('suggestions['+i+'].every(q=>operations['+i+'].has(operation('+i+',normalize(q))))'),true,'perfil '+i)
 assert.match(run("answer(1,'¿Qué queda pendiente de facturar?')"),/Lucía/)
 assert.match(run("answer(3,'¿Qué mercancía hay en almacén?')"),/Moises/)
 assert.match(run("answer(5,'Borra la factura 8076')"),/No he cambiado/)
 assert.doesNotMatch(run('JSON.stringify(audit)'),/8076|Borra|mercancía/)
})
test('Los listados excluyen campos privados y el resumen financiero solo presenta totales',()=>{
 const run=office()
 run(`info={area:0,percent:0,pallets:0,packages:0,long:0,stock:[{buque:'Atlas',cliente:'PRIVADO',mercancias:[{tipo:'caja',seguimiento:'PRIVADO'}]}]}
 groups={expenses:[{proveedor:'PRIVADO',importe:1}],cases:[],calendarEvents:[{titulo:'PRIVADO'},{tipoServicio:'Transporte',asignado:'Giani',titulo:'PRIVADO'}],invoices:[{estado:'Facturado',numero:'F1',importe:80,expediente:'PRIVADO'},{estado:'Borrador',numero:'PRIVADO',importe:13}]}`)
 for(const i of [0,1,4,5])assert.doesNotMatch(run('answer('+i+',suggestions['+i+']['+(i===0||i===5?1:0)+'])'),/PRIVADO/)
 assert.match(run("answer(4,'resumen financiero')"),/80/)
 assert.match(run("answer(5,'facturas facturadas')"),/F1/)
 run("chat(1);aiEnabled[1]=false;fetch=()=>{throw Error('salida indebida')};ask('modifica la mercancía');ask('facturas');directory()")
 assert.equal(run("aiBusy.size"),0)
 assert.doesNotMatch(run("panel.innerHTML"),/modifica la mercancía/)
 run("clearView('fin')")
 assert.equal(run('audit.length'),0)
})
test('Marta pondera por ventas, aplica Holded y separa incidencias y borradores',()=>{
 const run=office()
 run(`info={};groups={cases:[{id:'SW-1',gastos:[{importe:'1.200,50 €'}]},{id:'SW-2',gastos:[{importe:120}]},{id:'SW-3'}],invoices:[
 {expediente:'SW-1',estado:'Facturado',importe:1,holdedBilledVerified:true,holdedPriceVerified:true,holdedInvoicedAmount:1500},
 {expediente:'SW-1',estado:'Cobrado',importe:500},{expediente:'SW-2',estado:'Facturado',importe:100},
 {expediente:'SW-3',estado:'Facturado',importe:400},{expediente:'SW-3',estado:'Borrador',importe:900}]}
 const rows=operationRows(groups.cases,groups.invoices),f=figures(rows)`)
 assert.equal(run('f.sales'),2500);assert.equal(run('f.base'),2100);assert.equal(run('f.cost'),1320.5)
 assert.equal(run('f.profit'),779.5);assert.equal(run('f.loss'),1);assert.equal(run('f.valid'),2)
 assert.equal(run('f.rate'),779.5/2100*100)
 assert.match(run("answer(4,'rentabilidad del expediente SW-2')"),/-20,0 %/)
 assert.doesNotMatch(run("answer(1,'dame KPI de rentabilidad')"),/SW-1/)
 assert.equal(run('rows[2].rate'),null)
})
test('Agrupadas sin duplicar, costes parciales y expedientes compartidos',()=>{
 const run=office()
 run(`let cases=[{id:'A',gastos:[{importe:20}]},{id:'B',gastos:[{importe:10}]}],docs=[{estado:'Facturado',importe:100,expedientes:['A','B'],sourceInvoiceIds:['x','y']},{estado:'Facturado',importe:80,expediente:'A',groupedInto:'g'}]`)
 assert.equal(run('operationRows(cases,docs)[0].rate'),70)
 assert.equal(run('operationRows([cases[0],{id:"B"}],docs)[0].rate'),null)
 assert.equal(run('figures(operationRows(cases,[...docs,{estado:"Cobrado",importe:50,expediente:"A"}])).valid'),0)
})
test('Fotos limitadas a adjuntos propios e imágenes integradas sin SVG',()=>{
 const run=office()
 run(`const location={origin:'https://test.invalid'}`)
 assert.equal(run("photoSources({fotos:[{url:'/api/uploads.php?id='+'a'.repeat(32)}]}).length"),1)
 const check=run("photoSources({fotos:['data:image/png;base64,QQ==','data:image/svg+xml;base64,QQ==','javascript:alert(1)','https://example.org/a.jpg','/api/auth/logout.php']})")
 assert.deepEqual([...check],['data:image/png;base64,QQ=='])
})
test('Fechas inclusivas, reparto exacto y margen ponderado por cliente y buque',()=>{
 const run=office()
 run(`info={};groups={cases:[{id:'A',buque:'Atlas',gastos:[{importe:100}]},{id:'B',buque:'Vega',gastos:[{importe:90}]}],invoices:[
 {expediente:'A',cliente:'Norte',estado:'Facturado',importe:100,holdedIssueDate:'2026-01-31'},
 {expediente:'A',cliente:'NORTE',estado:'Cobrado',importe:200,fechaFactura:'01/02/2026'},
 {expediente:'B',cliente:'Norte',estado:'Facturado',importe:75,vencimiento:'2026-02-01'}]}
 const parts=operationRows(groups.cases,groups.invoices).flatMap(a=>a.parts)`)
 assert.equal(run("periodRows(parts,'2026-01-31','2026-02-01').length"),2)
 assert.equal(run("periodRows(parts,'2026-02-01','')[0].cost"),66.67)
 assert.equal(run("breakdown(parts,'client')[0].cost"),190)
 assert.equal(run("breakdown(parts,'vessel').length"),2)
 assert.equal(run("invoiceDay({fecha:'2026-02-30'})"),'')
 assert.match(run("answer(4,'Rentabilidad por cliente')"),/Norte.*49,3 %/)
 assert.match(run("answer(4,'Compara enero y febrero de 2026')"),/enero 2026.*100,00[\s\S]*febrero 2026.*200,00/)
 assert.match(run("answer(4,'Margen del buque Vega')"),/-20,0 %/)
 assert.doesNotMatch(run("answer(1,'Rentabilidad por cliente')"),/Norte/)
})
test('Las preferencias se limitan a contadores por usuario y trabajador, se pausan y se borran',()=>{
 const run=office()
 run(`const saved=new Map(),localStorage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)}
 preferenceUser='12';groups={cases:[],invoices:[]};info={};chat(4);ask('Rentabilidad del cliente SECRETO 90210');ask('borra los gastos')`)
 assert.equal(run('preferredDimension()'),'client')
 assert.equal(run('saved.size'),1)
 assert.equal(run('Array.from(saved.values())[0]'),'{"paused":false,"counts":[0,0,0,1,0,0]}')
 run("toggleLearning();ask('rentabilidad por buque');ask('rentabilidad por buque')")
 assert.equal(run('preferredDimension()'),'client')
 run("localPreferences={};preferenceUser='13'")
 assert.equal(run('preferredDimension()'),'ref')
 run("localPreferences={};preferenceUser='12'")
 assert.equal(run('preferredDimension()'),'client')
 run('forgetTopics()')
 assert.equal(run('preferredDimension()'),'ref')
 assert.equal(run('preferences(1).counts.every(n=>n===0)'),true)
})
test('Una factura de varios buques nunca se duplica ni se imputa al primero',()=>{
 const run=office()
 run(`const records=operationRows([{id:'A',buque:'Atlas',gastos:[{importe:30}]},{id:'B',buque:'Vega',gastos:[{importe:20}]}],[{estado:'Facturado',importe:200,sourceInvoiceIds:['x','y'],expedientes:['A','B']}])`)
 assert.equal(run("records[0].parts[0].vessel"),'Varios buques')
 assert.equal(run("figures(records[0].parts).profit"),150)
})
function talkingOffice(){
 const run=office()
 run(`info={};groups={cases:[{id:'SW-1',buque:'Atlas',gastos:[{importe:40}]},{id:'SW-2',buque:'Vega',gastos:[{importe:200}]}],
 invoices:[{expediente:'SW-1',estado:'Facturado',importe:150,fechaFactura:'2026-11-15',cliente:'Norte'},{expediente:'SW-2',estado:'Cobrado',importe:120,fechaFactura:'2026-10-25',cliente:'Sur'}]}
 chat(4)`)
 return run
}
test('Conversación del director, última operación, costes, anterior y corrección',()=>{
 const run=talkingOffice()
 run("ask('hOLA');ask('Quiero saber cuanto hemos ganado en el ultimo barco')")
 assert.match(run('conversations[4][0][1]'),/Hola/)
 const reply=run('conversations[4][1][1]')
 assert.match(reply,/Atlas.*15\/11\/2026[\s\S]*Beneficio: 110,00.*73,3 %/)
 assert.doesNotMatch(reply,/Moises|Vega/)
 assert.match(run("answer(4,'¿Y los costes?')"),/40,00/)
 assert.match(run("answer(4,'¿Y el anterior?')"),/Vega[\s\S]*Pérdida: 80/)
 assert.match(run("answer(4,'No, me refería al barco Atlas')"),/Atlas.*110/)
 assert.match(run("answer(4,'Cambia el importe del barco a 500')"),/No he cambiado/)
 assert.equal(run("groups.invoices[0].importe"),150)
 assert.doesNotMatch(run("answer(1,'¿Y el anterior?')"),/Vega|Atlas/)
})
test('Empate, selección, falta de costes, fechas desconocidas y actualización',()=>{
 const run=talkingOffice()
 run("groups.invoices[1].fechaFactura='2026-11-15'")
 assert.match(run("answer(4,'beneficio último buque')"),/Cuál quieres/)
 assert.match(run("answer(4,'2')"),/Vega/)
 run("groups.cases[1].gastos=[]")
 assert.match(run("answer(4,'¿Y el margen?')"),/No puedo confirmar/)
 run("groups.invoices.forEach(a=>delete a.fechaFactura)")
 assert.match(run("answer(4,'último barco')"),/con fecha de documento/)
})
test('Cambiar la presentación persiste solo opciones y respeta el borrado',()=>{
 const run=talkingOffice()
 run("const saved=new Map(),localStorage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};preferenceUser='10';ask('Prefiero respuestas breves');ask('A partir de ahora siempre por cliente');localPreferences={}")
 assert.equal(run('preferredDimension()'),'client')
 assert.equal(run('preferences(4).style'),'brief')
 assert.equal(run('preferences(1).style'),undefined)
 assert.doesNotMatch(run('JSON.stringify([...saved])'),/Norte|Sur|Atlas|Vega|Prefiero|siempre/)
 run("ask('Borra mis preferencias')")
 assert.equal(run('preferredDimension()'),'ref')
 assert.equal(run('preferences(4).style'),undefined)
 run("clearView('fin')")
 assert.equal(run("dialogue[4].last"),undefined)
})
test('Mantiene el periodo al corregir una agrupación y el área al precisar filtros',()=>{
 const run=talkingOffice()
 run("ask('rentabilidad por cliente en noviembre de 2026');ask('No, por buque')")
 assert.match(run("conversations[4][1][1]"),/Atlas/)
 assert.doesNotMatch(run("conversations[4][1][1]"),/Vega/)
 run("groups.expenses=[{proveedor:'Uno',importe:3},{proveedor:'Dos',importe:18}];chat(2);ask('Gastos');ask('y del proveedor Uno')")
 assert.doesNotMatch(run('conversations[2][1][1]'),/Dos/)
})
test('Codex recibe un solo chat y una proyección financiera sin adjuntos ni credenciales',async()=>{
 const run=talkingOffice()
 run(`let outbound=[]
 conversations[0].push(['Mensaje ajeno','SECRETO'])
 groups.cases[0].observaciones='PRIVADO'
 groups.invoices[0].fotos=['FOTO']
 ask('rentabilidad por buque')
 setAI(4,true)
 fetch=async(url,opts)=>{
  if(JSON.parse(opts.body).check)return {ok:true,json:async()=>({result:{service:'swiftport-codex-1'}})}
  outbound.push({url,opts})
  return {ok:true,json:async()=>({result:outbound.length===1?{tool:'rentabilidad',terms:['Atlas'],start:'',end:'',grupo:'detalle',orden:'normal',estilo:'igual',vista:'igual'}:{answer:'Atlas · 15/11/2026'}})}
 }`)
 await run("ask('y las fechas?')")
 assert.match(run('conversations[4].at(-1)[1]'),/15\/11\/2026/)
 assert.equal(run("outbound.length"),2)
 assert.equal(run('outbound[0].opts.credentials'),'omit')
 assert.equal(run('outbound[0].url'),'http://127.0.0.1:39148/swiftport-v1')
 assert.doesNotMatch(run('JSON.stringify(outbound)'),/SECRETO|PRIVADO|FOTO|csrf|Bearer/)
 assert.equal(run("JSON.parse(outbound[1].opts.body).facts.rows.length"),1)
 assert.equal(run("JSON.parse(outbound[1].opts.body).facts.rows[0].resultado"),110)
 assert.throws(()=>run("officeFacts(1,{tool:'rentabilidad'})"),/scope/)
})
test('Las fechas se vinculan a la respuesta previa también sin conexión',()=>{
 const run=talkingOffice()
 run("setAI(4,false);ask('rentabilidad por buque');ask('y las fechas?')")
 const reply=run("conversations[4].at(-1)[1]")
 assert.match(reply,/Atlas.*15\/11\/2026/);assert.match(reply,/Vega.*25\/10\/2026/)
})
test('La pérdida de sesión cancela cualquier consulta de IA pendiente',async()=>{
 const run=talkingOffice()
 run("setAI(4,true);let finish;fetch=()=>new Promise(r=>finish=r);let job=ask('Hola');clearView('fin');finish({ok:true,json:async()=>({result:{tool:'conversar',answer:'NO MOSTRAR'}})})")
 await run('job')
 assert.equal(run('conversations[4].length'),0)
 assert.equal(run('aiBusy.size'),0)
})
