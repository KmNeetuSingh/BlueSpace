require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");

const SUPABASE_URL = process.env.SUPABASE_URL;
// The public (anon / publishable) key. Older .env files put it in SUPABASE_SERVICE_KEY,
// so fall back to that rather than break an existing deployment.
const ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_KEY;
// The secret (service_role) key. Only server-side jobs that must skip RLS need it,
// such as billing usage and the payment webhook.
const SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

console.log("SUPABASE_URL:", SUPABASE_URL || "MISSING");
console.log("SUPABASE_ANON_KEY:", ANON_KEY ? "Loaded" : "MISSING");
console.log("SUPABASE_SERVICE_KEY:", SERVICE_KEY ? "Loaded" : "MISSING");

// Never keep a session on a server client. A client that has signed someone in
// sends that person's token on every later query, whoever the request is from.
const NO_SESSION = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

// Shared server client. Do not call auth.signIn* or auth.signUp on it.
const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { auth: NO_SESSION });

// A fresh client for one sign-in or sign-up, thrown away after the request.
function createAuthClient() {
  return createClient(SUPABASE_URL, ANON_KEY, { auth: NO_SESSION });
}

// A client that queries as the logged-in user, so RLS sees auth.uid() = their id
// and only lets them touch their own rows.
function createUserClient(accessToken) {
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: NO_SESSION,
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

async function testSupabase() {
  try {
    const { error } = await supabase.from("todos").select("id", { head: true }).limit(1);
    if (error) {
      console.error("Supabase connection failed:", error.message);
    } else {
      console.log("Supabase connected.");
    }
  } catch (err) {
    console.error("Error connecting to Supabase:", err.message);
  }
}

testSupabase();

// require("../config/supabase") still returns the shared client; the helpers ride along.
module.exports = supabase;
module.exports.createAuthClient = createAuthClient;
module.exports.createUserClient = createUserClient;
