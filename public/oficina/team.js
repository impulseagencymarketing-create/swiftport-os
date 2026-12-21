// Only a fixed area number can cross the boundary. No user text or records.
let useTeam=false
const runningTeam=new Set()
const freeNames=new Map([
 ['opencode/deepseek-v4.1-flash-free','DeepSeek 4.1 Flash'],
 ['opencode/hy4-flash-free','Hy4 Flash']
])
function teamControl(){
 return '<small>Consulta privada · Los registros y tus mensajes se procesan en Swiftport.</small><label class="teamSwitch"><input type="checkbox" id="useTeam" '+(useTeam?'checked':'')+' onchange="useTeam=this.checked">Consejo genérico opcional · OpenCode</label><small>Solo se comunica el área. DeepSeek y Hy4 no reciben tu pregunta ni la respuesta. No revisan tus cifras.</small>'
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
 if(!useTeam||!Number.isInteger(i)||i<0||i>5||!info)return
 const controller=new AbortController()
 runningTeam.add(controller)
 updateBubble(record,'Solicitando un consejo general del área…')
 const timer=setTimeout(()=>controller.abort(),100000)
 try{
  const result=await fetch('http://127.0.0.1:39147/orientacion-v2',{
   method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',
   headers:{'Content-Type':'application/json','X-Swiftport':'area-v2'},
   body:JSON.stringify({area:i}),signal:controller.signal
  })
  const data=await result.json()
  if(controller.signal.aborted)return
  if(result.ok&&data.reviewed===true&&freeNames.has(data.model)&&freeNames.has(data.reviewModel)&&typeof data.answer==='string'&&data.answer.length<=320){
   updateBubble(record,'Consejo general · '+freeNames.get(data.model)+' · Revisión de orientación con '+freeNames.get(data.reviewModel),data.answer)
  }else{
   const notices={quota:'Cuota gratuita agotada. Solo datos de Swiftport.',busy:'Conector ocupado. Solo datos de Swiftport.',review:'Consejo descartado en la revisión.',timeout:'OpenCode no respondió a tiempo.'}
   updateBubble(record,notices[data.error]||'Sin consejo externo. Los datos se consultan en Swiftport.')
  }
 }catch{updateBubble(record,'Sin conexión con el conector. Solo datos de Swiftport.')}
 finally{clearTimeout(timer);runningTeam.delete(controller)}
}
