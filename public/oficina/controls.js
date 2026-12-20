let panel=$('panel'),scene=$('scene'),world=$('world'),scale=1,z=1,dx=0,dy=0
function esc(s){return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}
let tags=people.map((p,i)=>{let b=document.createElement('button');b.className=i===boss?'tag chief':'tag';b.onclick=()=>profile(i);world.append(b);return b})
function layout(){hideCargo();let w=scene.clientWidth,h=scene.clientHeight;scale=Math.min(w/1250,h/612)*z;dx=Math.max(-640*scale,Math.min(640*scale,dx));dy=Math.max(-300*scale,Math.min(300*scale,dy));world.style.left=(w-1282*scale)/2+dx+'px';world.style.top=(h-620*scale)/2+dy+'px';art.style.width=1282*scale+'px';tags.forEach((b,i)=>{b.style.left=(people[i][2]+242)*scale+'px';b.style.top=(people[i][3]-60)*scale+'px'});$('pct').textContent=Math.round(z*100)+'%'}
function zoom(v){z=Math.max(.6,Math.min(5,z+v));layout()}
function focusZone(i){z=[2,2.5,2.75,2.26][i];layout();dx=(399-[315,570,767,45][i])*scale;dy=(310-[210,323,406,370][i])*scale;layout()}
function resetView(){dx=dy=0;z=1;layout()}
let drag
scene.onpointerdown=e=>{hideCargo();if(e.target.closest('button'))return;drag=[e.clientX,e.clientY,dx,dy];scene.setPointerCapture(e.pointerId)}
function target(e){let rect=art.getBoundingClientRect(),x=(e.clientX-rect.left)/scale-242,y=(e.clientY-rect.top)/scale;let i=positions.findIndex(p=>Math.abs(x-p[0])<21&&Math.abs(y-p[1]+26)<30);if(i>=0)return i;return truckHits.some(p=>Math.abs(x-p[0])<78&&Math.abs(y-p[1])<49)||Math.abs(x-580)<130&&Math.abs(y-340)<62?99:Math.abs(x-552)<145&&Math.abs(y-330)<100?98:-1}
scene.onpointermove=e=>{hoverCargo(e);scene.style.cursor=cargoAt(e)||target(e)>=0?'pointer':'grab';if(drag){dx=drag[2]+e.clientX-drag[0];dy=drag[3]+e.clientY-drag[1];layout()}}
scene.onpointerup=e=>{if(!drag)return;if(Math.hypot(dx-drag[2],dy-drag[3])<5){let hit=cargoAt(e),i=target(e);if(hit)openCargo(hit);else if(i===99)docks();else if(i===98)browse("stock");else if(i>=0)profile(i)}drag=null}
scene.onpointercancel=()=>drag=null;scene.onwheel=e=>zoom(e.deltaY>0?-.1:.1)
function show(title,html){hideCargo();panel.innerHTML='<div class="row">'+title+'<button class="close" aria-label="Cerrar" onclick="panel.close()">✕</button></div>'+html;panel.querySelectorAll('canvas').forEach(el=>{c=el.getContext('2d');avatar(+el.dataset.id,19,57,false);c=ctx});if(!panel.open)panel.showModal();panel.scrollTop=0;}
panel.onclick=e=>{if(e.target!==panel)return;let a=panel.getBoundingClientRect();if(e.clientX<a.left||e.clientX>a.right||e.clientY<a.top||e.clientY>a.bottom)panel.close()}
