// The browser uses its own authenticated snapshot. No session credentials go to the PC connector.
const agentIds=['giani','moises','carlos','lucia','marta','leo']
let useTeam=false,allowRetention=false
const freeNames=new Map([
 ['opencode/deepseek-v4.1-flash-free','DeepSeek 4.1 Flash'],
 ['opencode/hy4-flash-free','Hy4 Flash'],
 ['opencode/subq-savant-1.4-free','SubQ Savant'],
 ['opencode/muse-ember-1.1-free','Muse Ember']
])
const runningTeam=new Set()
function teamControl(){
 return '<label class="teamSwitch"><input type="checkbox" id="useTeam" '+(useTeam?'checked':'')+' onchange="useTeam=this.checked;document.getElementById(\'moreCloud\').hidden=!useTeam">OpenCode · Solo modelos gratuitos</label><small>El conector de este PC envía la consulta y sus datos a DeepSeek o, si se agota, a Hy4 Flash.</small><details id="moreCloud" '+(useTeam?'':'hidden')+'><summary>Más alternativas gratuitas</summary><label class="teamSwitch"><input type="checkbox" '+(allowRetention?'checked':'')+' onchange="allowRetention=this.checked">Permitir también SubQ y Muse Ember</label><small>SubQ puede conservar y revisar solicitudes por abuso. Muse Ember las conserva 30 días. Pueden recibir nombres, referencias e importes de esta consulta.</small></details>'
}
function updateBubble(record,note,detail=''){
 record[3]=note;record[4]=detail
 if(current==='chat'&&panel.open&&conversations[speaker].includes(record)){
  const top=$('thread').scrollTop
  paintChat()
  $('thread').scrollTop=top
 }
}
async function requestTeam(i,record){
 const [question,facts]=record
 if(!useTeam||!agentIds[i]||!info)return
 if(facts.startsWith('Puedo consultar')||facts.startsWith('Solo tengo')||facts.startsWith('No he podido')||facts.startsWith('Hola, soy'))return
 if(facts.length>6000){updateBubble(record,'Demasiados registros para el resumen. Filtra por buque o expediente.');return}
 const extra=allowRetention
 const controller=new AbortController()
 runningTeam.add(controller)
 updateBubble(record,'OpenCode · Preparando y revisando el resumen…')
 const timer=setTimeout(()=>controller.abort(),100000)
 try{
  const result=await fetch('http://127.0.0.1:39147/consulta',{
   method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',
   headers:{'Content-Type':'application/json','X-Swiftport':'office-v1'},
   body:JSON.stringify({agent:agentIds[i],question,facts,allowRetention:extra}),signal:controller.signal
  })
  const data=await result.json()
  const allowed=[...freeNames.keys()].slice(0,extra?4:2)
  const reviewer=data.reviewModel||data.model
  if(result.ok&&data.reviewed===true&&allowed.includes(data.model)&&allowed.includes(reviewer)&&typeof data.answer==='string'&&data.answer.length<=3500){
   updateBubble(record,freeNames.get(data.model)+' · Revisión automática con '+freeNames.get(reviewer),data.answer)
  }else{
   const notices={quota:'Cuota gratuita agotada en los modelos habilitados. Se muestran los datos de Swiftport.',unavailable:'Modelos gratuitos no disponibles. Se muestran los datos de Swiftport.',busy:'El equipo está ocupado. Vuelve a intentarlo en unos segundos.',review:'El resumen no pasó la revisión. Se muestran los registros originales.',timeout:'OpenCode no respondió a tiempo.'}
   updateBubble(record,notices[data.error]||'OpenCode no disponible. Se muestran los datos de Swiftport.')
  }
 }catch{updateBubble(record,'Sin conexión con OpenCode. Comprueba el conector y el permiso de red local.')}
 finally{clearTimeout(timer);runningTeam.delete(controller)}
}
