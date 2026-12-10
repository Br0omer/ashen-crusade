# Asset Pipeline — ARCH-08.5

Статус: кандидат, действует после личного согласования владельцем и merge инфраструктурного PR. Первый реальный asset PR — отдельная сквозная проверка; инфраструктурный CI не доказывает импорт конкретной модели, качество rig/анимации и право распространения. Базовый Pipeline V3 принят в PR #27.

## Формат и хранение
- Blender 5.3.0: редактируемый исходник .blend, без сжатия для первого ограниченного формата пакета, все разрешённые внешние зависимости упакованы; за пределами Godot, чтобы CI не требовал Blender. Если исходник недоступен/не лицензирован для распространения, его не коммитить.
- GLB 2.0: переносимая игровая модель, текстуры встроены (PNG/JPEG), метры, glTF Y-up, оси/ориентация проверяются в Godot, именованные уникальные анимации, без внешних URI. На старте не использовать отдельные FBX, glTF+bin, текстуры, плагины или скрипты импорта. Проверить pivot, масштаб, нормали, UV, материалы, число полигонов, rig/skin, циклы анимации по ТЗ. Collision, gameplay wrapper и логика — отдельный feature PR. Godot import: Embed as Uncompressed (3), пустой Import Script, без custom subresources, сохранить .glb.import. См. https://docs.godotengine.org/en/4.7/classes/class_gltfstate.html и https://docs.godotengine.org/en/stable/tutorials/assets_pipeline/importing_3d_scenes/import_configuration.html .
- Один пакет = один asset-id и версия v001, v002...; никогда не перезаписывать или удалять принятую версию. Developer ссылается на принятую версию через res://assets/imported/<id>/<version>/model.glb, но не изменяет каталог. Обновление ссылки отдельным игровым инкрементом.
- Пути:
  - art3d/source/<id>/<version>/source.blend (опционально)
  - godot/game/assets/imported/<id>/<version>/model.glb и model.glb.import (обязательно)
  - art3d/manifests/<id>-<version>.json
  - docs/increments/asset-<id>-<version>.md
- Git обычный, максимум 10 MiB каждый бинарный файл, только одна версия за PR. Это стартовая политика, не масштабируемое хранилище production-ассетов. Не разрешает массовый рост истории. До тяжёлых моделей/больших библиотек согласовать Git LFS/частное хранилище и бюджет; каждая новая LFS-версия учитывается в квотах: https://docs.github.com/en/billing/concepts/product-billing/git-lfs . LFS pointers пока отклоняются. Не добавлять .godot/, .blend1, .blend2, кэши, рабочие рендеры и временные файлы.

## Роли и происхождение
Репозиторий Br0omer/ashen-crusade публичный. До любого push владелец проверяет право **публичного распространения исходников и runtime GLB** (включая модели, текстуры, материалы, элементы IP, лицензии и атрибуцию). Покупка не равна праву публиковать исходный ассет; если разрешения нет или оно неясно — только локальная/частная библиотека вне публичного репозитория; приватизацию, отдельный storage, играбельную сборку с такими ресурсами и сторонние пакеты согласовать отдельно. Не публиковать чек, ключ, личные данные и закрытые ссылки в manifest. Не включать реальные данные или секреты в Blender. При открытии стороннего .blend отключить автоматический запуск Python, проверять зависимости; не исполнять макросы и сторонние плагины.

Architect согласует художественную задачу, масштаб, бюджет геометрии, назначение и ручную приёмку. Artist через Blender MCP создаёт/адаптирует модель только в отдельной временной сцене с явным Allow once для каждого Python-вызова; экспортирует только согласованный объект и пакует разрешённые текстуры. Предоставляет путь к временному .blend/.glb, рецепт, автора/источник/лицензию, параметры и анимации. Artist не коммитит и не расширяет свои разрешения. Владелец проверяет, копирует и создаёт asset PR вручную. Developer после merge использует res:// ссылку к принятому пакету отдельным feature PR. Обычные Git scripts и роли остаются text-only.

## Пошаговый процесс владельца (первый небольшой пакет)
Пример ID `test-cube`, версия `v001`, ветка `asset/test-cube-v001`. Рабочее дерево чистое, обновить main, создать отдельную ветку вручную:
```bash
git switch main
git pull --ff-only origin main
git switch -c asset/test-cube-v001
mkdir -p art3d/source/test-cube/v001 art3d/manifests godot/game/assets/imported/test-cube/v001 docs/increments
```
После согласованного экспорта из временной Blender-сцены скопировать только проверенные файлы в source.blend и model.glb по путям выше. Не копировать из неизвестного каталога или без проверки лицензии. В Godot открыть именно godot/game; выбрать GLB → Import → glTF → Embedded Texture Handling: Embed as Uncompressed → Reimport. Import Script пуст; Custom subresources не изменять. Проверить, что .glb.import содержит gltf/embedded_image_handling=3, затем убрать только лишние созданные при импорте копии текстур из этого нового каталога после подтверждения, что GLB импортируется без них. Не коммитить их. Сохранить только .glb и .glb.import. Если Godot создал другую структуру — остановиться, не обходить проверку. Визуально проверить модель в изолированной временной сцене/копии проекта, не изменяя main.tscn; проверить материалы/текстуры, размер и ориентацию, rig/анимации если в scope, отсутствие внешних зависимостей.

Сохранить **вне Git** файл /tmp/ashen-asset-meta.json по шаблону ниже; примерные значения заменяет владелец, не утверждать лицензию автоматически:
```json
{
  "title": "Test cube",
  "recipe": "Created a cube in a clean Blender scene; selected object exported to GLB with embedded textures",
  "has_source": true,
  "origin": {
    "kind": "original",
    "author": "REPLACE_WITH_VERIFIED_AUTHOR",
    "source": "REPLACE_WITH_ACTUAL_SOURCE",
    "license": "REPLACE_WITH_VERIFIED_LICENSE",
    "attribution": "REPLACE_WITH_REQUIRED_CREDIT_OR_NONE",
    "public_redistribution": true
  },
  "technical": {
    "blender_version": "5.3.0",
    "godot_version": "4.7.2",
    "unit": "meter",
    "gltf_up": "Y",
    "animations": []
  }
}
```
Не устанавливать public_redistribution=true без проверки. Для стороннего GLB: kind third_party, точный публичный источник и лицензия, обязательная атрибуция; has_source=false если source.blend не входит. В animations перечислить действительные уникальные имена из GLB. Подготовить спецификацию docs/increments/asset-test-cube-v001.md с целью, критериями, происхождением/лицензией, ручными тестами и фактическими результатами (не заявлять непройденные тесты).

Команды владельца из корня проекта:
```bash
node scripts/asset-package.mjs manifest asset/test-cube-v001 /tmp/ashen-asset-meta.json > art3d/manifests/test-cube-v001.json
node scripts/asset-package.mjs verify asset/test-cube-v001
node --test tests/asset-pipeline.test.mjs
node .opencode/scripts/godot-check.mjs
git status --short --branch
```
При ненулевом exit остановиться, не продолжать commit; если manifest пуст из-за ошибки, исправить причину и заново сгенерировать. После Godot-теста повторить verify (хеши .import должны остаться стабильны), вручную проверить точный список файлов. Добавлять в Git только перечисленные пути, никогда git add -A. Создать commit, push ветки и обычный PR в main лично. Spec, manifest и .import должны иметь полноценный текстовый diff; бинарники должны быть обычными Git blobs, не pointers. Никаких изменений .github, .opencode, игры, старых ассетов или иной задачи в asset PR.

## Независимое ревью и ручная приёмка
1. Unprivileged Contract tests запускает прежние тесты, asset pipeline unit tests и Godot headless import. Новый protected asset_import_test.gd загружает и инстанцирует каждую принятую модель, проверяет наличие MeshInstance3D и освобождает ноды; отсутствие моделей допустимо только для инфраструктуры/пустой базы. Проверка не оценивает качество визуала, материалов или анимации.
2. Trusted default-branch reviewer с credentials не запускает код PR/Blender/Godot. Проверяет полный inventory одного пакета, added only, включение актуального base main в head, отсутствие коллизии в base, mode 100644, реальные Git blobs на head, размер, SHA256 и GLB header/JSON, встроенный buffer, именованные анимации и параметры .import. BLEND magic лишь грубая проверка. Неполные данные — BLOCKED. SHA256 не доказывает безопасность или лицензию.
3. Только владелец GitHub Br0omer после проверки модели/исходников, соответствия версии, права публичного распространения и CI оставляет отдельный комментарий с точными полными SHA (одна строка, без Markdown):
```text
ASSET_ACCEPT <40-hex-head> <40-hex-base>
```
Получить SHA из PR или локально: git rev-parse HEAD; git fetch origin main; git rev-parse origin/main. Сверить, что именно эти head/base отображаются в PR. До этого reviewer выдаёт BLOCKED и подсказывает строку. Отозвать решение: ASSET_REJECT <head> <base>. Если изменился head или base, прежний комментарий недействителен; обновить ветку отдельным согласованным способом, повторить CI и ручную приёмку. Не делать auto-merge. Не передавать владельческий токен агенту. Комментарий должен создать владелец лично, агент не пишет его от его имени.
4. GitHub Actions → OpenRouter AI review → Run workflow → main → номер PR. Trusted reviewer проверяет автора (login, User, OWNER), точные SHA и последний относящийся к ним вердикт, повторно сверяет перед PASS; AI получает весь текстовый diff + проверенные метаданные (не бинарный визуал). PASS означает только структурную проверку пакета, текстовое ревью и подтверждение владельца. Любой отсутствующий текстовый diff остаётся BLOCKED. Бинарный diff вне точного asset inventory — BLOCKED. Обычные PR по прежним правилам.
5. Владелец непосредственно перед merge сверяет текущие head/base, актуальные CI/review и отсутствие отзыва. Check-runs GitHub привязаны к head, не к изменению base/комментария; если base или решение изменились после PASS, **не мержить старый зелёный статус**, перезапустить ревью/CI. GitHub не превращает комментарий в отдельный неизменяемый security approval; ручной merge остаётся обязательным.

## Готовность
ARCH-08.5 инфраструктура: тесты, CI, независимое ревью и согласование нового механизма владельцем. После merge отдельный test-cube-v001 от Artist проверяет реальный .blend/.glb, импорт, manifest, BLOCKED до личной приёмки, затем PASS по точным SHA. Только после этого workflow считается проверенным end-to-end. Игровые механики и asset-библиотека продолжаются отдельными задачами. 
