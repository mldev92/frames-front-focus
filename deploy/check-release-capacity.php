<?php
// Учитываем квоту аккаунта Beget и свободное место файловой системы.
declare(strict_types=1);
if ($argc < 4 || $argc > 6) exit(2);
[, $root, $requiredBytes, $requiredFiles] = $argv;
$accountBytes = $argv[4] ?? '';
// Шестой аргумент `estimate` разрешает оценить занятое место самим сервером, когда нет ни ответа API, ни свежего замера.
$mode = $argv[5] ?? '';
if ($mode !== '' && $mode !== 'estimate') exit(2);
foreach ([$requiredBytes, $requiredFiles, ...($accountBytes === '' ? [] : [$accountBytes])] as $value) {
    if ((string)(int)$value !== $value || !ctype_digit($value)) exit(2);
}

// Квота тарифа в десятичных байтах: 35 ГБ тарифа считаются как 35 * 10^9, это примерно на 2,6 ГБ строже реальных 35 ГиБ.
const PLAN_QUOTA_BYTES = 35_000_000_000;

$path = dirname($root) . '/.o100-deploy/account-capacity.json';
$reading = null;
if ($accountBytes === '') {
    $panel = is_file($path) ? json_decode(file_get_contents($path), true) : null;
    if (is_array($panel) && is_int($panel['measuredAt'] ?? null) && abs(time() - $panel['measuredAt']) <= 300) {
        $reading = $panel;
    } elseif ($mode !== 'estimate') {
        fwrite(STDERR, "Fresh Beget account quota reading required. Need $requiredBytes bytes and $requiredFiles files.\n");
        exit(3);
    }
}

if ($reading === null) {
    // Beget ограничивает аккаунт виртуального хостинга пятью миллионами файлов.
    // Считаем также каталоги и ссылки, чтобы не завысить доступное число файлов.
    $accountRoot = realpath(getenv('HOME') ?: '/nonexistent');
    $siteRoot = realpath($root);
    if ($accountRoot === false || $accountRoot === '/' || $siteRoot === false
        || !str_starts_with($siteRoot, $accountRoot . '/')) {
        fwrite(STDERR, "Cannot identify the Beget account directory.\n");
        exit(3);
    }
    if ($accountBytes === '') {
        // Панель Beget показывает занятое место так же, как du по блокам домашнего каталога (проверено 13.12.2026: 27,4 ГиБ).
        // du выходит с кодом 1 из-за закрытых служебных каталогов Beget: это допустимо, таймаут (124, 137) нет.
        $disk = 'LC_ALL=C nice -n 19 timeout -k 5s 150s du -sk ' . escapeshellarg($accountRoot) . ' 2>/dev/null';
        exec('bash -c ' . escapeshellarg($disk), $sizes, $status);
        $kib = preg_match('/^(\d+)\t/', end($sizes) ?: '', $match) ? $match[1] : '';
        if (!in_array($status, [0, 1], true) || $kib === '' || (int)$kib < 1) {
            fwrite(STDERR, "Cannot estimate disk usage of the Beget account.\n");
            exit(3);
        }
        $accountBytes = (string)max(0, PLAN_QUOTA_BYTES - (int)$kib * 1024);
        fwrite(STDERR, "No Beget API or panel reading: using the server-side disk estimate.\n");
    }
    $scan = 'LC_ALL=C timeout -k 5s 45s find ' . escapeshellarg($accountRoot) . ' -printf . | wc -c';
    exec('bash -o pipefail -c ' . escapeshellarg($scan), $counts, $status);
    $used = trim(end($counts) ?: '');
    if ($status !== 0 || !ctype_digit($used) || (int)$used < 1) {
        fwrite(STDERR, "Cannot count files in the Beget account.\n");
        exit(3);
    }
    $reading = ['bytes' => (int)$accountBytes, 'files' => max(0, 5000000 - (int)$used)];
}
$available = [];
foreach (['bytes', 'files'] as $unit) {
    if (!is_int($reading[$unit] ?? null) || $reading[$unit] < 0) exit(3);
    $available[$unit] = $reading[$unit];
}
foreach ([$root, sys_get_temp_dir(), getenv('HOME') ?: $root] as $dir) {
    $free = disk_free_space($dir);
    if ($free === false) exit(3);
    $available['bytes'] = min($available['bytes'], (int)$free);
    exec('LC_ALL=C df -Pi -- ' . escapeshellarg($dir), $rows, $status);
    $values = preg_split('/\s+/', trim(end($rows)));
    if ($status !== 0 || !ctype_digit($values[3] ?? '')) exit(3);
    $available['files'] = min($available['files'], (int)$values[3]);
    unset($rows);
}
$ok = true;
foreach (['bytes' => (int)$requiredBytes, 'files' => (int)$requiredFiles] as $unit => $needed) {
    $short = max(0, $needed - $available[$unit]);
    printf("%s required=%d available=%d shortfall=%d\n", $unit, $needed, $available[$unit], $short);
    $ok = $ok && $short === 0;
}
exit($ok ? 0 : 3);
