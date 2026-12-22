<?php
// Неизвестную структуру .htaccess не переписываем.
if (PHP_SAPI !== 'cli' || !in_array($argc, [5, 6], true)) exit(2);
[$script, $baseline, $templateDir, $expected, $output] = $argv;
if (!hash_equals($expected, hash_file('sha256', $baseline))) throw new RuntimeException('Routing baseline changed');
$text = file_get_contents($baseline);
if ($argc === 6) {
    $manifest = json_decode(file_get_contents($argv[5]), true, 512, JSON_THROW_ON_ERROR);
    $rules = $manifest['codeOnly']['routingRedirects'] ?? [];
    if (($manifest['codeOnly']['uxRouting'] ?? false) === true) {
        // Выпуск UX-аудита: те же правки, что в scripts/storefront-release-mode.mjs (applyUxRouting).
        if ($rules !== [] || ($manifest['codeOnly']['seoRouting'] ?? false) === true) {
            throw new RuntimeException('UX routing cannot be combined with other routing updates');
        }
        $filters = 'page|sort|priceMin|priceMax|priceFrom|priceTo|expand|gender|brand|shape|material|color|size|discount|templeLength|bridgeWidth|rimWidth|construction|availability';
        $frames = 'zhenskie|muzhskie|detskie_1|lions-heart|guess|stepper|silhouette|carrera|hugo';
        $shell = ' /o100_frontend_current/_shell.html [END]';
        $edits = [
            ['after', 'RewriteRule ^o100_frontend_ - [R=404,END]', ['RewriteRule ^404(?:\.html|\.php)?/?$ - [R=404,END]']],
            ['before', '# Фильтры загружают своё состояние без гидратации чужого статического снимка.', [
                '# Ссылка из регионального раздела устанавливает его город при первом открытии каталога.',
                'RewriteCond %{QUERY_STRING} (^|&)city=nvk(&|$)',
                'RewriteRule ^katalog/?$'.$shell,
                '',
            ]],
            ['replace', 'RewriteCond %{QUERY_STRING} (^|&)('.$filters.')= [NC]', [
                'RewriteCond %{QUERY_STRING} (^|&)('.$filters.'|design|wearMode|wearingMode|sphere|cylinder|axis|addition|bc)= [NC]',
            ]],
            ['replace', 'RewriteRule ^catalog_s/opravy(?:/('.$frames.'))?/?$'.$shell, [
                'RewriteRule ^(?:catalog_[sn]/(?:opravy|solntsezashchitnye_ochki|soputstvuyushchie_tovary)|catalog_s/opravy/(?:'.$frames.')|(?:catalog_s/kontaktnye_linzy_|catalog_n/kontaktnye_linzy)(?:/(?:prozrachnye|toricheskie|tsvetnye|multifokalnye|dlya_kontrolya_miopii))?)/?$'.$shell,
            ]],
            ['after', 'RewriteRule ^catalog_(s|n)/(opravy|solntsezashchitnye_ochki|kontaktnye_linzy_)/?$'.$shell, [
                '',
                'RewriteCond %{QUERY_STRING} (^|&)(lensType|design|purpose|brand)= [NC]',
                'RewriteRule ^catalog_s/linzy_dlya_ochkov/?$'.$shell,
            ]],
        ];
        $template = explode("\n", str_replace("\r\n", "\n", file_get_contents($templateDir.'/production.htaccess')));
        $eol = str_contains($text, "\r\n") ? "\r\n" : "\n";
        $lines = explode($eol, $text);
        foreach ($edits as [$mode, $anchor, $insert]) {
            $found = array_keys($lines, $anchor, true);
            if (count($found) !== 1) throw new RuntimeException('UX routing baseline changed');
            foreach ($insert as $line) {
                // Новая строка обязана быть в шаблоне выпуска и отсутствовать в действующем файле.
                if ($line !== '' && (in_array($line, $lines, true) || count(array_keys($template, $line, true)) !== 1)) {
                    throw new RuntimeException('Invalid UX routing update');
                }
            }
            array_splice($lines, $found[0] + ($mode === 'after' ? 1 : 0), $mode === 'replace' ? 1 : 0, $insert);
        }
        if (file_put_contents($output, implode($eol, $lines)) === false) throw new RuntimeException('Cannot write UX routing');
        exit;
    }
    if (($manifest['codeOnly']['brandRouting'] ?? false) === true) {
        // Отборы на страницах брендов: замена одной строки, как в scripts/storefront-release-mode.mjs (brandRoutingEdit).
        if ($rules !== [] || ($manifest['codeOnly']['seoRouting'] ?? false) === true) {
            throw new RuntimeException('Brand routing cannot be combined with other routing updates');
        }
        $rule = static fn(string $frames) => 'RewriteRule ^(?:catalog_[sn]/(?:opravy|solntsezashchitnye_ochki|soputstvuyushchie_tovary)|'.$frames
            .'|(?:catalog_s/kontaktnye_linzy_|catalog_n/kontaktnye_linzy)(?:/(?:prozrachnye|toricheskie|tsvetnye|multifokalnye|dlya_kontrolya_miopii))?)/?$ /o100_frontend_current/_shell.html [END]';
        $before = $rule('catalog_s/opravy/(?:zhenskie|muzhskie|detskie_1|lions-heart|guess|stepper|silhouette|carrera|hugo)');
        $after = $rule('catalog_s/opravy/(?:zhenskie|muzhskie|detskie_1|hugo)|catalog_[sn]/opravy/(?:lions-heart|guess|stepper|silhouette|carrera|vogue|polaroid|safilo-seventh-street)');
        $eol = str_contains($text, "\r\n") ? "\r\n" : "\n";
        $lines = explode($eol, $text);
        $template = explode("\n", str_replace("\r\n", "\n", file_get_contents($templateDir.'/production.htaccess')));
        $found = array_keys($lines, $before, true);
        if (count($found) !== 1 || in_array($after, $lines, true) || count(array_keys($template, $after, true)) !== 1) {
            throw new RuntimeException('Brand routing baseline changed');
        }
        $lines[$found[0]] = $after;
        if (file_put_contents($output, implode($eol, $lines)) === false) throw new RuntimeException('Cannot write brand routing');
        exit;
    }
    if (!is_array($rules) || !array_is_list($rules) || !$rules) throw new RuntimeException('Exact redirect list required');
    $multifocal = 'RedirectMatch 301 ^/catalog_n/multifokalnye/?$ https://optika100.com/catalog_n/kontaktnye_linzy/multifokalnye/';
    if (($manifest['codeOnly']['seoRouting'] ?? false) === true) {
        $template = str_replace("\r\n", "\n", file_get_contents($templateDir.'/production.htaccess'));
        if (preg_match_all('/^# BEGIN O100 PUBLIC SLASH\n.*?^# END O100 PUBLIC SLASH\n/ms', $template, $blocks) !== 1
            || hash('sha256', $blocks[0][0]) !== 'ae937f854cfdd5069ae07c2bc4987978b398d6c79efd535a76e10933dab0eb2e'
            || $rules !== [$multifocal] || str_contains($text, '# BEGIN O100 PUBLIC SLASH')
            || str_contains($text, $multifocal) || isset($manifest['files']['catalog_n/multifokalnye/index.html'])
            || !isset($manifest['files']['catalog_n/kontaktnye_linzy/multifokalnye/index.html'])) {
            throw new RuntimeException('Invalid SEO routing update');
        }
        $anchor = '/^# BEGIN O100 FRONTEND\R(?:(?!^# END O100 FRONTEND).)*?^'
            .preg_quote('RewriteRule ^assets/(.+)$ /o100_frontend_assets/$1 [END]', '/').'\R/ms';
        $redirects = '/^# BEGIN O100 REDIRECTS\R/m';
        if (preg_match_all($anchor, $text) !== 1 || preg_match_all($redirects, $text) !== 1) {
            throw new RuntimeException('SEO routing baseline changed');
        }
        $eol = str_contains($text, "\r\n") ? "\r\n" : "\n";
        $block = str_replace("\n", $eol, $blocks[0][0]);
        $text = preg_replace_callback($anchor, static fn($m) => $m[0].$eol.$block.$eol, $text, 1);
        $text = preg_replace_callback($redirects, static fn($m) => $m[0].$multifocal.$eol, $text, 1);
        if (file_put_contents($output, $text) === false) throw new RuntimeException('Cannot write SEO routing');
        exit;
    }
    $pattern = <<<'REGEX'
~^RewriteRule \^(catalog_[sn]/(?:[a-z0-9_-]+(?:\\x20[a-z0-9_-]+)*/)*[a-z0-9_-]+(?:\\x20[a-z0-9_-]+)*)/\?\$ https://optika100\.com(/(?:[a-z0-9_-]+/)+) \[R=301,END\]$~D
REGEX;
    $sources = [];
    $catalogRules = [];
    $legacy = 'RedirectMatch 301 ^/ochkovye\-linzy/dizayn/progressivnye\.php/?$ https://optika100.com';
    $legacyPath = '/ochkovye-linzy/dizayn/progressivnye.php/';
    $category = '/catalog_s/linzy_dlya_ochkov/progressivnye/';
    foreach ($rules as $rule) {
        if ($rule === $legacy.$category) {
            if (isset($sources[$legacyPath]) || !isset($manifest['files'][ltrim($category, '/').'index.html'])
                || isset($manifest['files'][ltrim($legacyPath, '/').'index.html'])
                || in_array($legacyPath, $manifest['retiredPaths'], true)) {
                throw new RuntimeException('Progressive redirect conflicts with published routing');
            }
            $block = '/^# BEGIN O100 REDIRECTS\R.*?^# END O100 REDIRECTS(?=\r?$)/ms';
            if (preg_match_all($block, $text) !== 1) throw new RuntimeException('Expected one managed redirects block');
            $previous = $legacy.'/blog/linzy-dlya-ochkov/progressivnye-linzy/';
            $text = preg_replace_callback($block, static function ($match) use ($previous, $rule) {
                $oldLine = '/^'.preg_quote($previous, '/').'(?=\r?$)/m';
                $newLine = '/^'.preg_quote($rule, '/').'(?=\r?$)/m';
                if (preg_match_all($oldLine, $match[0]) !== 1 || preg_match($newLine, $match[0])) {
                    throw new RuntimeException('Progressive redirect baseline changed');
                }
                return preg_replace_callback($oldLine, static fn () => $rule, $match[0], 1);
            }, $text, 1);
            $sources[$legacyPath] = true;
            continue;
        }
        if (!is_string($rule) || !preg_match($pattern, $rule, $match)) throw new RuntimeException('Invalid exact catalog redirect');
        [, $source, $target] = $match;
        $path = '/'.str_replace('\x20', ' ', $source).'/';
        if ($path === $target || isset($sources[$path]) || isset($manifest['files'][ltrim($path, '/').'index.html'])
            || !isset($manifest['files'][ltrim($target, '/').'index.html'])
            || in_array($path, $manifest['retiredPaths'], true)
            || str_contains($text, '^'.$source.'/?$ ')) {
            throw new RuntimeException('Exact redirect conflicts with published routing: '.$path);
        }
        $sources[$path] = true;
        $catalogRules[] = $rule;
    }
    if ($catalogRules) {
        $anchor = '/^# BEGIN O100 FRONTEND\R(?:#[^\r\n]*\R)*RewriteEngine On\R/m';
        if (preg_match_all($anchor, $text) !== 1) throw new RuntimeException('Expected one managed frontend rewrite block');
        $text = preg_replace_callback($anchor, fn($m) => $m[0].implode("\n", $catalogRules)."\n", $text, 1);
    }
    if (file_put_contents($output, $text) === false) throw new RuntimeException('Cannot write exact redirects');
    exit;
}
$text = preg_replace('/# BEGIN O100 FRONTEND\R.*?# END O100 FRONTEND\R?/s', '', $text);
$text = preg_replace('/# BEGIN O100 REDIRECTS\R.*?# END O100 REDIRECTS\R?/s', '', $text);
$marker = '/^[\t ]*RewriteCond\s+%\{REQUEST_FILENAME\}\s+robots\.txt\s*$/mi';
if (preg_match_all($marker, $text) !== 1) throw new RuntimeException('Expected one insertion point before robots');
$block = file_get_contents($templateDir . '/production.htaccess');
$block .= "\n# BEGIN O100 REDIRECTS\n" . file_get_contents($templateDir . '/redirects.production.txt') . "\n# END O100 REDIRECTS\n";
$text = preg_replace_callback($marker, fn($m) => $block . "\n" . $m[0], $text, 1);
if (file_put_contents($output, $text) === false) throw new RuntimeException('Cannot write routing');
