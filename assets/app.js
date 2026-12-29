/* Site-wide behaviour: header, mobile menu, scroll reveals, mobile CTA bar, quick-quote widget. */
(function () {
  "use strict";
  var d = document, de = d.documentElement;
  de.classList.remove("no-js");
  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };

  /* header shadow + mobile bar */
  var hdr = $(".hdr"), mbar = $(".mbar"), ticking = false;
  function onScroll() {
    var y = window.scrollY || 0;
    if (hdr) hdr.classList.toggle("sc", y > 8);
    if (mbar) mbar.classList.toggle("on", y > 520);
    ticking = false;
  }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  /* mobile menu */
  var btn = $(".menu-btn"), nav = $("#nav");
  if (btn && nav) {
    var close = function () { btn.setAttribute("aria-expanded", "false"); nav.classList.remove("open"); };
    btn.addEventListener("click", function () {
      var open = btn.getAttribute("aria-expanded") !== "true";
      btn.setAttribute("aria-expanded", String(open)); nav.classList.toggle("open", open);
    });
    d.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
    $$("a", nav).forEach(function (a) { a.addEventListener("click", close); });
    window.addEventListener("resize", function () { if (window.innerWidth > 960) close(); });
  }

  /* scroll reveal */
  var rv = $$(".rv");
  if ("IntersectionObserver" in window && rv.length) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.06 });
    rv.forEach(function (el) {
      /* stagger by position among siblings, then drop the delay so hovers stay instant */
      var sib = el.parentNode ? Array.prototype.indexOf.call(el.parentNode.children, el) : 0;
      el.style.transitionDelay = (Math.min(sib, 5) * 80) + "ms";
      el.addEventListener("transitionend", function clr() { el.style.transitionDelay = ""; el.removeEventListener("transitionend", clr); });
      io.observe(el);
    });
  } else rv.forEach(function (el) { el.classList.add("in"); });

  /* section headings: animated accent line */
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var hs = $$("main .sec h2, main .sec-head h2, main .center h2").filter(function (h) { return !h.closest(".hero,.cta,.faq,.prose,.toc,.card,.qb"); });
  hs.forEach(function (h) { h.classList.add("uz-h"); });
  if ("IntersectionObserver" in window && !reduce) {
    var ho = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); ho.unobserve(e.target); } }); }, { threshold: 0.4 });
    hs.forEach(function (h) { ho.observe(h); });
  } else hs.forEach(function (h) { h.classList.add("in"); });

  /* scroll progress + back to top */
  var lang = (de.lang || "en").slice(0, 2);
  var bar = d.createElement("div"); bar.className = "sprog"; bar.setAttribute("aria-hidden", "true"); d.body.appendChild(bar);
  var top = d.createElement("button"); top.type = "button"; top.className = "totop";
  top.setAttribute("aria-label", { ru: "Наверх", uz: "Yuqoriga" }[lang] || "Back to top");
  top.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
  top.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }); });
  d.body.appendChild(top);
  function prog() {
    var h = de.scrollHeight - window.innerHeight, y = window.scrollY || 0;
    bar.style.transform = "scaleX(" + (h > 0 ? Math.min(1, y / h) : 0) + ")";
    top.classList.toggle("on", y > 900);
  }
  window.addEventListener("scroll", function () { requestAnimationFrame(prog); }, { passive: true });
  window.addEventListener("resize", prog); prog();

  /* hero photos: gentle parallax with the pointer (desktop only) */
  var art = $(".hero-art");
  if (art && !reduce && window.matchMedia("(pointer:fine)").matches) {
    var hero = art.closest(".hero"), figs = $$("figure", art);
    hero.addEventListener("mousemove", function (e) {
      var r = hero.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, yv = (e.clientY - r.top) / r.height - 0.5;
      figs.forEach(function (f, i) { var k = i ? -14 : 10; f.style.transform = "translate3d(" + (x * k) + "px," + (yv * k) + "px,0)"; });
    });
    hero.addEventListener("mouseleave", function () { figs.forEach(function (f) { f.style.transform = ""; }); });
  }

  /* quick-quote widget (home + hub pages) */
  var qb = $("#qb");
  if (qb && window.ENGINE) {
    var E = window.ENGINE, from = $("#qb-from", qb), to = $("#qb-to", qb), date = $("#qb-date", qb), pax = $("#qb-pax", qb), est = $("#qb-est", qb), sw = $("#qb-swap", qb);
    var today = new Date(); today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
    var iso = today.toISOString().slice(0, 10);
    date.min = iso;
    function upd() {
      var p = (from.value && to.value && from.value !== to.value) ? E.fromPrice(from.value, to.value) : null;
      var T = window.TXT || {};
      est.innerHTML = p != null ? (T.price_from || "Private car from") + ' <b>' + E.money(p) + '</b>' + (T.price_sfx ? ' ' + T.price_sfx : '') + ' <span class="muted">' + (T.per_vehicle || "per vehicle") + '</span>' : (from.value === to.value ? (T.e_same || "Choose two different places") : (T.on_request || "On request"));
    }
    [from, to].forEach(function (el) { el.addEventListener("change", upd); });
    if (sw) sw.addEventListener("click", function () { var t = from.value; from.value = to.value; to.value = t; upd(); });
    qb.addEventListener("submit", function (e) {
      e.preventDefault();
      var T = window.TXT || {};
      if (from.value === to.value) { est.textContent = T.e_same || "Pick-up and drop-off must be different."; return; }
      if (date.value && date.value < iso) { est.textContent = T.e_date || "Please choose a date from today onwards."; date.focus(); return; }
      var q = new URLSearchParams({ from: from.value, to: to.value });
      if (date.value) q.set("date", date.value);
      if (pax && pax.value) q.set("pax", pax.value);
      window.location.href = (qb.getAttribute("action") || "/book/") + "?" + q.toString();
    });
    upd();
    E.ready.then(function (live) { if (live) upd(); });
  }

  /* footer year */
  $$("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });
})();
