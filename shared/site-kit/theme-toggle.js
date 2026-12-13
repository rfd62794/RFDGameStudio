/* RFD site kit: optional theme toggle. Without this file the page follows the OS setting.
   The button has a fixed name ("Dark mode"); only aria-pressed changes (true = dark is active).
   The script sets data-theme only for an explicit choice (a click, or a stored choice), and never
   removes one, so OS changes are followed natively until a choice is made, and a choice is kept for
   the session even if localStorage is unavailable. */
(function () {
  var btn = document.querySelector(".rfd-theme-toggle");
  if (!btn) return;
  var root = document.documentElement, key = "rfd-theme";
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: light)") : null;
  function osDark() { return !(mq && mq.matches); }
  function stored() { try { var v = localStorage.getItem(key); return v === "light" || v === "dark" ? v : null; } catch (e) { return null; } }
  function sync() {
    var t = root.getAttribute("data-theme");
    btn.setAttribute("aria-pressed", String((t || (osDark() ? "dark" : "light")) === "dark"));
  }
  var saved = stored();
  if (saved) root.setAttribute("data-theme", saved);
  sync();
  if (mq) {
    var onChange = sync;
    if (mq.addEventListener) mq.addEventListener("change", onChange); else if (mq.addListener) mq.addListener(onChange);
  }
  btn.hidden = false;
  btn.addEventListener("click", function () {
    var next = btn.getAttribute("aria-pressed") === "true" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try { localStorage.setItem(key, next); } catch (e) {}
    sync();
  });
})();
