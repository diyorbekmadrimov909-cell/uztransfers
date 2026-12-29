/* Optional pick-up pin on a map (booking form).
   Map is always shown (Leaflet + OpenStreetMap). The chosen point is kept in
   #b-pin ("lat,lng"); book.js adds a Google Maps link to the booking notes and the WhatsApp message. */
(function () {
  "use strict";
  var E = window.ENGINE; if (!E) return;
  var L10N = {
    en: { open: "Show the exact pick-up point on a map (optional)", hint: "Tap the map to put the pin where the driver should pick you up. You can drag it.", me: "Use my location", search: "Search a hotel or street…", go: "Find", set: "Pin saved", rm: "Remove", none: "Nothing found — try another name or tap the map.", geo: "Could not get your location. Tap the map instead.", close: "Hide map", air: "At the airport the driver meets you in the arrivals hall — no pin needed." },
    ru: { open: "Отметить точное место посадки на карте (необязательно)", hint: "Нажмите на карту, чтобы поставить метку там, где водитель вас заберёт. Метку можно перетащить.", me: "Моё местоположение", search: "Найти отель или улицу…", go: "Найти", set: "Метка сохранена", rm: "Удалить", none: "Ничего не найдено — попробуйте другое название или нажмите на карту.", geo: "Не удалось определить местоположение. Нажмите на карту.", close: "Скрыть карту", air: "В аэропорту водитель встретит вас в зале прилёта — метка не нужна." },
    uz: { open: "Olib ketish joyini xaritada belgilash (ixtiyoriy)", hint: "Haydovchi sizni olib ketadigan joyga belgi qoʻyish uchun xaritani bosing. Belgini surish mumkin.", me: "Mening joylashuvim", search: "Mehmonxona yoki koʻchani qidiring…", go: "Topish", set: "Belgi saqlandi", rm: "Oʻchirish", none: "Hech narsa topilmadi — boshqa nom yozing yoki xaritani bosing.", geo: "Joylashuvni aniqlab boʻlmadi. Xaritani bosing.", close: "Xaritani yopish", air: "Aeroportda haydovchi sizni kelish zalida kutib oladi — belgi shart emas." }
  };
  var T = L10N[E.lang] || L10N.en;
  var CENTER = { tashkent: [41.2995, 69.2401], samarkand: [39.6542, 66.9597], bukhara: [39.7747, 64.4286], khiva: [41.3783, 60.3639], fergana: [40.3864, 71.7864], shakhrisabz: [39.0578, 66.8342], kokand: [40.5286, 70.9425], chimgan: [41.5486, 70.0186], charvak: [41.6247, 69.9547], amirsoy: [41.511, 70.045], aydarkul: [40.85, 66.9], ayazkala: [41.9667, 61.225], nukus: [42.46, 59.61], moynaq: [43.7683, 59.0214], termez: [37.2242, 67.2783], namangan: [40.9983, 71.6726], andijan: [40.7821, 72.3442], margilan: [40.4717, 71.7247], rishtan: [40.3567, 71.2847], karshi: [38.8606, 65.7891], navoi: [40.0844, 65.3792], nurata: [40.5614, 65.6886], jizzakh: [40.1158, 67.8422], gijduvan: [40.1, 64.6833], urgut: [39.4022, 67.2431], zaamin: [39.96, 68.395], boysun: [38.2069, 67.2083] };
  var LEAF = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/";
  var PIN = '<svg viewBox="0 0 32 42" width="32" height="42" aria-hidden="true"><path d="M16 41S3 25.6 3 15a13 13 0 0 1 26 0C29 25.6 16 41 16 41z" fill="#c25a35" stroke="#fff" stroke-width="2"/><circle cx="16" cy="15" r="5" fill="#fff"/></svg>';

  function ready(fn) { if (document.getElementById("b-addr")) fn(); else { var n = 0, iv = setInterval(function () { if (document.getElementById("b-addr") || ++n > 100) { clearInterval(iv); if (document.getElementById("b-addr")) fn(); } }, 100); } }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function loadLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    return new Promise(function (res, rej) {
      var css = document.createElement("link"); css.rel = "stylesheet"; css.href = LEAF + "leaflet.min.css"; document.head.appendChild(css);
      var s = document.createElement("script"); s.src = LEAF + "leaflet.min.js"; s.onload = function () { res(window.L); }; s.onerror = rej; document.head.appendChild(s);
    });
  }

  ready(function () {
    var addr = document.getElementById("b-addr"), box = addr.closest(".f"), from = document.getElementById("b-from");
    var w = document.createElement("div"); w.className = "pmap";
    w.innerHTML = '<input type="hidden" id="b-pin" name="pin">' +
      '<button type="button" class="pm-open">' + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg><span>' + esc(T.open) + "</span></button>" +
      '<p class="pm-title">' + esc(T.open) + '</p><p class="pm-set" hidden><span></span> <button type="button" class="pm-rm">' + esc(T.rm) + "</button></p>" +
      '<div class="pm-body" hidden><p class="pm-hint">' + esc(T.hint) + '</p><div class="pm-tools"><input type="search" class="pm-q" placeholder="' + esc(T.search) + '" aria-label="' + esc(T.search) + '"><button type="button" class="pm-go">' + esc(T.go) + '</button><button type="button" class="pm-me">' + esc(T.me) + '</button></div><p class="pm-msg" role="status" aria-live="polite"></p><div class="pm-map" role="application" aria-label="Map"></div></div>';
    box.appendChild(w);
    var st = document.createElement("style");
    st.textContent = ".pmap{margin-top:10px}.pm-open,.pm-rm,.pm-go,.pm-me,.pm-close{font:inherit;cursor:pointer;border-radius:10px;border:1px solid rgba(15,29,51,.18);background:#fff;color:#0f1d33;padding:9px 14px;min-height:42px;display:inline-flex;align-items:center;gap:8px}" +
      ".pm-open{width:100%;justify-content:flex-start;border-style:dashed;background:transparent;font-weight:600}.pm-open svg{width:18px;height:18px;color:#c25a35;flex:none}" +
      ".pm-hint{font-size:.9rem;opacity:.8;margin:10px 0 8px}.pm-tools{display:flex;gap:8px;flex-wrap:wrap}.pm-q{flex:1 1 180px;min-width:0}.pm-go{background:#0f1d33;color:#fff;border-color:#0f1d33}" +
      ".pm-map{height:320px;border-radius:14px;overflow:hidden;margin-top:8px;border:1px solid rgba(15,29,51,.15);background:#e8eef5}.pm-msg{font-size:.88rem;margin:6px 0 0;min-height:1.2em;color:#a33}" +
      ".pm-set{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:8px 0 0;font-size:.92rem;color:#1f7a52;font-weight:600}.pm-rm{min-height:32px;padding:4px 10px;font-weight:500}.pm-close{margin-top:8px;min-height:36px}" +
      ".pm-title{font-weight:600;margin:4px 0 0;display:flex;gap:8px;align-items:center}.pm-pin{background:none;border:0}.pm-air{font-size:.88rem;opacity:.75;margin:8px 0 0}";
    document.head.appendChild(st);
    var q = function (s) { return w.querySelector(s); }, pin = q("#b-pin"), map = null, mk = null;

    function regionCenter() { var l = from && E.loc(from.value); return (l && CENTER[l[2]]) || CENTER.tashkent; }
    function isAirport() { var l = from && E.loc(from.value); return !!(l && l[3] === 1); }
    function syncMode() {
      var air = isAirport(), open = q(".pm-open");
      open.hidden = true;
      var note = q(".pm-air"); if (air && !pin.value) { if (!note) { note = document.createElement("p"); note.className = "pm-air"; note.textContent = T.air; w.appendChild(note); } } else if (note) note.remove();
    }
    function setPin(lat, lng, label) {
      pin.value = lat.toFixed(6) + "," + lng.toFixed(6);
      q(".pm-set span").textContent = "✓ " + T.set + (label ? " — " + label : " (" + lat.toFixed(5) + ", " + lng.toFixed(5) + ")");
      q(".pm-set").hidden = false;
      if (map) { if (!mk) { mk = window.L.marker([lat, lng], { draggable: true, icon: window.L.divIcon({ className: "pm-pin", html: PIN, iconSize: [32, 42], iconAnchor: [16, 41] }) }).addTo(map); mk.on("dragend", function () { var p = mk.getLatLng(); setPin(p.lat, p.lng); }); } else mk.setLatLng([lat, lng]); }
      if (label && !addr.value) addr.value = label.slice(0, 160);
    }
    function openMap() {
      q(".pm-body").hidden = false; q(".pm-open").hidden = true; q(".pm-msg").textContent = "";
      loadLeaflet().then(function (L) {
        if (!map) {
          map = L.map(q(".pm-map"), { scrollWheelZoom: false }).setView(regionCenter(), 13);
          L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
          map.on("click", function (e) { setPin(e.latlng.lat, e.latlng.lng); });
        } else if (!pin.value) map.setView(regionCenter(), 13);
        if (pin.value) { var p = pin.value.split(","); setPin(+p[0], +p[1]); map.setView([+p[0], +p[1]], 16); }
        setTimeout(function () { map.invalidateSize(); }, 60);
      }).catch(function () { q(".pm-msg").textContent = T.geo; });
    }
    function search() {
      var text = q(".pm-q").value.trim(); if (!text) return;
      var l = from && E.loc(from.value), city = l ? String(l[1] || "").split(/\s[—–-]\s|\s\(/)[0].replace(/\s*(International\s+)?Airport.*$/i, "").trim() : "";
      q(".pm-msg").textContent = "…";
      fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=uz&accept-language=" + E.lang + "&q=" + encodeURIComponent(text + (city && text.toLowerCase().indexOf(city.toLowerCase()) < 0 ? ", " + city : "")))
        .then(function (r) { return r.json(); })
        .then(function (a) {
          if (!a || !a.length) { q(".pm-msg").textContent = T.none; return; }
          q(".pm-msg").textContent = ""; var lat = +a[0].lat, lng = +a[0].lon; map.setView([lat, lng], 17); setPin(lat, lng, (a[0].display_name || "").split(",").slice(0, 3).join(","));
        }).catch(function () { q(".pm-msg").textContent = T.none; });
    }
    q(".pm-open").addEventListener("click", openMap);
        q(".pm-go").addEventListener("click", search);
    q(".pm-q").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); search(); } });
    q(".pm-me").addEventListener("click", function () {
      if (!navigator.geolocation) { q(".pm-msg").textContent = T.geo; return; }
      q(".pm-msg").textContent = "…";
      navigator.geolocation.getCurrentPosition(function (p) { q(".pm-msg").textContent = ""; map.setView([p.coords.latitude, p.coords.longitude], 17); setPin(p.coords.latitude, p.coords.longitude); },
        function () { q(".pm-msg").textContent = T.geo; }, { enableHighAccuracy: true, timeout: 10000 });
    });
    q(".pm-rm").addEventListener("click", function () { pin.value = ""; q(".pm-set").hidden = true; if (mk) { mk.remove(); mk = null; } syncMode(); });
    if (from) from.addEventListener("change", function () { if (!pin.value && map) map.setView(regionCenter(), 13); syncMode(); });
    syncMode();
    openMap();
  });
})();
