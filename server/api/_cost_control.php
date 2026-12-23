<?php
declare(strict_types=1);
// Review signatures bind approval to the exact expense, not merely its amount.
function cost_signature(array $g): string {
    $fields=['importe','amount','proveedor','invoiceNumber','fecha','holdedId','concepto','currency','attachment','allocation','source'];
    $data=[];foreach($fields as $f)$data[$f]=$g[$f]??null;
    return hash('sha256',json_encode($data,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR));
}
function cost_external_transport(array $t): bool {
    $driver=trim((string)($t['conductor']??$t['asignado']??''));
    return str_starts_with($driver,'Externo · ')||(!empty($t['proveedorId'])&&($driver===''||$driver==='Sin asignar'));
}
function cost_vehicle_validate(array $data,array $stored): array {
    $previous=array_column($stored['transports']??[],null,'id');$byId=[];$groups=[];
    foreach($data['transports'] as &$t){
        foreach(['costVehicleId','distanceKm'] as $key)if(!array_key_exists($key,$t)&&array_key_exists($key,$previous[$t['id']]??[]))$t[$key]=$previous[$t['id']][$key];
        if(cost_external_transport($t)){$t['costVehicleId']='external';$t['distanceKm']='';$t['vehiculo']='';}
        elseif(($t['costVehicleId']??'')==='external'&&!empty($t['conductor'])&&$t['conductor']!=='Sin asignar'){$t['costVehicleId']='';$t['distanceKm']='';$t['vehiculo']='';}
        if(isset($t['costVehicleId'])&&!in_array($t['costVehicleId'],['','dacia','truck','external'],true))throw new InvalidArgumentException('Vehículo no válido.');
        if(isset($t['distanceKm'])&&$t['distanceKm']!==''){
            if(!is_numeric($t['distanceKm'])||(float)$t['distanceKm']<0||(float)$t['distanceKm']>20000)throw new InvalidArgumentException('Revisa los kilómetros totales del viaje.');
        }
        $byId[$t['id']]=$t;
        if(!empty($t['sharedTripId'])&&($t['estado']??'')!=='Cancelado'){
            $v=[$t['costVehicleId']??'',(string)($t['distanceKm']??'')];$id=$t['sharedTripId'];
            if(isset($groups[$id])&&$groups[$id]!==$v)throw new InvalidArgumentException('El vehículo y los kilómetros deben coincidir en todo el viaje compartido. Edita el viaje completo.');
            $groups[$id]=$v;
        }
    }unset($t);
    foreach($data['calendarEvents']??[] as $i=>$event){
        $t=$byId[$event['transporte']??'']??[];
        foreach(['costVehicleId','distanceKm','vehiculo'] as $key)if(array_key_exists($key,$t))$data['calendarEvents'][$i][$key]=$t[$key];
    }
    return $data;
}
function cost_control_schema(PDO $pdo): void {
    $pdo->exec("CREATE TABLE IF NOT EXISTS app_cost_control (id VARCHAR(180) PRIMARY KEY, data JSON NOT NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}
function cost_control_load(PDO $pdo): array {
    cost_control_schema($pdo);$out=[];
    foreach($pdo->query('SELECT id,data FROM app_cost_control') as $row)$out[$row['id']]=json_decode($row['data'],true,512,JSON_THROW_ON_ERROR);
    return $out;
}
function cost_review_state(array $state,array $controls): array {
    foreach($state['cases'] as &$c)foreach($c['gastos']??[] as $i=>$g){
        $id=(string)($g['id']??'legacy-'.$i);$r=$controls['review:'.hash('sha256',$c['id'].'|'.$id)]??null;
        if($r)$c['gastos'][$i]['receiptVerified']=$r['signature']===cost_signature($g)&&$r['reviewed']===true;
        if(empty($g['attachment']['url'])&&empty($g['holdedId']))$c['gastos'][$i]['receiptVerified']=false;
    }unset($c);return $state;
}
function cost_services(array $state): array {
    $cases=array_column($state['cases']??[],null,'id');$events=[];$rows=[];
    foreach($state['calendarEvents']??[] as $e)if(!empty($e['transporte']))$events[$e['transporte']]=$e;
    foreach($state['transports']??[] as $t){
        $e=$events[$t['id']]??[];$c=$cases[$t['expediente']??'']??null;if(!$c)continue;
        if(in_array('Cancelado',[$c['estado']??'',$t['estado']??'',$e['estado']??''],true)||!empty($c['caseCancellation']['cancelledAt'])||!empty($t['cancellation']['cancelledAt']))continue;
        $flow=$c['operationalFlow']??[];
        $done=in_array($t['estado']??$e['estado']??'',['Entregado','Terminado','Completado'],true)||in_array($c['estado']??'',['Completado','Cerrado'],true)||!empty($flow['delivery'])||!empty($flow['billingReady']);
        $day=$t['fecha']??$e['fecha']??'';
        // A completed case does not turn a future scheduled service into a past expense.
        if(!$done||!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$day)||$day>(new DateTimeImmutable('now',new DateTimeZone('Europe/Madrid')))->format('Y-m-d'))continue;
        $rows[]=['id'=>$t['id'],'tripId'=>$t['sharedTripId']??$t['id'],'caseRef'=>$c['id'],'buque'=>$c['buque']??'',
            'day'=>$day,'person'=>trim($t['conductor']??$e['asignado']??''),'vehicleId'=>cost_external_transport($t)?'external':($t['costVehicleId']??''),
            'vehicle'=>$t['vehiculo']??'','km'=>$t['distanceKm']??null,'route'=>($t['origen']??'').' → '.($t['destino']??''),
            'port'=>$c['puerto']??''];
    }
    return $rows;
}
function cost_split(int $cents,array $refs): array {
    $refs=array_values(array_unique($refs));sort($refs);if(!$refs)return [];
    $n=count($refs);$sign=$cents<0?-1:1;$abs=abs($cents);$out=[];
    foreach($refs as $i=>$ref)$out[]=['caseRef'=>$ref,'amount'=>$sign*(intdiv($abs,$n)+($i<$abs%$n?1:0))/100];
    return $out;
}
function cost_daily_selection(array $state,array $input): array {
    $day=(string)($input['day']??'');$person=trim((string)($input['person']??''));$vehicle=(string)($input['vehicleId']??'');
    if(!$day||!$person||$person==='Sin asignar')throw new InvalidArgumentException('Indica la fecha del servicio y la persona que hizo el gasto.');
    if(($input['category']??'')==='Combustible'&&!in_array($vehicle,['dacia','truck'],true))throw new InvalidArgumentException('Selecciona el vehículo cuyo combustible estás imputando.');
    $services=array_values(array_filter(cost_services($state),static fn($s)=>$s['day']===$day&&$s['person']===$person&&(!$vehicle||$s['vehicleId']===$vehicle)));
    if(!$services)throw new InvalidArgumentException('No hay servicios realizados para esa fecha, persona y vehículo. Comprueba el conductor y el estado del transporte.');
    return $services;
}
function cost_fuel(array $services,array $cases,array $settings): array {
    $actual=[];$groups=[];$out=[];$unmapped=[];
    foreach($cases as $c)foreach($c['costs']??[] as $g){
        foreach($g['allocation']['fuelTripIds']??[] as $id)$actual[$id]=true;
        if(empty($g['allocation']['fuelTripIds'])&&preg_match('/combustible|gasolina|gas[oó]leo|gasoil/iu',($g['category']??'').' '.($g['concepto']??'')))$unmapped[$c['id'].'|'.($g['fecha']??'')]=true;
    }
    foreach($services as $s)$groups[$s['tripId']][]=$s;
    foreach($groups as $id=>$stops){
        if(isset($actual[$id]))continue;
        $first=$stops[0];$vehicle=$first['vehicleId'];if($vehicle==='external')continue;$config=$settings[$vehicle]??[];
        $km=$first['km'];$consumption=$config['consumption']??null;$price=$config['price']??null;
        $consistent=count(array_unique(array_map(static fn($s)=>json_encode([$s['vehicleId'],$s['km'],$s['person'],$s['day']]),$stops)))===1;
        $fuelUnmapped=count(array_filter($stops,static fn($s)=>isset($unmapped[$s['caseRef'].'|'.$s['day']])))>0;
        $ready=!$fuelUnmapped&&$consistent&&in_array($vehicle,['dacia','truck'],true)&&is_numeric($km)&&(float)$km>0&&is_numeric($consumption)&&(float)$consumption>0&&is_numeric($price)&&(float)$price>0;
        $total=$ready?(int)round((float)$km*(float)$consumption/100*(float)$price*100):0;
        foreach(cost_split($total,array_column($stops,'caseRef')) as $share){
            $out[$share['caseRef']][]=['id'=>'FUEL-'.$id,'source'=>'fuel-estimate','fecha'=>$first['day'],'proveedor'=>$vehicle==='dacia'?'Dacia · Gasolina':($vehicle==='truck'?'Camión · Gasóleo':'Vehículo pendiente'),
                'concepto'=>'Combustible estimado · '.$first['route'],'importe'=>$ready?$share['amount']:null,'estimated'=>true,'receiptVerified'=>false,
                'nota'=>$ready?$km.' km totales × '.$consumption.' l/100 km × '.$price.' €/l. Total viaje '.($total/100).' EUR.':($fuelUnmapped?'Hay combustible registrado ese día sin viaje vinculado. Estimación suspendida para evitar duplicarlo.':'Pendiente: confirma vehículo, kilómetros totales, consumo y precio por litro. Sin estos datos no se calcula combustible.'),
                'allocation'=>['tripId'=>$id,'total'=>$ready?$total/100:null,'caseRefs'=>array_values(array_unique(array_column($stops,'caseRef'))),'person'=>$first['person']]];
        }
    }
    return $out;
}
