const assignedDriver=value=>String(value?.asignado??value?.conductor??'').trim();
export const isExternalTransport=value=>assignedDriver(value).startsWith('Externo · ')||Boolean(value?.proveedorId&&(!assignedDriver(value)||assignedDriver(value)==='Sin asignar'));
export const usesOwnVehicle=value=>Boolean(assignedDriver(value)&&assignedDriver(value)!=='Sin asignar'&&!isExternalTransport(value));
export const vehicleCostFields=value=>{
  if(isExternalTransport(value))return {costVehicleId:'external',distanceKm:'',vehiculo:''};
  if(usesOwnVehicle(value)&&value?.costVehicleId==='external')return {costVehicleId:'',distanceKm:'',vehiculo:''};
  return Object.fromEntries(['costVehicleId','distanceKm','vehiculo'].filter(k=>value?.[k]!==undefined).map(k=>[k,value[k]]));
};
