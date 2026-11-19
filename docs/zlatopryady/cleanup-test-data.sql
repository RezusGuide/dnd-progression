-- ============================================================================
--
--   ТОЛЬКО ПОСЛЕ БЭКАПА (ветка в Neon). Выполнять в Neon → SQL Editor.
--
-- ============================================================================
--
-- Чистка тестовых данных перед настоящей игрой. Удаляет всё тестовое и
-- оставляет учётные записи (кроме testuser) и информацию о мире.
--
-- Порядок:
--   1. Neon → Branches → Create branch (это и есть бэкап).
--   2. Выполнить ЧАСТЬ 1 (только SELECT, ничего не меняет) и посмотреть,
--      что удалится.
--   3. Выполнить ЧАСТЬ 2 целиком (BEGIN … COMMIT). Если что-то пошло не так
--      до COMMIT, всё откатывается само; после COMMIT - восстановление из
--      ветки-бэкапа.
--   4. ЧАСТЬ 3 (SELECT) - проверить, что осталось.
--
-- Остаётся:
--   users (кроме testuser), roles, user_roles, world_articles,
--   option_override и unlock_flag (настройки «Справочника»), gm_note
--   (правила мира), availability_profiles и availability_exceptions
--   (расписания игроков).
--
-- Удаляется:
--   персонажи и всё, что от них зависит (заклинания, записки, черновики,
--   заявки, аспекты, инвентарь, посылки, участие в снах), кампании,
--   объявления, дела-сны, подборы и сессии календаря, журнал действий ГМа,
--   библиотека предметов, пользователь testuser с его расписанием.
--
-- После чистки нумерация дел-снов начнётся заново с №0001; другой номер
-- ГМ вписывает при создании дела.
--
-- Бэкенд во время чистки лучше остановить (deploy\home\stop.ps1).


-- ============================================================================
-- ЧАСТЬ 1. Посмотреть, что удалится (ничего не меняет)
-- ============================================================================

SELECT 'characters' AS "таблица", count(*) AS "строк" FROM characters
UNION ALL SELECT 'character_proficient_saves', count(*) FROM character_proficient_saves
UNION ALL SELECT 'character_proficient_skills', count(*) FROM character_proficient_skills
UNION ALL SELECT 'character_expertise_skills', count(*) FROM character_expertise_skills
UNION ALL SELECT 'character_attacks', count(*) FROM character_attacks
UNION ALL SELECT 'character_aspects', count(*) FROM character_aspects
UNION ALL SELECT 'known_spells', count(*) FROM known_spells
UNION ALL SELECT 'research_notes', count(*) FROM research_notes
UNION ALL SELECT 'research_drafts_v2', count(*) FROM research_drafts_v2
UNION ALL SELECT 'admission_requests', count(*) FROM admission_requests
UNION ALL SELECT 'inventory_items', count(*) FROM inventory_items
UNION ALL SELECT 'chest_rewards', count(*) FROM chest_rewards
UNION ALL SELECT 'dream_participations', count(*) FROM dream_participations
UNION ALL SELECT 'dream_cases', count(*) FROM dream_cases
UNION ALL SELECT 'campaigns', count(*) FROM campaigns
UNION ALL SELECT 'announcements', count(*) FROM announcements
UNION ALL SELECT 'game_sessions', count(*) FROM game_sessions
UNION ALL SELECT 'session_poll_participants', count(*) FROM session_poll_participants
UNION ALL SELECT 'session_polls', count(*) FROM session_polls
UNION ALL SELECT 'gm_action_log', count(*) FROM gm_action_log
UNION ALL SELECT 'item_templates', count(*) FROM item_templates;

-- Все пользователи. «удалить» = да только у testuser.
SELECT u.id, u.username, u.email,
       CASE WHEN u.username = 'testuser' THEN 'да' ELSE 'нет' END AS "удалить",
       (SELECT count(*) FROM characters c WHERE c.user_id = u.id) AS "персонажей"
FROM users u
ORDER BY u.id;

-- Почта или имя похожи на тестовые. НЕ удаляются: решите сами и при
-- необходимости уберите их в «Пульт ГМ → Пропуска».
SELECT u.id, u.username, u.email
FROM users u
WHERE u.username <> 'testuser'
  AND (u.email ILIKE '%@example.%' OR u.email ILIKE '%test%' OR u.email ILIKE '%.local'
       OR u.username ILIKE '%test%' OR u.username ILIKE 'demo%')
ORDER BY u.id;

-- Все таблицы базы. Если здесь есть таблица, которой нет ни в списке
-- «Удаляется», ни в «Остаётся» (осталась от старых версий сайта), она
-- скриптом не трогается.
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;


-- ============================================================================
-- ЧАСТЬ 2. Удаление (одной транзакцией)
-- ============================================================================

BEGIN;

-- Всё, что ссылается на персонажей.
DELETE FROM dream_participations;
DELETE FROM chest_rewards;
DELETE FROM inventory_items;
DELETE FROM known_spells;
DELETE FROM research_notes;
DELETE FROM research_drafts_v2;
DELETE FROM admission_requests;
DELETE FROM character_aspects;
DELETE FROM character_attacks;
DELETE FROM character_expertise_skills;
DELETE FROM character_proficient_skills;
DELETE FROM character_proficient_saves;
DELETE FROM characters;

-- Дела-сны, календарь (сессии ссылаются на подборы), затем кампании:
-- на них ссылались персонажи, сны, подборы и сессии.
DELETE FROM dream_cases;
DELETE FROM game_sessions;
DELETE FROM session_poll_participants;
DELETE FROM session_polls;
DELETE FROM campaigns;

-- Объявления, журнал действий ГМа, библиотека предметов.
DELETE FROM announcements;
DELETE FROM gm_action_log;
DELETE FROM item_templates;

-- Пользователь testuser: сначала его строки в остающихся таблицах.
DELETE FROM availability_exceptions WHERE user_id IN (SELECT id FROM users WHERE username = 'testuser');
DELETE FROM availability_profiles WHERE user_id IN (SELECT id FROM users WHERE username = 'testuser');
DELETE FROM user_roles WHERE user_id IN (SELECT id FROM users WHERE username = 'testuser');
DELETE FROM users WHERE username = 'testuser';

COMMIT;


-- ============================================================================
-- ЧАСТЬ 3. Проверка: что осталось
-- ============================================================================

SELECT 'users' AS "таблица", count(*) AS "строк" FROM users
UNION ALL SELECT 'roles', count(*) FROM roles
UNION ALL SELECT 'user_roles', count(*) FROM user_roles
UNION ALL SELECT 'world_articles', count(*) FROM world_articles
UNION ALL SELECT 'option_override', count(*) FROM option_override
UNION ALL SELECT 'unlock_flag', count(*) FROM unlock_flag
UNION ALL SELECT 'gm_note', count(*) FROM gm_note
UNION ALL SELECT 'availability_profiles', count(*) FROM availability_profiles
UNION ALL SELECT 'availability_exceptions', count(*) FROM availability_exceptions
UNION ALL SELECT 'characters (должно быть 0)', count(*) FROM characters
UNION ALL SELECT 'campaigns (должно быть 0)', count(*) FROM campaigns;
