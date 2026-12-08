# Pipeline V2 — один чат OpenCode

Pipeline V2 проверен на первых игровых инкрементах. CI не проверяет сам клиент OpenCode, а игровая приёмка остаётся у владельца.

## Роли
Architect — Claude Opus 5.5 High через Chapi; Developer — Claude Sonnet 5.5 High через Chapi; Game Designer и Git Operator — Gemini 4 Hydrogen через OpenRouter; Reviewer + QA — Gemini в GitHub Actions через OpenRouter. Chapi настроен локально; API-ключи не хранятся в репозитории. Цель — $100/мес., изображения отдельно.

## Переход на 3D
Существующий процесс ниже относится к HTML/Canvas и сохраняется для исторических сборок. Текущий этап — `docs/3d-migration.md`: Godot/Blender и диагностика MCP. До отдельной адаптации dev-flow/git-flow, правил агентов и тестов не запускать 3D-инкремент старым HTML-пайплайном. CI пока не проверяет Godot.

## Один инкремент
1. Architect для игровых идей вызывает Designer, задаёт тебе вопросы в том же чате; для багов дизайнер необязателен.
2. Ты утверждаешь план и разрешаешь ветку, коммит, push рабочей ветки и PR.
3. Architect вызывает точный `git-flow.mjs start` без аргументов: новая `feature/inc-YYYYMMDD-XXXXXXXX` от main. Для ARCH-062 также есть `start test/arch062-swap-fire`.
4. Developer сохраняет `docs/increments/<тип>-<slug>.md` с разделами `## Цель`, `## Критерии приёмки`, `## Проверки` и через `dev-flow.mjs status|check|commit` делает локальный коммит.
5. Architect проверяет результат, вызывает `git-flow.mjs publish` и `report`. CI/Gemini проверяют PR. **Ты решаешь о merge**.

## Границы
- Согласие в чате — не технический `ask`. Вместо него: точный shell allowlist, запрет защищённых файлов, CI и ручной merge.
- Developer не меняет принятые сборки, ART-02, root assets, `.github/`, `.opencode/`, секреты и main. Необходимость такого изменения — BLOCKED.
- Тесты исполняют код ветки (не песочница); CI не заменяет приёмку на Mac. Только облачные LLM, без force-push/rebase/авто-merge.

## Первый сквозной тест
После merge: VS Code → **Git: Pull** → новая сессия Architect. Убедись, что дизайнер вызывается из той же беседы. Далее согласуй регрессионный тест `RB+RT` в одном тике ARCH-062; менять только `tests/` и `docs/increments/`, **не `arch062/`**. До успешного PR, CI и ревью Gemini интеграция Pipeline V2 не считается проверенной.

## Предпросмотр и проверки
- Открой в VS Code чистую рабочую папку фичи. Нужны Python 3, Node 22, Git и авторизованный gh. Architect создаёт ветку от свежего main. В linked worktree можно начинать с detached HEAD.
- `python3 scripts/play.py` открывает принятую сцену RC1 в браузере Mac. Для новой фичи используй `python3 scripts/play.py <slug>` в той же папке, где работает Developer. Сервер выбирает свободный локальный порт. После правок обнови страницу; Ctrl+C останавливает сервер.
- `node .opencode/scripts/dev-flow.mjs test` выполняет локальные контрактные и offline-тесты. Реальный Chromium по SHA по-прежнему запускает GitHub Actions при изменениях прототипов. Владелец проверяет ощущения на Mac, Architect сообщает команду запуска в чате.
- Gemini проверяет **весь diff** по ограниченным окнам; неполная проверка и ошибка → BLOCKED.
- `dev-flow.mjs cleanup` удаляет исключительно маленький неотслеживаемый `docs/increments/<ветка>.md.tmp`.
- После merge повторить проверку B1 PR #14 через `OpenRouter AI review` → `workflow_dispatch` (номер 14).
