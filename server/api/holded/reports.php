<?php
declare(strict_types=1);
require dirname(__DIR__).'/_bootstrap.php';
require_once dirname(__DIR__).'/_invoice_grouping.php';
require_once dirname(__DIR__).'/_expense_service.php';
require_once __DIR__.'/_reports.php';
require_method('GET');
require_roles(['finance','admin']);
session_write_close();
$kind=report_str($_GET['kind']??'');
$cursor=report_str($_GET['cursor']??'');
if(($kind!=='context'&&!isset(REPORT_TYPES[$kind]))||strlen($cursor)>2048)respond(['error'=>'Consulta no válida'],422);
try{
    if($kind==='context')respond(report_context(db()));
    $key=trim(config('holded_api_key'));
    if(!$key)respond(['error'=>'Holded sin configurar'],503);
    if(($_GET['legacy']??'')==='1')respond(report_legacy($kind,$key));
    try{respond(report_page($kind,$cursor,$key));}
    catch(RuntimeException $e){
        if($kind==='issued'&&$cursor===''&&in_array($e->getCode(),[401,403],true))respond(report_legacy('issued',$key));
        throw $e;
    }
}catch(Throwable $e){
    $reason=match($e->getCode()){401,403=>'Permiso de Holded insuficiente',429=>'Límite de Holded alcanzado',default=>'Lectura incompleta'};
    respond(['error'=>$reason],502);
}
