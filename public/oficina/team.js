// The browser uses its own authenticated snapshot. No session credentials go to the PC connector.
const agentIds=['giani','moises','carlos','lucia','marta','leo']
let useTeam=false
const runningTeam=new Set()
function teamControl(){
 return '<label class="teamSwitch"><input type="checkbox" id="useTeam" '+(useTeam?'checked':'')+' onchange="useTeam=this.checked">OpenCode · DeepSeek 4.1 Flash Free</label><small>Requiere el conector en este PC. Envía tu pregunta y los datos de la respuesta a DeepSeek para resumirlos y revisarlos.</small>'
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
 const controller=new AbortController()
 runningTeam.add(controller)
 updateBubble(record,'OpenCode · Preparando y revisando el resumen…')
 const timer=setTimeout(()=>controller.abort(),100000)
 try{
  const result=await fetch('http://127.0.0.1:39147/consulta',{
   method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',
   headers:{'Content-Type':'application/json','X-Swiftport':'office-v1'},
   body:JSON.stringify({agent:agentIds[i],question,facts}),signal:controller.signal
  })
  const data=await result.json()
  if(result.ok&&data.reviewed===true&&data.model==='opencode/deepseek-v4.1-flash-free'&&typeof data.answer==='string'&&data.answer.length<=3500){
   updateBubble(record,'DeepSeek Flash Free · Revisión automática del supervisor',data.answer)
  }else{
   const notices={quota:'Cuota gratuita agotada. Se muestran los datos de Swiftport.',busy:'El equipo está ocupado. Vuelve a intentarlo en unos segundos.',review:'El resumen no pasó la revisión. Se muestran los registros originales.',timeout:'OpenCode no respondió a tiempo.'}
   updateBubble(record,notices[data.error]||'OpenCode no disponible. Se muestran los datos de Swiftport.')
  }
 }catch{updateBubble(record,'Sin conexión con OpenCode. Comprueba el conector y el permiso de red local.')}
 finally{clearTimeout(timer);runningTeam.delete(controller)}
}
