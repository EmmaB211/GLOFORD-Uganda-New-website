<?php
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$config = require __DIR__ . '/admin-config.php';
$passwordHash = $config['password_hash'] ?? '';
$https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
session_set_cookie_params([
    'httponly' => true,
    'secure' => $https,
    'samesite' => 'Strict',
    'path' => '/',
]);
session_start();

function respond(int $status, array $data): void
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function readInput(): array
{
    $input = json_decode(file_get_contents('php://input'), true);
    return is_array($input) ? $input : [];
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'POST') {
    $input = readInput();
    $action = $input['action'] ?? '';

    if ($action === 'login') {
        if ($passwordHash === '') {
            respond(503, ['ok' => false, 'message' => 'Inbox password has not been configured on the server.']);
        }
        $password = (string) ($input['password'] ?? '');
        if (!password_verify($password, $passwordHash)) {
            respond(401, ['ok' => false, 'message' => 'Incorrect password.']);
        }
        session_regenerate_id(true);
        $_SESSION['gloford_inbox_authenticated'] = true;
        respond(200, ['ok' => true]);
    }

    if ($action === 'logout') {
        $_SESSION = [];
        session_destroy();
        respond(200, ['ok' => true]);
    }

    respond(400, ['ok' => false, 'message' => 'Unknown action.']);
}

if (empty($_SESSION['gloford_inbox_authenticated'])) {
    respond(401, ['ok' => false, 'message' => 'Please sign in to view messages.']);
}

if ($method === 'GET') {
    $file = __DIR__ . '/private/messages.json';
    if (!is_file($file)) {
        respond(200, ['ok' => true, 'messages' => []]);
    }

    $handle = fopen($file, 'rb');
    if (!$handle) {
        respond(500, ['ok' => false, 'message' => 'Could not access the message store.']);
    }
    if (!flock($handle, LOCK_SH)) {
        fclose($handle);
        respond(500, ['ok' => false, 'message' => 'Could not access the message store.']);
    }
    $contents = stream_get_contents($handle);
    flock($handle, LOCK_UN);
    fclose($handle);
    $messages = json_decode($contents, true);
    if (!is_array($messages)) {
        respond(500, ['ok' => false, 'message' => 'The message store could not be read.']);
    }
    usort($messages, static fn($a, $b) => strcmp($b['received_at'] ?? '', $a['received_at'] ?? ''));
    respond(200, ['ok' => true, 'messages' => $messages]);
}

if ($method === 'DELETE') {
    $id = (string) ($_GET['id'] ?? '');
    if ($id === '') {
        respond(400, ['ok' => false, 'message' => 'A message ID is required.']);
    }

    $directory = __DIR__ . '/private';
    $file = $directory . '/messages.json';
    if (!is_file($file)) {
        respond(404, ['ok' => false, 'message' => 'Message not found.']);
    }

    $handle = fopen($file, 'c+');
    if (!$handle) {
        respond(500, ['ok' => false, 'message' => 'Could not access the message store.']);
    }
    if (!flock($handle, LOCK_EX)) {
        fclose($handle);
        respond(500, ['ok' => false, 'message' => 'Could not access the message store.']);
    }
    $contents = stream_get_contents($handle);
    $messages = json_decode($contents, true);
    if (!is_array($messages)) {
        flock($handle, LOCK_UN);
        fclose($handle);
        respond(500, ['ok' => false, 'message' => 'The message store could not be read.']);
    }
    $remaining = array_values(array_filter($messages, static fn($message) => ($message['id'] ?? '') !== $id));
    if (count($remaining) === count($messages)) {
        flock($handle, LOCK_UN);
        fclose($handle);
        respond(404, ['ok' => false, 'message' => 'Message not found.']);
    }
    rewind($handle);
    ftruncate($handle, 0);
    $json = json_encode($remaining, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    if ($json === false || fwrite($handle, $json) === false) {
        flock($handle, LOCK_UN);
        fclose($handle);
        respond(500, ['ok' => false, 'message' => 'Could not save the updated message store.']);
    }
    fflush($handle);
    flock($handle, LOCK_UN);
    fclose($handle);
    respond(200, ['ok' => true]);
}

header('Allow: GET, POST, DELETE');
respond(405, ['ok' => false, 'message' => 'Method not allowed.']);
