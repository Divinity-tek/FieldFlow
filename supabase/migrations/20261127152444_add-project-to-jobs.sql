ALTER TABLE public.jobs
ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_jobs_project_id ON public.jobs(project_id);