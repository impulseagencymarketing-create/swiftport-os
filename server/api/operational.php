<?php
declare(strict_types=1);
require __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/mail/_service.php';
require_once __DIR__ . '/_expense_service.php';
require_once __DIR__ . '/_warehouse_archive.php';
require_once __DIR__ . '/_transport_carriers.php';
require_once __DIR__ . '/_shared_trips.php';
require_once __DIR__ . '/_transport_waiting.php';
require_once __DIR__ . '/_cost_control.php';

ensure_schema();
$user = require_auth();
expense_schema(db());
$costControls=cost_control_load(db());

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
    $scheduleCoherence = ['disabled' => true];
    $statement = db()->query('SELECT data, updated_at FROM app_operational_state WHERE id = 1');
    $row = $statement->fetch();
    $data = $row ? json_decode($row['data'], true, 512, JSON_THROW_ON_ERROR) : null;
    if (is_array($data) && is_array($data['cases'] ?? null)) {
        $data = cost_review_state(warehouse_archive_project(expense_project($data, expense_load_imports(db()))),$costControls);
        $positions = [];
        foreach (db()->query('SELECT case_ref, data FROM app_ais_positions')->fetchAll() as $position) {
            $positions[(string) $position['case_ref']] = json_decode((string) $position['data'], true);
        }
        foreach ($data['cases'] as &$case) {
            $caseRef = (string) ($case['id'] ?? '');
            if (isset($positions[$caseRef])) $case['aisTracking'] = $positions[$caseRef];
        }
        unset($case);
    }
    respond([
        'data' => $data,
        'updatedAt' => $row['updated_at'] ?? null,
        'scheduleCoherence' => $scheduleCoherence,
    ]);
}

require_method('PUT');
verify_csrf();
$payload = input();
$data = $payload['data'] ?? null;
if (!is_array($data)
    || !is_array($data['cases'] ?? null)
    || !is_array($data['transports'] ?? null)
    || !is_array($data['warehouseEntries'] ?? null)
) {
    respond(['error' => 'Los datos operativos no son válidos.'], 422);
}

$pdo = db();
try {
    $pdo->beginTransaction();
    $storedRow = $pdo->query('SELECT data FROM app_operational_state WHERE id = 1 FOR UPDATE')->fetch();
    $storedData = $storedRow ? json_decode($storedRow['data'], true, 512, JSON_THROW_ON_ERROR) : [];
    $data = preserve_transport_carriers($data, is_array($storedData) ? $storedData : []);
    $data = cost_vehicle_validate($data, is_array($storedData) ? $storedData : []);
    $data = transport_waiting_validate($data, is_array($storedData) ? $storedData : []);
    $data = shared_trips_validate($data, is_array($storedData) ? $storedData : [], array_intersect($user['roles'] ?? [$user['role'] ?? ''], ['admin','operations']) !== []);
    $data = cost_review_state(warehouse_archive_project(expense_project($data, expense_load_imports($pdo))),$costControls);
    $encoded = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    if (strlen($encoded) > 6 * 1024 * 1024) {
        $pdo->rollBack();
        respond(['error' => 'Los datos operativos superan el límite de 6 MB. Contacta con soporte para archivarlos.'], 413);
    }
    $statement = $pdo->prepare(
        'INSERT INTO app_operational_state (id, data, updated_by)
         VALUES (1, ?, ?)
         ON DUPLICATE KEY UPDATE data = VALUES(data), updated_by = VALUES(updated_by)'
    );
    $statement->execute([$encoded, $user['id']]);
    $audit = $payload['audit'] ?? null;
    if (is_array($audit) && isset($audit['action']) && is_string($audit['action']) && $audit['action'] !== '') {
        $details = $audit['details'] ?? [];
        audit((int) $user['id'], substr($audit['action'], 0, 80), is_array($details) ? $details : []);
    } else {
        audit((int) $user['id'], 'operational.update');
    }
    $pdo->commit();
} catch (InvalidArgumentException $error) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    respond(['error' => $error->getMessage()], 422);
} catch (Throwable $error) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    respond(['error' => 'No se pudieron guardar los datos operativos. Reintenta.'], 500);
}
respond(['ok' => true]);
