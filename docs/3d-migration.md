# ARCH-08 — переход на Godot 3D и Blender
Статус на 2026-12-08: ARCH-08.1–08.3 приняты владельцем, PR #26 смержен. Исторические диагностические результаты и ограничения ниже. ARCH-08.4 (Pipeline V3) — отдельная незавершённая задача.

## Границы
- HTML/Canvas сборки и принятые механики сохраняются как контрольные референсы. Спрайтовая анимация ART-02 приостановлена; прежние статусы приёмки не меняются.
- Незавершённый combat-legs-walk сохранён в локальной ветке feature/inc-20261130-31373a49 (4d9bf33, по выводу владельца). Не удалять и не мержить ради 3D. Удалённое наличие этого коммита не подтверждено.
- Новый тестовый проект: godot/smoke/. Это проверочная сцена, не игровой инкремент. После её приёмки отдельно согласовать структуру 3D-игры, адаптацию dev-flow/git-flow, правила ролей, тесты и CI. Старый HTML pipeline не переносить автоматически.
- OpenCode 2.x, Chapi для Architect/Developer и OpenRouter для прочих ролей остаются без изменений. Все LLM облачные. MCP не является локальным инференсом.

## Установка на MacBook (владелец)
Если Homebrew уже установлен:
```bash
brew install --cask godot blender
brew install uv
node --version
npx --version
uvx --version
/Applications/Godot.app/Contents/MacOS/Godot --version
/Applications/Blender.app/Contents/MacOS/Blender --version
```
Не переустанавливать уже имеющиеся приложения. Godot 4 Standard (GDScript), стабильный Blender. Записать фактические версии и пути. Если Homebrew отсутствует: https://brew.sh/; приложения также доступны на https://godotengine.org/download/macos/ и https://www.blender.org/download/.

## MCP: установка и локальная конфигурация
Кандидаты: https://github.com/Coding-Solo/godot-mcp (npm @coding-solo/godot-mcp@0.1.1) и https://github.com/ahujasid/mcp-for-blender (PyPI mcp-for-blender 2.5.0). Указанные версии проверены на MacBook владельца в диагностическом режиме. Это сторонние пакеты, не официальные плагины движков. Изучить их происхождение и права до запуска. Не включать сторонние генераторы, телеметрию, загрузку ассетов и не передавать секреты.

1. Запустить Blender один раз и закрыть его, затем `uvx mcp-for-blender@2.5.0 install-addon`. Открыть Blender, Preferences → Add-ons → включить MCP for Blender, N → MCP for Blender → Start MCP Server (если ещё не запущен). Только пустая тестовая сцена. Не публиковать порт 9876; проверить `lsof -nP -iTCP:9876 -sTCP:LISTEN` и оставить доступ только локальным подключениям. Отключить сбор траекторий и сторонние интеграции в настройках addon.
2. Создать резервную копию пользовательского ~/.config/opencode/opencode.jsonc (или .json, если используется он). Добавить объект mcp в существующую конфигурацию, не менять providers, policies, permissions. Уточнить реальные пути команд через `command -v npx; command -v uvx`; при проблемах PATH фонового сервиса использовать абсолютные пути в command. Не хранить API-ключ в репозитории.
```json
{
  "mcp": {
    "servers": {
      "godot": {
        "type": "local",
        "command": ["npx", "-y", "@coding-solo/godot-mcp@0.1.1"],
        "environment": {
          "GODOT_PATH": "/Applications/Godot.app/Contents/MacOS/Godot"
        },
        "protocol": "legacy",
        "codemode": false
      },
      "blender": {
        "type": "local",
        "command": ["uvx", "mcp-for-blender@2.5.0"],
        "environment": {
          "BLENDER_HOST": "127.0.0.1",
          "BLENDER_PORT": "9876",
          "DISABLE_TELEMETRY": "true"
        },
        "protocol": "legacy",
        "codemode": false
      }
    }
  }
}
```
Это фрагмент для добавления, не полная конфигурация. Предпочтительно сначала подключить только godot, затем blender. Не использовать --auto. В permissions сначала запретить godot_* и blender_*, затем добавить точечные исключения из списка ниже. В policies добавить {"action":"experimental.permission.save","resource":"*","effect":"deny"}; на OpenCode 2.4.5 после этого ручное подтверждение Python восстановилось. MCP может выполнять операции вне ограничений обычных edit/shell, особенно execute_blender_code; ask не песочница. Запись разрешена только для согласованных диагностических задач с разовым подтверждением; автоматический цикл разработки пока не включать. При необходимости отключать серверы из /mcps либо disabled:true в конфиге. 
3. `opencode reload`, затем `opencode mcp list`. Открыть новую сессию из репозитория. При отсутствии инструментов проверить /mcps. Для первой проверки: «Через Godot MCP получи версию Godot и информацию о проекте godot/smoke (абсолютный путь). Через Blender MCP прочитай статус addon и список объектов открытой тестовой сцены. Не изменяй файлы, не исполняй Python, не загружай ассеты и не делегируй задачу». Подтвердить только чтение; при отсутствии инструмента остановиться.

## Фактические результаты 2026-12-07–08
- MacBook: Godot 4.7.2.stable.official.ed1daf0bf; Blender 5.3.0; Node 26.13.1; npx 11.20.0; uvx 0.13.13; OpenCode обновлён до 2.4.5. Chapi Opus 5.5 использован Architect.
- Godot MCP 0.1.1: connected, get_godot_version и get_project_info успешны. Blender MCP 2.5.0, addon 2.2, протокол 18: connected, get_addon_status/get_scene_info успешны. Addon слушает 127.0.0.1:9876, телеметрия и внешние генераторы выключены.
- При установке дополнения понадобился BLENDERMCP_ADDONS_DIR="$HOME/Library/Application Support/Blender/5.3/scripts/addons". Регистрация серверов через opencode mcp add --global с --env, а не только ручной правкой JSON; protocol legacy, codemode false. После pending Godot подключён через /mcps.
- Blender: execute_blender_code создал mcp_test_cube; экспорт только этого объекта в /tmp/ashen-mcp-test.glb, 1776 байт, FINISHED. Содержимое GLB отдельно не анализировалось. После случайного Allow always повторный вызов не запросил согласия; добавление политики experimental.permission.save=deny и новая сессия восстановили запрос, владелец выбрал разовое подтверждение.
- Godot: GLB скопирован во временный проект /tmp/ashen-godot-smoke.Xrm3WR/assets/; --headless --editor --import завершился без ошибок в журнале. Через MCP созданы mcp_test.tscn и узел MCP_TestMesh, сохранена сцена, запущен и остановлен проект, debug output errors: []. При сохранении/добавлении узла stderr содержал RID allocation leaked at exit; причина не проверена. Содержимое новой tscn отдельно не перепроверялось. Код возврата отдельного CLI smoke --quit-after 2 не зафиксирован.
- 2026-12-08 владелец вручную перетащил импортированный GLB в тестовую сцену Godot. На скриншоте видны исходный оранжевый куб и белая импортированная модель. Это подтверждает отображение статического ресурса в редакторе, не проверяет rig, анимацию, материалы сложных моделей, runtime этой новой сцены и полностью автоматизированное размещение GLB.
- Основной репозиторий не изменялся в ходе локальных MCP-тестов по отчётам Architect. Временные файлы и тестовые кубы не коммитить.

## Проверенные диагностические разрешения (локально, не переносить вслепую)
После deny godot_* / blender_*: godot_get_godot_version, godot_get_project_info, godot_create_scene, godot_add_node, godot_save_scene, godot_run_project, godot_stop_project — ask; godot_get_debug_output — allow; blender_get_addon_status, blender_get_scene_info, blender_execute_blender_code — ask. Не предоставлять широкие разрешения на Python или файловую систему. Проверять фактический код и путь перед подтверждением. Старые сохранённые edit/shell grants были замечены в API списка разрешений; не удалялись, их влияние на другие операции не проверено. Перед эксплуатацией разграничить доступ по ролям и проверить отрицательные сценарии.

## Критерии приёмки (не отметки о выполнении)
- Владелец лично подтверждает смену стека, изменение AGENTS.md и приостановку 2D-инкрементов в PR #26; затем явно принимает результаты после проверок. До этого ARCH-08.1–08.3 остаются открытыми.
- Предстоит подтвердить запуск исходного проекта Godot CLI: `/Applications/Godot.app/Contents/MacOS/Godot --headless --path godot/smoke --quit-after 2` (код возврата 0 без ошибок).
- Предстоит подтвердить визуальный запуск исходного проекта: `/Applications/Godot.app/Contents/MacOS/Godot --path godot/smoke`: окно 960x540, TestCube на Ground, тень и ортогональная камера. Закрыть окно вручную.
- После запуска проверить `git status --short --branch` и `git check-ignore -v godot/smoke/.godot/`; служебные файлы не должны попадать в индекс.
- Оба MCP подключены в OpenCode, фактические read-only tool calls отрабатывают; результаты в чате, версия приложений записана.
- Выполненная проверка: с разрешения владельца создать примитив в стартовой Blender-сцене, экспортировать GLB во временную папку, импортировать в отдельную копию smoke-проекта. Не заменять принятую сцену и не использовать реальные ассеты. 
- Повторно проверить локальный сокет Blender и настройки телеметрии/разового согласия; предыдущие результаты зафиксированы выше.
- CI старых HTML сборок остаётся без изменений; пока не проверяет Godot/Blender. Контрактные тесты на 650c2ccbaa66 прошли, облачное ревью запросило изменения; нужен повторный CI и ревью исправленного SHA. Не объявлять тестовую сцену или миграцию принятой до ручной проверки владельца.

## Закрытие PR #26 (2026-12-08)
- Коммит проверки e03e5d82cfc9; CI PASS, независимое облачное ревью PASS, владелец лично подтвердил смену стека в комментарии PR. Merge commit 564a3e88367b. После инструкций о финальной приёмке владелец сообщил «сделал все. Приступай».
- Локальный headless `--quit-after 2`: exit 0, вывод без ошибок/утечек; графический запуск Compatibility на Apple M4 без ошибок. Git чист, `.godot/` игнорируется, в индексе отсутствует. Node-контракты показали PASS; негативные CORS/asset сценарии печатали ожидаемые ошибки, отдельные exit codes не записаны. Blender слушал 127.0.0.1:9876, оба MCP connected. Ручное подтверждение и отказ от телеметрии проверены ранее. Пользователь сообщил о завершении всех действий.
- Раннее упоминание незавершённой приёмки в описании критериев относится к состоянию до закрытия PR; новые роли и CI ещё требуют отдельной проверки. См. `docs/pipeline-v3.md`.

## Источники
- https://opencode.ai/docs/mcp-servers/ (V2: mcp.servers, environment, protocol, codemode)
- https://opencode.ai/docs/permissions/
- https://www.npmjs.com/package/@coding-solo/godot-mcp
- https://pypi.org/project/mcp-for-blender/2.5.0/
