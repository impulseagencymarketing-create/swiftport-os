// Coordinates are canvas pixels before the camera translation.
let cargoCells=[],cargoHits=[],caseIndex=new Map()
const refKey=s=>String(s??'').trim().toUpperCase()
function shipOf(entry){
 const name=String(entry.buque||'').trim()
 return name||caseIndex.get(refKey(entry.expediente))?.buque||'Buque sin vincular'
}
function mapCargo(stock,cases){
 caseIndex=new Map(cases.map(item=>[refKey(item.id),item]))
 cargoHits=[];cargoCells=[]
 const byShip=new Map()
 for(const entry of stock){
  const key=refKey(shipOf(entry))
  if(!byShip.has(key))byShip.set(key,[])
  byShip.get(key).push(entry)
 }
 // Every active entry is reachable, including loose boxes and overflow.
 const batches=stock.length<=31?stock.map(e=>[e]):Array.from(byShip.values())
 batches.forEach((batch,i)=>{
  if(i<31)cargoCells.push(batch)
  else cargoCells[i%31].push(...batch)
 })
 const target=Math.min(31,Math.ceil(stock.reduce((n,a)=>n+warehouseFloorArea(a),0)/EURO_PALLET_FLOOR_M2-1e-8))
 if(cargoCells.length<target){
  const weights=cargoCells.map(batch=>batch.reduce((n,a)=>n+warehouseFloorArea(a),0))
  const used=weights.map(()=>1)
  while(cargoCells.length<target){
   let best=0
   weights.forEach((w,i)=>{if(w/used[i]>weights[best]/used[best])best=i})
   cargoCells.push(cargoCells[best]);used[best]++
  }
 }
 slots=cargoCells.length;painted=0
}
function cargoAt(e){
 const bounds=art.getBoundingClientRect()
 const x=(e.clientX-bounds.left)/scale-242,y=(e.clientY-bounds.top)/scale
 for(let j=cargoHits.length-1;j>=0;j--){
  const h=cargoHits[j],dx=Math.abs(h.x-x),dy=Math.abs(h.y-y)
  if(dx<=17&&dy<=16.5-dx/2)return h
 }
}
function hideCargo(){ $('cargoTip').hidden=true }
function hoverCargo(e){
 const hit=!drag&&e.pointerType!=='touch'&&cargoAt(e)
 if(!hit){hideCargo();return}
 const tip=$('cargoTip'),batch=hit.batch
 const vessels=[...new Set(batch.map(shipOf))]
 tip.innerHTML='<b>'+esc(vessels.slice(0,3).join(' · '))+(vessels.length>3?' +'+(vessels.length-3):'')+'</b><small>'+esc(batch.length===1?join(batch[0].ref,batch[0].zona,warehouseEntryCargoSummary(batch[0])):batch.length+' entradas · Pulsa para verlas')+'</small>'
 tip.hidden=false
 tip.style.left=Math.max(6,Math.min(window.innerWidth-tip.offsetWidth-8,e.clientX+14))+'px'
 tip.style.top=Math.max(6,e.clientY-tip.offsetHeight-16)+'px'
}
function openCargo(hit){
 hideCargo();current='cargo'
 show('<h2>Mercancía en almacén</h2>','<small>'+stamp+' · Ubicación gráfica orientativa</small>'+hit.batch.map(e=>'<article class="card"><b>'+esc(shipOf(e))+'</b><p>'+esc(warehouseEntryCargoSummary(e))+'</p><small>'+esc(join(e.ref,e.expediente,e.zona,e.estado,e.entrada))+'</small></article>').join('')+'<button class="primary wide" onclick="chat(1)">Preguntar a Moises</button>')
}
scene.onpointerleave=hideCargo
scene.onpointercancel=()=>{drag=null;hideCargo()}
