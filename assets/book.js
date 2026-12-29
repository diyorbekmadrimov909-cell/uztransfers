/* Booking flow → Supabase `transfer_requests` (same table the admin panel reads) + WhatsApp hand-off.
   The server (rpc/transfer_quote + insert trigger) is the price authority. Texts come from window.TXT (per language). */
(function () {
  "use strict";
  var E = window.ENGINE, SITE = window.SITE || {}, C = E.sb, D = E.D, T = window.TXT || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = E.esc, money = E.money;
  function t(k, o) { var s = T[k] || k; if (o) Object.keys(o).forEach(function (x) { s = s.split("{" + x + "}").join(o[x]); }); return s; }
  var form = $("#bf"); if (!form) return;
  /* Localised display names/alts for vehicles whose catalogue name is generic English text. */
  var VN = { ru: { "tourist-minibus": "Микроавтобус (8–16 мест)", "bus-30": "Туристический автобус — 30 мест", "bus-40": "Туристический автобус — 40 мест", "bus-50": "Туристический автобус (30–50 мест)" },
    uz: { "tourist-minibus": "Mikroavtobus (8–16 oʻrin)", "bus-30": "Turistik avtobus — 30 oʻrin", "bus-40": "Turistik avtobus — 40 oʻrin", "bus-50": "Turistik avtobus (30–50 oʻrin)" } };
  var VS = { ru: " — автомобиль для частного трансфера в Узбекистане", uz: " — Oʻzbekistonda xususiy transfer uchun avtomobil" };
  /* white-background studio-style photos, also used when the admin DB still lists older file names */
  var WIMG = ["chevrolet-onix", "chevrolet-tracker", "hyundai-staria", "mercedes-e-class", "tour-coach", "tourist-minibus"];
  function vn(v) { var m = VN[E.lang]; return (m && m[v.slug]) || v.name; }
  function va(v) { return VS[E.lang] ? vn(v) + VS[E.lang] : (v.image_alt || v.name); }

  var todayD = new Date(); todayD.setMinutes(todayD.getMinutes() - todayD.getTimezoneOffset());
  var TODAY = todayD.toISOString().slice(0, 10);
  var q = new URLSearchParams(location.search);
  var S = { service: "transfer", from: "tas", to: "tashkent", date: "", time: "", trip: "one", rdate: "", rtime: "", pax: 2, bags: 2, veh: null, cat: "all", extras: {}, srv: null };
  if (q.get("service") && E.svc(q.get("service"))) S.service = q.get("service");
  if (q.get("from") && E.loc(q.get("from"))) S.from = q.get("from");
  if (q.get("to") && E.loc(q.get("to"))) S.to = q.get("to");
  if (q.get("date") && q.get("date") >= TODAY) S.date = q.get("date");
  if (+q.get("pax") > 0) S.pax = Math.min(50, +q.get("pax"));
  if (q.get("vehicle") && E.veh(q.get("vehicle"))) S.veh = q.get("vehicle");

  var el = {
    svc: $("#b-svc"), from: $("#b-from"), to: $("#b-to"), toWrap: $("#b-to-wrap"), date: $("#b-date"), time: $("#b-time"),
    trip: $("#b-trip"), tripWrap: $("#b-trip-wrap"), rWrap: $("#b-ret"), rdate: $("#b-rdate"), rtime: $("#b-rtime"),
    pax: $("#b-pax"), bags: $("#b-bags"), filters: $("#b-filters"), list: $("#b-list"), extras: $("#b-extras"),
    flightWrap: $("#b-flight-wrap"), sum: $("#b-sum"), err: $("#b-err"), go: $("#b-go"), ok: $("#b-ok"), main: $("#b-main"),
    cc: $("#b-cc"), phone: $("#b-phone")
  };

  function opts(sel, list, val) { sel.innerHTML = list.map(function (x) { return '<option value="' + esc(x[0]) + '">' + esc(x[1]) + "</option>"; }).join(""); if (val != null) sel.value = val; }
  function services() { return D.serv.filter(function (s) { return s.kind !== "addon"; }); }
  function addons() { return D.serv.filter(function (s) { return s.kind === "addon"; }); }
  function isTransfer() { return S.service === "transfer"; }

  function fillStatic() {
    opts(el.svc, [["transfer", t("svc_transfer")]].concat(services().map(function (s) { return [s.slug, E.svcTitle(s)]; })), S.service);
    var L = D.loc.map(function (l) { return [l[0], E.locName(l[0])]; });
    opts(el.from, L, S.from); opts(el.to, L, S.to);
    var p = []; for (var i = 1; i <= 50; i++) p.push([i, E.fmtPax(i)]);
    opts(el.pax, p, S.pax);
    var b = []; for (i = 0; i <= 30; i++) b.push([i, t("bags_opt", { n: i })]);
    opts(el.bags, b, S.bags);
    el.date.min = TODAY; el.rdate.min = TODAY;
    if (S.date) el.date.value = S.date;
  }

  function read() {
    S.service = el.svc.value; S.from = el.from.value; S.to = isTransfer() ? el.to.value : el.from.value;
    S.date = el.date.value; S.time = el.time.value; S.rdate = el.rdate.value; S.rtime = el.rtime.value;
    S.pax = +el.pax.value; S.bags = +el.bags.value;
    S.extras = {};
    $$("[data-x]", el.extras).forEach(function (x) { var n = x.type === "checkbox" ? (x.checked ? 1 : 0) : (+x.value || 0); if (n) S.extras[x.dataset.x] = n; });
  }

  function routeOk(v) { return !isTransfer() || E.onRoute(v, S.from, S.to); }
  function fits(v) {
    if (v.availability === "unavailable" || !routeOk(v)) return false;
    if (S.pax > (v.pax_max || v.pax)) return false;
    if (v.bags != null && S.bags > v.bags) return false;
    return true;
  }

  function vehPrice(v) {
    var s = E.svc(S.service);
    if (isTransfer()) { var pr = E.price(v, S.from, S.to); if (pr.req) return null; return S.trip === "round" ? E.roundTrip(v, pr) : pr.p; }
    if (s && s.kind === "hourly") return E.hourly(s, v);
    return null;
  }

  function renderMode() {
    var tf = isTransfer();
    el.toWrap.hidden = !tf; el.tripWrap.hidden = !tf; el.rWrap.hidden = !(tf && S.trip === "round");
    $("#b-from-l").textContent = tf ? t("pick") : t("city");
    var air = E.loc(S.from); el.flightWrap.hidden = !(air && air[3] === 1);
    var hint = $("#b-phint"); if (hint) { var airAny = (air && air[3] === 1) || (tf && E.loc(S.to) && E.loc(S.to)[3] === 1); var txt = (air && air[3] === 1) ? X.h_air : X.h_city; $("span", hint).textContent = txt; hint.hidden = !txt; }
    $$("button", el.trip).forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.trip === S.trip)); });
  }

  function renderFilters() {
    var cs = [["all", t("all")]];
    D.cats.forEach(function (c) { if (D.veh.some(function (v) { return v.category === c[0]; })) cs.push([c[0], E.L(c[1])]); });
    el.filters.innerHTML = cs.map(function (c) { return '<button type="button" data-cat="' + esc(c[0]) + '" aria-pressed="' + (S.cat === c[0]) + '">' + esc(c[1]) + "</button>"; }).join("");
  }

  /* ── 2026-11: icons, extra texts (en/ru/uz) ── */
  var X = {
    en: { addr: "Hotel or address", addr_ph: "e.g. Hotel Uzbekistan, Amir Temur 45", h_air: "Your driver meets you in the arrivals hall. Add your flight number so we can follow your arrival time.", h_city: "Write the hotel name or address so the driver comes to the right door.", ac: "A/C", child: "Child seat", less: "Fewer", more: "More", addr_n: "Pick-up / drop-off address" },
    ru: { addr: "Отель или адрес", addr_ph: "напр. отель «Узбекистан», Амира Темура 45", h_air: "Водитель встретит вас в зале прилёта. Укажите номер рейса — мы будем следить за временем прилёта.", h_city: "Напишите название отеля или адрес, чтобы водитель подъехал к нужному входу.", ac: "Кондиционер", child: "Детское кресло", less: "Меньше", more: "Больше", addr_n: "Адрес подачи / высадки" },
    uz: { addr: "Mehmonxona yoki manzil", addr_ph: "masalan: Uzbekistan mehmonxonasi, Amir Temur 45", h_air: "Haydovchi sizni kelish zalida kutib oladi. Kelish vaqtini kuzatishimiz uchun reys raqamini yozing.", h_city: "Haydovchi toʻgʻri eshikka kelishi uchun mehmonxona nomi yoki manzilni yozing.", ac: "Konditsioner", child: "Bolalar oʻrindigʻi", less: "Kamroq", more: "Koʻproq", addr_n: "Olib ketish / tushirish manzili" }
  }[E.lang] || null;
  if (!X) X = { addr: "Hotel or address", addr_ph: "", h_air: "", h_city: "", ac: "A/C", child: "Child seat", less: "−", more: "+", addr_n: "Address" };
  var IC = {
    seat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="7" r="3.2"/><path d="M5.5 20c.6-3.6 3.2-6 6.5-6s5.9 2.4 6.5 6"/></svg>',
    bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="7" width="14" height="13" rx="2"/><path d="M9 7V4.5h6V7M9 20v1.5M15 20v1.5"/></svg>',
    ac: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 6l2.5-1.5M9.5 19.5 12 18l2.5 1.5"/></svg>',
    child: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4h4l2 9h5l1 7H8z"/><path d="M7 4 6 13"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>'
  };
  function vfeat(v, cap, bag) {
    var o = '<span class="vf"><span>' + IC.seat + "<b>" + esc(cap) + "</b></span><span>" + IC.bag + "<b>" + esc(bag) + "</b></span>";
    if (v.ac !== false) o += "<span>" + IC.ac + esc(X.ac) + "</span>";
    if (v.child_seat) o += "<span>" + IC.child + esc(X.child) + "</span>";
    return o + "</span>";
  }

  function renderList() {
    var vs = D.veh.filter(function (v) { return S.cat === "all" || v.category === S.cat; });
    vs = vs.slice().sort(function (a, b) { var fa = fits(a) ? 0 : 1, fb = fits(b) ? 0 : 1; return fa - fb || (a.sort || 0) - (b.sort || 0); });
    if (S.veh && !fits(E.veh(S.veh) || {})) S.veh = null;
    el.list.innerHTML = vs.map(function (v) {
      var ok = fits(v), p = vehPrice(v), img = WIMG.indexOf(v.slug) > -1 ? "/img/fleet/w/" + v.slug + ".webp" : (/^bus-/.test(v.slug) ? "/img/fleet/w/tour-coach.webp" : E.img((v.images && v.images[0]) || ""));
      var cap = t("seats_n", { n: (v.pax_max && v.pax_max > v.pax ? v.pax + "–" + v.pax_max : v.pax) });
      var bag = v.bags != null ? t("suitcases_n", { n: v.bags }) : t("group_luggage");
      var img2 = (WIMG.indexOf(v.slug) > -1 || /^bus-/.test(v.slug)) ? "" : E.img((v.images && v.images[1]) || "");
      var avail = v.availability === "on_request" ? '<span class="chip gold">' + t("onreq_chip") + "</span>" : '<span class="chip t">' + t("usually") + "</span>";
      var why = !ok ? '<span class="chip">' + (v.availability === "unavailable" || !routeOk(v) ? t("na_route") : t("too_small")) + "</span>" : avail;
      return '<button type="button" class="veh" role="radio" data-v="' + esc(v.slug) + '" aria-checked="' + (S.veh === v.slug) + '"' + (ok ? "" : ' aria-disabled="true" tabindex="-1"') + ">" +
        (img ? '<img src="' + esc(img) + '" alt="' + esc(va(v)) + '" width="150" height="113" loading="lazy" decoding="async"' + (img2 ? ' data-alt-src="' + esc(img2) + '"' : "") + ">" : '<span class="girih" style="width:150px;aspect-ratio:4/3;border-radius:12px"></span>') +
        "<span><h3>" + esc(vn(v)) + '</h3><span class="muted" style="font-size:.85rem">' + esc(E.catName(v.category)) + "</span>" + vfeat(v, cap, bag) +
        '<span class="chips" style="margin-top:8px">' + why + "</span></span>" +
        '<span class="pr">' + (p != null ? "<small>" + (isTransfer() ? (S.trip === "round" ? t("rt_l") : t("ow_l")) : t("total_l")) + "</small><b>" + money(p) + "</b><small>" + t("per_vehicle") + "</small>"
          : "<small>" + t("price_l") + '</small><b style="font-size:1.1rem">' + t("on_request") + "</b>") + "</span></button>";
    }).join("") || '<p class="muted">' + t("no_veh") + "</p>";
    $$("img[data-alt-src]", el.list).forEach(function (im) { im.addEventListener("error", function () { var a = im.getAttribute("data-alt-src"); if (a) { im.removeAttribute("data-alt-src"); im.src = a; } }, { once: true }); });
  }

  function renderExtras() {
    var v = E.veh(S.veh);
    el.extras.innerHTML = addons().map(function (s) {
      var fee = E.addonFee(s, v), ft = fee == null ? t("in_reply") : "+" + money(fee) + (s.per === "seat" ? " " + t("per_seat") : s.per === "hour" ? " " + t("per_hour") : "");
      var n = S.extras[s.slug] || 0, desc = E.L(s.description);
      if (s.per === "trip") return '<label class="ex"><input type="checkbox" data-x="' + esc(s.slug) + '"' + (n ? " checked" : "") + '><span><b style="font-weight:600">' + esc(E.svcTitle(s)) + '</b><br><small class="muted">' + esc(desc) + '</small></span><span class="p">' + ft + "</span></label>";
      var mx = s.per === "seat" ? 4 : 8, o = ""; for (var i = 0; i <= mx; i++) o += "<option" + (i === n ? " selected" : "") + ">" + i + "</option>";
      return '<label class="ex"><span style="flex:1"><b style="font-weight:600">' + esc(E.svcTitle(s)) + '</b><br><small class="muted">' + esc(desc) + '</small></span><select data-x="' + esc(s.slug) + '" style="width:76px;min-height:42px" aria-label="' + esc(E.svcTitle(s)) + '">' + o + '</select><span class="p">' + ft + "</span></label>";
    }).join("");
  }

  function calc() {
    var v = E.veh(S.veh), o = { rows: [], total: null, unknown: false, req: false };
    if (!v) return o;
    var tt = 0, sv = E.svc(S.service);
    if (isTransfer()) {
      var pr = E.price(v, S.from, S.to); if (pr.req) { o.req = true; return o; }
      if (S.trip === "round") { tt = E.roundTrip(v, pr); o.rows.push([t("round_trip"), money(tt)]); } else { tt = pr.p; o.rows.push([t("one_way"), money(tt)]); }
    } else if (sv && sv.kind === "hourly") {
      var hp = E.hourly(sv, v); if (hp == null) { o.req = true; return o; } tt = hp; o.rows.push([E.svcTitle(sv), money(hp)]);
    } else { o.req = true; return o; }
    addons().forEach(function (s) {
      var n = Math.min(S.extras[s.slug] || 0, 20); if (!n) return; if (s.per === "trip") n = 1;
      var fee = E.addonFee(s, v), lb = E.svcTitle(s) + (n > 1 ? " ×" + n : "");
      if (fee == null) { o.unknown = true; o.rows.push([lb, t("in_reply")]); } else { tt += fee * n; o.rows.push([lb, "+" + money(fee * n)]); }
    });
    o.total = tt; return o;
  }

  function key() { return [S.veh, S.from, S.to, S.trip, S.service, JSON.stringify(S.extras)].join("|"); }
  function fmtDate(iso) {
    if (T.locale === "uz-UZ") { var p = iso.split("-"); return p[2] + "." + p[1] + "." + p[0]; }
    try { return new Date(iso + "T12:00:00").toLocaleDateString(T.locale || "en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }); } catch (e) { return iso; }
  }

  function renderSum() {
    var v = E.veh(S.veh), o = calc(), sv = E.svc(S.service);
    var shown = (S.srv && S.srv.key === key() && !S.srv.q.request) ? +S.srv.q.total : o.total;
    var lines = [];
    lines.push([t("s_service"), isTransfer() ? t("s_private") : E.svcTitle(sv || {})]);
    lines.push([isTransfer() ? t("s_route") : t("city"), isTransfer() ? E.locName(S.from) + " → " + E.locName(S.to) : E.locName(S.from)]);
    var km = isTransfer() ? E.kmFor(S.from, S.to) : null, rt = isTransfer() && E.findRoute(S.from, S.to);
    if (km) lines.push([t("s_dist"), "≈ " + km + " km" + (rt && rt.duration ? " · " + rt.duration : "")]);
    lines.push([t("date"), S.date ? fmtDate(S.date) + (S.time ? ", " + S.time : "") : "—"]);
    if (isTransfer() && S.trip === "round") lines.push([t("s_return"), S.rdate ? fmtDate(S.rdate) + (S.rtime ? ", " + S.rtime : "") : "—"]);
    lines.push([t("s_group"), t("s_group_v", { p: S.pax, b: S.bags })]);
    lines.push([t("s_vehicle"), v ? vn(v) : t("s_none")]);
    o.rows.forEach(function (r) { lines.push(r); });
    var pd = promoDisc(shown); if (pd) { lines.push([PT.promo + " " + S.promo.code, "−" + money(pd)]); shown = shown - pd; }
    var tot = !v ? '<span class="muted">' + t("s_choose") + "</span>" : (o.req || shown == null ? t("on_request") : "<b>" + money(shown) + "</b>");
    el.sum.innerHTML = '<h3 style="margin-bottom:10px">' + t("s_title") + "</h3>" + lines.map(function (l) { return '<div class="line"><span>' + esc(l[0]) + "</span><span>" + esc(l[1]) + "</span></div>"; }).join("") +
      '<div class="tot"><span>' + t("s_total") + (o.unknown ? "*" : "") + "</span>" + tot + "</div>" +
      '<p class="note">' + (o.unknown ? t("s_star") + " " : "") + t("s_note") + "</p>";
    if (typeof updBar === "function") updBar();
  }

  function renderAll() { renderMode(); renderFilters(); renderList(); renderExtras(); renderSum(); }

  ["change", "input"].forEach(function (ev) {
    form.addEventListener(ev, function (e) {
      if (!e.target.matches("select,input")) return;
      if (e.target.closest(".f")) e.target.closest(".f").classList.remove("bad");
      var structural = ["b-svc", "b-from", "b-to", "b-pax", "b-bags"].indexOf(e.target.id) > -1;
      read();
      if (e.target.id === "b-svc" && !isTransfer()) S.trip = "one";
      if (structural) { renderMode(); renderList(); renderExtras(); }
      renderSum();
    });
  });
  el.trip.addEventListener("click", function (e) { var b = e.target.closest("button[data-trip]"); if (!b) return; S.trip = b.dataset.trip; read(); renderMode(); renderList(); renderSum(); });
  el.filters.addEventListener("click", function (e) { var b = e.target.closest("button[data-cat]"); if (!b) return; S.cat = b.dataset.cat; renderFilters(); renderList(); });
  el.list.addEventListener("click", function (e) {
    var b = e.target.closest(".veh"); if (!b || b.getAttribute("aria-disabled") === "true") return;
    S.veh = b.dataset.v; S.srv = null;
    $$(".veh", el.list).forEach(function (x) { x.setAttribute("aria-checked", String(x === b)); });
    read(); renderExtras(); renderSum();
  });
  el.list.addEventListener("keydown", function (e) { if ((e.key === " " || e.key === "Enter") && e.target.classList.contains("veh")) { e.preventDefault(); e.target.click(); } });
  $("#b-swap").addEventListener("click", function () { var x = el.from.value; el.from.value = el.to.value; el.to.value = x; read(); renderMode(); renderList(); renderSum(); });
  el.phone.addEventListener("input", function () { var d = el.phone.value.replace(/[^\d]/g, "").slice(0, 14); el.phone.value = d.replace(/(\d{3})(?=\d{2})/g, "$1 "); });

  function fail(id, msg) { el.err.textContent = msg; var f = $("#" + id); if (f) { var w = f.closest(".f"); if (w) w.classList.add("bad"); if (checks[id]) fieldMsg(id, msg); f.focus(); f.scrollIntoView({ behavior: "smooth", block: "center" }); } return false; }
  function validate() {
    read(); el.err.textContent = "";
    var v = E.veh(S.veh);
    if (isTransfer() && S.from === S.to) return fail("b-to", t("e_same"));
    if (!S.date || S.date < TODAY) return fail("b-date", t("e_date"));
    if (isTransfer() && S.trip === "round" && (!S.rdate || S.rdate < S.date)) return fail("b-rdate", t("e_rdate"));
    if (!v) { el.err.textContent = t("e_veh"); el.list.scrollIntoView({ behavior: "smooth", block: "center" }); return false; }
    if (!fits(v)) return fail("b-pax", t("e_pax"));
    if ($("#b-name").value.trim().length < 2) return fail("b-name", t("e_name"));
    var digits = el.phone.value.replace(/\D/g, "");
    if (digits.length < 6 || digits.length > 14) return fail("b-phone", t("e_phone"));
    var em = $("#b-email").value.trim(); if (!em) return fail("b-email", t("e_email_req")); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return fail("b-email", t("e_email"));
    if (!$("#b-consent").checked) return fail("b-consent", t("e_consent"));
    return true;
  }

  var WA_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .1-3.3-.8-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3.1.2.1.6-.1 1.1z"/></svg>';

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!validate()) return;
    var v = E.veh(S.veh), tf = isTransfer(), rt = tf && S.trip === "round", o = calc();
    var shown = (S.srv && S.srv.key === key() && !S.srv.q.request) ? +S.srv.q.total : o.total;
    var contact = el.cc.value + " " + el.phone.value.trim();
    var ref = "TR-" + Array.from({ length: 6 }, function () { return "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]; }).join("");
    var ch = S.extras["child-seat"] || 0, exl = Object.keys(S.extras).map(function (k) { return { slug: k, qty: S.extras[k] }; });
    var exTxt = exl.map(function (x) { return x.slug + (x.qty > 1 ? " x" + x.qty : ""); });
    var sv = E.svc(S.service), svt = tf ? "Transfer" : (sv ? (sv.title && sv.title.en) || sv.slug : "Customised journey");
    var src = "Source: " + (SITE.domain || location.hostname) + " (" + E.lang + ")";
    var name = $("#b-name").value.trim(), email = $("#b-email").value.trim(), flight = $("#b-flight").value.trim(), notes = $("#b-notes").value.trim();
    var addr = $("#b-addr") ? $("#b-addr").value.trim() : ""; if (addr) notes = X.addr_n + ": " + addr + (notes ? "\n" + notes : "");
    var pin = $("#b-pin") ? $("#b-pin").value.trim() : ""; if (/^-?\d{1,2}\.\d+,-?\d{1,3}\.\d+$/.test(pin)) notes = "\ud83d\udccd Pick-up pin: https://maps.google.com/?q=" + pin + (notes ? "\n" + notes : "");
    var base = {
      ref: ref, status: "New", name: name, contact: contact, email: email || null,
      from_place: E.loc(S.from)[1], to_place: E.loc(S.to)[1], travel_date: S.date, travel_time: S.time || null,
      pax: S.pax, bags: S.bags, price_usd: shown != null ? shown : null, flight: flight || null, lang: E.lang
    };
    var more = "Service: " + svt + "\nVehicle: " + v.name + " (" + v.category + ")\nTrip: " + (rt ? "round trip, return " + S.rdate + " " + S.rtime : "one way") +
      (ch ? "\nChild seats: " + ch : "") + (exTxt.length ? "\nExtras: " + exTxt.join(", ") : "") + (o.unknown ? "\n(Some extras are confirmed on request)" : "");
    var full = Object.assign({}, base, {
      vehicle_class: v.name, vehicle_slug: v.slug, vehicle_name: v.name, service: S.service, from_loc: S.from, to_loc: S.to,
      trip_type: rt ? "round-trip" : "one-way", return_date: rt ? S.rdate : null, return_time: rt ? (S.rtime || null) : null,
      child_seats: ch, extras: exl, promo_code: S.promo ? S.promo.code : null, notes: (notes ? notes + "\n" : "") + src
    });
    var legacy = Object.assign({}, base, { vehicle_class: v.name, notes: more + (notes ? "\nNotes: " + notes : "") + "\n" + src });
    var msg = t("wa_hi", { ref: ref }) + "\n" + t("from") + ": " + E.locName(S.from) + "\n" + t("to") + ": " + E.locName(S.to) + "\n" + t("date") + ": " + S.date + " " + (S.time || "") +
      "\n" + t("s_group") + ": " + t("s_group_v", { p: S.pax, b: S.bags }) + "\n" + t("s_vehicle") + ": " + vn(v) + (rt ? "\n" + t("round_trip") + ": " + S.rdate + " " + S.rtime : "") +
      (exl.length ? "\n" + t("extras") + ": " + exl.map(function (x) { var s = E.svc(x.slug); return (s ? E.svcTitle(s) : x.slug) + (x.qty > 1 ? " ×" + x.qty : ""); }).join(", ") : "") +
      (shown != null ? "\n" + t("s_total") + ": " + money(shown - promoDisc(shown)) + (promoDisc(shown) ? " (" + PT.promo + " " + S.promo.code + " −" + money(promoDisc(shown)) + ")" : "") : "") + (flight ? "\n" + t("flight") + ": " + flight : "") + (notes ? "\n" + t("notes") + ": " + notes : "") +
      "\n" + t("name") + ": " + name + "\n" + t("contact") + ": " + contact;

    el.go.disabled = true; el.go.textContent = t("sending");
    function details() {
      var rows = [], uNotes = $("#b-notes").value.trim();
      function r(k, val, html) { if (val == null || val === "") return; rows.push('<div style="padding:7px 0;border-top:1px solid rgba(15,29,51,.07)"><div style="font-size:.8rem;color:#6b7280">' + esc(k) + '</div><div style="font-weight:600;overflow-wrap:anywhere">' + (html ? val : esc(val)) + "</div></div>"); }
      r(t("name"), name); r(t("contact"), contact); r(PT.em, email);
      r(t("from"), E.locName(S.from)); r(t("to"), E.locName(S.to));
      r(t("date"), S.date); r(PT.time_l, S.time);
      if (rt) r(t("round_trip"), S.rdate + " " + (S.rtime || ""));
      r(t("s_group"), t("s_group_v", { p: S.pax, b: S.bags })); r(t("s_vehicle"), vn(v));
      if (exl.length) r(t("extras"), exl.map(function (x) { var q = E.svc(x.slug); return (q ? E.svcTitle(q) : x.slug) + (x.qty > 1 ? " ×" + x.qty : ""); }).join(", "));
      r(t("flight"), flight); r(X.addr_n, addr);
      if (/^-?\d{1,2}\.\d+,-?\d{1,3}\.\d+$/.test(pin)) r(PT.pin_l, '<a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + pin + '">📍 ' + esc(PT.pin_v) + "</a>", true);
      if (shown != null) r(t("s_total"), money(shown - promoDisc(shown)) + (promoDisc(shown) ? " (" + PT.promo + " " + S.promo.code + ")" : ""));
      r(t("notes"), uNotes);
      return '<div class="bdet" style="text-align:left;border:1px solid rgba(15,29,51,.12);border-radius:12px;padding:12px 14px;margin:0 0 16px;background:#fff"><b style="display:block;margin-bottom:6px">' + esc(PT.det) + '</b><div style="font-size:.95rem">' + rows.join("") + "</div></div>";
    }
    function done(saved) {
      el.go.disabled = false; el.go.textContent = t("send");
      var wa = "https://wa.me/" + (SITE.wa || "") + "?text=" + encodeURIComponent(msg);
      el.main.hidden = true; el.ok.hidden = false;
      el.ok.innerHTML = '<div class="panel ok-box' + (saved ? "" : " w") + '" role="status" tabindex="-1">' +
        '<div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (saved ? '<path d="M5 12l5 5 9-10"/>' : '<path d="M12 8v5M12 16.5v.5"/><circle cx="12" cy="12" r="9"/>') + "</svg></div>" +
        (saved && name ? '<h2 class="ty"></h2><p class="muted" style="margin:-4px 0 12px">' + (function (x) { x = x.replace(/^[^—–]+[—–]\s*/, ""); return x.charAt(0).toUpperCase() + x.slice(1); })(t("ok_t")) + "</p>" : "<h2>" + t(saved ? "ok_t" : "fail_t") + "</h2>") + '<p class="muted" style="margin:0">' + t("ref") + '</p><p class="ref"></p>' +
        (saved ? '<div class="savecode" style="background:#fff7e6;border:1px dashed #c9a14a;border-radius:12px;padding:12px 14px;margin:0 0 16px;text-align:left"><b style="display:block;margin-bottom:4px">💾 ' + esc(PT.save_t) + '</b><span class="small" style="display:block">' + esc(PT.save_p) + '</span><button type="button" class="btn ghost sm cpref" style="margin-top:10px">' + esc(PT.copy) + "</button></div>" : "") +
        details() +
        "<p>" + t(saved ? "ok_p" : "fail_p") + "</p>" +
        '<div class="acts"><a class="btn wa" target="_blank" rel="noopener" id="ok-wa">' + WA_SVG + t(saved ? "ok_wa" : "fail_wa") + "</a>" +
        (SITE.tg ? '<a class="btn ghost" target="_blank" rel="noopener" href="' + esc(SITE.tgUrl || ("https://t.me/" + SITE.tg)) + '">Telegram</a>' : "") +
        '<a class="btn ghost" href="' + (T.home_url || "/") + '">' + t("back_home") + "</a></div>" +
        (saved ? '<p class="small" style="margin:16px 0 0">' + esc(PT.check) + ' <a href="' + PT.url + "?ref=" + encodeURIComponent(ref) + '">' + esc(PT.check_l) + "</a></p>" : "") + "</div>";
      $(".ref", el.ok).textContent = ref; $("#ok-wa", el.ok).href = wa; var tyEl = $(".ty", el.ok); if (tyEl) tyEl.textContent = PT.ty.replace("{n}", name.split(/\s+/)[0]);
      var cp = $(".cpref", el.ok); if (cp) cp.addEventListener("click", function () { var fin = function () { cp.textContent = PT.copied; setTimeout(function () { cp.textContent = PT.copy; }, 2000); }; try { if (navigator.clipboard) navigator.clipboard.writeText(ref).then(fin, fin); else fin(); } catch (x) { fin(); } });
      window.scrollTo({ top: Math.max(0, el.ok.getBoundingClientRect().top + window.scrollY - 100), behavior: "smooth" });
      $(".ok-box", el.ok).focus({ preventScroll: true });
      try { if (window.gtag) window.gtag("event", "generate_lead", { value: shown || 0, currency: "USD" }); } catch (x) {}
    }
    function post(row) {
      return fetch(C.url + "/rest/v1/transfer_requests", { method: "POST", headers: { "Content-Type": "application/json", Prefer: "return=minimal", apikey: C.key, Authorization: "Bearer " + C.key }, body: JSON.stringify(row) });
    }
    function send() { post(full).then(function (r) { if (r.ok) return done(true); return post(legacy).then(function (r2) { done(r2.ok); }); }).catch(function () { done(false); }); }
    if (!C) { done(false); return; }
    fetch(C.url + "/rest/v1/rpc/transfer_quote", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: C.key, Authorization: "Bearer " + C.key },
      body: JSON.stringify({ p_vehicle: v.slug, p_from: S.from, p_to: S.to, p_trip: rt ? "round-trip" : "one-way", p_service: S.service, p_extras: exl })
    }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (qq) {
      if (qq && qq.ok === false) { el.go.disabled = false; el.go.textContent = t("send"); el.err.textContent = t("e_unavail"); return; }
      if (qq && qq.ok === true) {
        var qt = qq.request ? null : +qq.total;
        if ((qt == null) !== (shown == null) || (qt != null && Math.abs(qt - shown) > 0.009)) {
          S.srv = { key: key(), q: qq }; el.go.disabled = false; el.go.textContent = t("send"); renderSum(); el.err.textContent = t("e_price"); return;
        }
        base.price_usd = full.price_usd = legacy.price_usd = qt;
      }
      send();
    });
  });

  /* ── layout: trip + contact first, then vehicles, extras (collapsible), summary + submit ── */
  var exd = null;
  (function compact() {
    var tripP = el.from.closest(".panel"), vehP = $("#vehicle"), exP = el.extras.closest(".panel"), detP = $("#b-name").closest(".panel");
    if (!tripP || !vehP || !exP || !detP) return;
    /* hotel / address field + pick-up hint inside the trip panel */
    var g = el.toWrap.parentNode;
    var af = document.createElement("div"); af.className = "f full";
    af.innerHTML = '<label for="b-addr">' + esc(X.addr) + '</label><input id="b-addr" name="addr" autocomplete="street-address" placeholder="' + esc(X.addr_ph) + '" maxlength="160"><p class="phint" id="b-phint" hidden>' + IC.pin + "<span></span></p>";
    g.insertBefore(af, el.toWrap.nextSibling);
    var end = document.createElement("div"); end.className = "bk-end";
    var consent = $("#b-consent").closest("label"), note = el.go.nextElementSibling;
    [consent, el.err, el.go, note].forEach(function (n) { if (n) end.appendChild(n); });
    el.main.insertBefore(detP, vehP);
    el.main.appendChild(exP); el.main.appendChild(end);
    $$(".panel h2 .n", el.main).forEach(function (n, i) { n.textContent = i + 1; });
    var h = $("h2", exP);
    if (h) { exd = document.createElement("details"); exd.className = "exd"; var sm = document.createElement("summary"); sm.appendChild(h); exd.appendChild(sm); exd.appendChild(el.extras); exP.appendChild(exd); }
    var aside = $("aside.sum", form), mq = window.matchMedia("(max-width:1000px)"), sumM = document.createElement("div");
    sumM.className = "sum sum-m"; end.insertBefore(sumM, end.firstChild);
    function place() { if (mq.matches) { if (el.sum.parentNode !== sumM) sumM.appendChild(el.sum); } else if (aside && el.sum.parentNode !== aside) aside.insertBefore(el.sum, aside.firstChild); }
    place(); if (mq.addEventListener) mq.addEventListener("change", place); else if (mq.addListener) mq.addListener(place);
  })();

  /* ── +/− counters drive the original selects (the selects stay the source of truth) ── */
  function stepper(sel) {
    if (!sel) return;
    var w = document.createElement("div"); w.className = "stp";
    w.innerHTML = '<button type="button" data-d="-1" aria-label="' + esc(X.less) + '">−</button><output aria-live="polite"></output><button type="button" data-d="1" aria-label="' + esc(X.more) + '">+</button>';
    sel.parentNode.insertBefore(w, sel); sel.tabIndex = -1; sel.setAttribute("aria-hidden", "true");
    var lab = sel.id && $('label[for="' + sel.id + '"]'); if (lab) { lab.removeAttribute("for"); lab.id = lab.id || sel.id + "-l"; w.setAttribute("role", "group"); w.setAttribute("aria-labelledby", lab.id); }
    function sync() { var o = sel.options[sel.selectedIndex]; $("output", w).textContent = o ? o.value : ""; $("output", w).setAttribute("aria-label", o ? o.text : ""); var b = $$("button", w); b[0].disabled = sel.selectedIndex <= 0; b[1].disabled = sel.selectedIndex >= sel.options.length - 1; }
    w.addEventListener("click", function (e) { var b = e.target.closest("button[data-d]"); if (!b) return; var i = Math.max(0, Math.min(sel.options.length - 1, sel.selectedIndex + (+b.dataset.d))); if (i === sel.selectedIndex) return; sel.selectedIndex = i; sel.dispatchEvent(new Event("change", { bubbles: true })); sync(); });
    sel.addEventListener("change", sync); sync();
    return sync;
  }
  var syncPax = null, syncBags = null;

  /* ── inline validation as the guest types (messages come from the page's own texts) ── */
  function fieldMsg(id, msg) { var f = $("#" + id); if (!f) return; var w = f.closest(".f"); if (!w) return; var m = $(".fe", w); if (!m) { m = document.createElement("span"); m.className = "fe"; w.appendChild(m); } m.textContent = msg || ""; w.classList.toggle("bad", !!msg); w.classList.toggle("ok", !msg && !!f.value.trim()); }
  var checks = {
    "b-name": function (v) { return v.length < 2 ? t("e_name") : ""; },
    "b-phone": function (v) { var d = v.replace(/\D/g, ""); return d.length < 6 || d.length > 14 ? t("e_phone") : ""; },
    "b-email": function (v) { return !v ? t("e_email_req") : (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? "" : t("e_email")); }
  };
  Object.keys(checks).forEach(function (id) {
    var f = $("#" + id); if (!f) return;
    f.addEventListener("blur", function () { if (f.value.trim()) fieldMsg(id, checks[id](f.value.trim())); });
    f.addEventListener("input", function () { var w = f.closest(".f"); if (w && w.classList.contains("bad")) fieldMsg(id, checks[id](f.value.trim())); });
  });

  function updBar() {
    if (syncPax) syncPax(); if (syncBags) syncBags();
    if (!exd) return;
    var n = Object.keys(S.extras).length, c = $(".cnt", exd);
    if (n && !c) { c = document.createElement("span"); c.className = "cnt"; $("h2", exd).appendChild(c); }
    if (c) { if (n) c.textContent = n; else c.remove(); }
  }

  /* ── 2026-12: promo codes (validated by rpc/promo_check; the server re-applies the discount on insert) ── */
  var PT = ({
    en: { promo: "Promo code", ph: "Enter code", apply: "Apply", rm: "Remove", ok: "Code applied", bad: "This code is not valid", exp: "This code has expired", used: "This code has been fully used", min: "Code works from {m}", check: "You can check or cancel your booking any time:", check_l: "Check my booking", url: "/my-booking/", ty: "Thank you, {n}!", save_t: "Save this code", save_p: "You will need this booking number and your e-mail or phone to check or cancel your booking. Take a screenshot or copy it.", copy: "Copy code", copied: "Copied ✓", det: "Your booking details", em: "E-mail", pin_l: "Pick-up point", pin_v: "Open on the map", time_l: "Time" },
    ru: { promo: "Промокод", ph: "Введите код", apply: "Применить", rm: "Убрать", ok: "Промокод применён", bad: "Промокод недействителен", exp: "Срок действия промокода истёк", used: "Промокод уже использован", min: "Промокод действует от {m}", check: "Проверить или отменить бронь можно в любое время:", check_l: "Проверить бронь", url: "/ru/my-booking/", ty: "Спасибо, {n}!", save_t: "Сохраните этот код", save_p: "Номер брони и ваш e-mail или телефон понадобятся, чтобы проверить или отменить бронь. Сделайте скриншот или скопируйте код.", copy: "Скопировать код", copied: "Скопировано ✓", det: "Данные вашей брони", em: "E-mail", pin_l: "Место посадки", pin_v: "Открыть на карте", time_l: "Время" },
    uz: { promo: "Promokod", ph: "Kodni kiriting", apply: "Qoʻllash", rm: "Olib tashlash", ok: "Promokod qoʻllandi", bad: "Promokod notoʻgʻri", exp: "Promokod muddati tugagan", used: "Promokod limiti tugagan", min: "Promokod {m} dan boshlab ishlaydi", check: "Bronni istalgan vaqtda tekshirish yoki bekor qilish mumkin:", check_l: "Bronimni tekshirish", url: "/uz/my-booking/", ty: "Rahmat, {n}!", save_t: "Bu kodni saqlang", save_p: "Bronni tekshirish yoki bekor qilish uchun shu bron raqami va e-mail yoki telefoningiz kerak boʻladi. Skrinshot qiling yoki kodni nusxalang.", copy: "Kodni nusxalash", copied: "Nusxalandi ✓", det: "Bron maʼlumotlaringiz", em: "E-mail", pin_l: "Olib ketish joyi", pin_v: "Xaritada ochish", time_l: "Vaqt" }
  })[E.lang] || null;
  if (!PT) PT = { promo: "Promo code", ph: "", apply: "Apply", rm: "Remove", ok: "OK", bad: "Invalid", exp: "Expired", used: "Used", min: "Min {m}", check: "", check_l: "Check my booking", url: "/my-booking/", ty: "Thank you, {n}!", save_t: "Save this code", save_p: "", copy: "Copy", copied: "Copied", det: "Your booking details", em: "E-mail", pin_l: "Pick-up point", pin_v: "Open on the map", time_l: "Time" };
  function promoDisc(total) {
    var p = S.promo; if (!p || total == null || !isFinite(total)) return 0;
    if (p.min_total != null && total < +p.min_total) return 0;
    var d = p.percent != null ? Math.round(total * +p.percent / 100) : Math.min(+p.amount, total);
    return Math.max(0, d || 0);
  }
  (function promoUI() {
    var end = $(".bk-end", el.main) || el.go.parentNode; if (!end) return;
    var w = document.createElement("div"); w.className = "promo";
    w.innerHTML = '<label for="b-promo">' + esc(PT.promo) + '</label><div class="pr-row"><input id="b-promo" autocomplete="off" autocapitalize="characters" maxlength="30" placeholder="' + esc(PT.ph) + '"><button type="button" class="btn ghost sm" id="b-promo-go">' + esc(PT.apply) + '</button></div><p class="pr-msg" aria-live="polite"></p>';
    end.insertBefore(w, end.firstChild);
    var st = document.createElement("style"); st.textContent = ".promo{margin:0 0 14px}.promo label{display:block;margin-bottom:6px}.pr-row{display:flex;gap:8px}.pr-row input{flex:1;min-width:0;text-transform:uppercase}.pr-row .btn{flex:none;min-height:50px}.pr-msg{margin:6px 0 0;font-size:.9rem;min-height:1.2em}.pr-msg.ok{color:#1f7a52}.pr-msg.bad{color:#b3261e}"; document.head.appendChild(st);
    var inp = $("#b-promo"), btn = $("#b-promo-go"), msg = $(".pr-msg", w);
    function say(x, ok) { msg.textContent = x; msg.className = "pr-msg " + (ok ? "ok" : "bad"); }
    function clear() { S.promo = null; inp.disabled = false; inp.value = ""; btn.textContent = PT.apply; msg.textContent = ""; renderSum(); }
    function apply() {
      if (S.promo) { clear(); return; }
      var code = inp.value.trim().toUpperCase(); if (!code) { inp.focus(); return; }
      if (!C) { say(PT.bad); return; }
      btn.disabled = true;
      var o = calc(), tot = (S.srv && S.srv.key === key() && !S.srv.q.request) ? +S.srv.q.total : o.total;
      fetch(C.url + "/rest/v1/rpc/promo_check", { method: "POST", headers: { "Content-Type": "application/json", apikey: C.key, Authorization: "Bearer " + C.key }, body: JSON.stringify({ p_code: code, p_total: null }) })
        .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
        .then(function (j) {
          btn.disabled = false;
          if (!j || !j.ok) { var rs = j && j.reason; say(rs === "expired" || rs === "not_started" ? PT.exp : rs === "used_up" ? PT.used : PT.bad); return; }
          S.promo = { code: j.code, percent: j.percent, amount: j.amount, min_total: j.min_total };
          inp.value = j.code; inp.disabled = true; btn.textContent = PT.rm;
          if (j.min_total != null && tot != null && tot < +j.min_total) say(PT.min.replace("{m}", money(+j.min_total)), false);
          else say(PT.ok + (j.percent != null ? " (−" + (+j.percent) + "%)" : " (−" + money(+j.amount) + ")"), true);
          renderSum();
        });
    }
    btn.addEventListener("click", apply);
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); apply(); } });
    var qp = new URLSearchParams(location.search).get("promo"); if (qp) { inp.value = qp.toUpperCase(); setTimeout(apply, 400); }
  })();

  fillStatic(); syncPax = stepper(el.pax); syncBags = stepper(el.bags); renderAll();
  E.ready.then(function (live) { if (live) { fillStatic(); read(); renderAll(); } });
  if (location.hash === "#vehicle" && S.veh) setTimeout(function () { var x = $('.veh[data-v="' + S.veh + '"]'); if (x) x.scrollIntoView({ block: "center" }); }, 50);
})();
