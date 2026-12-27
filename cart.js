/* ════════════════════════════════════════════════
   Russell Home Roasting — site-wide cart
   cart.js

   • Cart icon injected into every page's <header> (top right)
   • Slide-out drawer with the order form (same look as before)
   • Cart is saved in localStorage, so it follows people between pages
   • Whole-bean bags: one line per bag, each with its own roast level
   • Other products: one line per product with a quantity stepper

   Add a product from ANY page with a button like:
     <button data-cart-add data-id="mug-01" data-name="RHR Mug"
             data-price="18" data-meta="Ceramic · 12 oz">Add to cart</button>
   or from script:  RHRCart.add({ id, name, price, meta, type: "product" })
   ════════════════════════════════════════════════ */

(function () {
  "use strict";
  if (window.RHRCart) return;

  var SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxsBiLAsa0FhHqmhSTY1Lgu-MB4wkJn4zXbBxYCv9N0S5E23JkiYaEh_T0DasKE95c/exec";
  var STORE_KEY = "rhr_cart_v1";
  var MAX_UNITS = 20;
  var ROASTS = ["Light", "Medium", "Medium-Dark", "Dark"];
  var ROAST_LABELS = { "Light": "Light", "Medium": "Medium", "Medium-Dark": "Med-Dark", "Dark": "Dark" };
  var DEFAULT_ROAST = "Medium";
  // Folder cart.js was loaded from, so links work from pages in subfolders too
  var ROOT = ((document.currentScript && document.currentScript.src) || "").replace(/cart\.js(\?.*)?$/, "");
  var EMPTY_HTML = 'Your cart is empty. <a href="' + ROOT + 'coffee.html">Browse the coffee</a>.';

  var contactPref = "email";
  var cart = load();
  var el = {};            // cached DOM nodes, filled in by build()
  var lastFocus = null;

  /* ── helpers ── */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function money(n) { return "$" + n.toFixed(2); }
  function units() { return cart.reduce(function (s, i) { return s + i.qty; }, 0); }
  function total() { return cart.reduce(function (s, i) { return s + i.price * i.qty; }, 0); }
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }

  /* ── persistence ── */
  function load() {
    try {
      var a = JSON.parse(localStorage.getItem(STORE_KEY) || "[]");
      if (!Array.isArray(a)) return [];
      return a.filter(function (i) {
        return i && typeof i.id === "string" && typeof i.name === "string" && isFinite(i.price);
      }).map(function (i) {
        var bean = i.type === "bean";
        return {
          type: bean ? "bean" : i.type === "pack" ? "pack" : "product",
          max: i.type === "pack" ? +i.max || 0 : undefined,
          level: i.type === "pack" ? i.level || "" : undefined,   // fixed roast, from the sheet
          id: i.id, name: i.name, price: +i.price, meta: i.meta || "",
          roast: ROASTS.indexOf(i.roast) > -1 ? i.roast : DEFAULT_ROAST,
          qty: bean ? 1 : Math.max(1, Math.min(MAX_UNITS, parseInt(i.qty, 10) || 1))
        };
      });
    } catch (e) { return []; }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(cart)); } catch (e) {}
  }

  /* ── cart operations ── */
  function add(item) {
    if (!item || !item.name) return false;
    if (units() >= MAX_UNITS) { flashStatus("Cart limit is " + MAX_UNITS + " items per order."); return false; }
    var type = item.type === "bean" ? "bean" : item.type === "pack" ? "pack" : "product";
    var entry = {
      type: type, id: String(item.id || item.name), name: String(item.name),
      price: parseFloat(item.price) || 0, meta: item.meta || "", roast: DEFAULT_ROAST, qty: 1
    };
    if (type === "bean") {
      // keep bags of the same coffee grouped together
      var idx = -1;
      cart.forEach(function (i, n) { if (i.type === "bean" && i.id === entry.id) idx = n; });
      if (idx === -1) cart.push(entry); else cart.splice(idx + 1, 0, entry);
    } else {
      var ex = cart.filter(function (i) { return i.type === type && i.id === entry.id; })[0];
      if (type === "pack") {
        entry.max = +item.max || 0;
        entry.level = item.level || "";
        if ((ex ? ex.qty : 0) >= entry.max) { flashStatus("No more of that pack in stock."); return false; }
        if (ex) { ex.max = entry.max; ex.level = entry.level; }
      }
      if (ex) ex.qty++; else cart.push(entry);
    }
    changed(true);
    return true;
  }

  function removeOne(id) {
    for (var n = cart.length - 1; n >= 0; n--) {
      if (cart[n].id === id) {
        if (cart[n].qty > 1) cart[n].qty--; else cart.splice(n, 1);
        break;
      }
    }
    changed();
  }
  function removeAt(index) { cart.splice(index, 1); changed(); }
  function bump(index, delta) {
    var it = cart[index];
    if (!it) return;
    if (delta > 0 && units() >= MAX_UNITS) { flashStatus("Cart limit is " + MAX_UNITS + " items per order."); return; }
    if (delta > 0 && it.type === "pack" && it.qty >= it.max) { flashStatus("That's all we have in stock."); return; }
    it.qty += delta;
    if (it.qty < 1) cart.splice(index, 1);
    changed();
  }
  function countFor(id) {
    return cart.reduce(function (s, i) { return s + (i.id === id ? i.qty : 0); }, 0);
  }
  function clear() { cart = []; changed(); }

  // Trim packs in the cart to the latest stock: { "pack:Origin": available }
  function setStock(stock, levels) {
    cart = cart.filter(function (i) {
      if (i.type !== "pack") return true;
      i.max = stock[i.id] || 0;
      if (levels) i.level = levels[i.id] || "";
      i.qty = Math.min(i.qty, i.max);
      return i.qty > 0;
    });
    changed();
  }

  function changed(animate) {
    save();
    renderButton(animate);
    renderItems();
    document.dispatchEvent(new CustomEvent("rhr-cart-change"));
  }

  // Back/forward can restore a cached copy of the page; re-read the saved cart
  window.addEventListener("pageshow", function (e) {
    if (e.persisted && el["cart-btn"]) { cart = load(); renderButton(); renderItems(); document.dispatchEvent(new CustomEvent("rhr-cart-change")); }
  });

  // keep multiple open tabs in step
  window.addEventListener("storage", function (e) {
    if (e.key === STORE_KEY) { cart = load(); renderButton(); renderItems(); document.dispatchEvent(new CustomEvent("rhr-cart-change")); }
  });

  /* ── build the icon + drawer ── */
  function build() {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "cart-btn";
    btn.className = "cart-btn";
    btn.setAttribute("aria-haspopup", "dialog");
    btn.innerHTML =
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">' +
      '<rect x="4" y="8" width="16" height="13" rx="1"/><path d="M9 11.5V6.5a3 3 0 0 1 6 0v5"/></svg>' +
      '<span class="cart-count" id="cart-count" hidden>0</span>';
    var header = document.querySelector(".content > header") || document.querySelector("header");
    if (header) header.appendChild(btn);
    else { btn.classList.add("cart-btn-fixed"); document.body.appendChild(btn); }

    var wrap = document.createElement("div");
    wrap.innerHTML =
      '<div id="order-overlay" class="order-overlay"></div>' +
      '<section id="order-drawer" class="order-drawer" role="dialog" aria-modal="true" aria-labelledby="order-drawer-title" aria-hidden="true">' +
        '<div class="order-drawer-header">' +
          '<div><div class="order-drawer-title" id="order-drawer-title">Your Cart</div>' +
          '<div class="order-drawer-sub" id="cart-sub">Review &amp; order</div></div>' +
          '<button type="button" id="order-drawer-close" class="order-drawer-close" aria-label="Close cart">×</button>' +
        '</div>' +
        '<div id="cart-empty" class="cart-empty"></div>' +
        '<form id="order-form" class="order-form" autocomplete="on" hidden>' +
          '<div class="field">' +
            '<div class="field-label">Your Items</div>' +
            '<div class="order-bags-hint" id="order-bags-hint">Choose a roast level for each bag of coffee — mix and match if you like.</div>' +
            '<div class="order-items" id="order-items"></div>' +
          '</div>' +
          '<div class="field"><label class="field-label" for="customerName">Name</label>' +
            '<input type="text" id="customerName" name="customerName" autocomplete="name" required /></div>' +
          '<div class="field"><label class="field-label" for="customerEmail">Email</label>' +
            '<input type="email" id="customerEmail" name="customerEmail" autocomplete="email" required /></div>' +
          '<div class="field"><div class="field-label">Contact Preference</div>' +
            '<div class="toggle-group" id="contact-pref-group">' +
              '<div class="toggle-option active" data-contact-pref="email">Email</div>' +
              '<div class="toggle-option" data-contact-pref="text">Text</div>' +
            '</div></div>' +
          '<div class="field hidden" id="phone-field"><label class="field-label" for="customerPhone">Phone Number</label>' +
            '<input type="tel" id="customerPhone" name="customerPhone" autocomplete="tel" /></div>' +
          '<div class="order-price-row"><span class="order-price-label">Total</span>' +
            '<span class="order-price-value" id="order-price-value">$0.00</span></div>' +
          '<div class="field"><label class="field-label" for="orderNotes">Order Notes <span class="field-hint">(optional)</span></label>' +
            '<textarea id="orderNotes" name="orderNotes" placeholder="Special notes, your two cents…"></textarea></div>' +
          '<div id="order-status" class="order-status" role="status"></div>' +
          '<button type="submit" class="order-submit">Order Now</button>' +
        '</form>' +
      '</section>';
    while (wrap.firstChild) document.body.appendChild(wrap.firstChild);

    ["cart-btn", "cart-count", "order-overlay", "order-drawer", "order-drawer-close", "order-form",
     "order-status", "phone-field", "order-items", "order-price-value", "cart-empty", "cart-sub", "order-bags-hint"
    ].forEach(function (id) { el[id] = document.getElementById(id); });
    el.contactOptions = document.querySelectorAll("#contact-pref-group .toggle-option");

    wire();
    renderButton();
    renderItems();
  }

  /* ── rendering ── */
  function renderButton(animate) {
    var n = units();
    el["cart-count"].textContent = n;
    el["cart-count"].hidden = n === 0;
    el["cart-btn"].setAttribute("aria-label", n ? "Open cart, " + plural(n, "item") + ", " + money(total()) : "Open cart (empty)");
    if (animate) {
      el["cart-btn"].classList.remove("bump");
      void el["cart-btn"].offsetWidth;
      el["cart-btn"].classList.add("bump");
    }
  }

  function renderItems() {
    var empty = cart.length === 0;
    el["order-form"].hidden = empty;
    el["cart-empty"].hidden = !empty;
    if (empty) showEmpty(EMPTY_HTML);   // also when the last item is removed with the drawer open
    el["cart-sub"].textContent = empty ? "Nothing here yet" : plural(units(), "item") + " · review & order";
    el["order-price-value"].textContent = money(total());
    el["order-bags-hint"].hidden = !cart.some(function (i) { return i.type === "bean"; });

    el["order-items"].innerHTML = cart.map(function (item, i) {
      if (item.type === "bean") {
        var roastButtons = ROASTS.map(function (r) {
          return '<button type="button" class="roast-opt' + (r === item.roast ? " active" : "") + '" data-roast="' + r +
                 '" aria-pressed="' + (r === item.roast) + '">' + ROAST_LABELS[r] + "</button>";
        }).join("");
        return (
          '<div class="order-item" data-index="' + i + '">' +
            '<div class="order-item-head"><div class="order-item-info">' +
              '<div class="order-item-name">' + esc(item.name) + "</div>" +
              '<div class="order-item-meta">12 oz · whole bean</div></div>' +
              '<span class="order-item-price">' + money(item.price) + "</span>" +
              '<button type="button" class="order-item-remove" aria-label="Remove ' + esc(item.name) + '">×</button>' +
            "</div>" +
            '<div class="order-item-roast"><div class="order-item-roast-label">Roast level</div>' +
              '<div class="roast-group" role="group" aria-label="Roast level for ' + esc(item.name) + '">' + roastButtons + "</div></div>" +
          "</div>"
        );
      }
      return (
        '<div class="order-item" data-index="' + i + '">' +
          '<div class="order-item-head"><div class="order-item-info">' +
            '<div class="order-item-name">' + esc(item.name) + "</div>" +
            (item.meta || item.level ? '<div class="order-item-meta">' + esc(item.level ? item.level + " roast · " + item.meta : item.meta) + "</div>" : "") + "</div>" +
            '<span class="order-item-price">' + money(item.price * item.qty) + "</span>" +
            '<button type="button" class="order-item-remove" aria-label="Remove ' + esc(item.name) + '">×</button>' +
          "</div>" +
          '<div class="order-item-roast"><div class="card-qty card-qty-inline">' +
            '<button type="button" data-qty="-1" aria-label="One fewer">−</button>' +
            '<span class="card-qty-count">' + item.qty + (item.type === "pack" ? "" : " × " + money(item.price)) + "</span>" +
            '<button type="button" data-qty="1" aria-label="One more">+</button></div></div>' +
        "</div>"
      );
    }).join("");
  }

  function showEmpty(html) { el["cart-empty"].innerHTML = html; }
  function flashStatus(msg) {
    if (!el["order-status"]) return;
    el["order-status"].textContent = msg;
    el["order-status"].className = "order-status show error";
  }

  /* ── events ── */
  function wire() {
    el["cart-btn"].addEventListener("click", openDrawer);
    el["order-overlay"].addEventListener("click", closeDrawer);
    el["order-drawer-close"].addEventListener("click", closeDrawer);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeDrawer(); });

    el["order-items"].addEventListener("click", function (e) {
      var row = e.target.closest(".order-item");
      if (!row) return;
      var index = parseInt(row.dataset.index, 10);
      var roastBtn = e.target.closest(".roast-opt");
      if (roastBtn) {
        cart[index].roast = roastBtn.dataset.roast;
        save();
        row.querySelectorAll(".roast-opt").forEach(function (b) {
          var on = b === roastBtn;
          b.classList.toggle("active", on);
          b.setAttribute("aria-pressed", on);
        });
        return;
      }
      var q = e.target.closest(".card-qty button");
      if (q) { bump(index, parseInt(q.dataset.qty, 10)); return; }
      if (e.target.closest(".order-item-remove")) removeAt(index);
    });

    el.contactOptions.forEach(function (opt) {
      opt.addEventListener("click", function () {
        el.contactOptions.forEach(function (o) { o.classList.remove("active"); });
        opt.classList.add("active");
        contactPref = opt.dataset.contactPref;
        el["phone-field"].classList.toggle("hidden", contactPref !== "text");
      });
    });

    // Any element with data-cart-add becomes an add-to-cart button
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-cart-add]");
      if (!b) return;
      e.preventDefault();
      add({ type: b.dataset.type, id: b.dataset.id, name: b.dataset.name, price: b.dataset.price, meta: b.dataset.meta });
    });

    el["order-form"].addEventListener("submit", submit);
  }

  function openDrawer() {
    lastFocus = document.activeElement;
    el["order-status"].className = "order-status";
    if (!cart.length) showEmpty(EMPTY_HTML);
    prefillFromCookies();
    el["order-overlay"].classList.add("open");
    el["order-drawer"].classList.add("open");
    el["order-drawer"].setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    el["order-drawer-close"].focus();
  }
  function closeDrawer() {
    if (!el["order-drawer"].classList.contains("open")) return;
    el["order-overlay"].classList.remove("open");
    el["order-drawer"].classList.remove("open");
    el["order-drawer"].setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ── cookies (remember contact info) ── */
  function setCookie(name, value, days) {
    var expires = new Date(Date.now() + days * 864e5).toUTCString();
    document.cookie = name + "=" + encodeURIComponent(value) + "; expires=" + expires + "; path=/; SameSite=Lax";
  }
  function getCookie(name) {
    var m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
    return m ? decodeURIComponent(m[1]) : "";
  }
  function prefillFromCookies() {
    var f = el["order-form"].elements;
    var name = getCookie("rhr_name"), email = getCookie("rhr_email"),
        pref = getCookie("rhr_contact_pref"), phone = getCookie("rhr_phone");
    if (name) f["customerName"].value = name;
    if (email) f["customerEmail"].value = email;
    if (phone) f["customerPhone"].value = phone;
    if (pref) {
      el.contactOptions.forEach(function (o) { o.classList.toggle("active", o.dataset.contactPref === pref); });
      contactPref = pref;
      el["phone-field"].classList.toggle("hidden", contactPref !== "text");
    }
  }

  /* ── order summary sent to the sheet ──
     Beans group by coffee + roast; other products group by product.
     "2 × Ethiopia — Kayon Mountain (Medium); 1 × RHR Mug" */
  function groupCart() {
    var groups = [];
    cart.forEach(function (item) {
      var g = groups.filter(function (x) {
        return x.type === item.type && x.coffee === item.name && (item.type !== "bean" || x.roast === item.roast);
      })[0];
      if (g) g.count += item.qty;
      else groups.push({ id: item.id, type: item.type, coffee: item.name, roast: item.type === "bean" ? item.roast : item.level || "", price: item.price, count: item.qty });
    });
    return groups;
  }
  function summarize() {
    return groupCart().map(function (g) {
      return g.count + " × " + g.coffee + (g.roast ? " (" + g.roast + ")" : "");
    }).join("; ");
  }

  /* ── JSONP submission (Apps Script has no CORS headers) ── */
  function sendOrderJSONP(payload) {
    return new Promise(function (resolve, reject) {
      var cb = "rhrOrderCallback_" + Date.now() + "_" + Math.floor(Math.random() * 1e6);
      var script = document.createElement("script");
      var timeoutId = setTimeout(function () { cleanup(); reject(new Error("timeout")); }, 15000);
      function cleanup() {
        clearTimeout(timeoutId);
        delete window[cb];
        if (script.parentNode) script.parentNode.removeChild(script);
      }
      window[cb] = function (response) { cleanup(); resolve(response); };
      payload.set("action", "order");
      payload.set("callback", cb);
      script.src = SCRIPT_URL + "?" + payload.toString();
      script.onerror = function () { cleanup(); reject(new Error("script load failed")); };
      document.body.appendChild(script);
    });
  }

  function submit(e) {
    e.preventDefault();
    var f = el["order-form"].elements;
    var name = f["customerName"].value.trim();
    var email = f["customerEmail"].value.trim();
    var phone = f["customerPhone"].value.trim();
    var notes = f["orderNotes"].value.trim();

    if (!cart.length) return showStatus("Add something to your cart first.", "error");
    if (!name || !email) return showStatus("Please fill in your name and email.", "error");
    if (contactPref === "text" && !phone) return showStatus("Please add a phone number for text updates.", "error");

    var btn = el["order-form"].querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = "Sending…";

    var beans = cart.filter(function (i) { return i.type === "bean"; });
    var others = cart.filter(function (i) { return i.type !== "bean"; });
    var roasts = Array.from(new Set(cart.map(function (i) {
      return i.type === "bean" ? i.roast : i.level;
    }).filter(Boolean)));

    var payload = new URLSearchParams({
      timestamp: new Date().toISOString(),
      coffee: summarize(),
      customerName: name,
      customerEmail: email,
      contactPreference: contactPref,
      customerPhone: phone,
      roastLevel: !roasts.length ? "N/A" : roasts.length === 1 ? roasts[0] : "Mixed (see coffee)",
      bagSize: beans.length && others.length ? "Mixed" : beans.length ? "12oz" : "N/A",
      quantity: String(units()),
      price: total().toFixed(2),
      items: JSON.stringify(groupCart()),
      orderNotes: notes
    });

    sendOrderJSONP(payload).then(function (res) {
      btn.disabled = false;
      btn.textContent = "Order Now";
      document.dispatchEvent(new CustomEvent("rhr-order-done"));   // pages refresh stock
      if (!res || res.ok !== true) {
        return showStatus("Your order didn't go through: " + (res && res.error ? res.error : "please try again."), "error");
      }
      setCookie("rhr_name", name, 180);
      setCookie("rhr_email", email, 180);
      setCookie("rhr_contact_pref", contactPref, 180);
      if (phone) setCookie("rhr_phone", phone, 180);

      el["order-form"].reset();
      prefillFromCookies();
      clear();                                   // shows the empty state…
      showEmpty("Order sent! Check your email for a copy.");   // …with a thank-you instead
      setTimeout(closeDrawer, 2200);
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = "Order Now";
      showStatus("Something went wrong sending your order. Please try again.", "error");
    });
  }

  function showStatus(message, type) {
    el["order-status"].textContent = message;
    el["order-status"].className = "order-status show " + type;
  }

  /* ── public API ── */
  window.RHRCart = {
    scriptUrl: SCRIPT_URL,
    add: add, removeOne: removeOne, countFor: countFor, clear: clear, setStock: setStock,
    open: function () { openDrawer(); }, close: closeDrawer,
    items: function () { return cart.slice(); }, units: units, total: total
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();
})();
