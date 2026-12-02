/* RFD site kit: optional theme toggle. Without this file the page follows the OS setting.
   The button has a fixed name ("Dark mode"); only aria-pressed changes (true = dark is active).
   Until the visitor clicks, the script sets no data-theme and later OS changes are followed.
   It only ever removes a data-theme that it set itself, never one the page author set. */
(function () {
  var btn = document.querySelector(".rfd-theme-toggle");
  if (!btn) return;
  var root = document.documentElement, key = "rfd-theme", setByScript = false;
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: light)") : null;
  function osDark() { return !(mq && mq.matches); }
  function stored() { try { var v = localStorage.getItem(key); return v === "light" || v === "dark" ? v : null; } catch (e) { return null; } }
  function sync() {
    var t = root.getAttribute("data-theme");
    btn.setAttribute("aria-pressed", String((t || (osDark() ? "dark" : "light")) === "dark"));
  }
  function setTheme(t) { root.setAttribute("data-theme", t); setByScript = true; }
  var saved = stored();
  if (saved) setTheme(saved);
  sync();
  if (mq) {
    var onChange = function () {
      if (!stored() && setByScript) { root.removeAttribute("data-theme"); setByScript = false; }
      sync();
    };
    if (mq.addEventListener) mq.addEventListener("change", onChange); else if (mq.addListener) mq.addListener(onChange);
  }
  btn.hidden = false;
  btn.addEventListener("click", function () {
    var next = btn.getAttribute("aria-pressed") === "true" ? "light" : "dark";
    setTheme(next);
    try { localStorage.setItem(key, next); } catch (e) {}
    sync();
  });
})();
