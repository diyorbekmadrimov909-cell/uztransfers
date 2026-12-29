/* Guest reviews: live list of approved reviews + review form (new reviews wait for admin approval). */
(function () {
  "use strict";
  var C = window.SB_CFG;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  function card(r, box) {
    var n = Math.max(1, Math.min(5, r.rating | 0 || 5)), meta = [r.country, r.route].filter(Boolean).join(" · ");
    return '<article class="rvw rv in"><span class="stars" role="img" aria-label="' + esc((box.dataset.stars || "{n}/5").replace("{n}", n)) + '">' + "★★★★★".slice(0, n) + '<span class="off">' + "★★★★★".slice(0, 5 - n) + "</span></span>" +
      '<p class="txt">' + esc(r.body) + '</p><footer><span class="av" aria-hidden="true">' + esc((r.name || "?").trim().charAt(0).toUpperCase()) + "</span><span><b>" + esc(r.name) + "</b>" + (meta ? "<small>" + esc(meta) + "</small>" : "") + "</span></footer>" +
      (r.reply ? '<div class="rv-reply"><b>' + esc(box.dataset.reply || "") + "</b><p>" + esc(r.reply) + "</p></div>" : "") + "</article>";
  }
  var boxes = Array.prototype.slice.call(document.querySelectorAll("[data-reviews]"));
  if (C && boxes.length) {
    var lim = Math.max.apply(null, boxes.map(function (b) { return +b.dataset.reviews || 6; }));
    fetch(C.url + "/rest/v1/transfer_reviews?select=name,country,rating,route,body,reply&approved=eq.true&order=featured.desc,sort.asc,created_at.desc&limit=" + lim, { headers: { apikey: C.key, Authorization: "Bearer " + C.key } })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (rows) {
        if (!Array.isArray(rows)) return;
        boxes.forEach(function (b) {
          var list = rows.slice(0, +b.dataset.reviews || 6), empty = b.parentNode.querySelector(".rv-empty");
          b.innerHTML = list.map(function (r) { return card(r, b); }).join("");
          if (empty) empty.hidden = list.length > 0;
        });
      }).catch(function () {});
  }

  var f = document.getElementById("rv-form"); if (!f) return;
  var err = document.getElementById("rv-err"), go = document.getElementById("rv-go");
  if (location.hash === "#rv-form") setTimeout(function () { document.getElementById("rv-name").focus({ preventScroll: true }); }, 400);
  f.addEventListener("submit", function (ev) {
    ev.preventDefault(); err.textContent = "";
    var v = function (id) { return document.getElementById(id).value.trim(); };
    var name = v("rv-name"), body = v("rv-body"), rt = f.querySelector("input[name=rating]:checked");
    if (name.length < 2) { err.textContent = f.dataset.eName; document.getElementById("rv-name").focus(); return; }
    if (body.length < 10) { err.textContent = f.dataset.eText; document.getElementById("rv-body").focus(); return; }
    function ok() { f.innerHTML = '<div class="ok-box" role="status"><div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg></div><p>' + esc(f.dataset.ok) + "</p></div>"; }
    if (v("rv-hp")) { ok(); return; } /* bot trap */
    if (!C) { err.textContent = f.dataset.err; return; }
    go.disabled = true;
    var lang = (document.documentElement.lang || "en").slice(0, 2);
    fetch(C.url + "/rest/v1/transfer_reviews", {
      method: "POST", headers: { apikey: C.key, Authorization: "Bearer " + C.key, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ name: name, country: v("rv-country") || null, rating: rt ? +rt.value : 5, route: v("rv-route") || null, body: body, lang: ["en", "ru", "uz"].indexOf(lang) > -1 ? lang : null })
    }).then(function (r) { if (!r.ok) throw 0; ok(); }).catch(function () { err.textContent = f.dataset.err; go.disabled = false; });
  });
})();
