# Qwen-сервер для frame-photo-pipeline

Проще начать с OpenRouter без своего сервера: см. [../OPENROUTER.md](../OPENROUTER.md).
Этот сервер нужен, только если OpenRouter не подойдёт.

Замена OpenAI для обработки фото оправ. Сервер принимает тот же запрос, что
`POST /v1/images/edits` у OpenAI, но считает картинку открытой моделью
Qwen-Image-Edit-2511 (лицензия Apache 2.0) на своей видеокарте. Аккаунт
OpenAI не нужен, поэтому сервер можно поставить и в России.

Скрипт `scripts/frame-photo-pipeline.mjs` переключается на него одним
параметром `--base-url`. Ключ OpenAI на этот сервер не отправляется: скрипт
берёт токен из `PHOTO_PIPELINE_TOKEN`.

## Видеокарта

- Проще всего: одна карта на 80 ГБ (A100 80GB или H100). Модель bf16 целиком
  помещается в память.
- Карта на 48 ГБ: запускать с `QWEN_CPU_OFFLOAD=1`, будет заметно медленнее.
- Модель при первом запуске скачивается с Hugging Face, это несколько десятков ГБ,
  нужен диск с запасом.

## Запуск (Linux, Ubuntu с драйвером NVIDIA)

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install torch --index-url https://download.pytorch.org/whl/cu124
pip install -r requirements.txt
export QWEN_SERVER_TOKEN="$(python3 -c 'import secrets;print(secrets.token_urlsafe(24))')"
echo "$QWEN_SERVER_TOKEN"   # сохрани, он нужен на ноутбуке
uvicorn server:app --host 0.0.0.0 --port 8000
```

Проверка: `curl http://<адрес-сервера>:8000/health`.

Настройки: `QWEN_STEPS` (по умолчанию 40), `QWEN_TRUE_CFG` (4.0),
`QWEN_CPU_OFFLOAD=1`, `QWEN_MODEL`.

## Сравнение с OpenAI (PowerShell на ноутбуке)

1. Сложи 10–20 исходников в одну папку, например `C:\photos\compare-src`.
2. Если результатов OpenAI по ним ещё нет, прогони их через OpenAI (из Молдовы
   это работает):
   ```powershell
   npm run photo:pipeline -- --product "C:\photos\compare-src" --out-dir generated\compare-openai --seed 1 --force
   ```
3. Те же исходники через Qwen:
   ```powershell
   $env:PHOTO_PIPELINE_TOKEN = "<токен с сервера>"
   npm run photo:pipeline -- --product "C:\photos\compare-src" --out-dir generated\compare-qwen --base-url http://<адрес-сервера>:8000/v1 --seed 1 --force
   ```
4. Лист сравнения:
   ```powershell
   node scripts/photo-pipeline-compare.mjs --source "C:\photos\compare-src" --a generated\compare-openai --b generated\compare-qwen --out generated\compare.html
   ```
   Открой `generated\compare.html`, оцени каждую строку и нажми «Скачать CSV».

После сравнения выключи или удали сервер в панели аренды, чтобы не платить за простой.
