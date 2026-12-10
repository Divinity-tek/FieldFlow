-- 1. Add 'employee' to the role enum (if using a Postgres enum)
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'employee';
-- 2. Check your existing handle_new_user() function definition first:
SELECT pg_get_functiondef(oid)
FROM pg_proc
WHERE proname = 'handle_new_user';