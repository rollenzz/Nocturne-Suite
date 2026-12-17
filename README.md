# Nocturne Suite 0.1.0 — Time Awareness

Первый модуль для SillyTavern (Chat Completion). Скрытый временной контекст, без дополнительных запросов к модели и без изменения истории.

## Установка
1. Extensions → Install Extension → `https://github.com/rollenzz/Nocturne-Suite`.
2. Обновите страницу SillyTavern после установки.
3. Откройте личный чат нужного персонажа. Extensions → Nocturne Suite → включите временной контекст и использование для текущей карточки. По умолчанию обе опции отключены.
4. В пресете Nocturne отключите `11 · Local clock` и `12 · Idle context [experimental]`, чтобы избежать двойного контекста.
5. Нажмите «Проверить контекст без API» и раскройте диагностику.

Обновления: Extensions → Manage Extensions → Update для Nocturne Suite, затем обновите страницу. Настройки хранятся штатными средствами ST, отдельно от кода.

## Поведение
- Текущие дата, время, день недели и UTC-offset берутся с устройства, на котором открыт интерфейс ST.
- Интервалы рассчитываются по меткам переписки; стартовое приветствие не считается свидетельством отсутствия пользователя.
- Не более шести скрытых меток смены дней и пауз от трёх часов в пределах последних 60 реплик. Разметку можно выключить.
- Привязка к файлу аватара карточки; группы не поддерживаются. Chat Completion: normal, regenerate, swipe. В технических запросах модуль не активируется.
- Нет дополнительной генерации, визуальных элементов в чате или отдельной базы данных. Контекст передаётся текущему API в обычном запросе.

## Проверка
`TZ=Europe/Moscow node --test tests/*.test.js` — тесты вычислений и имитации API ST. Реальная установка и генерация через Gemini требуют проверки на пользовательской сборке.

Документация ST: https://docs.sillytavern.app/for-contributors/writing-extensions/

## Memory System 0.2.0-alpha.1
Ручной тест: откройте личный чат с Chat Completion, остановите генерацию, откройте Nocturne Suite → Memory System → «Проанализировать последние 50 сообщений». Используется активная модель и один отдельный платный запрос. Проверьте предлагаемые записи, затем нажмите «Сохранить в лорбук». Создаётся отдельный World Info, привязанный к карточке как дополнительный лорбук. Точный дубликат не добавляется. Редактирование сохранённых записей доступно в штатном World Info. Автоматическая обработка, смысловое объединение и обновления существующих записей пока не включены. Не запускайте параллельно другие генерации или редактирование лорбука. Time Awareness сохранён.

## 0.2.0-alpha.1.2 — панель Nocturne
Волшебная палочка → Nocturne Suite (или кнопка в Extensions). Вкладки «Память» и «Время». Память: выберите существующий лорбук Nocturne для текущей карточки, проверьте архив, проанализируйте переписку или импортируйте ранее полученный JSON в исходном чате. Отредактируйте карточки и подтвердите сохранение. Серверное чтение подтверждает запись, штатный World Info обновляется. Автоматический анализ пока отключён. Проверены синтаксис, валидация и имитация сохранения; живой тест ST необходим.

## 0.2.0-alpha.2 — автоматическая память
В панели Nocturne → Память включите автопамять для нужной карточки. По умолчанию выключено. Обрабатываются первые 50 ещё необработанных реплик текущего личного чата после завершения генерации, активной моделью ST. Ручной анализ может обработать меньший пакет. Успешный пустой результат тоже продвигает курсор. После обновления со старой версии счёт начинается с начала чата; можно явно пропустить старые сообщения кнопкой новой точки отсчёта. Изменение обработанного префикса истории или ошибка при автоанализе отключают автоматический режим. Сохранение проверяется серверным чтением. Обновление существующей записи требует UID и пользовательского источника; записи, вручную отредактированные в Nocturne, блокируются от автообновлений. Отключённые записи не обновляются; точное удалённое содержание не создаётся повторно. Семантическая дедупликация зависит от модели. Промпт усилен правилами значимости. Исправлена вёрстка пункта в меню расширений. Проверена логика и синтаксис, живой тест автоматической генерации необходим. Не запускайте одновременно ручное редактирование World Info или генерацию из другой вкладки.

## 0.3.0-alpha.1 — Календарь
Исправлен пункт Nocturne в меню волшебной палочки: класс иконки с pointer-events:none больше не применяется ко всей строке. Новая вкладка «Календарь» содержит события с датой и необязательным временем, редактирование/удаление, отметку выполнения, локальные напоминания в открытой Tavern и историю менструаций (только начало/окончание). Средняя длина рассчитывается по последним шести интервалам между началами; до появления истории используется ручная длина, по умолчанию 28. Прогноз приблизительный. Данные хранятся в extensionSettings на сервере ST, отдельно от лорбука. Для каждой карточки передача событий на сегодня/завтра и цикла включается независимо, по умолчанию выключена; отдельное событие также можно сделать личным. Контекст добавляется только при обычной генерации, regenerate или swipe, без отдельного запроса к API. Напоминания проверяются каждые 30 секунд, при открытии и возврате во вкладку; закрытый браузер не получает уведомлений. Проверки вычислений и имитации инъекции прошли; интерфейс и реальная генерация требуют проверки. Память и её счётчик не мигрируются.

## 0.4.0-alpha.1 — Stickers
Вкладка «Стикеры» содержит 25 названий Grumpy Crow из каталога Love and Deepspace Wiki. Изображения не включены: импортируйте собственные GIF/WebP/PNG (до 4 МБ каждый) пакетом по названиям или через отдельную карточку. Хранятся в IndexedDB данного браузера; при смене браузера или адреса Tavern требуется повторный импорт. Включение отдельно для каждой карточки; после импорта появляется кнопка рядом с полем ввода. Выбор вставляет маркер [STICKER:id] в поле, отправка штатной кнопкой. При обычном запросе модели передаются лишь названия/предварительные значения доступных стикеров; DOM отображает анимацию, история не переписывается. Никаких внешних запросов при переписке и отдельной генерации. Проверены логика и синтаксис, реальный браузерный импорт и отображение требуют проверки. Исходные файлы Wiki не получены; визуальные значения пока предварительны. Финальная полировка: естественная переписка без ложных обещаний реальных действий, отсутствие недоказанных медицинских выводов, раздельное устранение утечки рассуждений API.

## 0.4.0-alpha.2 — composer-only stickers
Вкладка стикеров удалена из общего окна. Откройте смайлик рядом с вводом текста, раскройте настройку набора и нажмите «Загрузить оригиналы с Wiki». Загрузка запрашивает список файлов Grumpy Crow через публичный MediaWiki API, проверяет GIF и сохраняет только недостающие файлы в IndexedDB. Реальный сетевой запрос к Wiki из браузера пока не проверен; при блокировке CORS доступен пакетный импорт. Включение для карточки можно отключить в той же панели. При переписке используются только загруженные локальные файлы. Существующие записи, календарь и настройки времени не изменяются.

## 0.4.0-alpha.3 — bundled Grumpy Crow
Вместо импортов и загрузчика Wiki используется один локальный файл `grumpy-crow.json` в корне расширения. Он должен содержать 24 оригинальных GIF в формате `{version:1,images:{id:base64}}`. Файл поставляется отдельно: положите его в корень репозитория один раз (только если разрешено распространять изображения) или в локальную папку расширения для личного использования. После установки файла обычный Update доставляет набор на сервер Tavern, браузер получает его с того же origin. Никаких внешних запросов, IndexedDB, отдельных настроек или вкладки. Смайлик показывается для карточок, привязанных к Time Awareness, либо ранее включённых для стикеров. При выборе вставляется маркер; отправка обычной кнопкой. Если файл отсутствует, панель сообщает об этом, справочник модели не отправляется. Feather Bloom исключён. Оригинальные GIF сохранены без изменений; смысловые описания составлены по кадрам. Проверены логика и синтаксис; браузерная проверка ещё нужна.

## 0.4.0-alpha.4 — fix missing sticker pack
The repository already contains `Grumpy_Crow_.zip`, so Nocturne now reads that exact local archive instead of expecting `grumpy-crow.json`. No extra file or manual import is needed. Native browser DecompressionStream extracts GIFs in memory, checks file sizes and CRC32, and creates local object URLs. The original archive's Git blob matches the user's supplied archive; all 24 extracted GIFs were compared byte-for-byte against the earlier JSON pack in Node 22. Browser/Tavern integration has not yet been tested. Requires a modern browser supporting deflate-raw decompression.

## 0.4.0-alpha.5 — follow-up and sticker layout
For a card bound in Time Awareness, a normal generation when the latest real message belongs to the character receives a hidden instruction to send a distinct follow-up, without repeating the prior turn. No changes to stored history and no additional API calls. Leave Send if empty blank and disable Send to Continue to generate a new message rather than extend the previous one. Sticker markers are appended at the end of the composer; rendering moves recognized stickers after all text, regardless of model formatting. Existing messages are not rewritten. Logic checks passed; browser and model behavior need live verification. Theme prototype remains separate custom CSS.

## 0.4.0-alpha.6 — empty send follow-up
For normal generation after a character message in a bound chat, add both a system instruction and an ephemeral user-role control request at depth zero (not a saved user message). Both are cleared before subsequent generation or on chat change. No extra API call. This addresses models that repeat the prior answer when a normal request has no fresh user turn. Native empty-send settings remain unchanged. Unit checks verify role and cleanup; actual model behavior needs testing.

## 0.5.0-alpha.1 — Messenger appearance
A per-card visual mode, enabled by default for cards bound in Time Awareness. Appearance tab controls the mode, avatars (off by default), message animation and user/character/background colors. User messages are left-aligned (#551616), character messages right-aligned (#303033), background #141416. Bubbles wrap the entire message including trailing stickers. Native message editing, actions and swipe controls remain available. Nocturne dashboard and sticker picker use rounded dark surfaces, segmented tabs and switches. New message animations respect reduced-motion preferences. Remove previous experimental Custom CSS manually before using this theme. Tested configuration and mock class updates; actual browser layout and animation need live verification. No memory, calendar or API changes.

## 0.5.0-alpha.2 — compact messenger
User bubbles are right-aligned, character bubbles left-aligned. Names and timestamps are hidden; tap a bubble to reveal native message actions and collapsed reasoning controls. Avatars remain optional. Native swipe buttons and counter are positioned within the bubble using measured bounds, with reserved space when visible; their original handlers and DOM parents are preserved. Composer uses aligned controls, a rounded textarea without manual resize handle and a circular send arrow. Nunito is bundled locally in CSS under its original SIL OFL 1.1 license (see fonts/OFL-Nunito.txt); no external font requests. Colors and settings are retained. Mock DOM and static checks passed; live mobile layout and click behavior need verification.

## 0.5.0-alpha.3 — empty send and circular send button
The normal empty-send flow is captured before Tavern clears the input, checked against the unchanged active chat during the generation interceptor, and receives one transient user-role request at the end of GENERATE_AFTER_DATA's assembled prompt. CHAT_COMPLETION_SETTINGS_READY verifies the final message in client-side API parameters. The Time tab reports the last check without storing or displaying conversation content. No persistent chat mutations, additional API calls, or automatic retries. Native continue, swipe, regenerate, automatic triggers and dry runs are excluded. The send button uses fixed 36x36 geometry with centered icon. Existing malformed model responses are not automatically cleaned up; reasoning returned as ordinary text is a separate issue. Six logic tests (31 assertions) passed in an isolated JS test harness. Actual Gemini response behavior and mobile rendering require live verification.

## 0.5.0-alpha.4 — empty-send swipe context
When the last two actual chat rows are character messages in a bound personal chat, a newly generated swipe of the last row gets a virtual user turn requesting an alternative follow-up after the preceding character message. The replaced candidate remains excluded by SillyTavern itself. Ordinary swipes after user messages, initial greeting, and selecting already generated candidates are unchanged. Consecutive character rows are used as a heuristic, including old chats; no stored message or metadata migration. Diagnostic in Time tab distinguishes empty send and follow-up swipe. Eight tests (47 assertions) passed in isolated JS harness; live model output remains unverified. No automatic retries or reasoning stripping.
