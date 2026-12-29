/* Pricing engine — identical rules to the main site's transfer system, so the admin panel
   and the server-side quote (rpc/transfer_quote) agree with the prices shown here.
   Requires window.CAT (catalog.js) and optionally window.SB_CFG (config.js). */
(function () {
  "use strict";
  var CAT = window.CAT;
  var BODY_IMG = {"car-uz-cobalt.webp":"body-sedan.webp","chevrolet-cobalt-1.webp":"body-sedan.webp","chevrolet-lacetti-1.webp":"body-sedan.webp","chevrolet-lacetti-2.webp":"body-sedan.webp","chevrolet-lacetti-3.webp":"body-sedan.webp","chevrolet-nexia-1.webp":"body-sedan.webp","chevrolet-nexia-2.webp":"body-sedan.webp","chevrolet-nexia-3.webp":"body-sedan.webp","chevrolet-onix-1.webp":"body-sedan.webp","chevrolet-onix-2.webp":"body-sedan.webp","chevrolet-onix-3.webp":"body-sedan.webp","chevrolet-malibu-1.webp":"body-comfort.webp","chevrolet-malibu-2.webp":"body-comfort.webp","chevrolet-malibu-3.webp":"body-comfort.webp","hyundai-sonata-1.webp":"body-comfort.webp","hyundai-sonata-2.webp":"body-comfort.webp","hyundai-sonata-3.webp":"body-comfort.webp","car-uz-kia-k5.webp":"body-comfort.webp","kia-k5-2.webp":"body-comfort.webp","kia-k5-3.webp":"body-comfort.webp","toyota-camry-1.webp":"body-business.webp","toyota-camry-2.webp":"body-business.webp","toyota-camry-3.webp":"body-business.webp","mercedes-e-class-1.webp":"body-premium.webp","mercedes-e-class-2.webp":"body-premium.webp","mercedes-e-class-3.webp":"body-premium.webp","bmw-5-series-1.webp":"body-premium.webp","bmw-5-series-2.webp":"body-premium.webp","bmw-5-series-3.webp":"body-premium.webp","mercedes-s-class-1.webp":"body-luxury.webp","mercedes-s-class-2.webp":"body-luxury.webp","mercedes-s-class-3.webp":"body-luxury.webp","bmw-7-series-1.webp":"body-luxury.webp","bmw-7-series-2.webp":"body-luxury.webp","bmw-7-series-3.webp":"body-luxury.webp","mercedes-v-class-1.webp":"body-minivan.webp","mercedes-v-class-2.webp":"body-minivan.webp","mercedes-v-class-3.webp":"body-minivan.webp","hyundai-staria-1.webp":"body-minivan.webp","hyundai-staria-2.webp":"body-minivan.webp","hyundai-staria-3.webp":"body-minivan.webp","car-uz-starex.webp":"body-minivan.webp","hyundai-h1-2.webp":"body-minivan.webp","hyundai-h1-3.webp":"body-minivan.webp","mercedes-vito-1.webp":"body-minivan.webp","mercedes-vito-2.webp":"body-minivan.webp","mercedes-vito-3.webp":"body-minivan.webp","mercedes-sprinter-1.webp":"body-minibus.webp","mercedes-sprinter-2.webp":"body-minibus.webp","ford-transit-2.webp":"body-minibus.webp","tourist-minibus-1.webp":"body-minibus.webp","bus-30-1.webp":"body-bus.webp","bus-40-1.webp":"body-bus.webp","bus-40-2.webp":"body-bus.webp","bus-50-1.webp":"body-bus.webp","bus-50-2.webp":"body-bus.webp"};
  var E = {
    D: { veh: CAT.veh, routes: CAT.routes, pricing: CAT.pricing, loc: CAT.loc, km: CAT.km, akm: CAT.akm, cats: CAT.cats, serv: CAT.serv },
    ready: null
  };
  var D = E.D;
  E.lang = ((document.documentElement.lang || "en").slice(0, 2));
  E.L = function (o) { return o ? (o[E.lang] || o.en || "") : ""; };
  /* images are served from this site (/img/fleet/); full URLs typed in the admin are used as-is */
  E.img = function (src) {
    if (!src) return "";
    if (/^https?:\/\//.test(src)) return src;
    var b = src.split("/").pop();
    /* old per-model photos (still listed in the admin DB) now show the body-type picture */
    if (BODY_IMG[b]) b = BODY_IMG[b];
    if (CAT.localImgs && CAT.localImgs.indexOf(b) > -1) return "/img/fleet/" + b;
    return "/img/fleet/" + b;
  };
  E.loc = function (id) { for (var i = 0; i < D.loc.length; i++) if (D.loc[i][0] === id) return D.loc[i]; return null; };
  E.locName = function (id) { var t = CAT.loct && CAT.loct[E.lang] && CAT.loct[E.lang][id]; if (t) return t; var l = E.loc(id); return l ? l[1] : id; };
  E.svcTitle = function (s) { return (s && (E.L(s.title) || s.slug)) || ""; };
  E.veh = function (slug) { for (var i = 0; i < D.veh.length; i++) if (D.veh[i].slug === slug) return D.veh[i]; return null; };
  E.svc = function (slug) { for (var i = 0; i < D.serv.length; i++) if (D.serv[i].slug === slug) return D.serv[i]; return null; };
  E.catName = function (c) { for (var i = 0; i < D.cats.length; i++) if (D.cats[i][0] === c) return E.L(D.cats[i][1]) || c; return c; };
  function dp(km) { var P = D.pricing, mn = +P.min_price || 20, mx = +P.max_price || 100, x = Math.max(0, Math.min(1, (km - 10) / 990)); return mn + (mx - mn) * Math.pow(x, 0.7); }
  E.findRoute = function (a, b) { for (var i = 0; i < D.routes.length; i++) { var r = D.routes[i]; if ((r.from_loc === a && r.to_loc === b) || (r.from_loc === b && r.to_loc === a)) return r; } return null; };
  E.kmFor = function (a, b) {
    var A = E.loc(a), B = E.loc(b); if (!A || !B || a === b) return null;
    if (A[2] === B[2]) { if (A[3] !== B[3]) return D.akm[A[2]] || 12; return null; }
    return D.km[A[2] + "-" + B[2]] || D.km[B[2] + "-" + A[2]] || null;
  };
  /* admin can limit a route to certain vehicles (Routes & prices → "Mavjud") */
  E.onRoute = function (v, a, b) {
    var r = E.findRoute(a, b), vs = r && r.vehicle_slugs;
    return !(vs && vs.length && vs.indexOf(v.slug) < 0);
  };
  E.price = function (v, a, b) {
    if (!v || a === b) return { req: 1 };
    var r = E.findRoute(a, b);
    /* Fixed prices only: a vehicle has a price on a route only when catalog.js lists one
       for it. Every other route / vehicle is "price on request" (no formula estimates). */
    var km = r && r.km != null ? +r.km : E.kmFor(a, b);
    var ov = r && r.prices && r.prices[v.slug]; if (ov != null && ov !== "") return { p: +ov, km: km, r: r };
    return { req: 1 };
  };
  E.roundTrip = function (v, pr) {
    var r = pr.r;
    if (r && r.prices_rt && r.prices_rt[v.slug] != null && r.prices_rt[v.slug] !== "") return +r.prices_rt[v.slug];
    if (r && r.rt_price != null && r.rt_price !== "") return Math.ceil(r.rt_price * (+v.price_mult || 1) / 5) * 5;
    var d = +D.pricing.round_trip_discount || 0, full = pr.p * 2; return full - Math.round(full * d / 100);
  };
  E.addonFee = function (s, v) {
    var sf = v && v.service_fees && v.service_fees[s.slug]; if (sf != null && sf !== "") return +sf;
    if (s.slug === "waiting-time" && v && v.waiting_fee != null && v.waiting_fee !== "") return +v.waiting_fee;
    return s.price_from != null && s.price_from !== "" ? +s.price_from : null;
  };
  E.hourly = function (s, v) {
    if (!s || !v || s.kind !== "hourly") return null;
    if (s.hours >= 8 && v.price_fullday != null && v.price_fullday !== "") return +v.price_fullday;
    if (s.hours && v.price_hour != null && v.price_hour !== "") return +v.price_hour * s.hours;
    if (s.price_from != null && s.price_from !== "") return +s.price_from;
    return null;
  };
  /* cheapest bookable price for a pair (used by the quick widget) */
  E.fromPrice = function (a, b, cat) {
    var best = null;
    D.veh.forEach(function (v) {
      if (v.availability === "unavailable" || !E.onRoute(v, a, b)) return;
      if (cat && cat !== "*" && (cat.charAt(0) === "=" ? v.slug !== cat.slice(1) : v.category !== cat)) return;
      var pr = E.price(v, a, b); if (!pr.req && (best == null || pr.p < best)) best = pr.p;
    });
    return best;
  };
  E.money = function (n) { return "$" + Math.round(n); };
  E.fmtPax = function (n) { var T = window.TXT || {}; return n === 1 ? (T.pax_1 || "1 passenger") : (T.pax_n || "{n} passengers").replace("{n}", n); };
  E.esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };

  /* live data managed in the admin panel (own Supabase project "uz transfer.com").
     Falls back silently to the built-in catalogue when tables are empty or unreachable. */
  var C = window.SB_CFG;
  E.sb = C || null;
  function get(t, qs) {
    return fetch(C.url + "/rest/v1/" + t + "?" + qs, { headers: { apikey: C.key, Authorization: "Bearer " + C.key } })
      .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  /* Vehicles, routes and prices come from catalog.js only (fixed price list).
     The admin database is still read for extra services (add-ons). */
  E.ready = (!C ? Promise.resolve(null) : get("transfer_services", "select=*&published=eq.true&order=sort.asc"))
    .then(function (S) { if (Array.isArray(S) && S.length) D.serv = S; return true; });
  window.ENGINE = E;
})();
