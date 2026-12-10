#!/usr/bin/env bash
# Скачивает только что загруженную копию выпусков и распаковывает её для сверки.
# Служба артефактов не сразу показывает новый артефакт: download-artifact без повторов
# иногда получал «No artifacts found», и очистка старых выпусков не выполнялась.
set -Eeuo pipefail
id="$1"
digest="$2"
destination="$3"
[[ "$id" =~ ^[0-9]+$ && "$digest" =~ ^[a-f0-9]{64}$ ]]
zip=$(mktemp)
trap 'rm -f -- "$zip"' EXIT
url="$GITHUB_API_URL/repos/$GITHUB_REPOSITORY/actions/artifacts/$id/zip"
for delay in 5 10 20 40 60 0; do
  # curl не передаёт Authorization на чужой хост после перенаправления.
  if curl --fail --silent --show-error --location --max-time 900 \
      -H "Authorization: Bearer $GH_TOKEN" --output "$zip" "$url" \
      && printf '%s  %s\n' "$digest" "$zip" | sha256sum --check --status; then
    python3 -m zipfile -e "$zip" "$destination"
    exit
  fi
  echo "Копия $id пока не скачана или не совпадает с загруженной." >&2
  sleep "$delay"
done
exit 1
