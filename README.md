# Nocturne Suite 0.13.2

## Установка и обновление

В SillyTavern выберите **Extensions → Install Extension** и вставьте `https://github.com/rollenzz/Nocturne-Suite`. Для обновления выберите **Extensions → Manage Extensions → Nocturne Suite → Update**. Перезагрузите страницу. При первой установке откройте личный чат с Chat Completion и включите в нём Nocturne через меню с волшебной палочкой.

## Настроение в переписке

В разрешённых личных чатах с блоком `[NOCTURNE:DIALOGUE]` (Evening 2) Nocturne подготавливает контекст для обычного запроса к модели. Функция включается вместе с расширением. Дополнительных генераций, таймеров, скрытых ответов и записей в лорбук нет. Служебная подсказка занимает немного места во входном контексте.

- **Ход разговора.** Для текстового ответа расширение сравнивает две последние входящие реплики. Оно считает сообщения персонажа между ними и различает общую паузу, время после первой замеченной попытки связаться и время с последней отправки. До восьми отдельных отправок показаны модели с часами и минутами, даже если сервер объединит их в один блок. Время заканчивается на получении ответа. Новый свайп его не продлевает.
- **Перемена.** Модель получает задачу сопоставить прежние ожидания с тем, что действительно изменилось для обоих. Если собеседница откликнулась после тревожного ожидания, неопределённость насчёт контакта снята. О её самочувствии можно судить только по свежим сведениям. Прежние советы и предположения не становятся фактами. Длительность паузы ничего не говорит о намерениях.
- **Сочетания чувств.** Возможны радость и гордость за успех, веселье и азарт общей шутки, интерес к неожиданной новости, тоска и нежность при разлуке, досада, обида и злость. Несколько оттенков могут сочетаться. Короткий отклик может продолжить настроение. Новая тема, явная просьба или граница меняют приоритеты.
- **Продолжения.** Пустая отправка сама по себе не означает, что собеседница ответила. Учитываются её реакции. Для усиления напряжения при ожидании по-прежнему нужны повод для беспокойства или просьба об отклике, несколько попыток связи и минимум полчаса с первой попытки. Затем напор снижается. Шахматные автоответы не засчитываются как попытки связаться.

**Возвращение после ожидания в Gemini Flash (0.13.2)**

Когда после тревожного ожидания собеседница отвечает и тянется к близости, Nocturne выделяет перемену в разговоре. В копии истории для этого запроса давние советы и попытки связаться могут заменяться короткими отметками. Если после нескольких окликов последняя реплика персонажа стала резкой, вместо её точных слов может остаться отметка о смене тона. Единственное старое фото из предыдущего входящего сообщения может быть пропущено при точном совпадении подписи. Текст собеседницы, включая подпись, сохраняется. Оригиналы сообщений, вложения и варианты остаются в чате.

Это работает с Vertex AI и Google AI Studio при совпадении истории, от трёх до восьми исходящих сообщений, паузе от получаса между входящими и ожидании отклика от десяти минут. Для сворачивания последней резкой фразы достаточно двух распознанных попыток связаться в этой серии, даже если сама фраза недавняя. Остальные сворачиваемые реплики должны быть старше получаса. При ответе с цитатой, вопросительном знаке, новом вложении или распознанной отсылке к фото либо опасности сохраняется полный контекст. Косвенные отсылки могут распознаваться неточно. Для обсуждения деталей удобно ответить с цитатой.

В разделе **Nocturne → Время** под датами видна версия и, для новых прямых ответов Flash, отметка выбранного варианта последнего сообщения. «После ожидания» означает, что клиент свернул часть истории. «Без старого фото» появляется только при исключении изображения из запроса. «История не совпала» означает, что расширение не смогло надёжно сопоставить сообщения и оставило их целиком. В дополнительных полях варианта сохраняются версия, номер, статус обработки и при сокращении число свёрнутых сообщений и признак исключения фото. Отметка описывает действия клиента до серверной обработки. Она не содержит текста переписки.

При смене варианта расширение локально проверяет сходство концовки с предыдущими вариантами и уже отправленными сообщениями персонажа. В случае повтора модель получает подсказку закончить на личном отклике. Готовые ответы не обрезаются.

Расчёт идёт по выбранной ветке. Для хронологии просматриваются до 64 записей, для недавнего настроения до 16 реплик за четыре часа. Скрытые сообщения и отброшенные варианты не участвуют в оценке. При отсутствующих или противоречивых датах интервалы в этом блоке опускаются. Часть русских речевых признаков распознаётся локально, смысл всего разговора интерпретирует сама модель. Ирония, пересказ и косвенные намёки могут быть поняты неточно.

При проектировании использованы идеи [оценки значимости события](https://pubmed.ncbi.nlm.nih.gov/30110576/), [переходов между эмоциональными состояниями](https://pmc.ncbi.nlm.nih.gov/articles/PMC5617253/) и [смешанных эмоций](https://doi.org/10.3389/fpsyg.2015.00428). Правила и интервалы выбраны для переписки в Nocturne. Исследования не проверяли работу расширения.

## Воспоминания

В разделе **Память** нажмите **Собрать воспоминания**. Перед запуском видны количество сообщений и число платных запросов к активной модели. Фоновый сбор отключён. Существующий лорбук и сохранённые записи остаются на месте.

- При первом сборе берём до 50 последних реплик. Если в чате есть действительная отметка от прежней очереди, продолжаем с неё.
- Следующий сбор включает всё после маячка до момента нажатия кнопки. На каждые 50 сообщений уходит один запрос. Если запросов несколько, сначала появится подтверждение. Все карточки можно проверить за один раз.
- Отредактируйте карточки, уберите лишние и нажмите **Сохранить выбранное**. Чтобы пропустить весь разобранный фрагмент, удалите все карточки и выберите **Завершить без записей**. Если модель сразу вернула корректный пустой результат, отметка ставится автоматически.
- Маячок хранится в метаданных конкретного чата. При включённых метках времени Nocturne рядом с последней разобранной репликой появляется флажок. Сохраняются последние 30 отметок. Отмена черновика и ошибка разбора сохраняют прежнюю точку отсчёта.
- Если граничную реплику удалили или заменили свайпом, ищем ближайшую уцелевшую точку. Если все опоры потеряны, панель предупредит о возврате к последним 50 сообщениям.

## Время и переписка

В разрешённых чатах календарные даты и время устройства учитываются автоматически. Отдельные разрешения на передачу расписания и событий сохранены. Во вкладке **Время** видны три местные даты и поведение пустой отправки. Диагностика провайдеров и форма восстановления старого ответа убраны.

В копии запроса сопоставляем до 600 реплик по роли и тексту с выбранными вариантами в истории. При переходе между днями добавляем компактные метки. Относительные даты считаются от дня сообщения. Даты позднего упоминания, первоначального разговора и самого события могут отличаться. Разметка не меняет переписку и не требует отдельной генерации. Модель всё ещё может ошибаться.

Во время партии подсказки об интонации шахматных реплик действуют только при обсуждении доски и для игровых комментариев. Обычная беседа сохраняет свой тон. Реакция ❤️ отображается как эмодзи и в старых сообщениях.

### Когда хочется поддержки

В личном чате с включённым Nocturne и блоком диалога Evening 2 расширение уточняет для Gemini Flash, как поддержать собеседницу, когда она расстроена или ругает себя. Важны ласковый отклик и конкретная деталь из переписки. Прямые просьбы о помощи и инструкции по безопасности сохраняют приоритет. При смене варианта расширение распознаёт повторяющуюся форму утешения и может подсказать другой подход. Оно не пересылает текст отброшенных вариантов, не записывает настроение и не делает дополнительных запросов.

### Что видно с доски

С версии 0.11.1 при вопросе о позиции или просмотре партии расширение группирует допустимые ходы по исходным полям. Для названной фигуры оно отмечает единственный ход, отсутствие ходов и собственные фигуры, закрывающие линию слона, ладьи или ферзя. При просмотре используется выбранный полуход. Ходы рассчитывает локальная библиотека шахматных правил, в том числе когда нет готовой оценки движка.

Если в прямом совете на русском распознано поле, занятое своей фигурой, под кнопкой перехода к позиции может появиться короткое уточнение. Для него используется сохранённая позиция конкретного ответа. Текст сообщения остаётся прежним. Эта проверка распознаёт часть формулировок и не оценивает качество стратегии. В серьёзной партии подсказки отключены. Дополнительных запросов к модели нет.

После хода расширение проверяет атаки на фигуры, в том числе открытые нападения. В контекст попадает короткое описание того, чья фигура на каком поле под ударом. Если сразу после хода вы пишете «ой» или отправляете один смайлик, персонаж получает подсказку о возможной связи с последним ходом. Такая реакция не запрашивает готовое решение.

В обычном и учебном режимах можно спросить «и что теперь делать?». Для разбора доступны вариант движка и возможное ответное взятие, если атакованная фигура может забрать нападающую. Это короткий расчёт. Он не гарантирует, что найден лучший ход. Можно предложить конкретный ход, например «конь g1 f3». Расширение проверяет его легальность и различает предложенные и сыгранные ходы. При прямом взятии нападающей фигуры оно предупреждает модель о возможной потере материала в ответ.

### Реплики во время игры

В меню «…» на доске и в настройках новой партии есть пункт **Сам пишет**. Выбор сохраняется для этого чата.

- **Чаще** включено по умолчанию и заменяет «По ситуации». До десяти автоматических запросов в партии плюс один на итог. Для шаха, угрозы ферзю, его взятия или превращения после прошлого запроса достаточно двух полуходов и 25 секунд. Для других взятий фигур и некоторых угроз нужно от четырёх полуходов. В спокойной позиции через восемь полуходов и 65 секунд возможна реплика на другую тему. Один полуход — ход одной стороны.
- **Спокойно** сохраняет прежнюю частоту. До пяти запросов плюс один на итог. Во время партии между запросами проходит минимум 45 секунд и шесть полуходов. В обоих режимах итог не зависит от этой паузы.
- **Только итог** оставляет одну возможность написать при мате, ничьей или сдаче.
- **Выкл.** отключает автоматические реплики. Вы по-прежнему можете общаться и спрашивать про позицию.

Каждая автоматическая реплика использует обычную генерацию через выбранное подключение Chat Completion и тарифицируется провайдером как запрос. Пустое сообщение от вас в историю не добавляется. Пока есть черновик, открыт разбор, вкладка скрыта или чат сменился, отложенная реплика пропускается. Новый ход может отменить ещё не отправленный комментарий. Готовые ходы при загрузке не комментируются задним числом. Ошибка генерации не прерывает партию.

В новых ответах по партии поле `extra.nocturne_chess_turn` хранит номер полухода и источник генерации. У каждого сохранённого варианта своя запись в `swipe_info`. Значение `chess_auto` означает инициативу доски, `reply` — ответ на текст, `empty` — обычную генерацию с пустым полем, `external_auto` — внешний автоматический запуск, `continuation` — продолжение без точной причины, `swipe` и `regenerate` — новые варианты. Пустое поле само по себе не доказывает нажатие кнопки. Старые сообщения не размечаются задним числом.

## Шахматы в переписке

Обновите Nocturne Suite через **Extensions → Manage Extensions → Update**, затем перезагрузите страницу. В личном чате с включённым Nocturne и Chat Completion слева от поля сообщения появится конь. Отдельный пресет или ключ для игры не нужен.

1. Нажмите на коня, выберите цвет, режим и сложность. «Отправить приглашение» отправит обычное сообщение «Сыграем в шахматы?» через текущее подключение. Набрать фразу можно и вручную. Черновик и цитата защищены от замены.
2. Персонаж может согласиться или отказаться. При согласии доска откроется сама. Пока приглашение без ответа, его можно отменить. Если модель пропустила действие интерфейса и карточка осталась ждать, отмените приглашение и попробуйте ещё раз.
3. Персонаж тоже может предложить партию во время обычной генерации, например при возобновлении переписки после паузы. У фоновой игры нет таймера рассылки. Опция «Может приглашать меня сам» доступна в новой партии. Выберите «В другой раз» либо «Принять», настройте игру и нажмите «Начать партию». Сразу после приглашения работают и короткие ответы «давай» или «нет».
4. Нажмите на фигуру и на клетку назначения или перетащите её. Подсвечиваются доступные ходы, последний ход и шах. Верхняя стрелка сворачивает доску. Нажмите на полоску «К доске» над чатом или на коня возле поля ввода, чтобы вернуться к партии. Время на обдумывание не ограничено.
5. Нажмите на лампочку для подсказки или спросите в чате «Подскажи ход?» или «Почему конь на f3?». Нижние стрелки позволяют просматривать позиции. Фигуры при просмотре зафиксированы. Кнопка перехода к последнему ходу вернёт к игре. Если позиция изменилась за время ответа, кнопка под ответом на шахматный вопрос позволяет открыть исходную позицию, пока её ходы остаются в партии.
6. В меню «…» доступны поворот, история, возврат хода и сдача с подтверждением. После окончания остаются результат, счёт и разбор. Приглашение, старт и финал отображаются на сообщениях, к которым относятся. Удаление этих сообщений убирает привязанные к ним отметки. Сама история доступна через коня.

**Обычная** позволяет подсказки и возврат хода. **Обучение** дополнительно сравнивает оценки до и после вашего хода. При заметной потере в оценке можно посмотреть альтернативу и возможный ответ. Это быстрый анализ ограниченной глубины. **Серьёзная** использует максимальный из четырёх местных уровней, отключает подсказки движка и отмену до конца партии. Уровни не привязаны к рейтингу.

### Синхронизация

- Позиция строится по журналу проверенных ходов. Локальный Stockfish 19 Lite играет за персонажа. Для расчёта ходов, просмотра и подсказок на доске языковая модель не нужна. Расход запросов на самостоятельные реплики описан выше. Текст ответа и свайпы не двигают фигуры.
- Пока партия активна, расширение добавляет к обычному запросу Chat Completion скрытые данные о цветах, позиции FEN, сыгранных ходах и очереди хода. Это расходует токены контекста даже при свёрнутой доске. При шахматном вопросе возможна короткая пауза до 1,3 с для расчёта варианта. Во время разбора модель получает выбранную позицию. Ответ относится к моменту отправки запроса. Модель может ошибаться при объяснении.
- После завершения ближайший запрос передаёт итог и указание, что партия закончена. Технические метки приглашения обрабатываются при получении сообщения. История партий и настройки для каждого разрешённого личного чата хранятся в настройках расширения SillyTavern. Экспорт одного чата их не переносит. Смена чата останавливает расчёт, при возврате он возобновляется.
- Движок и правила поставляются в [vendor](vendor/README.md). Для работы требуется браузер с WebAssembly и Web Workers. Отдельного подключения к шахматному сервису нет.

[Как пользоваться реакциями и ответами](#090--реакции-и-ответы)

## Проверка
`TZ=Europe/Moscow node --test tests/*.test.js` — тесты вычислений и имитации API ST. Реальная установка и генерация через Gemini требуют проверки на пользовательской сборке.

Документация ST: https://docs.sillytavern.app/for-contributors/writing-extensions/

<details>
<summary>Архив версий. Старые названия кнопок и инструкции могут отличаться.</summary>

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
