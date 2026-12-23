import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initialSharedTrip,saveSharedTripState,syncSharedTripSchedule} from '../src/sharedTrips.mjs';
test('Vehicle and full-trip km survive shared trip edits and schedule updates',()=>{
 const cases=[{id:'A',buque:'Atlas'},{id:'B',buque:'Boreal'}],state={cases,transports:[],calendarEvents:[]};
 const draft={fecha:'2026-01-24',inicio:'09:00',fin:'12:00',asignado:'Ana',costVehicleId:'dacia',vehiculo:'Dacia · Gasolina',distanceKm:100,cost:'',stops:cases.map(c=>({expediente:c.id,origen:'Warehouse',destino:c.buque}))};
 const saved=saveSharedTripState(state,draft,{id:'TRIP'});
 assert.ok(saved.transports.every(t=>t.costVehicleId==='dacia'&&t.distanceKm===100));
 const opened=initialSharedTrip(saved.calendarEvents[0],saved.transports,cases);assert.equal(opened.distanceKm,100);assert.equal(opened.costVehicleId,'dacia');
 const synced=syncSharedTripSchedule(saved,{...saved.calendarEvents[0],costVehicleId:'truck',distanceKm:140});
 assert.ok(synced.transports.every(t=>t.costVehicleId==='truck'&&t.distanceKm===140));
 assert.ok(synced.calendarEvents.every(t=>t.distanceKm===140));
});

import {usesOwnVehicle,vehicleCostFields} from '../src/vehicleCosts.mjs';
test('External assignments suppress own vehicle costs and shared trips clear stale mileage',()=>{
 const own={asignado:'Ana',costVehicleId:'dacia',distanceKm:80,vehiculo:'Dacia'};
 const external={...own,asignado:'Externo · Carrier',proveedorId:'P'};
 assert.equal(usesOwnVehicle(own),true);assert.equal(usesOwnVehicle(external),false);assert.equal(usesOwnVehicle({asignado:'Sin asignar'}),false);
 assert.deepEqual(vehicleCostFields(external),{costVehicleId:'external',distanceKm:'',vehiculo:''});
 assert.deepEqual(vehicleCostFields({...own,costVehicleId:'external'}),{costVehicleId:'',distanceKm:'',vehiculo:''});
 const cases=[{id:'A',buque:'Atlas'},{id:'B',buque:'Boreal'}];
 const saved=saveSharedTripState({cases,transports:[],calendarEvents:[]},{...own,fecha:'2026-01-24',inicio:'09:00',fin:'10:00',stops:cases.map(c=>({expediente:c.id,origen:'Warehouse',destino:c.buque}))},{id:'TRIP'});
 const synced=syncSharedTripSchedule(saved,{...saved.calendarEvents[0],...external});
 assert.ok(synced.transports.every(t=>t.costVehicleId==='external'&&t.distanceKm===''));
 assert.ok(synced.calendarEvents.every(t=>t.costVehicleId==='external'&&t.vehiculo===''));
 const edited=saveSharedTripState(saved,{...initialSharedTrip(saved.calendarEvents[0],saved.transports,cases),...external});
 assert.ok(edited.transports.every(t=>t.costVehicleId==='external'&&t.distanceKm===''&&t.vehiculo===''));
});
