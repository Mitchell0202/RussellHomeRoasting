/* ════════════════════════════════════════════════
   Russell Home Roasting — pop-out menu
   nav-menu.js

   Builds the menu from the page's existing .side-nav links (so
   the link list still lives in one place), hides that bar, and
   shows the links in the header on desktop (1024px+), and on smaller
   screens adds a menu button that slides a panel in from the left.

   Pages opt in with two small additions:
     <head>:  <script>document.documentElement.classList.add('has-menu')</script>
     bottom:  <script src="nav-menu.js"></script>
   ════════════════════════════════════════════════ */
(function () {
  "use strict";
  var side = document.querySelector(".side-nav");
  var header = document.querySelector(".content > header") || document.querySelector("header");
  if (!side || !header) { document.documentElement.classList.remove("has-menu"); return; }

  var here = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  function base(a) { return (a.getAttribute("href") || "").split("/").pop().split("#")[0].toLowerCase() || "index.html"; }

  var links = [].slice.call(side.querySelectorAll("a"));
  links.sort(function (a, b) { return (base(b) === "index.html") - (base(a) === "index.html"); }); // Home first

  /* ── menu button: left side of the header (cart icon is on the right) ── */
  var btn = document.createElement("button");
  btn.type = "button";
  btn.id = "menu-btn";
  btn.className = "menu-btn";
  btn.setAttribute("aria-label", "Open menu");
  btn.setAttribute("aria-haspopup", "dialog");
  btn.setAttribute("aria-controls", "nav-panel");
  btn.innerHTML =
    '<svg class="menu-lines" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">' +
    '<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="11.2" y2="12"/><line x1="4" y1="18" x2="15.2" y2="18"/></svg>';
  header.appendChild(btn);

  /* ── desktop: the same links, laid out in the header (shown at 1024px+ by CSS) ── */
  var hn = document.createElement("nav");
  hn.className = "header-nav";
  hn.setAttribute("aria-label", "Main navigation");
  hn.innerHTML = links.map(function (a) {
    var current = a.classList.contains("active") || base(a) === here;
    return '<a href="' + a.getAttribute("href") + '"' + (current ? ' class="current" aria-current="page"' : "") + ">" +
           a.textContent.trim() + "</a>";
  }).join("");
  header.appendChild(hn);

  /* ── overlay + panel (slides in from the left) ── */
  var items = links.map(function (a, i) {
    var current = a.classList.contains("active") || base(a) === here;
    return '<a href="' + a.getAttribute("href") + '" style="--i:' + i + '"' +
           (current ? ' class="current" aria-current="page"' : "") + ">" + a.textContent.trim() + "</a>";
  }).join("");

  var wrap = document.createElement("div");
  wrap.innerHTML =
    '<div id="nav-overlay" class="nav-overlay"></div>' +
    '<nav id="nav-panel" class="nav-panel" role="dialog" aria-modal="true" aria-label="Site menu" aria-hidden="true">' +
      '<button type="button" id="nav-close" class="nav-close" aria-label="Close menu">×</button>' +
      '<div class="nav-panel-links">' + items + "</div>" +
    "</nav>";
  while (wrap.firstChild) document.body.appendChild(wrap.firstChild);

  var overlay = document.getElementById("nav-overlay");
  var panel = document.getElementById("nav-panel");
  var closeBtn = document.getElementById("nav-close");
  var lastFocus = null;

  function open() {
    if (window.RHRCart) window.RHRCart.close();
    lastFocus = document.activeElement;
    overlay.classList.add("open");
    panel.classList.add("open");
    panel.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    closeBtn.focus();
  }
  function close() {
    if (!panel.classList.contains("open")) return;
    overlay.classList.remove("open");
    panel.classList.remove("open");
    panel.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  btn.addEventListener("click", open);
  overlay.addEventListener("click", close);
  closeBtn.addEventListener("click", close);
  document.addEventListener("keydown", function (e) {
    if (!panel.classList.contains("open")) return;
    if (e.key === "Escape") { close(); return; }
    if (e.key === "Tab") {                       // keep focus inside the panel
      var f = panel.querySelectorAll("a, button");
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  // opening the cart closes the menu
  document.addEventListener("click", function (e) {
    if (e.target.closest("#cart-btn")) { overlay.classList.remove("open"); panel.classList.remove("open"); panel.setAttribute("aria-hidden", "true"); }
  }, true);
})();
