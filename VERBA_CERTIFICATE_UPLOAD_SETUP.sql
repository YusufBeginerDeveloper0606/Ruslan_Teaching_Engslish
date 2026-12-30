-- Verba English: private Storage bucket for teacher-uploaded certificate PNGs
-- Run once in Supabase SQL Editor.

ALTER TABLE public.certificates
  ADD COLUMN IF NOT EXISTS image_path text,
  ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('certificate-images', 'certificate-images', false, 8388608, ARRAY['image/png'])
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 8388608,
  allowed_mime_types = ARRAY['image/png'];

-- SECURITY DEFINER avoids RLS recursion/visibility issues when Storage policies
-- check membership in the private certificate_admins table.
CREATE OR REPLACE FUNCTION public.is_certificate_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.certificate_admins
    WHERE user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_certificate_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_certificate_admin() TO authenticated;

DROP POLICY IF EXISTS "Certificate admins upload PNGs" ON storage.objects;
CREATE POLICY "Certificate admins upload PNGs"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'certificate-images' AND public.is_certificate_admin());

DROP POLICY IF EXISTS "Certificate admins read PNGs" ON storage.objects;
CREATE POLICY "Certificate admins read PNGs"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'certificate-images' AND public.is_certificate_admin());

DROP POLICY IF EXISTS "Certificate admins delete PNGs" ON storage.objects;
CREATE POLICY "Certificate admins delete PNGs"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'certificate-images' AND public.is_certificate_admin());

-- Mark the two existing demo records as test records so the admin UI can delete them.
UPDATE public.certificates
SET is_test = true
WHERE student_name IN ('Test Student', 'Test Student2');
