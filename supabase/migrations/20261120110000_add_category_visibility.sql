ALTER TABLE public.categories
ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT true;

UPDATE public.categories
SET is_public = true
WHERE is_public IS NULL;

ALTER TABLE public.categories
ALTER COLUMN is_public SET DEFAULT true,
ALTER COLUMN is_public SET NOT NULL;
