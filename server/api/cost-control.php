<?php
declare(strict_types=1);
require __DIR__.'/_bootstrap.php';
require_once __DIR__.'/_expense_service.php';
require_once __DIR__.'/_cost_control.php';
require_once __DIR__.'/holded/_reports.php';
require_method('POST');$user=require_roles(['finance','admin']);verify_csrf();
$p=input();$pdo=db();expense_schema($pdo);cost_control_schema($pdo);
try{
    $document=null;
    if(($p['action']??'')==='reviewHolded'){
        $type=['received'=>'purchase','receipt'=>'purchase','refund'=>'purchaserefund'][$p['kind']??'']??'';$id=(string)($p['documentId']??'');
        if(!$type||!preg_match('/^[a-f0-9]{24}$/D',$id))throw new InvalidArgumentException('Documento no válido.');
        $ch=curl_init('https://api.holded.com/api/invoicing/v1/documents/'.$type.'/'.$id);
        curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>20,CURLOPT_HTTPHEADER=>['Accept: application/json','key: '.config('holded_api_key')]]);
        $raw=curl_exec($ch);$status=(int)curl_getinfo($ch,CURLINFO_RESPONSE_CODE);curl_close($ch);
        if($status!==200)throw new InvalidArgumentException('No se pudo contrastar el documento con Holded. No se ha marcado como revisado.');
        $document=report_legacy_document(json_decode((string)$raw,true,512,JSON_THROW_ON_ERROR),(string)$p['kind']);
        if($document['signature']!==($p['signature']??'')||$document['void']||$document['refs']!==[$p['caseRef']??''])throw new InvalidArgumentException('El documento o su vinculación ha cambiado. Actualiza Holded antes de revisarlo.');
    }
    $pdo->beginTransaction();
    $raw=$pdo->query('SELECT data FROM app_operational_state WHERE id=1 FOR UPDATE')->fetchColumn();
    $state=expense_project(json_decode((string)$raw,true,512,JSON_THROW_ON_ERROR),expense_load_imports($pdo));
    $action=$p['action']??'';$result=['ok'=>true];
    if($action==='reviewHolded'){
        $key='holded-review:'.$document['id'];$value=['signature'=>$document['signature'],'reviewed'=>($p['reviewed']??false)===true,'by'=>$user['fullName']??'Finanzas','at'=>date(DATE_ATOM)];
    }elseif($action==='vehicles'){
        $vehicles=[];
        foreach(['dacia','truck'] as $id){
            foreach(['consumption'=>60,'price'=>10] as $field=>$max){
                $v=$p['vehicles'][$id][$field]??'';
                if($v===''){$vehicles[$id][$field]=null;continue;}
                $v=str_replace(',','.',(string)$v);
                if(!is_numeric($v)||(float)$v<=0||(float)$v>$max)throw new InvalidArgumentException('Revisa el consumo y el precio por litro.');
                $vehicles[$id][$field]=(float)$v;
            }
        }
        $key='vehicles';$value=$vehicles;
    }elseif(in_array($action,['review','attach'],true)){
        $found=null;
        foreach($state['cases'] as $c)if($c['id']===($p['caseRef']??''))foreach($c['gastos']??[] as $i=>$g){
            $id=(string)($g['id']??'legacy-'.$i);
            if($id===($p['expenseId']??'')){$found=$g;break;}
        }
        if(!$found||cost_signature($found)!==($p['signature']??''))throw new InvalidArgumentException('El gasto ha cambiado. Actualiza el desglose antes de revisarlo.');
        if($action==='attach'){
            $s=$pdo->prepare('SELECT * FROM app_attachments WHERE id=?');$s->execute([$p['attachmentId']??'']);$f=$s->fetch();
            if(!$f)throw new InvalidArgumentException('No se encuentra el archivo adjunto.');
            $attachment=['id'=>$f['id'],'name'=>$f['original_name'],'url'=>'/api/uploads.php?id='.$f['id']];
            if(!empty($found['invoiceImportId'])){
                $s=$pdo->prepare('SELECT data FROM app_expense_imports WHERE id=? FOR UPDATE');$s->execute([$found['invoiceImportId']]);$record=json_decode((string)$s->fetchColumn(),true,512,JSON_THROW_ON_ERROR);
                $record['attachment']=$attachment;$record['receiptVerified']=false;
                $s=$pdo->prepare('UPDATE app_expense_imports SET data=? WHERE id=?');$s->execute([json_encode($record,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR),$record['id']]);
            }
            foreach($state['cases'] as &$c)foreach($c['gastos']??[] as $i=>$g){
                if(($c['id']===($p['caseRef']??'')&&(string)($g['id']??'legacy-'.$i)===$p['expenseId'])||(!empty($found['invoiceImportId'])&&($g['invoiceImportId']??'')===$found['invoiceImportId'])){
                    $c['gastos'][$i]['attachment']=$attachment;$c['gastos'][$i]['receiptVerified']=false;
                }
            }unset($c);
            $s=$pdo->prepare('UPDATE app_operational_state SET data=?,updated_by=? WHERE id=1');$s->execute([json_encode($state,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR),$user['id']]);
            $found['attachment']=$attachment;$p['reviewed']=false;
        }
        if(($p['reviewed']??false)&&empty($found['attachment']['url'])&&empty($found['holdedId']))throw new InvalidArgumentException('Adjunta primero el justificante en Gastos operativos.');
        $key='review:'.hash('sha256',$p['caseRef'].'|'.$p['expenseId']);
        $value=['signature'=>cost_signature($found),'reviewed'=>($p['reviewed']??false)===true,'by'=>$user['fullName']??$user['name']??'Finanzas','at'=>date(DATE_ATOM)];
    }elseif(in_array($action,['preview','daily'],true)){
        $services=cost_daily_selection($state,$p);
        $cents=expense_cents($p['amount']??'');if(!$cents)throw new InvalidArgumentException('Indica el coste imputable, distinto de cero.');
        $allocations=cost_split($cents,array_column($services,'caseRef'));
        if(count(array_filter($allocations,static fn($a)=>$a['amount']==0)))throw new InvalidArgumentException('El importe es demasiado pequeño para ese reparto.');
        $signature=hash('sha256',json_encode([$services,$allocations],JSON_THROW_ON_ERROR));
        if($action==='preview'){$pdo->commit();respond(['services'=>$services,'allocations'=>$allocations,'signature'=>$signature]);}
        if(($p['signature']??'')!==$signature)throw new InvalidArgumentException('Los servicios o el importe han cambiado. Calcula el reparto otra vez.');
        $invoice=['supplier'=>trim((string)($p['supplier']??'')),'number'=>trim((string)($p['number']??'')),'date'=>(string)($p['invoiceDate']??$p['day']),
            'concept'=>trim((string)($p['concept']??'')),'currency'=>'EUR','cost'=>$cents/100,'category'=>$p['category']??'Otros','notes'=>'Fecha operativa '.$p['day'].' · '.$p['person']];
        $valid=expense_validate(['invoice'=>$invoice,'allocations'=>$allocations],$state['cases']);
        $invoice=$valid['invoice'];$attachment=null;$holdedId=trim((string)($p['holdedId']??''));$hash='';
        if($holdedId!==''&&!preg_match('/^[a-zA-Z0-9_-]{1,80}$/D',$holdedId))throw new InvalidArgumentException('Documento de Holded no válido.');
        if(!empty($p['attachmentId'])){
            $s=$pdo->prepare('SELECT * FROM app_attachments WHERE id=?');$s->execute([$p['attachmentId']]);$file=$s->fetch();
            $path=dirname((string)$_SERVER['DOCUMENT_ROOT']).'/swiftport-storage/'.basename($file['stored_name']??'');
            if(!$file||!is_file($path))throw new InvalidArgumentException('No se encuentra el justificante. Vuelve a subirlo.');
            $attachment=['id'=>$file['id'],'name'=>$file['original_name'],'url'=>'/api/uploads.php?id='.$file['id']];$hash=hash_file('sha256',$path);
        }
        $invoiceKey=expense_key($invoice['supplier'],$invoice['number']);
        foreach($state['cases'] as $c)foreach($c['gastos']??[] as $g){
            if(($holdedId!==''&&($g['holdedId']??'')===$holdedId)||(!empty($g['invoiceNumber'])&&expense_key($g['proveedor']??'',$g['invoiceNumber'])===$invoiceKey))throw new InvalidArgumentException('Este gasto ya está asignado. Revisa sus partidas antes de repartirlo otra vez.');
        }
        $id=bin2hex(random_bytes(16));
        $allocation=['day'=>$p['day'],'person'=>$p['person'],'vehicleId'=>$p['vehicleId']??'','total'=>$cents/100,'caseRefs'=>array_column($allocations,'caseRef'),'serviceIds'=>array_column($services,'id'),'fuelTripIds'=>$invoice['category']==='Combustible'?array_values(array_unique(array_column($services,'tripId'))):[]];
        $record=['id'=>$id,'invoice'=>$invoice,'allocations'=>$allocations,'attachment'=>$attachment,'receiptVerified'=>false,'holdedId'=>$holdedId,'allocation'=>$allocation,'origin'=>'daily-expense'];
        $s=$pdo->prepare('INSERT INTO app_expense_imports (id,document_hash,invoice_key,data,created_by) VALUES (?,?,?,?,?)');
        $s->execute([$id,$hash?:hash('sha256','daily:'.($holdedId?:$invoiceKey)),$invoiceKey,json_encode($record,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR),$user['id']]);
        $state=expense_project($state,expense_load_imports($pdo));
        $encoded=json_encode($state,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
        if(strlen($encoded)>6*1024*1024)throw new InvalidArgumentException('El registro operativo está lleno. No se ha guardado el gasto.');
        $s=$pdo->prepare('UPDATE app_operational_state SET data=?,updated_by=? WHERE id=1');$s->execute([$encoded,$user['id']]);
        $result['id']=$id;
    }else throw new InvalidArgumentException('Acción no válida.');
    if(isset($key)){
        $s=$pdo->prepare('INSERT INTO app_cost_control (id,data) VALUES (?,?) ON DUPLICATE KEY UPDATE data=VALUES(data)');
        $s->execute([$key,json_encode($value,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR)]);
    }
    audit((int)$user['id'],'cost.'.$action,['record'=>$result['id']??$key??'']);$pdo->commit();respond($result);
}catch(InvalidArgumentException $e){if($pdo->inTransaction())$pdo->rollBack();respond(['error'=>$e->getMessage()],422);}
catch(Throwable $e){if($pdo->inTransaction())$pdo->rollBack();respond(['error'=>$e instanceof PDOException&&(string)$e->getCode()==='23000'?'Este documento ya está registrado. No se ha duplicado.':'No se pudo guardar. Conserva los datos y reintenta.'],409);}
