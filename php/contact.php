<?php
header('Content-Type: application/json; charset=utf-8');
$to = 'info@gloford.org';
$clean = static fn($value) => trim(strip_tags((string) $value));
$reply = static function (int $status, array $data): void {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
};

if (!empty($_POST['website'])) {
    $reply(200, ['ok' => true, 'message' => 'Thank you.']);
}

$type = $clean($_POST['type'] ?? 'contact');
$email = filter_var($_POST['email'] ?? '', FILTER_VALIDATE_EMAIL);
if (!$email && !in_array($type, ['suggestion'], true)) {
    $reply(400, ['ok' => false, 'message' => 'Please enter a valid email address.']);
}
$name = $clean($_POST['name'] ?? '');
$anonymous = !empty($_POST['anonymous']);
$reference = 'GLF-' . strtoupper(bin2hex(random_bytes(3)));
$fields = [];
foreach (['kind', 'about', 'phone', 'organisation', 'interest', 'subject', 'message'] as $key) {
    if (isset($_POST[$key])) {
        $value = $clean($_POST[$key]);
        $fields[$key] = function_exists('mb_substr') ? mb_substr($value, 0, 10000) : substr($value, 0, 10000);
    }
}
if ($anonymous) {
    unset($fields['phone']);
}

$body = "Form: $type\nReference: $reference\n";
$body .= $anonymous ? "Sender: anonymous\n" : "Name: $name\nEmail: " . ($email ?: '') . "\n";
foreach ($fields as $key => $value) {
    if ($value !== '') {
        $body .= ucfirst($key) . ": $value\n";
    }
}
$replyTo = $anonymous ? false : $email;
$headers = "From: GLOFORD Website <$to>\r\n"
    . ($replyTo ? "Reply-To: $replyTo\r\n" : '')
    . "Content-Type: text/plain; charset=UTF-8";

$stored = true;
if (in_array($type, ['contact', 'suggestion'], true)) {
    $directory = __DIR__ . '/private';
    if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) {
        $stored = false;
    } else {
        $file = $directory . '/messages.json';
        $handle = fopen($file, 'c+');
        if (!$handle) {
            $stored = false;
        } elseif (!flock($handle, LOCK_EX)) {
            fclose($handle);
            $stored = false;
        } else {
            $contents = stream_get_contents($handle);
            $messages = $contents === '' ? [] : json_decode($contents, true);
            if (!is_array($messages)) {
                $stored = false;
            } else {
                array_unshift($messages, [
                    'id' => bin2hex(random_bytes(16)),
                    'reference' => $reference,
                    'type' => $type,
                    'received_at' => gmdate(DATE_ATOM),
                    'anonymous' => $anonymous,
                    'name' => $anonymous ? '' : $name,
                    'email' => $anonymous ? '' : ($email ?: ''),
                    'fields' => $fields,
                ]);
                $messages = array_slice($messages, 0, 2000);
                rewind($handle);
                ftruncate($handle, 0);
                $json = json_encode($messages, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
                $written = $json === false ? false : fwrite($handle, $json);
                fflush($handle);
                $stored = $written !== false;
            }
            flock($handle, LOCK_UN);
            fclose($handle);
        }
    }
}

$mailed = mail($to, '[GLOFORD website] ' . ucfirst($type), $body, $headers);
if (!$stored && !$mailed) {
    $reply(500, ['ok' => false, 'message' => 'We could not save or send your message. Please email ' . $to . '.']);
}
if (!$stored) {
    $reply(500, ['ok' => false, 'message' => 'Your message was emailed, but could not be saved to the admin inbox. Please contact the site administrator. Reference: ' . $reference]);
}
$message = 'Thank you. Your reference is ' . $reference . '.';
if (!$mailed) {
    $message .= ' Your message is safely saved, but the email notification could not be sent.';
}
$reply(200, ['ok' => true, 'message' => $message]);
