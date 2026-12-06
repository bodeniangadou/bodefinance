-- À exécuter APRÈS le script et l'insertion dans app_owner : « obtenu » doit être égal à « attendu ».
select 'tables protégées (RLS)' as controle, count(*) as obtenu, 4 as attendu from pg_tables where schemaname = 'public' and rowsecurity and tablename in ('app_owner','accounts','categories','transactions')
union all select 'règles d''accès', count(*), 3 from pg_policies where schemaname = 'public'
union all select 'fonctions', count(*), 3 from pg_proc where pronamespace = 'public'::regnamespace and proname in ('is_owner','touch','restore_backup')
union all select 'propriétaire déclaré', count(*), 1 from public.app_owner;
