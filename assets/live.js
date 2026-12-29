/* Keeps prices printed in static pages in sync with the admin panel (Supabase).
   <b data-q="from|to|cat">  cheapest price ("*" any class, "=slug" one vehicle)
   <b data-qs="a>b;c>d|cat"> sum of several drives. data-r = text when priced on request. */
(function () {
  "use strict";
  var E = window.ENGINE; if (!E || !E.ready) return;
  function apply() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-q],[data-qs]"), function (el) {
      var p = null;
      if (el.hasAttribute("data-q")) { var a = el.getAttribute("data-q").split("|"); p = E.fromPrice(a[0], a[1], a[2] || "*"); }
      else {
        var b = el.getAttribute("data-qs").split("|"), cat = b[1] || "*", sum = 0;
        b[0].split(";").forEach(function (leg) { if (sum == null) return; var x = leg.split(">"); var q = E.fromPrice(x[0], x[1], cat); sum = q == null ? null : sum + q; });
        p = sum;
      }
      var txt = p == null ? (el.getAttribute("data-r") || "") : E.money(p);
      if (el.textContent !== txt) el.textContent = txt;
      /* "narxi $30 dan" style wrappers: hide the from-words when the price is on request. */
      if (el.parentNode && el.parentNode.tagName === "SPAN") Array.prototype.forEach.call(el.parentNode.querySelectorAll("small"), function (s) { s.hidden = p == null; });
    });
  }
  E.ready.then(function (live) { if (live) apply(); });
})();
