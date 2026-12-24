<?php
header('Content-Type: text/plain; charset=utf-8');
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-store');

function default_gateway() {
    $route = @file_get_contents('/proc/net/route');
    if ($route === false) {
        return null;
    }
    foreach (explode("\n", $route) as $i => $line) {
        if ($i === 0 || trim($line) === '') {
            continue;
        }
        $parts = preg_split('/\s+/', trim($line));
        if (count($parts) < 3 || $parts[1] !== '00000000') {
            continue;
        }
        $hex = $parts[2];
        if (strlen($hex) !== 8) {
            continue;
        }
        $bytes = array_reverse(str_split($hex, 2));
        return implode('.', array_map('hexdec', $bytes));
    }
    return null;
}

function probe($host, $port, $timeout = 3) {
    $errno = 0;
    $errstr = '';
    $start = microtime(true);
    $fp = @fsockopen($host, $port, $errno, $errstr, $timeout);
    $ms = (int) round((microtime(true) - $start) * 1000);
    if (!$fp) {
        return "fail errno={$errno} err={$errstr} ms={$ms}";
    }
    stream_set_timeout($fp, 2);
    $banner = fgets($fp, 128);
    fclose($fp);
    $banner = $banner === false ? '' : trim($banner);
    return "ok ms={$ms} banner={$banner}";
}

$gateway = default_gateway();
echo 'time=' . gmdate('c') . "\n";
echo 'gateway=' . ($gateway ?: 'unknown') . "\n";
echo 'local22=' . probe('127.0.0.1', 22) . "\n";
if ($gateway) {
    echo 'host22=' . probe($gateway, 22) . "\n";
    echo 'host80=' . probe($gateway, 80) . "\n";
} else {
    echo "host22=no-gateway\n";
    echo "host80=no-gateway\n";
}
echo 'public22=' . probe('37.252.1.182', 22) . "\n";
echo 'github22=' . probe('github.com', 22) . "\n";
