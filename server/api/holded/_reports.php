<?php
declare(strict_types=1);
require_once dirname(__DIR__).'/_cost_control.php';
const REPORT_TYPES=[
    'issued'=>['invoices','approved'],'draft'=>['invoices','draft'],
    'received'=>['purchases','approved'],'purchaseDraft'=>['purchases','draft'],
    'proforma'=>['proformas',''],'receipt'=>['purchase-receipts',''],
    'credit'=>['credit-notes',''],'refund'=>['purchase-refunds','']
];
function report_str($value): string {
    return is_scalar($value)?trim((string)$value):'';
}
function report_refs(array $doc): array {
    $pieces=[$doc['description']??'',$doc['notes']??'',$doc['reference']??''];
    foreach((array)($doc['tags']??[]) as $tag)$pieces[]=$tag;
    foreach((array)($doc['lines']??[]) as $line){
        $pieces[]=$line['name']??'';
        $pieces[]=$line['description']??'';
    }
    preg_match_all('/(?<![A-Z0-9-])SW-[A-Z0-9]+(?:-[A-Z0-9]+)*(?![A-Z0-9-])/i',implode(' ',array_map('report_str',$pieces)),$match);
    return array_values(array_unique(array_map('strtoupper',$match[0])));
}
function report_document(array $doc,string $type): array {
    $source=$doc['source']??$doc['from']??$doc['origin']??$doc['converted_from']??[];
    $origin=report_str($doc['source_id']??$doc['proforma_id']??$doc['from_id']??$doc['sourceId']??(is_array($source)?($source['id']??''):$source));
    $amount=null;
    if(is_numeric($doc['total']??null)&&is_numeric($doc['tax']??null))$amount=round((float)$doc['total']-(float)$doc['tax'],2);
    elseif(is_numeric($doc['subtotal']??null)&&is_numeric($doc['discount']??0)&&(float)($doc['discount']??0)===0.0)$amount=round((float)$doc['subtotal'],2);
    if($amount!==null&&in_array($type,['credit','refund'],true))$amount=-abs($amount);
    $status=strtolower(report_str($doc['status']??''));
    if($status==='draft'||($doc['approval_status']??'')==='draft'){
        $type=['received'=>'purchaseDraft','issued'=>'draft'][$type]??$type;
    }
    if(in_array($type,['credit','refund','receipt'],true)&&($status==='draft'||($doc['approval_status']??'')==='draft'))$amount=null;
    $result=['id'=>report_str($doc['id']??''),'kind'=>$type,'source'=>$origin,'refs'=>report_refs($doc),
        'number'=>report_str($doc['document_number']??$doc['number']??''),'party'=>report_str($doc['contact_name']??$doc['supplier_name']??''),
        'day'=>substr(report_str($doc['date']??''),0,10),'amount'=>$amount,'currency'=>strtoupper(report_str($doc['currency']??'')),
        'status'=>$status,'void'=>in_array($status,['void','cancelled','canceled','deleted','rejected'],true)||!empty($doc['cancelled'])];
    $result['signature']=hash('sha256',json_encode(array_intersect_key($result,array_flip(['id','kind','refs','number','party','day','amount','currency','void'])),JSON_THROW_ON_ERROR));
    return $result;
}
function report_page(string $kind,string $cursor,string $key): array {
    [$path,$approval]=REPORT_TYPES[$kind];
    $params=['limit'=>100];
    if($cursor!=='')$params['cursor']=$cursor;
    if($approval!=='')$params['approval_status']=$approval;
    $ch=curl_init('https://api.holded.com/api/v2/'.$path.'?'.http_build_query($params));
    curl_setopt_array($ch,[CURLOPT_HTTPGET=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>18,
        CURLOPT_HTTPHEADER=>['Accept: application/json','Authorization: Bearer '.$key]]);
    $raw=curl_exec($ch);
    $status=(int)curl_getinfo($ch,CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    if(!$raw||$status!==200)throw new RuntimeException('Holded',$status);
    $data=json_decode($raw,true,512,JSON_THROW_ON_ERROR);
    if(!is_array($data['items']??null)||!is_bool($data['has_more']??null))throw new RuntimeException('format');
    $items=[];
    foreach($data['items'] as $doc){
        $row=report_document($doc,$kind);
        if($row['id']==='')throw new RuntimeException('format');
        $items[]=$row;
    }
    $next=$data['has_more']?report_str($data['cursor']??''):'';
    if($data['has_more']&&($next===''||$next===$cursor))throw new RuntimeException('pagination');
    return ['items'=>$items,'next'=>$next];
}
function report_context(PDO $pdo): array {
    $raw=$pdo->query('SELECT data FROM app_operational_state WHERE id=1')->fetchColumn();
    $state=json_decode((string)$raw,true,512,JSON_THROW_ON_ERROR);
    if(!is_array($state['cases']??null))throw new RuntimeException('cases');
    foreach($state['cases'] as &$case)if(empty($case['gastos'])&&!empty($case['expenses']))$case['gastos']=$case['expenses'];
    unset($case);
    $state=expense_project($state,expense_load_imports($pdo));
    $controls=cost_control_load($pdo);$vehicles=$controls['vehicles']??[];
    $services=cost_services($state);
    $cases=[];$invoices=[];$exports=[];
    foreach($state['cases'] as $a){
        $flow=$a['operationalFlow']??[];
        $status=strtolower(report_str($a['estado']??$a['status']??''));
        $cancel=in_array($status,['cancelado','cancelada','cancelled','canceled'],true)||!empty($a['caseCancellation']['cancelledAt'])||!empty($a['caseCancellation']['sentToBilling']);
        $done=!$cancel&&(in_array($status,['completado','cerrado','closed','completed'],true)||in_array($flow['delivery']??false,[true,1,'1'],true)||in_array($flow['pod']??false,[true,1,'1'],true));
        $costs=[];
        foreach($a['gastos']??$a['expenses']??[] as $i=>$g){
            $id=(string)($g['id']??'legacy-'.$i);
            $review=$controls['review:'.hash('sha256',$a['id'].'|'.$id)]??null;
            $row=array_intersect_key($g,array_flip(['id','importe','amount','proveedor','invoiceNumber','fecha','holdedId','concepto','currency','receiptVerified','source','origin','attachment','allocation','nota','category']));
            $row['id']=$id;$row['signature']=cost_signature($g);
            $row['receiptVerified']=$review?($review['signature']===$row['signature']&&$review['reviewed']===true):($g['receiptVerified']??false)===true;
            $row['review']=$review&&$review['signature']===$row['signature']?$review:null;
            if(empty($g['attachment']['url'])&&empty($g['holdedId']))$row['receiptVerified']=false;
            $costs[]=$row;
        }
        $cases[]=['id'=>$a['id'],'buque'=>$a['buque']??'','cliente'=>$a['cliente']??'','done'=>$done,'estado'=>$a['estado']??'','costs'=>$costs];
    }
    foreach($pdo->query("SELECT invoice_id,result FROM app_billing_exports WHERE state='sent'") as $exp)$exports[$exp['invoice_id']]=json_decode($exp['result'],true)?:[];
    foreach($pdo->query('SELECT * FROM app_invoices') as $row){
        $a=billing_row($row);
        if(!empty($a['groupedInto'])||in_array($a['estado'],['Archivado','Anulado','Cancelado','Agrupado'],true))continue;
        $export=$exports[$a['id']]??[];
        $refs=count($a['sourceInvoiceIds']??[])>1?($a['expedientes']??[]):[$a['expediente']];
        $amount=$a['importe'];
        if(!$amount)foreach($a['lines']??[] as $line)$amount+=(float)($line['price']??0)*(float)($line['units']??0);
        $invoices[]=['id'=>$a['id'],'refs'=>array_values(array_filter($refs)),'amount'=>round($amount,2),
            'issued'=>in_array($a['estado'],['Facturado','Cobrado'],true)||($a['holdedBilledVerified']??false)===true,
            'proforma'=>$a['holdedId']??$export['holdedId']??'','finalId'=>$a['holdedInvoiceId']??'','number'=>$a['holdedInvoiceNumber']??'',
            'day'=>$a['fechaFactura']??$a['holdedIssueDate']??'','currency'=>$a['currency']??$a['moneda']??'EUR','cost'=>$a['coste']??null];
    }
    $fuel=cost_fuel($services,$cases,$vehicles);
    foreach($cases as &$c)$c['estimates']=$fuel[$c['id']]??[];
    unset($c);
    $documentReviews=array_filter($controls,static fn($k)=>str_starts_with($k,'holded-review:'),ARRAY_FILTER_USE_KEY);
    return compact('cases','invoices','services','vehicles','documentReviews');
}
// Same legacy read API used by holded/status.php. Never issue document mutations.
function report_legacy_document(array $doc,string $kind): array {
    $date=$doc['date']??'';
    if(is_numeric($date))$date=(new DateTimeImmutable('@'.(int)$date))->setTimezone(new DateTimeZone('Europe/Madrid'))->format('Y-m-d');
    $number=report_str($doc['docNumber']??$doc['invoiceNum']??$doc['number']??'');
    $draft=in_array($doc['isDraft']??$doc['draft']??false,[true,1,'1','true'],true)||strtolower(report_str($doc['status']??''))==='draft';
    if($number===''&&!isset($doc['isDraft'])&&!isset($doc['draft']))$draft=true;
    if($kind==='issued'&&$draft)$kind='draft';
    if($kind==='received'&&$draft)$kind='purchaseDraft';
    $doc['document_number']=$number;
    $doc['date']=$date;
    $doc['contact_name']=$doc['contactName']??$doc['contact_name']??'';
    $doc['description']=$doc['desc']??$doc['description']??'';
    $doc['source_id']=$doc['fromId']??$doc['sourceId']??$doc['proformId']??$doc['proformaId']??null;
    $doc['lines']=array_map(static fn($l)=>['name'=>$l['name']??'','description'=>$l['desc']??$l['description']??''],$doc['products']??$doc['lines']??[]);
    if(!isset($doc['tax'])&&isset($doc['taxes'])&&is_numeric($doc['taxes']))$doc['tax']=$doc['taxes'];
    if($kind==='proforma'&&in_array($doc['billed']??false,[1,true,'1'],true))$doc['status']='billed';
    $doc['cancelled']=!empty($doc['cancelled'])||!empty($doc['isCancelled'])||!empty($doc['isDeleted']);
    return report_document($doc,$kind);
}
function report_legacy(string $kind,string $key,bool $billedOnly=false): array {
    $paths=['issued'=>'invoice','received'=>'purchase','proforma'=>'proform','credit'=>'creditnote','refund'=>'purchaserefund'];
    if(!isset($paths[$kind]))throw new RuntimeException('unsupported');
    $ch=curl_init('https://api.holded.com/api/invoicing/v1/documents/'.$paths[$kind].'?sort=created-desc'.($billedOnly?'&billed=1':''));
    curl_setopt_array($ch,[CURLOPT_HTTPGET=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>28,
        CURLOPT_HTTPHEADER=>['Accept: application/json','key: '.$key]]);
    $raw=curl_exec($ch);
    $status=(int)curl_getinfo($ch,CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    if(!$raw||$status!==200)throw new RuntimeException('Holded',$status);
    $data=json_decode($raw,true,512,JSON_THROW_ON_ERROR);
    if(!is_array($data)||!array_is_list($data))throw new RuntimeException('format');
    $items=[];$billed=[];
    if($kind==='proforma'&&!$billedOnly){
        foreach(report_legacy($kind,$key,true)['items'] as $row)$billed[$row['id']]=true;
    }
    foreach($data as $doc){
        if(isset($billed[$doc['id']??'']))$doc['billed']=true;
        $r=report_legacy_document($doc,$kind);
        if($r['id']==='')throw new RuntimeException('format');
        $items[]=$r;
    }
    return ['items'=>$items,'next'=>'','legacy'=>true];
}
