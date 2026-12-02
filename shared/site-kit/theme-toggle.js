/* RFD site kit: optional theme toggle. Without this file the page follows prefers-color-scheme. */
(function () {
  var btn = document.querySelector(".rfd-theme-toggle");
  if (!btn) return;
  var root = document.documentElement, key = "rfd-theme";
  function systemDark() { return !window.matchMedia || !window.matchMedia("(prefers-color-scheme: light)").matches; }
  function apply(t) { root.setAttribute("data-theme", t); btn.setAttribute("aria-pressed", String(t === "dark")); btn.textContent = t === "dark" ? "Dark" : "Light"; }
  var saved = null;
  try { saved = localStorage.getItem(key); } catch (e) {}
  apply(saved === "light" || saved === "dark" ? saved : (systemDark() ? "dark" : "light"));
  btn.hidden = false;
  btn.addEventListener("click", function () {
    var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    apply(next);
    try { localStorage.setItem(key, next); } catch (e) {}
  });
})();
