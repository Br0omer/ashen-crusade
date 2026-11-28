# feature/inc-20261128-5af9abce — диагностика таймаута ready в browser-preview smoke

## Цель
Добавить в `tests/browser-preview-smoke.mjs` диагностику для таймаута ожидания ready (PR #18): при сбое сообщать URL, состояние картинки героя, статус, кнопку, `document.readyState` и ошибки браузерных событий.

## Критерии приёмки
- При ошибке `waitForFunction` ready итоговое сообщение содержит: URL страницы; `img#hero-preview` — `complete`, `naturalWidth`, `naturalHeight`, `currentSrc` (или «missing»); текст `#asset-status` (или «missing»); наличие и `disabled` у `#play` (или «missing»); `document.readyState`; до 12 браузерных событий (pageerror, requestfailed, console error, HTTP-ответы ≥400).
- Исходное сообщение таймаута сохраняется; сбор снимка защищён от собственных ошибок и не маскирует исходный сбой.
- Критерии PASS не ослаблены: таймаут ready остаётся 30000 мс, `assertBrowserHealthy(errors)` и условие ready не изменены, ретраев page errors/ресурсов нет. Новые console/HTTP события идут только в диагностику и не влияют на PASS.
- Форматирование — экспортированная чистая функция `formatReadyDiagnostics`, покрытая unit-тестами в `tests/browser-preview-smoke.test.mjs`; вывод ограничен по длине.
- Изменены только `tests/browser-preview-smoke.mjs`, `tests/browser-preview-smoke.test.mjs` и этот документ. Workflow, приложение, прототипы, принятые сборки, `docs/releases.md` и `.DS_Store` не затронуты.

## Проверки
- `node --test tests/browser-preview-smoke.test.mjs` — включая два новых теста форматера (полный снимок; отсутствующие элементы, недоступный снимок, ограничение размера).
- `node .opencode/scripts/dev-flow.mjs check` — все базовые контракты и тесты.
- Просмотр diff: затронуты только перечисленные файлы.
- Реальный Chromium/CI на PR #18 Developer не запускал; содержимое диагностики в реальном сбое проявится только при следующем прогоне CI. QA/ручная приёмка игры не требуется: игровое поведение не менялось.
