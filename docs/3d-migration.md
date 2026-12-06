# ARCH-08 — переход на Godot 3D и Blender
Статус: подготовка окружения; локальная проверка не выполнена. Решение владельца: перейти на полноценное 3D и начать с Godot и Blender. Unity не входит в текущий этап.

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
Кандидаты: https://github.com/Coding-Solo/godot-mcp (npm @coding-solo/godot-mcp@0.1.1) и https://github.com/ahujasid/mcp-for-blender (PyPI mcp-for-blender 2.5.0). Версии фиксированы для первой проверки, не утверждены до локального теста. Это сторонние пакеты, не официальные плагины движков. Изучить их происхождение и права до запуска. Не включать сторонние генераторы, телеметрию, загрузку ассетов и не передавать секреты.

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
Это фрагмент для добавления, не полная конфигурация. Предпочтительно сначала подключить только godot, затем blender. Добавить в существующий массив permissions правила {"action":"godot_*","resource":"*","effect":"ask"} и {"action":"blender_*","resource":"*","effect":"ask"}. Не использовать --auto. MCP может выполнять операции вне ограничений обычных edit/shell, особенно execute_blender_code; ask не песочница. Пока не разрешать запись в MCP и не подключать их к автоматическому циклу разработки; проверять каждый вызов. При необходимости отключать серверы из /mcps либо disabled:true в конфиге. 
3. `opencode reload`, затем `opencode mcp list`. Открыть новую сессию из репозитория. При отсутствии инструментов проверить /mcps. Для первой проверки: «Через Godot MCP получи версию Godot и информацию о проекте godot/smoke (абсолютный путь). Через Blender MCP прочитай статус addon и список объектов открытой тестовой сцены. Не изменяй файлы, не исполняй Python, не загружай ассеты и не делегируй задачу». Подтвердить только чтение; при отсутствии инструмента остановиться.

## Приёмка
- Godot CLI запускает проект: `/Applications/Godot.app/Contents/MacOS/Godot --headless --path godot/smoke --quit-after 2` (код возврата 0 без ошибок).
- `/Applications/Godot.app/Contents/MacOS/Godot --path godot/smoke`: виден куб на плоскости под изометрической камерой. Закрыть окно вручную.
- Оба MCP подключены в OpenCode, фактические read-only tool calls отрабатывают; результаты в чате, версия приложений записана.
- Отдельная следующая проверка: с разрешения владельца создать примитив в пустой Blender-сцене, экспортировать GLB во временную папку, импортировать в отдельную копию smoke-проекта. Не заменять принятую сцену и не использовать реальные ассеты. 
- CI старых HTML сборок остаётся без изменений; пока не проверяет Godot/Blender. Не объявлять тестовую сцену или миграцию принятой до ручной проверки владельца.

## Источники
- https://opencode.ai/docs/mcp-servers/ (V2: mcp.servers, environment, protocol, codemode)
- https://opencode.ai/docs/permissions/
- https://www.npmjs.com/package/@coding-solo/godot-mcp
- https://pypi.org/project/mcp-for-blender/2.5.0/
