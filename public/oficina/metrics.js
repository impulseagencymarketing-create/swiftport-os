const reference=value=>String(value??'').trim().toUpperCase();
const confirmed=value=>value===true||value===1||value==='1';

function caseClosesWarehouse(item){
  if(!item||typeof item!=='object')return false;
  const status=reference(item.estado||item.status);
  const cancellation=item.caseCancellation||{};
  if(['CANCELADO','CANCELADA','CANCELLED','CANCELED'].includes(status)||cancellation.cancelledAt||cancellation.sentToBilling)return false;
  const flow=item.operationalFlow||{};
  // Billing readiness or a percentage alone is not proof of physical delivery.
  return ['COMPLETADO','CERRADO','CLOSED','COMPLETED'].includes(status)||confirmed(flow.delivery)||confirmed(flow.pod);
}

function reconcileWarehouseArchive(entries=[],cases=[]){
  const byId=new Map();
  const byReception=new Map();
  for(const item of cases){
    if(!item||!reference(item.id))continue;
    const id=reference(item.id);
    byId.set(id,byId.has(id)?null:item);
    for(const reception of Array.isArray(item.recepciones)?item.recepciones:[]){
      const ref=reference(reception?.ref);
      if(!ref)continue;
      if(!byReception.has(ref))byReception.set(ref,item);
      else if(reference(byReception.get(ref)?.id)!==id)byReception.set(ref,null);
    }
  }
  let changed=false;
  const result=entries.map(entry=>{
    if(!entry||entry.archivado)return entry;
    // An explicit link always wins. Never match by vessel name alone.
    const item=reference(entry.expediente)?byId.get(reference(entry.expediente)):byReception.get(reference(entry.ref));
    if(!caseClosesWarehouse(item))return entry;
    const deliveredAt=item.deliveryConfirmedAt;
    const receivedAt=entry.fechaRecepcion;
    // New stock received after an earlier delivery must stay active.
    if(deliveredAt&&receivedAt&&Date.parse(receivedAt)>Date.parse(deliveredAt))return entry;
    changed=true;
    return {...entry,expediente:entry.expediente||item.id,estado:'Expedido',archivado:true,
      archiveReason:entry.archiveReason||'case_delivery',archivedByCase:item.id,
      // Do not fabricate historical departure times during reconciliation.
      ...(entry.salida?{}:deliveredAt&&Number.isFinite(Date.parse(deliveredAt))?{salida:deliveredAt}:{})};
  });
  return changed?result:entries;
}

const WAREHOUSE_FLOOR_M2=75;
const EURO_PALLET_FLOOR_M2=.96;
const WAREHOUSE_PALLET_CAPACITY=30;
const WAREHOUSE_OPERATIONAL_M2=WAREHOUSE_PALLET_CAPACITY*EURO_PALLET_FLOOR_M2;
const floorNumber=value=>Math.max(0,Number(String(value??'').replace(',','.'))||0);
const isPalletCargoType=value=>/^(?:EURO\s*)?PALL?ETS?$/.test(String(value||'').trim().toUpperCase());
const warehouseDeclaredPallets=entry=>(entry.mercancias||[]).filter(line=>isPalletCargoType(line.tipo)).reduce((sum,line)=>sum+floorNumber(line.cantidad),0);
const warehousePalletPositions=entry=>{
  const mode=entry.spaceType||'auto';
  if(mode==='none'||mode==='long')return 0;
  if(mode==='pallet')return floorNumber(entry.spacePositions);
  return warehouseDeclaredPallets(entry);
};
const warehouseLongFloorArea=entry=>(entry.spaceType||'auto')==='long'?floorNumber(entry.spacePositions)*floorNumber(entry.spaceLength||3)*floorNumber(entry.spaceWidth||1):0;
const warehouseFloorArea=entry=>warehousePalletPositions(entry)*EURO_PALLET_FLOOR_M2+warehouseLongFloorArea(entry);
const warehouseOccupancyPercent=area=>area/WAREHOUSE_OPERATIONAL_M2*100;
const activeWarehouseEntry=entry=>!entry?.archivado&&entry?.estado!=='Expedido';
const warehouseEntryCargoSummary=entry=>{
  const lines=Array.isArray(entry?.mercancias)?entry.mercancias.filter(Boolean):[];
  if(lines.length)return lines.map(piece=>{
    const qty=Number(piece.cantidad)||1;
    const type=String(piece.tipo||'BULTO').toUpperCase();
    const weight=piece.peso?` ${String(piece.peso).toUpperCase()}`:'';
    const tracking=piece.seguimiento?` \u00B7 Tracking ${String(piece.seguimiento).toUpperCase()}`:'';
    return `${qty} ${type}${qty===1?'':'S'}${weight}${tracking}`;
  }).join(' + ');
  return `${Number(entry?.bultos)||0} BULTO${Number(entry?.bultos)===1?'':'S'}${entry?.peso?` \u00B7 ${String(entry.peso).toUpperCase()}`:''}`;
};
const serviceTypeOf=item=>item?.serviceType||item?.operationType||'vessel_delivery';
const isSurveyService=item=>serviceTypeOf(item)==='survey_samples';
const isSurveyWarehouseEntry=(entry,cases=[])=>Boolean(entry?.hiddenFromWarehouse||cases.some(item=>item.id===entry?.expediente&&isSurveyService(item)));
const isCancelledTransport=item=>/^(cancelado|cancelada|cancelled|canceled)$/i.test(String(item?.estado||item?.status||''))||Boolean(item?.cancellation?.cancelledAt);
const isCancelledCase=item=>Boolean(item)&&(/^(cancelado|cancelada|cancelled|canceled)$/i.test(String(item.estado||item.status||''))||Boolean(item.caseCancellation?.cancelledAt||item.caseCancellation?.sentToBilling));
function inventory(data){
 if(!Array.isArray(data?.warehouseEntries)||!Array.isArray(data.cases))throw Error('Datos incompletos')
 const entries=reconcileWarehouseArchive(data.warehouseEntries,data.cases).filter(e=>e&&!isSurveyWarehouseEntry(e,data.cases))
 const stock=entries.filter(activeWarehouseEntry),history=entries.filter(e=>!activeWarehouseEntry(e))
 const sum=fn=>stock.reduce((a,e)=>a+fn(e),0)
 const pallets=sum(warehousePalletPositions),long=sum(warehouseLongFloorArea),area=sum(warehouseFloorArea)
 const cancelled=new Set(data.cases.filter(isCancelledCase).map(e=>e.id))
 const routes=(data.transports||[]).filter(e=>!cancelled.has(e.expediente)&&!isCancelledTransport(e)&&!/^(finalizado|entregado|completado|cerrado)$/i.test(e.estado||''))
 return {stock,history,pallets,long,area,percent:warehouseOccupancyPercent(area),packages:sum(e=>Number(e.bultos)||0),routes}
}
