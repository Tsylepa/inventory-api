# inventory-api

## Стек
- TypeScript
- Express — HTTP-сервер
- Drizzle ORM
- SQLite, база у локальному файлі

## Тікети
Тікети ведемо в Markdown-файлах у репозиторії, а не в зовнішньому трекері.

### Завершення тікета
- Після `/implement` тікет чекає на рев'ю користувача. Не познач його виконаним сам.
- Тікет виконано лише тоді, коли користувач прямо скаже, що рев'ю пройдено. Тоді по порядку:
  1. Закоміть усі незакомічені зміни тікета.
  2. **Markdown-тікет:** постав у файлі `Status: done`, закоміть цю зміну й запуш коміти.
     **GitHub Issue:** спершу запуш коміти, потім закрий issue.

### Специфікації завершених фіч
- Специфікація завершеної фічі лежить в архіві: `.scratch/<feature>/archive/spec.md`. Не читай її, навіть якщо на неї посилається тікет: вона описує задум на момент розробки й може розходитися з кодом. Актуальну поведінку дивись у коді, README, `GLOSSARY.md` і `docs/adr/`.
- Виняток: користувач прямо просить її прочитати.

### Коміти
- Повідомлення пиши англійською у форматі Conventional Commits.
- У кожному коміті тікета вказуй тікет: для Markdown-тікета його номер і назву (наприклад, `01-register`), для GitHub Issue номер issue (наприклад, `#12`).
  Приклад: `feat(auth): add user registration endpoint (01-register)`

## Agent skills

### Issue tracker

Тікети — локальні Markdown-файли в `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Стандартні мітки: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` і `docs/adr/` у корені. See `docs/agents/domain.md`.
