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
 if(batch.some(a=>photoSources(a).length))tip.innerHTML+='<small>Fotos disponibles · Pulsa para ver</small>'
 tip.hidden=false
 tip.style.left=Math.max(6,Math.min(window.innerWidth-tip.offsetWidth-8,e.clientX+14))+'px'
 tip.style.top=Math.max(6,e.clientY-tip.offsetHeight-16)+'px'
}
function openCargo(hit){
 hideCargo();current='cargo'
 show('<h2>Mercancía en almacén</h2>','<small>'+stamp+' · Ubicación gráfica orientativa</small>'+hit.batch.map(e=>'<article class="card"><b>'+esc(shipOf(e))+'</b><p>'+esc(warehouseEntryCargoSummary(e))+'</p><small>'+esc(join(e.ref,e.expediente,e.zona,e.estado,e.entrada))+'</small>'+photoButton(e,'stock',groups.stock.indexOf(e))+'</article>').join('')+'<button class="primary wide" onclick="chat(1)">Preguntar a Moises</button>')
}
scene.onpointerleave=hideCargo
scene.onpointercancel=()=>{drag=null;hideCargo()}

function photoSources(entry){
 const files=[entry.fotos,entry.photos].filter(Array.isArray).flat()
 const urls=new Set()
 for(const f of files){
  const src=typeof f==='string'?f:f?.url||f?.dataUrl||f?.href||f?.src
  if(typeof src!=='string')continue
  if(/^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+=*$/i.test(src)){urls.add(src);continue}
  try{
   const url=new URL(src,location.origin)
   if(url.origin===location.origin&&url.pathname==='/api/uploads.php'&&/^\?id=[a-f0-9]{32}$/i.test(url.search))urls.add(url.pathname+url.search)
  }catch{}
 }
 return [...urls]
}
function photoButton(entry,key,index){
 const count=photoSources(entry).length
 return count?'<button class="photoLink" onclick="viewPhotos(\''+key+'\','+index+')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6h4l2-3h6l2 3h4v14H3Z"/><circle cx="12" cy="13" r="4"/></svg>Ver '+count+(count===1?' foto':' fotos')+'</button>':'<small>Sin fotos de recepción</small>'
}
let gallery=[],photoIndex=0
function clearPhotos(){
 gallery=[];photoIndex=0
 const viewer=$('viewer')
 if(viewer.open)viewer.close()
 viewer.innerHTML=''
}
function viewPhotos(key,index){
 if(!info||!['stock','history'].includes(key))return
 const item=groups[key]?.[index]
 if(!item)return
 gallery=photoSources(item)
 if(!gallery.length)return
 photoIndex=0
 const viewer=$('viewer')
 viewer.innerHTML='<div class="row"><div><h2>'+esc(shipOf(item))+'</h2><small>'+esc(join(item.ref,item.zona))+'</small></div><button class="close" aria-label="Cerrar foto" onclick="clearPhotos()">✕</button></div><div id="frame"></div><div class="photoNav"><button aria-label="Foto anterior" onclick="stepPhoto(-1)">←</button><span id="counter"></span><button aria-label="Foto siguiente" onclick="stepPhoto(1)">→</button></div>'
 viewer.onclose=null
 viewer.oncancel=e=>{e.preventDefault();clearPhotos()}
 viewer.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();stepPhoto(e.key==='ArrowRight'?1:-1)}}
 viewer.onclick=e=>{if(e.target===viewer)clearPhotos()}
 viewer.showModal();stepPhoto(0)
}
function stepPhoto(delta){
 if(!gallery.length)return
 photoIndex=(photoIndex+delta+gallery.length)%gallery.length
 $('counter').textContent='Foto '+(photoIndex+1)+' de '+gallery.length
 $('viewer').querySelectorAll('.photoNav button').forEach(b=>b.disabled=gallery.length<2)
 const frame=$('frame'),image=document.createElement('img')
 image.alt='Foto de recepción '+(photoIndex+1)
 image.referrerPolicy='no-referrer'
 image.onerror=()=>{if(frame.contains(image))frame.textContent='Foto no disponible. Comprueba tu sesión o el archivo de la recepción.'}
 image.onclick=()=>frame.classList.toggle('zoomed')
 frame.className='';frame.replaceChildren(image);image.src=gallery[photoIndex]
}
