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
