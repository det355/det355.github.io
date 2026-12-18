// Site settings. The two Supabase values come from Supabase > Project Settings > API.
// The "anon" / "publishable" key is meant to be public: what each person can read or
// change is enforced by the database rules, not by keeping this key secret.
// Never put the "service_role" / "secret" key here.
export const CONFIG = {
  SUPABASE_URL: "https://zmluyraczfhrymqtarxh.supabase.co",
  SUPABASE_KEY: "sb_publishable_iR93JlDD63VlTm1DYDCrVg_4Z84MrTK",

  // The test database (optional): a second, free Supabase project with made-up data for trying things out.
  // Same kind of values as above, from that project. While these are empty there's no test database.
  // An admin opens it from Admin > Settings, or with ?test=1 after the site's address (?test=0 goes back);
  // a striped bar shows on every page while it's on. See SETUP.md, "A test database".
  TEST_SUPABASE_URL: "",
  TEST_SUPABASE_KEY: "",

  SITE_NAME: "Tiger HQ",
  UNIT_LINE: "AFROTC Detachment 355",
  MOTTO: "The Flying Tigers",

  // Logins are usernames. Behind the scenes each one is <username>@LOGIN_DOMAIN,
  // an address that can never receive mail. Must match the SQL (app.create_login).
  LOGIN_DOMAIN: "accounts.invalid",
};
