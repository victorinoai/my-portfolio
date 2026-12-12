// Supabase project for victohq.com/work.
// Paste from Supabase: Project Settings > API. The anon key is meant to be public;
// the data is protected by the row-level rules in supabase/work-tracker.sql.
// Never put the service_role key here.
window.WORK_CONFIG = {
  supabaseUrl: 'https://mjaqnxzpjektmzjdokas.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1qYXFueHpwamVrdG16amRva2FzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NTc3MTMsImV4cCI6MjExMjIzMzcxM30.VfYma-n8cHRgPzlUyDNq_3DuPC-hQ5_a5wElOngK5cI',
  // Cloudflare Turnstile site key (public, like the anon key). The secret key goes only in Supabase:
  // Authentication > Attack Protection. Fill this in and deploy BEFORE switching CAPTCHA on in Supabase.
  turnstileSiteKey: ''
};
