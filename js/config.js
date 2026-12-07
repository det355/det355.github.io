// Site settings. The two Supabase values come from Supabase > Project Settings > API.
// The "anon" / "publishable" key is meant to be public: what each person can read or
// change is enforced by the database rules, not by keeping this key secret.
// Never put the "service_role" / "secret" key here.
export const CONFIG = {
  SUPABASE_URL: "https://YOUR-PROJECT-REF.supabase.co",
  SUPABASE_KEY: "REPLACE_WITH_ANON_KEY",

  SITE_NAME: "Tiger HQ",
  UNIT_LINE: "AFROTC Detachment 355",
  MOTTO: "The Flying Tigers",

  // Logins are usernames. Behind the scenes each one is <username>@LOGIN_DOMAIN,
  // an address that can never receive mail. Must match the SQL (app.create_login).
  LOGIN_DOMAIN: "accounts.invalid",
};
