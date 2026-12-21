#!/usr/bin/env bash
set -Eeuo pipefail
php /frontend/tests/catalog-fingerprint.php
bash /frontend/tests/tar-staging.sh /frontend
root=/var/www/html
export O100_PHP=php O100_SMOKE_ORIGIN=http://127.0.0.1
mkdir -p "$root/bitrix" "$root/basket" "$root/order" "$root/auth" "$root/api/store" "$root/local/tools" /evidence
printf '%s\n' '<?php echo "LEGACY";' > "$root/index.php"
printf '%s\n' '<?php echo "BASKET";' > "$root/basket/index.php"
printf '%s\n' '<?php echo "ORDER";' > "$root/order/index.php"
printf '%s\n' '<?php echo "AUTH";' > "$root/auth/index.php"
printf '%s\n' '<?php echo isset($_GET["auth"]) ? ($_SERVER["REMOTE_USER"] ?? "MISSING") : "{}";' > "$root/api/store/csrf.php"
printf '%s\n' '<?php http_response_code(404); echo "LEGACY404";' > "$root/404.php"
printf '%s\n' '<?php if(str_contains($_SERVER["REQUEST_URI"],"/opravy/")){echo "CATALOG";}else{http_response_code(404);echo "LEGACY404";}' > "$root/bitrix/urlrewrite.php"
printf '%s\n' '<urlset />' > "$root/sitemap.xml"
printf '%s\n' '<?php http_response_code(404); header("X-Robots-Tag: noindex"); $file=$_SERVER["DOCUMENT_ROOT"]."/o100_frontend_current/404.html"; if(is_file($file)) readfile($file); else echo "404";' > "$root/local/tools/o100-frontend-404.php"
cat > "$root/local/tools/o100-product-fallback.php" <<'PHP'
<?php
// Воспроизводим старый Bitrix-handler: снятая карточка ошибочно уходит в категорию.
$reviewed=json_decode(file_get_contents('/frontend/deploy/reviewed-legacy-redirects.json'),true);
$path=rawurldecode(parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH));
if(in_array(rtrim($path,'/').'/', $reviewed['paths'],true)) { header('Location: /catalog_s/opravy/',true,301); exit; }
http_response_code(404); echo 'UNKNOWN_PRODUCT';
PHP
cat > "$root/.htaccess" <<'BASELINE'
Options -Indexes
DirectoryIndex index.php index.html
ErrorDocument 404 /404.php
RewriteEngine On
RewriteCond %{REQUEST_FILENAME} robots.txt
RewriteCond %{DOCUMENT_ROOT}/robots.php -f
RewriteRule ^(.*)$ /robots.php [L]
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-l
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule ^(.*)$ /bitrix/urlrewrite.php [L]
BASELINE
cp "$root/.htaccess" /evidence/legacy.htaccess
mkdir -p /candidate/assets /candidate/catalog_s/opravy/deep-product /candidate/catalog_n/opravy/deep-product /candidate/catalog_s/linzy_dlya_ochkov
mkdir -p /candidate/catalog_n/kontaktnye_linzy/multifokalnye /candidate/o-nas
for file in index.html _shell.html 404.html; do printf '%s\n' 'REACT' > "/candidate/$file"; done
printf '%s\n' 'SPB-CATALOG <a href="/catalog_s/opravy/deep-product/" data-product-id="1">Товар</a>' > /candidate/catalog_s/opravy/index.html
printf '%s\n' 'NVK-CATALOG <a href="/catalog_n/opravy/deep-product/" data-product-id="2">Товар</a>' > /candidate/catalog_n/opravy/index.html
printf '%s\n' 'DEEP-SPB' > /candidate/catalog_s/opravy/deep-product/index.html
printf '%s\n' 'DEEP-NVK' > /candidate/catalog_n/opravy/deep-product/index.html
printf '%s\n' 'SPECTACLE-CATALOG' > /candidate/catalog_s/linzy_dlya_ochkov/index.html
printf '%s\n' 'MULTIFOCAL' > /candidate/catalog_n/kontaktnye_linzy/multifokalnye/index.html
printf '%s\n' 'ABOUT' > /candidate/o-nas/index.html
printf '%s\n' 'ASSET' > /candidate/assets/test-hash.js
printf '%s\n' '<urlset>' '</urlset>' > /candidate/sitemap.xml
printf '%s\n' 'User-agent: *' > /candidate/robots.txt
make_archive() {
  local sha=$1
  printf '%s\n' "$sha" > /candidate/.release-sha
  php <<'PHP'
<?php
$files=[];
foreach(new RecursiveIteratorIterator(new RecursiveDirectoryIterator('/candidate',FilesystemIterator::SKIP_DOTS)) as $file) {
  $name=substr($file->getPathname(),11);
  if($file->isFile() && $name !== 'release-manifest.json') $files[$name]=hash_file('sha256',$file->getPathname());
}
$tools=[]; foreach(['production.htaccess','redirects.production.txt','release.sh','merge-routing.php','verify-release.php','link-unchanged.php','tar-extract.sh'] as $name) $tools['deploy/'.$name]=hash_file('sha256','/frontend/deploy/'.$name);
$manifest=['templateFiles'=>$tools,'frontendSha'=>trim(file_get_contents('/candidate/.release-sha')),'backendSha'=>str_repeat('b',40),'backendFiles'=>['api/store/csrf.php'=>hash_file('sha256','/var/www/html/api/store/csrf.php')], 'routingBaseline'=>hash_file('sha256','/var/www/html/.htaccess'),'settings'=>['privateBeta'=>false,'fixtures'=>false,'virtualTryOn'=>false],'files'=>$files];
file_put_contents('/candidate/release-manifest.json',json_encode($manifest));
PHP
  tar -czf "/evidence/$sha.tgz" -C /candidate .
}
check() { local expected=$1 path=$2 actual; actual=$(curl -s -o /tmp/response -w '%{http_code}' "$O100_SMOKE_ORIGIN$path"); [[ "$actual" == "$expected" ]] || { echo "$path: expected $expected got $actual"; cat /tmp/response; exit 1; }; }
sha=1111111111111111111111111111111111111111
make_archive "$sha"
baseline=$(sha256sum "$root/.htaccess" | cut -d' ' -f1)
# Имитируем отказ посередине копирования общего ресурса перед первым переключением.
mkdir -p /evidence/limited-bin
cat > /evidence/limited-bin/cp <<'LIMIT'
#!/usr/bin/env bash
if [[ "$1" == --preserve=mode && "${!#}" == */.o100-asset-* ]]; then
  echo truncated > "${!#}"
  echo 'Disk quota exceeded' >&2
  exit 1
fi
exec /bin/cp "$@"
LIMIT
chmod +x /evidence/limited-bin/cp
if PATH="/evidence/limited-bin:$PATH" bash /frontend/deploy/release.sh deploy "$root" "$sha" "$baseline" "/evidence/$sha.tgz"; then exit 1; fi
[[ ! -e "$root/o100_frontend_releases/$sha" && ! -L "$root/o100_frontend_current" ]]
[[ ! -e "$root/assets/test-hash.js" && ! -e "$root/o100_frontend_assets/test-hash.js" ]]
cmp /evidence/legacy.htaccess "$root/.htaccess"
echo 'PASS: failed shared asset copy leaves no partial public asset or immutable release'
started=$SECONDS
if O100_TEST_FAIL_AFTER_SWAP=1 bash /frontend/deploy/release.sh deploy "$root" "$sha" "$baseline" "/evidence/$sha.tgz"; then echo 'Expected injected failure' >&2; exit 1; fi
cmp /evidence/legacy.htaccess "$root/.htaccess"
[[ ! -L "$root/o100_frontend_current" ]]
check 200 /order/
echo "First-launch automatic rollback: $((SECONDS-started)) seconds"
sha=2222222222222222222222222222222222222222
make_archive "$sha"
bash /frontend/deploy/release.sh deploy "$root" "$sha" "$baseline" "/evidence/$sha.tgz"
check 301 /catalog_s/
check 301 /catalog_n/
check 200 /o-nas/
check 200 /catalog_n/kontaktnye_linzy/multifokalnye/
for path in /catalog_n/multifokalnye /catalog_n/multifokalnye/ /o-nas; do
  target=/catalog_n/kontaktnye_linzy/multifokalnye/
  if [[ "$path" == /o-nas ]]; then target=/o-nas/; fi
  check 301 "$path?utm_source=a%2Bb"
  curl -fsSI "$O100_SMOKE_ORIGIN$path?utm_source=a%2Bb" | tr -d '\r' |
    grep -Fxq "Location: https://optika100.com$target?utm_source=a%2Bb"
done
check 301 '/catalog_s/kontaktnye_linzy_/biofinity_6_sht/?utm_source=rehearsal'
curl -s -D /tmp/headers -o /dev/null "$O100_SMOKE_ORIGIN/catalog_s/kontaktnye_linzy_/biofinity_6_sht/?utm_source=rehearsal"
grep -q '/catalog_s/kontaktnye_linzy_/prozrachnye/biofinity_6_sht/?utm_source=rehearsal' /tmp/headers
curl -s -D /tmp/headers -o /dev/null "$O100_SMOKE_ORIGIN/blog/pochemyMi.php/?cutover_probe=1"
grep -Fq 'Location: https://optika100.com/o-nas/?cutover_probe=1#pochemu-my' /tmp/headers || { cat /tmp/headers; exit 1; }
check 301 '/catalog_s/linzy_dlea%20ochkov/'
check 301 '/catalog_s/linzy_dlea%20ochkov?utm_source=rehearsal'
curl -s -D /tmp/headers -o /dev/null "$O100_SMOKE_ORIGIN/catalog_s/linzy_dlea%20ochkov?utm_source=rehearsal"
grep -Fq 'Location: https://optika100.com/catalog_s/linzy_dlya_ochkov/?utm_source=rehearsal' /tmp/headers || { cat /tmp/headers; exit 1; }
check 404 '/catalog_s/linzy_dlea%20ochkov/unrelated/'
check 301 /catalog_s/linzy_dlya_ochkov/detskie/zeiss_myocares_1_59_dv_kids_uv_ot_10_let/
curl -s -D /tmp/headers -o /dev/null "$O100_SMOKE_ORIGIN/catalog_s/linzy_dlya_ochkov/detskie/zeiss_myocares_1_59_dv_kids_uv_ot_10_let?utm_source=rehearsal"
grep -Fq 'Location: https://optika100.com/catalog_s/linzy_dlya_ochkov/detskie/zeiss_myocare_s_1_59_duravision_kids_uv_ot_10_let/?utm_source=rehearsal' /tmp/headers || { cat /tmp/headers; exit 1; }
check 200 '/catalog_s/linzy_dlya_ochkov/'
grep -q SPECTACLE-CATALOG /tmp/response
check 200 '/catalog_s/linzy_dlya_ochkov/?lensQuery=model%3Amyopilux-plus'
grep -q REACT /tmp/response
check 404 /catalog_s/kontaktnye_linzy_/biofinity_6_sht/unrelated/
curl -s -H 'Authorization: Bearer rehearsal' "$O100_SMOKE_ORIGIN/api/store/csrf.php?auth=1" | grep -q 'Bearer rehearsal'
check 200 /catalog_s/opravy/deep-product/
grep -q DEEP-SPB /tmp/response
check 200 /catalog_n/opravy/deep-product/
check 200 /assets/test-hash.js
check 200 '/basket/?legacy=1'
grep -q BASKET /tmp/response
check 404 /o100_frontend_current/index.html
check 404 /%6f100_frontend_current/index.html
check 404 /o100_frontend_assets/test-hash.js
check 404 /unknown-path/
for path in /404 /404/ /404.html /404.php; do
  check 404 "$path"
  grep -q REACT /tmp/response
done
check 404 /catalog_s/opravy/unknown-product/
# Проверяем прежние ошибочные редиректы, query, отсутствие завершающего слеша и пробел.
while IFS= read -r path; do
  check 404 "$path"
  check 404 "$path?routing_probe=1"
  check 404 "${path%/}"
done < <(php -r '$m=json_decode(file_get_contents("/frontend/deploy/reviewed-legacy-redirects.json"),true); foreach($m["paths"] as $p) echo str_replace(" ","%20",$p),"\n";')
restored="$root/o100_frontend_current/catalog_s/kontaktnye_linzy_/prozrachnye/air_optix_aqua_6_sht"
mkdir -p "$restored"
printf '%s\n' 'RESTORED_PRODUCT' > "$restored/index.html"
check 200 /catalog_s/kontaktnye_linzy_/prozrachnye/air_optix_aqua_6_sht/
grep -q RESTORED_PRODUCT /tmp/response
rm "$restored/index.html"
baseline=$(sha256sum "$root/.htaccess" | cut -d' ' -f1)
if O100_TEST_FAIL_AFTER_SWAP=1 bash /frontend/deploy/update-routing.sh "$root" "$sha" "$baseline" aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa; then exit 1; fi
[[ "$(sha256sum "$root/.htaccess" | cut -d' ' -f1)" == "$baseline" ]]
bash /frontend/deploy/update-routing.sh "$root" "$sha" "$baseline" bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
[[ "$(cat "$root/o100_frontend_current/.release-sha")" == "$sha" ]]
echo 'PASS: 31 reviewed legacy paths return direct 404 with query/slash variants; restored static product returns 200; routing-only rollback and update preserve frontend'
cp "$root/.htaccess" /evidence/react.htaccess
# Несовместимый tar обязан остановить выпуск до staging, не меняя указатель и routing.
mkdir /tmp/incompatible-tar
printf '%s\n' '#!/usr/bin/env bash' 'echo "incompatible tar fixture" >&2; exit 2' > /tmp/incompatible-tar/tar
chmod +x /tmp/incompatible-tar/tar
if PATH="/tmp/incompatible-tar:$PATH" bash /frontend/deploy/release.sh deploy "$root" aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa "$(sha256sum "$root/.htaccess" | cut -d' ' -f1)" "/evidence/$sha.tgz"; then exit 1; fi
[[ "$(cat "$root/o100_frontend_current/.release-sha")" == "$sha" ]]
[[ -z "$(find "$root/o100_frontend_releases" -maxdepth 1 -name 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa*' -print)" ]]
cmp /evidence/react.htaccess "$root/.htaccess"
echo 'PASS: incompatible tar rejected before staging; active release and routing unchanged'
sha=3333333333333333333333333333333333333333
make_archive "$sha"
baseline=$(sha256sum "$root/.htaccess" | cut -d' ' -f1)
if O100_TEST_FAIL_AFTER_SWAP=1 bash /frontend/deploy/release.sh deploy "$root" "$sha" "$baseline" "/evidence/$sha.tgz"; then exit 1; fi
[[ "$(readlink "$root/o100_frontend_current")" == "$root/o100_frontend_releases/2222222222222222222222222222222222222222" ]]
cmp /evidence/react.htaccess "$root/.htaccess"
check 200 /assets/test-hash.js
echo 'PASS: Apache redirects, deep links, private paths, native routes, 404, first and subsequent automatic rollback'

sha=4444444444444444444444444444444444444444
make_archive "$sha"
baseline=$(sha256sum "$root/.htaccess" | cut -d' ' -f1)
bash /frontend/deploy/release.sh deploy "$root" "$sha" "$baseline" "/evidence/$sha.tgz"
[[ "$(stat -c %i "$root/o100_frontend_current/index.html")" == "$(stat -c %i "$root/o100_frontend_releases/2222222222222222222222222222222222222222/index.html")" ]]
[[ "$(cat "$root/o100_frontend_releases/2222222222222222222222222222222222222222/.release-sha")" == 2222222222222222222222222222222222222222 ]]
bash /frontend/deploy/release.sh rollback "$root"
[[ "$(readlink "$root/o100_frontend_current")" == "$root/o100_frontend_releases/2222222222222222222222222222222222222222" ]]
cmp /evidence/react.htaccess "$root/.htaccess"
echo 'PASS: manual React-to-React rollback restores the previous release'

bash /frontend/deploy/release.sh rollback "$root"
cmp /evidence/legacy.htaccess "$root/.htaccess"
[[ ! -L "$root/o100_frontend_current" ]]
check 200 /assets/test-hash.js
check 200 /basket/
grep -q BASKET /tmp/response
echo 'PASS: manual rollback after failed update restores legacy; old assets retained'

# Категория отвечает 200, но её настоящая карточка ведёт в 404: выпуск обязан откатиться.
sed -i 's@/deep-product/@/missing-product/@g' /candidate/catalog_n/opravy/index.html
sha=5555555555555555555555555555555555555555
make_archive "$sha"
baseline=$(sha256sum "$root/.htaccess" | cut -d' ' -f1)
if bash /frontend/deploy/release.sh deploy "$root" "$sha" "$baseline" "/evidence/$sha.tgz"; then echo 'Broken product link was accepted' >&2; exit 1; fi
cmp /evidence/legacy.htaccess "$root/.htaccess"
[[ ! -L "$root/o100_frontend_current" ]]
echo 'PASS: broken Novokuznetsk card link automatically restores legacy'

# Дополнительная приёмка выполняется до снятия защиты откатом.
sed -i 's@/missing-product/@/deep-product/@g' /candidate/catalog_n/opravy/index.html
printf '%s\n' '<?php throw new RuntimeException("injected acceptance failure");' > /tmp/fail-acceptance.php
sha=6666666666666666666666666666666666666666
make_archive "$sha"
baseline=$(sha256sum "$root/.htaccess" | cut -d' ' -f1)
if O100_ACCEPTANCE_SCRIPT=/tmp/fail-acceptance.php bash /frontend/deploy/release.sh deploy "$root" "$sha" "$baseline" "/evidence/$sha.tgz"; then exit 1; fi
cmp /evidence/legacy.htaccess "$root/.htaccess"
[[ ! -L "$root/o100_frontend_current" ]]
echo 'PASS: extended acceptance failure automatically restores legacy'

# Имитируем отдачу старого robots перед управляемым блоком.
printf '%s\n' 'User-agent: *' 'Disallow: /catalog_n/' > "$root/shadow-robots.txt"
sed -i '/RewriteEngine On/a RewriteRule ^robots.txt$ /shadow-robots.txt [END]' "$root/.htaccess"
cp "$root/.htaccess" /evidence/shadow.htaccess
sha=7777777777777777777777777777777777777777
make_archive "$sha"
baseline=$(sha256sum "$root/.htaccess" | cut -d' ' -f1)
if bash /frontend/deploy/release.sh deploy "$root" "$sha" "$baseline" "/evidence/$sha.tgz"; then echo 'Shadow robots was accepted' >&2; exit 1; fi
cmp /evidence/shadow.htaccess "$root/.htaccess"
[[ ! -L "$root/o100_frontend_current" ]]
cp /evidence/legacy.htaccess "$root/.htaccess"
echo 'PASS: shadowing public robots automatically restores legacy'

# Точечный выпуск повторно использует готовые страницы и проваливается при дрейфе.
while IFS= read -r -d '' file; do
  html=$(cat "$file")
  printf '<!doctype html><html><head><script type="module" src="/assets/test-hash.js"></script></head><body>%s</body></html>\n' "$html" > "$file"
done < <(find /candidate -name '*.html' -type f -print0)
parent=8888888888888888888888888888888888888888
make_archive "$parent"
baseline=$(sha256sum "$root/.htaccess" | cut -d' ' -f1)
bash /frontend/deploy/release.sh deploy "$root" "$parent" "$baseline" "/evidence/$parent.tgz"
baseline=$(sha256sum "$root/.htaccess" | cut -d' ' -f1)
cp "$root/.htaccess" /evidence/toolbar.htaccess
printf '%s\n' 'Пауза 1С' > /var/www/.o100-1c-catalog-paused
mkdir -p "$root/bitrix/admin"
printf '%s\n' '<?php echo "failure";' > "$root/bitrix/admin/1c_exchange.php"
printf '%s\n' '<?php header("Content-Type: application/json"); if(isset($_GET["productId"])) http_response_code(403); else echo "{\"isAdmin\":false}";' > "$root/api/store/admin_shortcuts.php"
php <<'PHP'
<?php
$root='/var/www/html';
$file=$root.'/o100_frontend_current/release-manifest.json';
$m=json_decode(file_get_contents($file),true);
$m['catalogFingerprint']=str_repeat('f', 64);
$m['routeCount']=5;
$m['inventorySha256']=str_repeat('1',64);
$m['inventoryGeneratedAt']='2026-11-19T00:00:00Z';
$m['retiredPaths']=[];
$m['queryAcceptancePaths']=[];
$m['acceptancePaths']=['/','/catalog_s/opravy/','/catalog_n/opravy/','/catalog_n/opravy/deep-product/'];
file_put_contents($file,json_encode($m));
$backend=['sha'=>str_repeat('b',40),'files'=>['api/store/admin_shortcuts.php'=>hash_file('sha256',$root.'/api/store/admin_shortcuts.php')]];
file_put_contents('/var/www/.o100-backend-release.json',json_encode($backend));
PHP
export O100_EXPECTED_FRONTEND="$parent" O100_BACKEND_SHA=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
export O100_PARENT_MANIFEST_SHA256=$(sha256sum "$root/o100_frontend_current/release-manifest.json" | cut -d' ' -f1)
export O100_BACKEND_MANIFEST_SHA256=$(sha256sum /var/www/.o100-backend-release.json | cut -d' ' -f1)
export O100_EXPECTED_PAUSE_SHA256=$(sha256sum /var/www/.o100-1c-catalog-paused | cut -d' ' -f1)
export O100_EXPECTED_1C_GUARD_SHA256=$(sha256sum "$root/bitrix/admin/1c_exchange.php" | cut -d' ' -f1)
if O100_TEST_FAIL_AFTER_SWAP=1 bash /frontend/deploy/release.sh deploy-toolbar "$root" 9999999999999999999999999999999999999999 "$baseline"; then exit 1; fi
[[ "$(cat "$root/o100_frontend_current/.release-sha")" == "$parent" ]]
cmp /evidence/toolbar.htaccess "$root/.htaccess"
toolbar=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
bash /frontend/deploy/release.sh deploy-toolbar "$root" "$toolbar" "$baseline"
[[ "$(cat "$root/o100_frontend_current/.release-sha")" == "$toolbar" ]]
cmp /evidence/toolbar.htaccess "$root/.htaccess"
cmp "$root/o100_frontend_releases/$parent/sitemap.xml" "$root/o100_frontend_current/sitemap.xml"
cmp "$root/o100_frontend_releases/$parent/assets/test-hash.js" "$root/o100_frontend_current/assets/test-hash.js"
check 200 /catalog_n/opravy/deep-product/
grep -q 'o100-admin-toolbar-' /tmp/response
echo 'PASS: toolbar-only immutable release preserves routing, assets, sitemap and rollback'

# Выпуск исправления по базовой версии, проверка дрейфа, откат и повтор.
code_sha=dddddddddddddddddddddddddddddddddddddddd
export O100_EXPECTED_FRONTEND=$toolbar
mkdir /evidence/code-client
cp -a "$root/o100_frontend_current/." /evidence/code-client/
printf '%s\n' "$code_sha" >/evidence/code-client/.release-sha
printf '\n<!-- storefront fix -->\n' >>/evidence/code-client/index.html
mkdir -p /evidence/code-client/eye-exams/child
printf '%s\n' '<!doctype html><title>Eye exams</title>' >/evidence/code-client/eye-exams/index.html
printf '%s\n' '<!doctype html><title>Child eye exams</title>' >/evidence/code-client/eye-exams/child/index.html
sed -i '/^<\/urlset>$/i\  <url><loc>https://optika100.com/eye-exams/</loc></url>\n  <url><loc>https://optika100.com/eye-exams/child/</loc></url>' /evidence/code-client/sitemap.xml
php <<'PHP'
<?php
$dir='/evidence/code-client';
$file=$dir.'/release-manifest.json';
$m=json_decode(file_get_contents($file),true,512,JSON_THROW_ON_ERROR);
$m['codeOnly']=['parentSha'=>$m['frontendSha'],'parentManifestSha256'=>hash_file('sha256',$file),'standalonePaths'=>['/eye-exams/','/eye-exams/child/'],
    'routingRedirects'=>['RewriteRule ^catalog_s/legacy\x20fixture/?$ https://optika100.com/eye-exams/child/ [R=301,END]']];
$m['frontendSha']=trim(file_get_contents($dir.'/.release-sha'));
$m['routeCount']+=2;
$m['acceptancePaths'][]='/eye-exams/';
$m['acceptancePaths'][]='/eye-exams/child/';
foreach (['index.html','.release-sha','eye-exams/index.html','eye-exams/child/index.html','sitemap.xml'] as $name) $m['files'][$name]=hash_file('sha256',$dir.'/'.$name);
$m['templateFiles']['deploy/verify-code-only.php']=hash_file('sha256','/frontend/deploy/verify-code-only.php');
file_put_contents($file,json_encode($m));
PHP
mkdir "$root/eye-exams"
if php /frontend/deploy/verify-code-only.php /evidence/code-client "$root"; then exit 1; fi
rmdir "$root/eye-exams"
cp /evidence/code-client/release-manifest.json /evidence/standalone-manifest.json
php -r '$p=$argv[1]; $m=json_decode(file_get_contents($p),true); $m["files"]["sitemap.xml"]=str_repeat("a",64); file_put_contents($p,json_encode($m));' /evidence/code-client/release-manifest.json
if php /frontend/deploy/verify-code-only.php /evidence/code-client "$root"; then exit 1; fi
cp /evidence/standalone-manifest.json /evidence/code-client/release-manifest.json
if O100_TEST_FAIL_AFTER_SWAP=1 bash /frontend/deploy/release.sh deploy-code-only "$root" "$code_sha" "$baseline" /evidence/code-client; then exit 1; fi
[[ "$(cat "$root/o100_frontend_current/.release-sha")" == "$toolbar" ]]
bash /frontend/deploy/release.sh deploy-code-only "$root" "$code_sha" "$baseline" /evidence/code-client
check 200 /
grep -q 'storefront fix' /tmp/response
check 200 /eye-exams/
grep -q 'Eye exams' /tmp/response
check 200 /sitemap.xml
grep -q '<loc>https://optika100.com/eye-exams/</loc>' /tmp/response
check 200 /eye-exams/child/
check 301 '/catalog_s/legacy%20fixture/'
curl -s -D /tmp/headers -o /dev/null "$O100_SMOKE_ORIGIN/catalog_s/legacy%20fixture/?test=1"
grep -Fq 'Location: https://optika100.com/eye-exams/child/?test=1' /tmp/headers
O100_EXPECTED_FRONTEND=$code_sha bash /frontend/deploy/release.sh rollback "$root"
[[ "$(cat "$root/o100_frontend_current/.release-sha")" == "$toolbar" ]]
check 404 /eye-exams/
check 404 '/catalog_s/legacy%20fixture/'
cmp /evidence/toolbar.htaccess "$root/.htaccess"
[[ "$(sha256sum /var/www/.o100-1c-catalog-paused | cut -d' ' -f1)" == "$O100_EXPECTED_PAUSE_SHA256" ]]
if O100_EXPECTED_FRONTEND=$parent bash /frontend/deploy/release.sh deploy-code-only "$root" "$code_sha" "$baseline" /evidence/code-client; then exit 1; fi
echo 'PASS: offline storefront release, standalone HTML and sitemap, collision rejection, rollback and retry'
