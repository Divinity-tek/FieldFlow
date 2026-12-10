CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_requested_role text;
  v_assigned_role public.app_role;
  v_full_name text;
BEGIN
  v_requested_role := lower(trim(coalesce(NEW.raw_user_meta_data ->> 'requested_role', '')));
  v_full_name := nullif(trim(coalesce(NEW.raw_user_meta_data ->> 'full_name', '')), '');

  -- Allow-list of self-signup roles; privileged roles (admin, team_lead,
  -- service_desk, associate_coordinator) cannot be self-assigned.
  IF v_requested_role IN ('client', 'engineer', 'partner', 'recruiter', 'employee') THEN
    v_assigned_role := v_requested_role::public.app_role;
  ELSE
    v_assigned_role := 'client'::public.app_role;
  END IF;

  INSERT INTO public.profiles (user_id, email, full_name)
  VALUES (NEW.id, NEW.email, coalesce(v_full_name, split_part(NEW.email, '@', 1)))
  ON CONFLICT (user_id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = coalesce(EXCLUDED.full_name, public.profiles.full_name);

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, v_assigned_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';