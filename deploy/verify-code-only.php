<?php
// Под общей блокировкой сверяем выпуск с реально опубликованным каталогом.
if (PHP_SAPI !== 'cli' || $argc !== 3) exit(2);
[, $stage, $root] = $argv;
$read = static fn(string $file) => json_decode(file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
$manifest = $read($stage.'/release-manifest.json');
$current = $root.'/o100_frontend_current';
$parent = $read($current.'/release-manifest.json');
$binding = $manifest['codeOnly'] ?? [];
$backend = $read(dirname($root).'/.o100-backend-release.json');
if (($binding['parentSha'] ?? null) !== trim(file_get_contents($current.'/.release-sha'))
    || $binding['parentSha'] !== $parent['frontendSha']
    || ($binding['parentManifestSha256'] ?? null) !== hash_file('sha256', $current.'/release-manifest.json')
    || $manifest['backendSha'] !== $backend['sha']) {
    throw new RuntimeException('Published storefront or backend changed since preparation');
}
$backendFiles = array_map(static fn($entry) => is_array($entry) ? $entry['sha256'] : $entry, $backend['files']);
$sameFiles = static function(array $left, array $right): bool {
    ksort($left, SORT_STRING);
    ksort($right, SORT_STRING);
    return $left === $right;
};
if (!$sameFiles($manifest['backendFiles'], $backendFiles)) throw new RuntimeException('Backend file list changed after preparation');
if ($parent['backendSha'] === $manifest['backendSha']) {
    if (!$sameFiles($parent['backendFiles'], $backendFiles)) throw new RuntimeException('Published backend contract changed');
} else {
    $previous = $backend['codeOnlyCompatibleFrom'] ?? [];
    $changed = [];
    foreach ($backendFiles as $name => $hash) {
        if (($parent['backendFiles'][$name] ?? null) !== $hash) $changed[$name] = $parent['backendFiles'][$name] ?? null;
    }
    if (!$changed || ($previous['sha'] ?? '') !== $parent['backendSha']
        || !$sameFiles($previous['changedFiles'] ?? [], $changed) || array_diff_key($parent['backendFiles'], $backendFiles)) {
        throw new RuntimeException('Backend changes lack a matching compatibility declaration');
    }
}
foreach (['catalogFingerprint','inventorySha256','inventoryGeneratedAt','settings','retiredPaths','queryAcceptancePaths'] as $key) {
    if (!isset($parent[$key]) || $manifest[$key] !== $parent[$key]) throw new RuntimeException('Changed published baseline: '.$key);
}
$robotsHash = $parent['files']['robots.txt'];
$additionalCatalogPaths = [];
$stellestRestrictions = [
    'stellestCatalog' => ['as_stellest_crizal_prevencia', 56365],
    'stellestRockIndexing' => ['as_stellest_crizal_rock', 56366],
];
$robots = file_get_contents($current.'/robots.txt');
if (hash('sha256', $robots) !== $robotsHash) throw new RuntimeException('Unexpected published robots.txt');
foreach ($stellestRestrictions as $flag => [$slug, $id]) {
    if (($binding[$flag] ?? false) !== true) continue;
    $stellestPath = '/catalog_s/linzy_dlya_ochkov/detskie/'.$slug.'/';
    $productPath = ltrim($stellestPath, '/').'index.html';
    if (!isset($parent['files'][$productPath]) || in_array($stellestPath, $parent['retiredPaths'], true)) {
        throw new RuntimeException('Stellest product missing from the published catalog: '.$slug);
    }
    $published = file_get_contents($current.'/'.$productPath);
    if (hash('sha256', $published) !== $parent['files'][$productPath]
        || !str_contains($published, 'data-catalog-product-id="'.$id.'"')
        || !str_contains($published, 'rel="canonical" href="https://optika100.com'.$stellestPath.'"')) {
        throw new RuntimeException('Invalid published Stellest product identity: '.$slug);
    }
    $allow = 'Allow: '.$stellestPath.'$';
    if (str_contains($robots, $allow)) {
        throw new RuntimeException('Unexpected published robots.txt');
    }
    $eol = str_contains($robots, "\r\n") ? "\r\n" : "\n";
    $restriction = 'Disallow: */'.$slug.'/'.$eol;
    $robots = str_replace($restriction, $allow.$eol.$restriction, $robots, $count);
    if ($count !== 2) throw new RuntimeException('Invalid Stellest restrictions: '.$slug);
    $additionalCatalogPaths[] = $stellestPath;
}
if ($manifest['files']['robots.txt'] !== hash('sha256', $robots)) throw new RuntimeException('Changed published robots.txt');
$routes = static function(array $files): array {
    $names = array_filter(array_keys($files), fn($p) => $p === 'index.html' || str_ends_with($p, '/index.html'));
    sort($names, SORT_STRING);
    return $names;
};
$pages = $binding['standalonePaths'] ?? [];
if (!is_array($pages) || !array_is_list($pages)) throw new RuntimeException('Invalid standalone page list');
$parentRoutes = $routes($parent['files']);
$newRoutes = $parentRoutes;
$multifocalSource = '/catalog_n/multifokalnye/';
$multifocalTarget = '/catalog_n/kontaktnye_linzy/multifokalnye/';
$seoRouting = ($binding['seoRouting'] ?? false) === true;
if ($seoRouting) {
    $sourceFile = ltrim($multifocalSource, '/').'index.html';
    $targetFile = ltrim($multifocalTarget, '/').'index.html';
    if (!in_array($sourceFile, $parentRoutes, true) || !in_array($targetFile, $parentRoutes, true)
        || in_array($multifocalSource, $parent['retiredPaths'], true)) {
        throw new RuntimeException('Published multifocal routes changed');
    }
    $newRoutes = array_values(array_diff($newRoutes, [$sourceFile]));
}
foreach ($pages as $path) {
    if (!is_string($path) || !preg_match('~^/(?:[a-z][a-z0-9]*(?:-[a-z0-9]+)*/)+$~D', $path)
        || preg_match('~^/(api|assets|auth|basket|bitrix|catalog|checkout|local|o100|order|payment|personal|robots|sale|search|sitemap|upload|verification)(?:-|/)~', $path)
        || in_array($path, $parent['retiredPaths'], true) || file_exists($root.'/'.trim($path, '/'))) {
        throw new RuntimeException('Invalid standalone page path');
    }
    $directory = dirname(rtrim($path, '/'));
    if ($directory !== '/' && !in_array($directory.'/', $pages, true)
        && !in_array(ltrim($directory, '/').'/index.html', $parentRoutes, true)) {
        throw new RuntimeException('Standalone parent route missing');
    }
    $file = ltrim($path, '/').'index.html';
    if (in_array($file, $newRoutes, true)) throw new RuntimeException('Duplicate standalone page path');
    $newRoutes[] = $file;
}
// Первая публикация страниц линеек очковых линз: только раздел lineyka внутри опубликованного каталога линз.
$lensLinePaths = $binding['lensLinePaths'] ?? [];
if (!is_array($lensLinePaths) || !array_is_list($lensLinePaths)) throw new RuntimeException('Invalid lens line page list');
if ($lensLinePaths && (!in_array('catalog_s/linzy_dlya_ochkov/index.html', $parentRoutes, true)
    || in_array('/catalog_s/linzy_dlya_ochkov/', $parent['retiredPaths'], true)
    || !preg_match('~^[a-f0-9]{64}$~D', (string) ($binding['lensLineCatalogSha256'] ?? '')))) {
    throw new RuntimeException('Lens line pages lack the published lens catalog');
}
// В sitemap — только подмножество новых страниц, открытое robots.txt, в том же порядке.
$lensLineSitemapPaths = $binding['lensLineSitemapPaths'] ?? [];
if (!is_array($lensLineSitemapPaths) || !array_is_list($lensLineSitemapPaths)
    || array_values(array_intersect($lensLinePaths, $lensLineSitemapPaths)) !== $lensLineSitemapPaths) {
    throw new RuntimeException('Invalid lens line sitemap list');
}
foreach ($lensLinePaths as $path) {
    if (!is_string($path) || !preg_match('~^/catalog_s/linzy_dlya_ochkov/lineyka/[a-z0-9]+(?:-[a-z0-9]+)*/$~D', $path)
        || in_array($path, $parent['retiredPaths'], true) || file_exists($root.'/'.trim($path, '/'))) {
        throw new RuntimeException('Invalid lens line page path');
    }
    $file = ltrim($path, '/').'index.html';
    if (in_array($file, $newRoutes, true)) throw new RuntimeException('Duplicate lens line page path');
    $newRoutes[] = $file;
}
$additionalCatalogPaths = array_merge($additionalCatalogPaths, $lensLineSitemapPaths);
// Первая публикация новых карточек товаров: адрес внутри опубликованного раздела /catalog_s/ или /catalog_n/.
$newProductPaths = $binding['newProductPaths'] ?? [];
if (!is_array($newProductPaths) || !array_is_list($newProductPaths)) throw new RuntimeException('Invalid new product page list');
if ($newProductPaths && !preg_match('~^[a-f0-9]{64}$~D', (string) ($binding['newProductCatalogSha256'] ?? ''))) {
    throw new RuntimeException('New product pages lack the reviewed data');
}
$newProductSitemapPaths = $binding['newProductSitemapPaths'] ?? [];
if (!is_array($newProductSitemapPaths) || !array_is_list($newProductSitemapPaths)
    || array_values(array_intersect($newProductPaths, $newProductSitemapPaths)) !== $newProductSitemapPaths) {
    throw new RuntimeException('Invalid new product sitemap list');
}
foreach ($newProductPaths as $path) {
    if (!is_string($path) || !preg_match('~^/catalog_[sn]/(?:[a-z0-9_]+/){2,}$~D', $path) || str_contains($path, '/lineyka/')
        || in_array($path, $parent['retiredPaths'], true) || file_exists($root.'/'.trim($path, '/'))) {
        throw new RuntimeException('Invalid new product page path');
    }
    $section = substr($path, 0, strrpos(rtrim($path, '/'), '/') + 1);
    if (!in_array(ltrim($section, '/').'index.html', $parentRoutes, true) || in_array($section, $parent['retiredPaths'], true)) {
        throw new RuntimeException('New product section is not published');
    }
    $file = ltrim($path, '/').'index.html';
    if (in_array($file, $newRoutes, true)) throw new RuntimeException('Duplicate new product page path');
    $newRoutes[] = $file;
}
$additionalCatalogPaths = array_merge($additionalCatalogPaths, $newProductSitemapPaths);
// Первая публикация страниц брендов: только /opravy/<бренд>/ внутри опубликованного каталога города.
$brandPages = $binding['brandPages'] ?? [];
if (!is_array($brandPages) || !array_is_list($brandPages)) throw new RuntimeException('Invalid brand page list');
if ($brandPages && !preg_match('~^[a-f0-9]{64}$~D', (string) ($binding['brandPagesSha256'] ?? ''))) {
    throw new RuntimeException('Brand pages lack the recorded data');
}
foreach ($brandPages as $path) {
    if (!is_string($path) || !preg_match('~^/(catalog_[sn])/opravy/[a-z0-9]+(?:-[a-z0-9]+)*/$~D', $path, $match)
        || in_array($path, $parent['retiredPaths'], true) || file_exists($root.'/'.trim($path, '/'))
        || !in_array($match[1].'/opravy/index.html', $parentRoutes, true)) {
        throw new RuntimeException('Invalid brand page path');
    }
    $file = ltrim($path, '/').'index.html';
    if (in_array($file, $newRoutes, true)) throw new RuntimeException('Duplicate brand page path');
    $newRoutes[] = $file;
}
$additionalCatalogPaths = array_merge($additionalCatalogPaths, $brandPages);
// Страницы вариантов линеек очковых линз: только внутри опубликованной страницы своей линейки;
// Stellest Plano, у которого линейки нет, — при опубликованном каталоге Stellest. В sitemap не входят.
$lensVariantPaths = $binding['lensVariantPaths'] ?? [];
if (!is_array($lensVariantPaths) || !array_is_list($lensVariantPaths) || count($lensVariantPaths) > 200) {
    throw new RuntimeException('Invalid lens variant page list');
}
$planoPath = '/catalog_s/linzy_dlya_ochkov/lineyka/as-stellest-airwear-plano/1-59-crizal-prevencia-prozrachnye/';
foreach ($lensVariantPaths as $path) {
    if (!is_string($path)
        || !preg_match('~^(/catalog_s/linzy_dlya_ochkov/lineyka/[a-z0-9]+(?:-[a-z0-9]+)*/)[a-z0-9]+(?:-[a-z0-9]+)*/$~D', $path, $match)
        || in_array($path, $parent['retiredPaths'], true) || file_exists($root.'/'.trim($path, '/'))) {
        throw new RuntimeException('Invalid lens variant page path');
    }
    $owner = $path === $planoPath ? 'stellest-katalog-s-linzami/index.html' : ltrim($match[1], '/').'index.html';
    if (!in_array($owner, $parentRoutes, true)) throw new RuntimeException('Lens variant page lacks its published lens line');
    $file = ltrim($path, '/').'index.html';
    if (in_array($file, $newRoutes, true)) throw new RuntimeException('Duplicate lens variant page path');
    $newRoutes[] = $file;
}
sort($newRoutes, SORT_STRING);
$acceptancePaths = $seoRouting
    ? array_values(array_diff($parent['acceptancePaths'], [$multifocalSource]))
    : $parent['acceptancePaths'];
if ($routes($manifest['files']) !== $newRoutes
    || $manifest['routeCount'] !== $parent['routeCount'] + count($pages) + count($lensLinePaths) + count($newProductPaths) + count($brandPages) + count($lensVariantPaths) - (int) $seoRouting
    || $manifest['acceptancePaths'] !== array_merge($acceptancePaths, $pages, $lensLinePaths, $newProductPaths, $brandPages, $lensVariantPaths)) {
    throw new RuntimeException('Changed published routes outside the reviewed update');
}
$sitemapHash = $parent['files']['sitemap.xml'];
$sitemapPaths = array_merge($pages, $additionalCatalogPaths);
if ($sitemapPaths || $seoRouting) {
    $entries = '';
    $sitemap = file_get_contents($current.'/sitemap.xml');
    if (hash('sha256', $sitemap) !== $sitemapHash) throw new RuntimeException('Invalid published sitemap');
    if ($seoRouting) {
        $entry = '  <url><loc>https://optika100.com'.$multifocalSource."</loc></url>\n";
        $sitemap = str_replace($entry, '', $sitemap, $count);
        if ($count !== 1 || !str_contains($sitemap, '<loc>https://optika100.com'.$multifocalTarget.'</loc>')) {
            throw new RuntimeException('Unexpected multifocal sitemap entries');
        }
    }
    $end = strpos($sitemap, '</urlset>');
    if ($end === false || !preg_match('~^</urlset>\s*$~D', substr($sitemap, $end))) {
        throw new RuntimeException('Invalid published sitemap');
    }
    foreach ($sitemapPaths as $path) {
        $url = 'https://optika100.com'.$path;
        if (str_contains($sitemap, '<loc>'.$url.'</loc>') || str_contains($sitemap, '<loc>'.rtrim($url, '/').'</loc>')) {
            throw new RuntimeException('Page already in published sitemap');
        }
        $entries .= '  <url><loc>'.$url."</loc></url>\n";
    }
    $sitemapHash = hash('sha256', substr_replace($sitemap, $entries, $end, 0));
}
// Даты изменённых страниц, переехавшие и новые карточки: то же преобразование, что в scripts/release-sitemap.mjs.
$update = $binding['sitemapUpdate'] ?? null;
if ($update !== null) {
    $assembled = isset($entries) ? substr_replace($sitemap, $entries, $end, 0) : file_get_contents($current.'/sitemap.xml');
    if (hash('sha256', $assembled) !== $sitemapHash) throw new RuntimeException('Invalid published sitemap');
    if (!is_array($update) || !preg_match('~^\d{4}-\d{2}-\d{2}$~D', (string) ($update['date'] ?? ''))) {
        throw new RuntimeException('Invalid sitemap update');
    }
    foreach (['updated', 'removed', 'added'] as $list) {
        if (!is_array($update[$list] ?? null) || !array_is_list($update[$list])) throw new RuntimeException('Invalid sitemap update');
        foreach ($update[$list] as $path) {
            if (!is_string($path) || !preg_match('~^/(?:[^/<>"\r\n]+/)*$~D', $path)) throw new RuntimeException('Invalid sitemap path');
        }
    }
    // Карту сайта не должен опустошить сбой выгрузки каталога.
    if (count($update['removed']) > 500) throw new RuntimeException('Too many removed sitemap pages');
    $files = $manifest['files'];
    foreach ($update['removed'] as $path) {
        if (!preg_match('~^/catalog_[sn]/~', $path)) throw new RuntimeException('Only catalog pages may leave the sitemap');
    }
    foreach ($update['added'] as $path) {
        if (!preg_match('~^/catalog_[sn]/~', $path) || !isset($files[ltrim($path, '/').'index.html'])) {
            throw new RuntimeException('Added sitemap page is not published');
        }
    }
    $fresh = array_fill_keys($update['updated'], true);
    $gone = array_fill_keys($update['removed'], true);
    $left = $fresh + $gone;
    $present = 0;
    $tag = '<(?:changefreq|priority)>[^<]*</(?:changefreq|priority)>';
    $assembled = preg_replace_callback(
        '~  <url><loc>https://optika100\.com([^<]*)</loc>(?:<lastmod>[^<]*</lastmod>)?((?:'.$tag.')*)</url>\n~',
        static function (array $match) use ($fresh, $gone, &$left, &$present, $update): string {
            $present++;
            $path = rawurldecode(str_replace(['&amp;', '&apos;'], ['&', "'"], $match[1]));
            unset($left[$path]);
            if (isset($gone[$path])) return '';
            if (!isset($fresh[$path])) return $match[0];
            return '  <url><loc>https://optika100.com'.$match[1].'</loc><lastmod>'.$update['date'].'</lastmod>'.$match[2]."</url>\n";
        },
        $assembled, -1
    );
    if ($assembled === null || $left) throw new RuntimeException('Sitemap update names an unknown page');
    $lines = '';
    foreach ($update['added'] as $path) {
        $url = str_replace(['%2F', '&', "'"], ['/', '&amp;', '&apos;'], implode('/', array_map('rawurlencode', explode('/', $path))));
        if (str_contains($assembled, '<loc>https://optika100.com'.$url.'</loc>')) throw new RuntimeException('Page already in published sitemap');
        $lines .= '  <url><loc>https://optika100.com'.$url.'</loc><lastmod>'.$update['date']."</lastmod></url>\n";
    }
    $assembled = substr_replace($assembled, $lines, strrpos($assembled, '</urlset>'), 0);
    $sitemapHash = hash('sha256', $assembled);
}
if ($manifest['files']['sitemap.xml'] !== $sitemapHash) throw new RuntimeException('Unexpected published sitemap change');
