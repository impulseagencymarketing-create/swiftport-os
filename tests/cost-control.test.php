<?php
require __DIR__.'/../server/api/_cost_control.php';
require __DIR__.'/../server/api/_expense_service.php';
function ok($b,$msg){if(!$b)throw new RuntimeException($msg);}
function reject($fn){try{$fn();}catch(InvalidArgumentException $e){return;}throw new RuntimeException('Expected validation failure');}
$day='2026-01-24';
$t=['id'=>'T1','expediente'=>'A','conductor'=>'Ana','fecha'=>$day,'estado'=>'Entregado','costVehicleId'=>'dacia','distanceKm'=>100,'sharedTripId'=>'TRIP'];
$state=['cases'=>[['id'=>'A','buque'=>'Atlas'],['id'=>'B','buque'=>'Boreal'],['id'=>'C','estado'=>'Cancelado'],['id'=>'D']],
 'transports'=>[$t,array_replace($t,['id'=>'T2','expediente'=>'B']),array_replace($t,['id'=>'T3','expediente'=>'C']),array_replace($t,['id'=>'T4','expediente'=>'D','conductor'=>'Luis']),array_replace($t,['id'=>'T5','estado'=>'Cancelado']),array_replace($t,['id'=>'T6','estado'=>'Asignado']),array_replace($t,['id'=>'T7','fecha'=>'2099-01-24'])]];
$s=cost_daily_selection($state,['day'=>$day,'person'=>'Ana']);ok(count($s)===2,'Exclude other people, pending, future and cancelled services');
$shares=cost_split(10000,array_column([...$s,$s[0]],'caseRef'));ok($shares===[['caseRef'=>'A','amount'=>50],['caseRef'=>'B','amount'=>50]],'One share per case');
ok(array_sum(array_column(cost_split(10000,['A','B','C']),'amount'))===100.0,'Cents reconcile');
ok(array_sum(array_column(cost_split(-10000,['A','B','C']),'amount'))===-100.0,'Refund allocation');
reject(fn()=>cost_daily_selection($state,['day'=>$day,'person'=>'Ana','category'=>'Combustible']));
reject(fn()=>cost_daily_selection($state,['day'=>'2026-01-25','person'=>'Ana']));
$settings=['dacia'=>['consumption'=>9,'price'=>1.6],'truck'=>['consumption'=>20,'price'=>1.5]];
$fuel=cost_fuel($s,[],$settings);ok($fuel['A'][0]['importe']===7.2&&$fuel['B'][0]['importe']===7.2,'Shared trip charged once: 14.40');
ok($fuel['A'][0]['estimated']&&!$fuel['A'][0]['receiptVerified'],'Never verify estimates');
ok(cost_fuel($s,[],[])['A'][0]['importe']===null,'Unknown parameters are not zero cost');
$truck=array_map(fn($v)=>array_replace($v,['vehicleId'=>'truck']),$s);
ok(cost_fuel($truck,[],$settings)['A'][0]['importe']===15,'Separate diesel consumption');
ok(cost_fuel($s,[['costs'=>[['allocation'=>['fuelTripIds'=>['TRIP']]]]]],$settings)===[],'Actual fuel replaces estimate');
$unmapped=[['id'=>'A','costs'=>[['fecha'=>$day,'category'=>'Combustible']]]];
ok(cost_fuel($s,$unmapped,$settings)['A'][0]['importe']===null,'Suspend potential duplicate fuel');
$inconsistent=$s;$inconsistent[1]['km']=200;ok(cost_fuel($inconsistent,[],$settings)['A'][0]['importe']===null,'Inconsistent trip mileage not guessed');
$old=['transports'=>[$t],'calendarEvents'=>[['transporte'=>'T1']]];$incoming=$old;unset($incoming['transports'][0]['costVehicleId'],$incoming['transports'][0]['distanceKm']);
$merged=cost_vehicle_validate($incoming,$old);ok($merged['transports'][0]['distanceKm']===100&&$merged['calendarEvents'][0]['costVehicleId']==='dacia','Old clients cannot remove vehicle data');
$bad=$old;$bad['transports'][0]['distanceKm']=-2;reject(fn()=>cost_vehicle_validate($bad,$old));
$g=['importe'=>10,'proveedor'=>'Restaurant','attachment'=>['url'=>'/api/uploads.php?id=abc']];
ok(cost_signature($g)!==cost_signature(array_replace($g,['importe'=>12])),'Amount change invalidates review');
ok(cost_signature($g)!==cost_signature(array_replace($g,['attachment'=>['url'=>'different']])),'Document change invalidates review');
$import=['id'=>'daily','invoice'=>['date'=>$day,'supplier'=>'Restaurant','concept'=>'Meal','number'=>'F1'],'allocations'=>$shares,'attachment'=>null,'receiptVerified'=>false,'origin'=>'daily-expense','allocation'=>['day'=>$day,'person'=>'Ana']];
$projected=expense_project($state,[$import]);ok($projected['cases'][0]['gastos'][0]['receiptVerified']===false,'New daily cost stays pending');
ok(expense_project($projected,[$import])===$projected,'Projection idempotent');
echo "Cost control: all checks passed\n";

$external=$state;$external['transports']=array_map(fn($t)=>array_replace($t,['conductor'=>'Externo · Carrier','proveedorId'=>'P']),$state['transports']);
ok(cost_fuel(cost_services($external),[],$settings)===[],'External provider never gets own fuel, even with stale vehicle and km');
$clean=cost_vehicle_validate($external,$state);ok($clean['transports'][0]['costVehicleId']==='external'&&$clean['transports'][0]['distanceKm']===''&&$clean['transports'][0]['vehiculo']==='','External save clears own fuel parameters');
$back=$clean;$back['transports']=array_map(fn($t)=>array_replace($t,['conductor'=>'Ana','proveedorId'=>'']),$clean['transports']);
$back=cost_vehicle_validate($back,$clean);ok($back['transports'][0]['costVehicleId']==='','Returning to staff requires vehicle assignment');
