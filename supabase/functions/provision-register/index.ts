import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const response = (status: number, body: object) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return response(405, { error: "Method not allowed" });
  try {
    const { username, password } = await req.json();
    if (typeof username !== "string" || !/^[a-z0-9_]{3,24}$/.test(username) ||
        typeof password !== "string" || password.length < 8 || password.length > 72) {
      return response(400, { error: "Use 3–24 letters, numbers or underscores and a password of 8–72 characters." });
    }
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const slot = await admin.rpc("provision_registration_slot");
    if (slot.error || !slot.data) return response(429, { error: "Registration unavailable. Try again later." });
    const { error } = await admin.auth.admin.createUser({
      email: username + "@provision.invalid",
      password,
      email_confirm: true,
    });
    if (error) return response(400, { error: "Could not register. Try another username or sign in if you already registered." });
    return response(200, { ok: true });
  } catch {
    return response(400, { error: "Registration failed. Try again." });
  }
});
