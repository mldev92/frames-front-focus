# Обработка фото через OpenRouter

Скрипт `frame-photo-pipeline.mjs` умеет отправлять фото не в OpenAI, а в OpenRouter
(`POST https://openrouter.ai/api/v1/images`). Видеокарта и свой сервер не нужны,
оплата за каждую картинку с баланса OpenRouter.

Модели, которые принимают фото оправы и образец позы:

| Модель | `--model` | Образцов | Цена за кадр |
|---|---|---|---|
| Qwen Image 3 | `qwen/qwen-image-3` | до 3 | от $0.03 |
| Seedream 5.0 Lite | `bytedance-seed/seedream-5-0-lite` | до 14 | от $0.035 |
| Seedream 5.0 Pro (по умолчанию) | `bytedance-seed/seedream-5-0-pro` | до 14 | около $0.09 |

Цены по странице OpenRouter на 16.12.2026, перед запуском сверьте на openrouter.ai.

Модели `openai/...` и `google/...` скрипт через OpenRouter не запускает: эти компании закрыли
Россию, а правила OpenRouter (п. 5.7) запрещают использовать такие модели из закрытых стран,
в том числе через VPN. Флаг `--allow-restricted-model` снимает запрет, если скрипт запускают
из страны, где эти модели разрешены.

Промпты совпадают с админкой Bitrix (`o100_photo_pipeline.php`). На проверке 17.12.2026 Qwen
с ними оставлял дужки сложенными и переносил надписи с образца, поэтому по умолчанию стоит
Seedream 5.0 Pro. Мелкий текст и артикул на дужках проверяйте на каждом кадре.

С боевого сервера OpenRouter не открывается (ответ 403), запускайте на своем компьютере.

## Запуск (Windows, PowerShell, из папки репозитория)

Ключ можно положить в `.env.local` строкой `OPENROUTER_API_KEY=sk-or-...` или задать в окне:

```powershell
$env:OPENROUTER_API_KEY = "sk-or-..."
```

Одна оправа, проверка, что ключ и доступ из России работают:

```powershell
npm run photo:pipeline -- --provider openrouter --product "C:\photos\compare-src\frame1.jpg" --out-dir generated\check --only front --force
```

Ответ 403 значит, что OpenRouter или владелец модели не пускает этот аккаунт или страну,
402 значит, что на балансе нет денег.

Вся папка, Seedream и для сравнения Qwen:

```powershell
npm run photo:pipeline -- --provider openrouter --model qwen/qwen-image-3 --product "C:\photos\compare-src" --out-dir generated\compare-qwen --seed 1 --force
npm run photo:pipeline -- --provider openrouter --product "C:\photos\compare-src" --out-dir generated\compare-seedream --seed 1 --force
```

Размер задаётся уровнем `--resolution` (по умолчанию `2K`, у Qwen есть `1K`/`2K`, у Seedream 5.0 Lite `2K`/`4K`, у Seedream 5.0 Pro `1K`/`2K`)
и пропорцией, которую скрипт берёт из `--size` (1536x768 даёт `2:1`). Ровно 1536x768 OpenRouter
не отдаёт: при 2K картинка выйдет около 2048 px по ширине. Формат файла берётся из ответа
(Qwen может вернуть PNG, даже если указан `--format jpeg`).

Стоимость каждого кадра пишется в `*.metadata.json` в поле `usage.cost`.

## Сравнение с OpenAI

Положите старые результаты OpenAI в `generated\compare-openai` (имена как у скрипта:
`<имя-файла>-front.jpg`, `<имя-файла>-angle.jpg`) и соберите лист:

```powershell
node scripts/photo-pipeline-compare.mjs --source "C:\photos\compare-src" --col "OpenAI=generated\compare-openai" --col "Qwen=generated\compare-qwen" --col "Seedream=generated\compare-seedream" --out generated\compare.html
```

Откройте `generated\compare.html`, выберите в каждой строке лучший вариант, отметьте негодные
и нажмите «Скачать CSV».

Свой сервер с Qwen на арендованной видеокарте (`qwen-server/`) остаётся запасным вариантом.
