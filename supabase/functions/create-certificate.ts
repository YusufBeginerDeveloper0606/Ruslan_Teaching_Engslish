import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
const hash = async (value: string) => {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes)).map((b) => b.toString(16).padStart(2, "0")).join("");
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const auth = req.headers.get("Authorization");
  if (!auth) return json({ error: "Unauthorized" }, 401);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json({ error: "Unauthorized" }, 401);

  const db = createClient(url, service);
  const { data: admin } = await db.from("certificate_admins").select("user_id")
    .eq("user_id", userData.user.id).maybeSingle();
  if (!admin) return json({ error: "Admin access required" }, 403);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const { student_name, level, assessment_date, issue_date, reading, listening, writing, speaking, overall,
    public_name_consent, public_scores_consent, is_test, image_path } = body ?? {};

  if (typeof student_name !== "string" || !student_name.trim() ||
      !["A1","A2","B1","B2","C1","C2"].includes(level) ||
      typeof assessment_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(assessment_date) ||
      typeof issue_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(issue_date) ||
      typeof image_path !== "string" || !/^certificates\/[a-zA-Z0-9-]+\.png$/.test(image_path)) {
    return json({ error: "Check student name, CEFR level, assessment date and PNG upload" }, 400);
  }
  for (const score of [reading, listening, writing, speaking, overall]) {
    if (score !== null && score !== undefined &&
        (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 100)) {
      return json({ error: "Scores must be numbers from 0 to 100" }, 400);
    }
  }
  // Confirm that the uploaded PNG exists before registering the certificate.
  const { data: image, error: imageError } = await db.storage.from("certificate-images").download(image_path);
  if (imageError || !image) return json({ error: "Uploaded PNG was not found in private storage" }, 400);

  const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(tokenBytes).map((b) => b.toString(16).padStart(2, "0")).join("");
  const tokenHash = await hash(token);

  const { data: certificate, error } = await db.from("certificates").insert({
    student_name: student_name.trim(), level, assessment_date, issue_date,
    reading: reading ?? null, listening: listening ?? null, writing: writing ?? null,
    speaking: speaking ?? null, overall: overall ?? null,
    public_name_consent: public_name_consent === true,
    public_scores_consent: public_scores_consent === true,
    is_test: is_test === true, image_path, verification_token_hash: tokenHash,
  }).select("id, certificate_id, student_name, level, assessment_date, issue_date, status, image_path, is_test").single();

  if (error || !certificate) return json({ error: "Could not create certificate", details: error?.message }, 500);

  const verificationUrl = `https://verbaenglish.com/certificates/?id=${encodeURIComponent(certificate.certificate_id)}`;
  await db.from("certificate_audit").insert({
    certificate_id: certificate.id, action: "created", details: { created_by: userData.user.id },
  });
  return json({ certificate, verification_url: verificationUrl });
});
