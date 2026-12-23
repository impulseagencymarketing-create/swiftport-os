import React from 'react';
import {vehicleCostFields,usesOwnVehicle} from './vehicleCosts.mjs';
export default function VehicleCostFields({value={},onChange,weight,disabled=false}){
  if(!usesOwnVehicle(value))return null;
  value={...value,...vehicleCostFields(value)};
  const suggestion=Number(String(weight??'').replace(',','.'))>300?'truck':'';
  return <div className="wide vehicle-cost-fields" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:12}}>
    <label className="field"><span>Vehículo del servicio</span><select aria-label="Vehículo del servicio" disabled={disabled} value={value.costVehicleId||''} onChange={e=>onChange({...vehicleCostFields(value),costVehicleId:e.target.value,vehiculo:e.target.value==='dacia'?'Dacia · Gasolina':e.target.value==='truck'?'Camión · Gasóleo':value.vehiculo||''})}><option value="">Pendiente de confirmar</option><option value="dacia">Dacia · Gasolina</option><option value="truck">Camión · Gasóleo</option></select></label>
    <label className="field"><span>Kilómetros totales del viaje</span><input disabled={disabled} aria-label="Kilómetros totales del viaje" type="number" min="0" max="20000" step="0.1" value={value.distanceKm??''} onChange={e=>onChange({distanceKm:e.target.value})} placeholder="Incluye ida, paradas y vuelta"/></label>
    <label className="field"><span>Vehículo / matrícula (detalle)</span><input disabled={disabled} value={value.vehiculo||''} onChange={e=>onChange({vehiculo:e.target.value})}/></label>
    <small className="wide">El combustible se estima en Cierre por buque con el consumo y precio por litro configurados allí. Los kilómetros son del viaje completo, también si se comparte entre barcos. {suggestion&&!value.costVehicleId&&<button type="button" className="button tertiary" disabled={disabled} onClick={()=>onChange({costVehicleId:'truck',vehiculo:'Camión · Gasóleo'})}>Más de 300 kg: usar camión</button>}</small>
  </div>;
}
