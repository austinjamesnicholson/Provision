import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const response = (status: number, body: object) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return response(405, { error: "Method not allowed" });
  try {
    const { login, code, password } = await req.json();
    if (typeof login !== "string" || !login.trim() || login.length > 254 ||
        typeof code !== "string" || !uuid.test(code.trim()) ||
        typeof password !== "string" || password.length < 8 ||
        new TextEncoder().encode(password).length > 72) {
      return response(400, { error: "Enter your username or email, recovery code, and a new password of 8–72 bytes." });
    }
    const name = login.trim().toLowerCase();
    const email = name.includes("@") ? name : name + "@provision.invalid";
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const reservation = crypto.randomUUID();
    const claim = await admin.rpc("provision_claim_password_recovery", {
      login_email: email, recovery_code: code.trim().toLowerCase(), reservation,
    });
    if (claim.error) return response(503, { error: "Password recovery is temporarily unavailable." });
    if (!claim.data) return response(400, { error: "Recovery code is invalid, expired, or already used." });
    const { error } = await admin.auth.admin.updateUserById(claim.data, { password });
    if (error) {
      await admin.rpc("provision_finish_password_recovery", { reservation, succeeded: false });
      return response(400, { error: "Password could not be changed. Try a different password." });
    }
    // Even if finalization fails, the reservation prevents this code being reused.
    await admin.rpc("provision_finish_password_recovery", { reservation, succeeded: true });
    return response(200, { ok: true });
  } catch {
    return response(503, { error: "Recovery unavailable. If your password changed, sign in using the new password. Otherwise request a replacement code." });
  }
});
