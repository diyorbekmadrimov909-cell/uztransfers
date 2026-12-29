/* "Become a driver" form → Supabase table transfer_drivers (insert only; applications are visible only in the admin panel). */
(function () {
  "use strict";
  var f = document.getElementById("df"); if (!f) return;
  var C = window.SB_CFG, msg = document.getElementById("d-msg"), btn = document.getElementById("d-send");
  function say(t, bad) { msg.textContent = t; msg.style.color = bad ? "#c0392b" : "#1f8a5b"; }
  function val(n) { var e = f.elements[n]; return e ? String(e.value || "").trim() : ""; }
  function int(n) { var v = val(n); return v === "" ? null : parseInt(v, 10); }
  f.addEventListener("submit", function (e) {
    e.preventDefault();
    if (val("website")) return; /* bot trap */
    var need = ["full_name", "phone", "city", "car_model"], miss = need.filter(function (n) { return !val(n); });
    if (miss.length || !document.getElementById("d-consent").checked) { say(f.dataset.need, true); var first = miss.length ? f.elements[miss[0]] : document.getElementById("d-consent"); if (first) first.focus(); return; }
    if (!C) { say(f.dataset.err, true); return; }
    var langs = Array.prototype.slice.call(f.querySelectorAll('input[name="langs"]:checked')).map(function (x) { return x.value; }).join(", ");
    var body = {
      full_name: val("full_name").slice(0, 120), phone: val("phone").slice(0, 40), telegram: val("telegram").slice(0, 60) || null,
      city: val("city").slice(0, 80), car_model: val("car_model").slice(0, 80), car_year: int("car_year"), seats: int("seats"),
      experience_years: int("experience_years"), languages: langs || null, note: val("note").slice(0, 1000) || null, lang: f.dataset.lang
    };
    if (body.car_year != null && (body.car_year < 1990 || body.car_year > 2030)) body.car_year = null;
    if (body.experience_years != null && (body.experience_years < 0 || body.experience_years > 60)) body.experience_years = null;
    btn.disabled = true; var label = btn.textContent; btn.textContent = f.dataset.sending; say("");
    fetch(C.url + "/rest/v1/transfer_drivers", {
      method: "POST",
      headers: { apikey: C.key, Authorization: "Bearer " + C.key, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      f.reset(); say(f.dataset.ok);
      if (window.gtag) try { window.gtag("event", "driver_application"); } catch (x) {}
    }).catch(function () { say(f.dataset.err, true); })
      .then(function () { btn.disabled = false; btn.textContent = label; });
  });
})();
