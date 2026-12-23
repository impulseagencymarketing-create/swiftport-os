export const vehicleCostFields=value=>Object.fromEntries(['costVehicleId','distanceKm','vehiculo'].filter(k=>value?.[k]!==undefined).map(k=>[k,value[k]]));
