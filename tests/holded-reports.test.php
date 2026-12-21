<?php
require __DIR__.'/../server/api/holded/_reports.php';
function verify($ok){if(!$ok)throw new RuntimeException('Proyección incorrecta');}
$doc=['id'=>'test','date'=>'2026-10-10','status'=>'pending','currency'=>'eur','total'=>'121.00','tax'=>'21','lines'=>[['description'=>'Entrega SW-2026-001.']], 'notes'=>'privado','contact_name'=>'Norte','approval_status'=>'draft'];
$r=report_document($doc,'issued');
verify($r['kind']==='draft' && $r['amount']===100.0 && $r['refs']===['SW-2026-001']);
verify(!isset($r['notes'])&&!isset($r['lines']));
$doc['approval_status']='approved';
verify(report_document($doc,'refund')['amount']===-100.0);
$doc['status']='cancelled';
verify(report_document($doc,'issued')['void']);
verify(REPORT_TYPES['draft'][1]==='draft'&&REPORT_TYPES['received'][1]==='approved');
echo "Holded OK\n";
$legacy=report_legacy_document(['id'=>'D','docNumber'=>'','isDraft'=>true,'contactName'=>'Norte','products'=>[['desc'=>'SW-2026-002']],'date'=>1767312000,'subtotal'=>90,'currency'=>'eur'],'issued');
verify($legacy['kind']==='draft'&&$legacy['party']==='Norte'&&$legacy['refs']===['SW-2026-002']&&$legacy['amount']===90.0);
