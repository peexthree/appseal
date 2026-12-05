# Reddit — пост про AppSeal

*Площадка: Reddit. Основная версия — английская (Reddit — международная площадка), ниже — русская версия для русскоязычных сабреддитов. Целевые сабреддиты: r/SideProject, r/SaaS, r/indiehacker-сообщества.*

## English version (primary)

**Title:** I built a free scanner that checks AI-built web apps before you ship them (125 checks, about a minute)

Like most of you, I ship side projects built with v0, Lovable, Bolt and Cursor. Building takes an evening. Checking what actually got deployed — exposed .env files, missing security headers, an admin panel anyone can find, a site that is basically an empty shell — almost never happens. So I built AppSeal, a black-box scanner for AI-built web apps.

You paste a live URL, it runs 125 checks in about a minute (no install, no signup for the first scan) and gives you an A+ to E grade with a plain-language fix plan. It checks secrets and API-key leaks (21 checks), security headers and TLS (26), exposed admin panels and endpoints (27), liveness and content quality (23), and general AI-project hygiene like OG tags and abandoned-project signals (18).

Every A/A+ scan goes into a public registry with an indexable link back to your app, and you can embed a verified badge into your README or landing page. There is also a JSON API and a Telegram bot (@AppSeal_Monitor_Bot) that can watchdog-scan your hosts on a schedule and send weekly digests.

Aggregate stats from 30,000+ harvested AI-built hosts (grade distribution, most common failures, dead-site share) are public at appseal.online/stats — it is a pretty sobering picture of what ships in 2026.

Pricing: first scan free, then one-time passes (from about $6) if you want unlimited scans or monitoring — no subscriptions. The production code is open on GitHub. Curious what it will find on your latest build — my own projects failed the first scan in ways I did not expect.

## Русская версия

**Заголовок:** Сделал бесплатный сканер, который проверяет приложения, собранные с ИИ, перед релизом (125 проверок за минуту)

Как и многие из вас, я собираю сайд-проекты на v0, Lovable, Bolt и Cursor. Сборка занимает вечер. А вот проверка того, что реально уехало на прод, не происходит никогда: открытый .env, отсутствие заголовков безопасности, админка, которую находит любой сканер, или сайт-пустышка, который на половину URL отвечает одинаковым 404. Поэтому я сделал AppSeal — внешний сканер для приложений, собранных с ИИ.

Вставляешь живой URL, примерно через минуту получаешь 125 проверок (без установки и регистрации на первый скан) и оценку от A+ до E с планом исправлений простым языком. Проверяются секреты и утечки ключей (21 проверка), заголовки безопасности и TLS (26), открытые админ-панели (27), живость и качество контента (23), гигиена проекта вроде OG-тегов и признаков заброшенности (18).

Каждый скан с оценкой A/A+ попадает в публичный реестр с индексируемой ссылкой на приложение, а бейдж «проверено» можно вставить в README или на лендинг. Есть JSON API и Telegram-бот (@AppSeal_Monitor_Bot) с мониторингом по расписанию и недельными дайджестами.

Агрегированная статистика по 30 000+ собранных AI-хостов открыта на appseal.online/stats. Первый скан бесплатный, дальше разовые пропуска от 490 рублей — без подписок. Код открыт на GitHub. Интересно, сколько проверок провалит ваш последний проект.
