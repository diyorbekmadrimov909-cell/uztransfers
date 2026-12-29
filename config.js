// Optional Supabase backend. Use ONLY the publishable (anon) key here, never the service_role key.
var SB_URL = "";
var SB_KEY = "";

window.SB_CFG = /^(sb_publishable_|eyJ)/.test(SB_KEY) ? { url: SB_URL, key: SB_KEY } : null;
window.SITE = {brand:"UZ Transfers",domain:"example.com",wa:"998000000000",tg:"+998000000001",tgUrl:"https://t.me/example",email:"info@example.com"};
