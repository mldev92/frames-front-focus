<?php
// Выполняется под release lock до отключения автоматического отката.
if (PHP_SAPI !== 'cli' || ($argc !== 4 && ($argc !== 5 || !in_array($argv[4], ['deploy-toolbar','deploy-code-only'],true)))) exit(2);
try {
    [$script,$root,$release,$origin]=$argv;
    $toolbarOnly = ($argv[4] ?? '') === 'deploy-toolbar';
    $manifest=json_decode(file_get_contents($release.'/release-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    $request=function(string $path) use ($origin): array {
        $curl=curl_init($origin.str_replace(' ', '%20', $path));
        curl_setopt_array($curl,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_TIMEOUT=>30,CURLOPT_ENCODING=>'']);
        $body=curl_exec($curl); $status=curl_getinfo($curl,CURLINFO_HTTP_CODE);
        if ($body===false) throw new RuntimeException('Public request failed: '.$path);
        $redirect=curl_getinfo($curl,CURLINFO_REDIRECT_URL);
        curl_close($curl); return [$status,$body,$redirect];
    };
    foreach ($manifest['files'] as $path=>$hash) {
        if (hash_file('sha256',$release.'/'.$path)!==$hash) throw new RuntimeException('Release file drift: '.$path);
    }
    foreach ($manifest['backendFiles'] as $path=>$hash) {
        if (hash_file('sha256',$root.'/'.$path)!==$hash) throw new RuntimeException('Backend drift: '.$path);
    }
    $paths=$manifest['acceptancePaths']??[];
    if (count($paths)<4) throw new RuntimeException('Acceptance paths missing');
    foreach ($paths as $path) {
        [$status,$body]=$request($path);
        $file=$path==='/'?'index.html':ltrim($path,'/').'index.html';
        if ($status!==200 || hash('sha256',$body)!==($manifest['files'][$file]??'')) throw new RuntimeException('Public HTML mismatch: '.$path);
    }
    foreach ($manifest['retiredPaths']??[] as $path) {
        [$status,$body]=$request($path);
        if ($status!==404) throw new RuntimeException('Retired URL does not return 404: '.$path);
    }
    foreach ($manifest['queryAcceptancePaths']??[] as $path) {
        [$status,$body]=$request($path);
        if ($status!==200 || hash('sha256',$body)!==($manifest['files']['_shell.html']??'')) throw new RuntimeException('Public search shell mismatch: '.$path);
    }
    foreach ($manifest['codeOnly']['routingRedirects'] ?? [] as $rule) {
        $parts = explode(' ', $rule);
        $redirectMatch = $parts[0] === 'RedirectMatch';
        [$pattern, $location] = array_slice($parts, $redirectMatch ? 2 : 1, 2);
        $path = '/'.str_replace(['\x20', '\-', '\.'], [' ', '-', '.'], ltrim(substr($pattern, 1, -3), '/'));
        if (!$redirectMatch) $path .= '/';
        [$status, , $redirect] = $request($path);
        if ($status !== 301 || $redirect !== $location) throw new RuntimeException('Exact redirect failed: '.$path);
        [$targetStatus] = $request(parse_url($location, PHP_URL_PATH));
        if ($targetStatus !== 200) throw new RuntimeException('Exact redirect target failed: '.$location);
    }
    if (($manifest['codeOnly']['seoRouting'] ?? false) === true) {
        $probes = [
            '/o-nas' => '/o-nas/',
            '/uslugi/diagnostika' => '/uslugi/diagnostika/',
            '/payment' => '/payment/',
            '/catalog_n/multifokalnye/' => '/catalog_n/kontaktnye_linzy/multifokalnye/',
        ];
        foreach ($probes as $source => $target) {
            $query = '?cutover_probe=1';
            [$status, , $redirect] = $request($source.$query);
            if ($status !== 301 || $redirect !== 'https://optika100.com'.$target.$query) {
                throw new RuntimeException('SEO redirect failed: '.$source);
            }
        }
    }
    if (($manifest['codeOnly']['brandRouting'] ?? false) === true) {
        foreach (['/catalog_n/opravy/guess/?gender=probe', '/catalog_s/opravy/vogue/?page=2'] as $path) {
            [$status, $body] = $request($path);
            if ($status !== 200 || hash('sha256', $body) !== ($manifest['files']['_shell.html'] ?? '')) {
                throw new RuntimeException('Brand routing shell mismatch: '.$path);
            }
        }
    }
    if (($manifest['codeOnly']['uxRouting'] ?? false) === true) {
        // Ссылки с городом и фильтрами открывают оболочку, служебный адрес 404 не отдаёт страницу.
        foreach (['/katalog/?city=nvk', '/catalog_s/kontaktnye_linzy_/?design=probe',
            '/catalog_n/kontaktnye_linzy/?wearMode=probe', '/catalog_s/linzy_dlya_ochkov/?lensType=probe'] as $path) {
            [$status, $body] = $request($path);
            if ($status !== 200 || hash('sha256', $body) !== ($manifest['files']['_shell.html'] ?? '')) {
                throw new RuntimeException('UX routing shell mismatch: '.$path);
            }
        }
        [$status] = $request('/404/');
        if ($status !== 404) throw new RuntimeException('UX routing 404 failed');
    }
    // Контроль источника после HTTP-проверок исключает публикацию устаревшего снимка.
    if ($toolbarOnly) {
        $asset = $manifest['adminToolbar']['asset'] ?? '';
        if (!preg_match('~^/assets/o100-admin-toolbar-[a-f0-9]{64}\.js$~D', $asset)) throw new RuntimeException('Toolbar release metadata missing');
        [$assetStatus,$assetBody]=$request($asset);
        [$homepageStatus,$homepage]=$request('/');
        [$sessionStatus,$session]=$request('/api/store/admin_shortcuts.php');
        [$editStatus]=$request('/api/store/admin_shortcuts.php?productId=1');
        if ($assetStatus!==200 || hash('sha256',$assetBody)!==($manifest['files'][ltrim($asset,'/')]??'')) throw new RuntimeException('Public toolbar asset mismatch');
        if ($homepageStatus!==200 || !str_contains($homepage,'<script defer src="'.$asset.'"></script>')) throw new RuntimeException('Public toolbar entry missing');
        if ($sessionStatus!==200 || (json_decode($session,true)['isAdmin']??null)!==false || $editStatus!==403) throw new RuntimeException('Guest toolbar access check failed');
    } elseif (($argv[4] ?? '') !== 'deploy-code-only' && !empty($manifest['catalogFingerprint'])) {
        ob_start();
        require __DIR__.'/catalog-export.php';
        $inventory=json_decode(ob_get_clean(),true,512,JSON_THROW_ON_ERROR);
        if (!hash_equals($manifest['catalogFingerprint'],$inventory['fingerprint']??'')) throw new RuntimeException('Catalog changed before acceptance');
    }
    echo json_encode(['passed'=>true,'frontendSha'=>$manifest['frontendSha'],'checkedFiles'=>count($manifest['files']),
        'htmlPages'=>count($paths),'retiredUrls'=>count($manifest['retiredPaths']??[]),'checkedAt'=>gmdate('c')],JSON_THROW_ON_ERROR),"\n";
} catch (Throwable $error) {
    while (ob_get_level()>0) ob_end_clean();
    fwrite(STDERR,get_class($error).': '.$error->getMessage()."\n");
    exit(1);
}
