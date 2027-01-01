## 0.28.2

Если два последних ответа персонажа были развёрнутыми, а входящая реплика короткая, Evening с блоком ритма получает просьбу ответить одним коротким сообщением. Готовый текст не обрезается.

## 0.28.1

Строка фото больше не остаётся в тексте ответа. Каждый новый вариант ответа, включая свайп и перегенерацию, может получить свой снимок в пределах месячного лимита. Если лимит исчерпан, Nocturne сообщает об этом.

## 0.28.0

Фото через действующий профиль Naistera в SillyImages. Учитывается выбранная модель и её поддержка портретов.

## 0.27.1

Фото для переписки используют встроенный промпт съёмки на iPhone. Селфи и кадр от первого лица учитывают положение камеры и свет в сцене.

## 0.27.0

Восстановление диапазона памяти по дате сообщения, доставка фото Electron Hub в формате base64, учёт доставленных вложений и прямые просьбы о фото.

# История версий

## 0.26.4 · Запросы фото к Electron Hub

Nocturne проверяет доступные методы модели перед генерацией. Запрос передаёт описание и, при редактировании, одно изображение. Ошибка сервиса показывается вместе с HTTP-кодом. Новая реплика после ошибки может запросить кадр без ожидания 12 сообщений.

## 0.26.3 · Автоматическая доставка фото

Описание кадра может идти сразу после PHONE_PHOTO. При открытии разрешённого чата расширение подхватывает необработанный снимок в выбранном варианте последнего ответа. Кнопка восстановления убрана.

## 0.26.2 · Фото в новом варианте ответа

Свайп и перегенерация получают сведения о возможности вложить кадр. Одна исходная реплика допускает одну попытку у провайдера. Раздел фото показывает ошибку доставки или номер варианта с сохранившимся описанием кадра.

## 0.26.1 · Доставка фото

Описание кадра внутри скобок и после них распознаётся в новых ответах. Если в последнем ответе осталась служебная строка, фото можно получить в разделе «Оформление → Фото в переписке».

## 0.26.0 · Спонтанные фото

- В «Оформлении» можно выбрать портрет карточки и разрешить новые снимки в переписке через SillyImages и Electron Hub.
- Селфи используют сохранённый портрет. Для снимка окружающих предметов достаточно описания.
- Лимит запросов общий для разрешённых чатов. Свайпы могут показывать уже готовый снимок.

## 0.25.2 · Завершение разговора

- При обычном ответе и подтверждённом продолжении расширение передаёт предпочтение собеседницы в начальном системном блоке. Повод предложить отдых дают её желание, просьба или договорённость.
- При запросе другого варианта расширение также замечает совпадения с концовками более ранних выбранных ответов. Модель получает просьбу пересмотреть такую концовку. В запрос передаётся только сам совет по форме.

## 0.25.1 · Ответ на выбранную реплику

- Подсказка перед входящим сообщением остаётся на месте и при служебных инструкциях после истории.
- Когда оформление мешает обычной цитате, расширение может указать номер абзаца в предыдущей видимой серии. Текст переписки в служебную подсказку не копируется.
- Персонажу предложено сохранять тему эмоциональной реплики до конца ответа. Его прежний совет сам по себе не означает, что собеседнице сейчас нужна помощь.

## 0.25.0 · Любопытство в переписке

- Персонаж может уточнить незнакомую отсылку, понять её по контексту или проверить свою догадку.
- После короткого переспроса расширение даёт место объяснению собеседницы и учитывает выбранную историю при повторной встрече со словом.
- При сборе памяти можно предложить на проверку ваше собственное название или общую шутку. Новых обращений к модели и автоматического сохранения слов нет.

## 0.24.2 · Продолжение разговора

- Убрано постоянное упоминание сна из сводки времени. Фактические часы, даты и паузы сохранены.
- В Evening 3.3 и 3.4 подсказка для прямого ответа перемещена ближе к входящей реплике. В разделе «Время» можно проверить её место в собранном запросе.
- При выразительной реакции мессенджер оставляет больше места её смыслу и пропускает запасные темы. Просьбы и вопросы сохраняют приоритет.

## 0.24.1 · Поддержка в переписке

- В подсказке о времени предложение отдохнуть теперь зависит от желания собеседницы или договорённости.
- В мессенджере появился ориентир для эмоционального отклика, в том числе когда собеседница продолжает разговор после совета.
- При повторе похожих концовок в вариантах прямого ответа меняется подсказка для следующей попытки. Дополнительных вызовов модели нет.

## 0.24.0 · За кадром

- В Evening 3.3 и 3.4 персонаж может подхватить приглашение поболтать без прямого вопроса о нём. Выбор темы остаётся за моделью в том же запросе.
- При выборе мотива учитываются недавняя переписка и варианты текущей реплики. В разговоре можно подхватить игру или вернуться к открытой детали без выдуманного события.
- Старые наборы работают сразу. При следующем обновлении в наборе будет по одному мотиву каждого из шести видов. График и стоимость обновлений сохранены.

## 0.23.1 · Сообщения вдогонку

- Пустая отправка и свайпы продолжения в Evening сохраняют один и тот же смысл. Подсказка пересмотреть прежний ответ теперь относится только к прямым ответам.
- При совпадении начала или содержания черновика с уже отправленным текстом модель получает подсказку перейти к следующей мысли.
- В разделе «Время» виден результат сверки предыдущей реплики в клиентском запросе. Тексты в отметке не сохраняются.

## 0.23.0 · За кадром

- Автообновление мотивов раз в 48 часов по желанию. По умолчанию платная автоматическая генерация выключена.
- Отдельная настройка ночного распорядка по времени устройства. Персонаж остаётся на связи в любые часы.
- Вопрос о персонаже учитывается и при смене темы в конце сообщения. Для равнозначных новых тем учтены варианты текущего ответа. Видно, сколько разных мотивов предложено модели в выбранных вариантах.
- В коротком обмене с Evening 3.3 и 3.4 модель получает подсказку, когда достаточно одного слова.

## 0.22.0 · Ритм и серии

- В разделе «Время» отдельно видны состояние пресета и отметка выбранного варианта. Проверка настроек работает до первого сообщения.
- Отметки новых запросов доступны и при смене моделей Chat Completion. Очистка меток времени осталась ограничена прежними моделями Flash.
- В Evening 3.3 и 3.4 два или три обычных абзаца нового ответа могут отображаться по очереди без специального разделителя. Старые чаты не перезаписываются.
- При повторяющихся длинных вариантах подсказка предлагает выбрать одну мысль, сохраняя возможность ответить подробно по просьбе.

## 0.21.0 · Ритм по смыслу

- В совместимом пресете выбор длины обычного ответа зависит от смысла обмена. Убраны параллельные подсказки рассказать о себе и отвечать по длине входящего текста.
- На повторяющихся свайпах подсказка о серии пропускается даже для коротких вариантов с похожим началом. В разделе «Время» появился индикатор нового режима.
- Старые пресеты сохраняют прежнее поведение.

## 0.20.0 · За кадром

- Личные темы персонажа могут продолжаться через несколько дней, если сохранились в выбранной ветке. Учитываются реплики обеих сторон.
- Выбор между вниманием и спором больше не зависит от числа вопросов подряд.
- В разделе памяти доступен отдельный набор мотивов из карточки. Создание или замена по кнопке требует одного запроса к модели. В обычной переписке нет дополнительных вызовов.
- Приветствия и оклики сохраняют короткий формат. Учитываются только выбранные варианты. Просмотр мотивов скрыт под спойлером.

## 0.19.1 · Первая реплика после перерыва

- Убран вопрос о мотиве исходящего сообщения. После долгого перерыва через начало утра короткое приветствие может занимать весь ход.
- Для приветствия и короткого варианта при повторной генерации отключается параллельная подсказка о выборе темы. Появилась отметка формата в разделе «Время».
- Свайп и перегенерация считают паузу от предыдущего доставленного сообщения. Реакции сохраняют свой отдельный режим.

## 0.19.0 · Ритм переписки и инициатива

- Сверка реплики выполняется до добавления цитат и дат и учитывает изменение регистра первой буквы. Оклик распознаётся и с декоративными символами.
- Подсказка о серии зависит от хода переписки. На коротких входящих и после серии она пропускается. Готовые ответы сохраняются целиком.
- При возобновлении переписки учитываются вопросы персонажа, его сообщения подряд и возможное продолжение общей темы. Учитывается выбранная ветка.
- Свайпы сравниваются локально по началу, повторяющимся словам, длине и встречным вопросам. Дополнительных запросов к модели нет.

## 0.18.0 · Ответ на отдельную реплику

- Короткий жест влево и меню удержания позволяют цитировать одну реплику в серии. Переход по цитате подсвечивает именно её.
- Новые реплики серии появляются по одной через две секунды. Уже полученные варианты открываются без ожидания.
- Мессенджер передаёт местное время недавних реплик и их давность. Добавлены правила о достоверности предположений, смене темы и непрошеных советах.

## 0.17.0 · Серии сообщений

- Модель может отправить до трёх реплик за один ход. При смене варианта вся серия переключается вместе. Содержимое обычных абзацев и старой истории сохраняется.
- Модель видит размер выбранной серии. При подсчёте попыток связаться серия считается одной отправкой.
- Убраны указания разворачивать эпизод и дополнять ответ после паузы из-за его краткости.

## 0.16.0 · Ритм переписки

- Разделены оклик, короткая входящая реплика и развёрнутый разговор. Без словарей прозвищ, шаблонов ответа и обрезки текста.
- После перерыва пустая отправка в Evening даёт персонажу отдельный ход для собственной инициативы. Реакции и короткие паузы сохраняют прежнее поведение.
- Повторные вопросы в конце вариантов учитываются при свайпе. Сверка текста допускает невидимые разделители и разбиение слова на части. При несовпадении доступна общая подсказка о форме.
- Версия и формат текущего варианта доступны в разделе «Время» для прямого подключения Gemini Flash.

## 0.15.0 · Факты отдельно, мышление отдельно

- Расширение сообщает только факты. Указания, что и как писать, убраны из обычных ответов, пустой отправки и реакций.
- Как думать перед ответом, описано в пресете Nocturne Evening 3.0.

## 0.14.4 · Замечает, что ты пропала

- Случайные поводы из 0.14.3 убраны: они уводили в викторины и заставляли забывать прошлый разговор.
- Если от тебя несколько часов нет вестей (три часа и больше), он может это заметить и спросить, всё ли в порядке.
- Короткие паузы больше не считаются пропажей.

## 0.14.3 · Своя инициатива

- Продолжение по пустой отправке больше не крутится вокруг молчания: каждый раз даётся свой повод, свайпы меняют его по кругу.
- В обычных ответах ему напомнено, что разговор двигает и он.

## 0.14.2 · Шахматы без призраков

- Модель получает список фигур словами и не должна вспоминать снятые.
- Пока партия идёт, возможные ходы и проверенный вариант передаются при любой формулировке; подсказывает он только по просьбе.
- В режиме обучения сам даёт совет, когда позиция очень невыгодная.

## 0.14.1 · Короче и без зацикливания

- Персонаж отвечает соразмерно сообщению и не тянет уже сыгранную шутку.

## 0.14.0 · Живой собеседник

- Убраны угадывание настроения по фразам, сценарии утешения и давления, готовые замыслы для инициативы и сворачивание старых реплик.
- Модель получает факты о паузе, сообщениях без ответа и реакциях, а эмоции и реакцию выбирает сама.
- Шрифт вынесен в WOFF2, удалён неиспользуемый код, шаги подготовки запроса изолированы друг от друга.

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

## 0.5.0-alpha.5 — new conversational moves and compact timestamps
Empty-send and follow-up swipe requests explicitly close the previous topic for this turn and ask for a different conversational move, rather than a paraphrase or another answer to the same user message. New swipe candidates use alternating directions based on the swipe index. Ordinary response swipes are unchanged. The theme displays local HH:mm below each bubble from the stored message timestamp, with an optional Appearance switch (on by default); missing timestamps are omitted. Nine follow-up tests (56 assertions) and five timestamp/default assertions passed in an isolated JS harness. Live Gemini behavior and mobile layout remain unverified. No extra API calls or history rewriting.

## 0.5.0-alpha.6 — recurring schedule and generation controls
Calendar now includes «Евино расписание», editable weekly time intervals with individual sharing and a separate per-character opt-in. Local weekday and time determine active intervals; overnight intervals supported. Only active authorized intervals are passed to the existing calendar context, as plans rather than proof of actual activity. No additional requests or scheduled messages. Existing calendars migrate by initializing an empty routines array. Native stop button uses the same fixed 36x36 geometry as send, preserving native visibility and click handler. While the native stop control is visible, the messenger hides transient swipe controls and restores their docking afterward. Seventeen isolated logic/static checks passed; live mobile rendering and model behavior require verification.

## 0.5.0-alpha.7 — rare sticker reactions
Text is the default. The sticker prompt examines the effective generation history, including swipes, and asks for text only when any of the previous four character messages contains a sticker. During this cooldown the full marker catalog is omitted, but meanings of recent user stickers remain available. Direct requests for stickers override the cooldown. Ordinary emoji are discouraged as habitual decoration. This is a prompt-level policy, not a hard output filter; chat history and manual stickers are unchanged. Five sticker tests (50 assertions) passed in an isolated JS harness; live model compliance is not verified.

## 0.5.0-alpha.8 — upcoming calendar plans
Authorized unfinished calendar events now cover today and the next seven days inclusive, up to 30 nearest events. The model receives explicit dates, weekdays, and days remaining; unspecified times remain null. The existing per-character event sharing switch is retained, with a count of eligible events displayed below it. Private, completed, and past events remain excluded. Seven calendar tests (42 assertions) passed in an isolated JS harness. Live model response is unverified. No additional API requests or history changes.

## 0.5.0-alpha.9 — DeepSeek diagnostic
The Time tab offers an opt-in one-shot local diagnostic of the next native DeepSeek nonstreaming request. It reports client-side reasoning settings, sizes of content and reasoning_content, exact duplicated-prefix and tag checks, and up to 600 characters of raw content returned by the Tavern backend. No extra API calls, request mutation, stored logs or response filtering. Temporary fetch observation is removed after one matching request, cancellation or two minutes. Classification tests passed; actual mobile capture and server-to-provider payload not verified.

## 0.5.0-alpha.10 — emotionally coherent follow-ups
Empty-send and follow-up swipe prompts now preserve the emotional tone and develop the current moment without paraphrasing the previous reply. Topic shifts are optional only in casual conversation when the previous topic is exhausted. Swipe variation is conditional on context, not a forced topic switch. No additional API calls, changes to stored chat, or changes to ordinary responses. Nine tests (70 assertions) passed in an isolated JS harness; model compliance remains to be verified in live conversation.

## 0.6.0-alpha.1 — Music Sharing
Optional module for personal, non-commercial Spotify use. In Nocturne → Appearance → Music Sharing, enable cards, register the displayed exact Redirect URI in your own Spotify Developer Dashboard app (Web API), enter its Client ID and connect through Authorization Code with PKCE. Spotify Personal tier requires the app owner to have Premium. No Client Secret required. Use the same browser tab and local origin; tokens are in sessionStorage, the public Client ID in localStorage. Disconnect clears local tokens, client ID and in-memory cache; revoke access in Spotify account settings if desired. Direct open.spotify.com track/album/playlist links and `[MUSIC: track | Artist | Title]` / `[MUSIC: album | Artist | Title]` resolve into clickable cards. Exact title/artist matches are required for recommendations; otherwise the search opens. Catalog requests are limited to cards near the viewport; results are cached in memory for 10 minutes, never written to chat history or injected into any model prompt. Enabling sends visible music queries/IDs to Spotify. No playback SDK or automatic playing. App opening depends on OS link handling; short redirect links are not supported. Spotify mark from Font Awesome Free 6.7.2 (CC BY 4.0, attribution in assets/spotify.svg); album art displayed unchanged. Four Node.js parser/matching tests passed on source matching the published Git blob. Actual Spotify OAuth, API access, mobile rendering and deep links are not verified.

## 0.6.0-alpha.2 — restore messenger theme after reload
Reconcile saved per-card theme classes during scheduled layout, native message events, page focus and visibility changes, including bounded startup retries. Appearance now includes a non-destructive reapply button and CSS presence status. Existing colors, explicit off settings and Spotify authentication are unchanged. Ten mock DOM/static checks passed; the exact cause of the reported mobile reload issue and live Android rendering remain unverified.

## 0.6.0-alpha.3 — music preview recovery
Direct Spotify links can resolve title and thumbnail through the official public oEmbed endpoint if Web API authorization is missing or the catalog request fails. Recommendations still require the Web API for exact catalog search. Visible cards are hydrated immediately when near the viewport; pending and failed lookups now show their status, and Appearance → Music Sharing offers a manual reload button and session/lookup diagnostics. Existing Spotify metadata remains display-only and is not sent to the LLM. Seven mocked checks passed; live OAuth, oEmbed/CORS and mobile rendering are not verified. No theme changes.

## 0.6.0-alpha.4 — independent music context
When Music Sharing is enabled in a bound personal chat, up to two recent user-supplied canonical Spotify track/album URLs are looked up independently through MusicBrainz before generation. Only MusicBrainz core titles and artist credits, with their exact source URL and MBID, are passed to the existing LLM request. Spotify API and oEmbed metadata remain display-only. No chat text or Spotify credentials are sent to MusicBrainz. The browser request queue limits calls to one per 1.1 seconds, respects rate limits, caches exact matches and bounds lookup time. Ambiguous or missing records are not guessed. Music Sharing settings display context lookup results. Playlists and short links are not supported for context. No additional LLM calls or theme changes. Sixteen isolated checks passed with mocked URL parsing and network results; actual MusicBrainz connectivity, catalog coverage and model behavior are unverified.

## 0.6.0-alpha.5 — music session recovery and manual context fallback
Music Sharing now offers an explicit opt-in to remember the Spotify PKCE session in this browser across tabs and restarts, with token refreshing, migration from the temporary session, and local credential removal on disconnect. Browser storage is accessible to same-origin scripts: use persistence only on a trusted personal installation. OAuth return and the appearance reapply button now reload the existing stylesheet from its module-relative URL without resetting saved colors or card settings. For tracks or albums missing in MusicBrainz, users can manually associate a title and optional artist with a canonical URL; these user-entered labels take precedence over network lookup and are injected only when the matching link occurs in recent conversation. Labels can be removed; Spotify-provided metadata remains display-only. Fourteen isolated checks passed using mock storage/context and static integration checks; actual mobile authorization, refresh endpoint and theme recovery remain unverified.

## 0.6.0-alpha.6 — chat isolation and master pause
Nocturne is inactive by default in every chat after this upgrade. Open the desired messenger chat and explicitly enable it using the switch at the top of the dashboard. Permissions are stored per character/avatar and chat ID, not merely per card. The global switch temporarily pauses all authorized chats without deleting permissions. Time, calendar context/reminders, memory analysis, stickers, music, continuation, diagnostics and messenger appearance respect the new scope. The native WORLDINFO_ENTRIES_LOADED hook excludes Nocturne-managed memory books from unauthorized chats and preserves other lore. Keep Nocturne loaded to enforce this filter; use its own switches rather than disabling the entire extension through Tavern. Existing memories, settings and Spotify authorization are preserved. A request already sent cannot be recalled; pause before starting roleplay. This is not retroactive deletion of existing memory, and re-enabling a previously paused chat can make its history eligible for analysis. Eighteen scope/guard checks and nine continuation tests (70 assertions) passed in an isolated JS harness. Live Android/ST behavior remains to be verified.

## 0.7.0-beta.7 · Пустая отправка после паузы

При включённом Time Awareness для текущей карточки в разрешённом чате пустая отправка учитывает время с последней реплики персонажа. До 10 минут это дополнение вдогонку. Через 10 минут и позже персонаж получает просьбу проявить инициативу и написать с учётом прошедшего времени. Пауза ничего не сообщает о присутствии собеседника в сети или его занятиях.

При свайпе и перегенерации продолжения отсчёт идёт от предыдущего сохранённого сообщения. Заменяемый вариант исключён. Отдельная настройка разметки истории от трёх часов на это не влияет. При отключённом времени или недостоверной метке персонажа сохраняется обычное продолжение. Автоматической отправки по таймеру нет. В разделе «Продолжение переписки» видны режим и интервал проверенного запроса.

## 0.8.0 · Evening 2.0

В обычных свайпах и перегенерациях Evening 2.0 подсказка зависит от признаков недавних вариантов текущего сообщения. Примеры таких признаков — повтор начала, частые совпадения первых букв длинных слов, вопрос и догадка. Это эвристика, она не определяет смысл наверняка. В системный блок [NOCTURNE:DIALOGUE] попадает только готовая подсказка. Варианты не копируются в запрос. Пустая отправка по-прежнему учитывает десятиминутный порог. Автоматических сообщений, дополнительных генераций и новой базы событий нет.

Для прямых подключений Vertex AI и Google AI Studio при обычной отправке, свайпе и перегенерации Gemini Flash в активном личном чате расширение удаляет начальный одиночный <code>&lt;think&gt;</code> из текста ответов в исходящем запросе. Если поле начала ответа содержит этот префикс, убирается и отдельная завершающая вставка. Парные блоки, сообщения пользователя, история и сохранённые настройки при генерации остаются без изменений.

В разделе «Время» предупреждение показывает, где обнаружен одиночный тег. Кнопка очистки по явному нажатию меняет только совпавшее поле «Начинать ответ с» и/или значение в выбранном профиле подключения. Это общие настройки Tavern, они влияют и на другие чаты с этими настройками. Остальные профили не меняются. Позже другой профиль может вернуть свой префикс. Разбор запроса показывает состояние поля и очистку до серверного преобразования.

## 0.8.1 · Календарные дни и начало разговора

Включите «Время» для нужного персонажа и отметьте «Даты в истории». Даты считаются по местному календарю устройства. В доступной истории до глубины 10 000 отмечаются до 12 переходов между днями, до 16 старых реплик со словами от «позавчера» до «послезавтра» и до 6 дополнительных дат у возможных планов. Дата рядом со словом относится к моменту отправки реплики. Перенос или выполнение плана требует отдельного подтверждения. За пределами контекста модели сообщения недоступны.

После паузы от десяти минут пустая отправка позволяет начать с короткого обращения. При свайпе расширение локально проверяет повтор темы последних трёх реплик, выдуманные поводы и комментарии о самом разговоре. В запрос попадают только готовые подсказки. История, сохранённые варианты и настройки подключения не меняются. Дополнительных генераций нет.

## 0.8.2 · Инициатива в переписке

Для Evening 2.2 с включённым временным контекстом. После паузы от десяти минут пустая отправка может начать короткий обмен. Расширение выбирает один из нескольких поводов написать и передаёт его в системном блоке пресета. В диалог добавляется только видимый ответ модели. При коротком отклике, который расширение распознало, та же подсказка доступна ещё максимум для двух ответов в течение 30 минут. Новая тема, отказ, вложение или нераспознанная формулировка оставляют дальнейший разговор модели.

До версии 0.9.2 каждый сгенерированный вариант начала получал свой замысел. Для продолжения используется только текущий вариант. Свайп самого ответа позволяет изменить подачу, сохранив повод. Привязка живёт в памяти открытой страницы, сбрасывается при переходе в другой чат или перезагрузке и не требует отдельного запроса к API. Старые сообщения не размечаются задним числом.

Статус «Свой замысел» в разделе «Продолжение переписки» показывает, что расширение добавило подсказку. Содержание ответа выбирает модель.

## 0.8.3 · Конец рабочего дня

В календаре в разделе «Передача контекста» можно включить «Учитывать завершённые интервалы до полуночи». Это отдельное разрешение для каждой карточки. Оно действует при включённом расписании и только для разрешённых записей. Существующие настройки сохраняют прежний режим передачи текущих интервалов до включения новой опции. При отключении расписания дополнительная галочка сбрасывается.

Учитывается местная дата окончания, в том числе у ночных смен. Текущие и уже завершённые по плану интервалы передаются отдельно, до 12 в каждой группе. Окончание смены ничего не говорит о фактическом местонахождении. Под переключателями показано число интервалов, а разбор клиентского запроса отмечает наличие завершённых интервалов без их названий.

Метки дат в истории стали короче. При повторной генерации учитываются навязчивые предложения прерваться или отдохнуть. Дополнительных генераций нет.

## 0.8.4 · Даты, расписание и текст ответа

Хронология собирается в системной части запроса. В историю больше не вставляются отдельные реплики с датой или паузой. В краткой сводке используются календарные даты, относительные слова и ограниченный словарь тем. Цитат и названий из чата в этой сводке нет.

Для Gemini Flash через Vertex AI и Google AI Studio при включённой передаче завершённых интервалов время окончания смены проверяется повторно перед отправкой. Рабочий интервал распознаётся по названию (например, «Работа», «Рабочий день», «Смена»). Системная подсказка содержит только готовую формулировку и время с устройства. Свободный текст названия туда не копируется. При активной второй смене сигнал об окончании не добавляется. В календаре виден статус распознавания.

Вкладка «Время» → «Разобрать последний запрос» различает текущие настройки и последний клиентский запрос. После перезагрузки доступна только сохранённая разбивка Tavern, которая может не содержать финальных изменений перед отправкой. Для проверки настроек без генерации есть кнопка «Проверить контекст без API».

У нового ответа Flash расширение удаляет распознанную отдельную служебную строку прежнего формата, только если остаётся содержательный текст. При потоковой выдаче проверка происходит в конце. Старые сообщения не переписываются. В запросах убираются такие же строки из копий старых ответов. Проверка не требует дополнительных обращений к модели.

## 0.9.0 · Реакции и ответы

Обновите Nocturne Suite в Manage Extensions и перезагрузите страницу. В личном чате с включённым Nocturne и режимом мессенджера функция включена по умолчанию. В разделе «Оформление» можно отключить «Реакции и ответы» или выбрать эмодзи для двойного касания. Настройки отдельны для каждой карточки.

- Дважды коснитесь сообщения для быстрой реакции. Удерживайте его для выбора из 10 эмодзи или нажмите правую кнопку мыши. Повторный выбор снимает реакцию. Нажатие на чужую реакцию добавляет такую же от вас.
- Коротко потяните сообщение влево и отпустите, когда появится подсвеченная стрелка. Для смены варианта оставлены длинный свайп и штатные стрелки. Можно также выбрать «Ответить» в меню реакций.
- Крестик рядом с цитатой отменяет ответ и сохраняет набранный текст. Нажатие на цитату ведёт к оригиналу. При удалении исходной реплики связь не переносится на соседнюю.
- Выбор и снятие реакций сохраняются в данных сообщения в текущем чате. Отдельных обращений к модели нет. При очередной генерации через Chat Completion модель может поставить одну реакцию на вашу реплику, оставить её без текста или ответить с цитатой. Использование этих действий зависит от модели.
- В запросе временно размечаются до 14 последних сопоставленных реплик с их реакциями и связями. Цитируя более старое сообщение, вы передаёте модели до 360 знаков из него в составе своей новой реплики. Текст переписки не копируется в системную инструкцию.
- Распознанные действия применяются после окончания ответа. При потоковой выдаче разметка может кратко появиться. Для ответа из одной реакции в данных Tavern хранится сам эмодзи, в мессенджере он показывается под исходной репликой. В версии 0.9.0 реакция персонажа была связана с вариантом его ответа. С версии 0.9.1 действуют правила ниже.

## 0.9.1 · Сохранение реакций

- Набор для обеих сторон и двойного касания — ❤ 😏 😂 🥺 😭 💋 👍🏻 👎🏻 😡 😎. Старые реакции остаются видимыми. Свою можно снять нажатием.
- Когда персонаж ставит реакцию, она сохраняется на вашем сообщении. Перелистывание, замена или удаление его ответа оставляют её на месте. Следующая явная реакция на то же сообщение заменяет предыдущую. При загрузке учитываются видимые реакции из версии 0.9.0. Скрытые варианты не сканируются.
- Ваша реакция привязана к выбранному тексту персонажа. При переключении на другой текст она скрывается до возвращения к исходному варианту.
- Поставьте реакцию на последнее сообщение персонажа и нажмите отправку с пустым полем. Nocturne передаст модели ваш отклик в конце запроса. При смене вариантов следующего ответа отклик сохраняется. В диагностике запроса появится «Ответ на реакцию». Само нажатие на эмодзи не запускает генерацию.

## 0.9.2 · Разговор после паузы

При пустой отправке через десять минут или позже персонаж может написать по собственной инициативе. Вечерний пресет 2.2 менять не требуется.

- В режиме «Свободное начало» персонаж сам выбирает тему. Можно просто поинтересоваться делами собеседницы, задать короткий вопрос или поделиться своей мыслью. Свайп с вопросом больше не запрещает другие вопросы.
- В режиме «После работы» можно спросить о дороге домой или прошедшем дне. Для этого пауза должна захватить конец рабочего интервала, которым вы разрешили делиться. Подсказка появляется только при первой пустой отправке в пределах трёх часов после окончания работы, если в календаре сейчас нет другого активного разрешённого интервала. Расписание не подтверждает местоположение. На свайпах подсказка не повторяется.
- Статус «Свой замысел» остаётся для отдельных случаев. Если нет более подходящей подсказки, расширение выбирает замысел с вероятностью 1/3. Если среди двух последних вариантов уже была узнаваемая игра или сделка, расширение оставляет выбор темы модели без очередного сценария. Это управляет подсказками, а содержание сообщения выбирает модель.

Режим виден в «Продолжении переписки». Отклик на реакцию сохраняет приоритет.

</details>
