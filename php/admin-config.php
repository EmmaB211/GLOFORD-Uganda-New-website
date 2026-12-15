<?php
$passwordHash = getenv('GLOFORD_ADMIN_PASSWORD_HASH') ?: '';
$localConfig = __DIR__ . '/admin-config.local.php';

if (is_file($localConfig)) {
    $local = require $localConfig;
    if (is_array($local) && isset($local['password_hash'])) {
        $passwordHash = (string) $local['password_hash'];
    }
}

return ['password_hash' => $passwordHash];
