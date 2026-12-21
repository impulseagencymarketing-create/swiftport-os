const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const script=name=>fs.readFileSync(__dirname+'/../public/oficina/'+name+'.js','utf8')
const calc=vm.runInNewContext(script('metrics')+';inventory')
test('Capacidad, materiales largos, cajas, expediciones y muestras',()=>{
 const data={warehouseEntries:[{bultos:5,mercancias:[{cantidad:3,tipo:'EURO PALLET'}]},{bultos:2,spaceType:'long',spacePositions:2,spaceWidth:'1,5',spaceLength:2},{bultos:4,spaceType:'none'},{bultos:12,estado:'Expedido'},{archivado:true},{expediente:'X'},{expediente:'Y'}],cases:[{id:'X',estado:'Completado'},{id:'Y',serviceType:'survey_samples'}]}
 let m=calc(data);assert.equal(m.stock.length,3);assert.equal(m.history.length,3);assert.equal(m.pallets,3);assert.equal(m.long,6);assert.equal(m.packages,11);assert.ok(Math.abs(m.area-8.88)<.001)
 assert.equal(calc({cases:[],warehouseEntries:[{spaceType:'pallet',spacePositions:30}]}).percent,100)
 assert.throws(()=>calc({}))
})
test('Oficina sin escrituras, acceso de dirección y cierre al perder sesión',async()=>{
 const noop=()=>{},ctx=new Proxy({},{get:()=>noop}),elements={},elem=()=>({style:{},value:'',getContext:()=>ctx,querySelectorAll:()=>[],append:noop,showModal:noop,close:noop,clientWidth:1024,clientHeight:720}),document={getElementById:id=>elements[id]??=elem(),createElement:elem,addEventListener:noop}
 let role='admin',requests=[],sandbox={document,window:{addEventListener:noop},AbortSignal,performance,setInterval:noop,clearInterval:noop,fetch:async (url,options)=>{requests.push([url,options.method]);return {ok:true,json:async()=>url.includes('auth')?{authenticated:true,user:{roles:[role]}}:url.includes('finance')?{invoices:[],clients:[]}:{data:{cases:[],warehouseEntries:[{ref:'<img>',bultos:3,spaceType:'pallet',spacePositions:4}],transports:[]}}}}}
 vm.createContext(sandbox)
 for(let name of ['metrics','office','yard','controls','cargo','holded','assistant','insights','chat','live'])vm.runInContext(script(name),sandbox)
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(elements.dashboard.hidden,false);assert.match(elements.capacity.innerHTML,/3 bultos/)
 vm.runInContext("directory();browse('stock');render()",sandbox)
 assert.match(elements.list.innerHTML,/&lt;img&gt;/)
 role='driver';await vm.runInContext('refresh()',sandbox);assert.equal(elements.dashboard.hidden,true);assert.equal(requests.length,4);assert.ok(requests.every(r=>!r[1]))
})
