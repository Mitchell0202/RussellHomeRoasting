/* ════════════════════════════════════════════════
   Russell Home Roasting — coffee page cards
   order.js

   Click a card to reveal its quantity picker and “Add to bag”
   button (click again to hide). Nothing is added until the
   button is pressed.
   Uses the site-wide cart (cart.js must load first).
   ════════════════════════════════════════════════ */
(function () {
  const grid = document.getElementById("origins-grid");
  if (!grid || !window.RHRCart) return;

  const MAX_QTY = 20;

  function cardKey(card) {
    const country = (card.querySelector(".card-country")?.textContent || "").trim();
    const city = (card.querySelector(".card-city")?.textContent || "").trim();
    return city ? `${country} — ${city}` : country;
  }

  function getQty(card) {
    return parseInt(card.querySelector(".card-add-count")?.textContent, 10) || 1;
  }
  function setQty(card, n) {
    card.querySelector(".card-add-count").textContent = Math.max(1, Math.min(MAX_QTY, n));
  }

  function syncCard(card) {
    const n = RHRCart.countFor(cardKey(card));
    card.classList.toggle("selected", n > 0);
    const note = card.querySelector(".card-add-note");
    if (note) note.textContent = n > 0 ? `${n} ${n === 1 ? "bag" : "bags"} in your cart` : "";
  }

  // Cards are (re)rendered asynchronously from the gist
  function toggleCard(card, open) {
    const on = open === undefined ? !card.classList.contains("expanded") : open;
    card.classList.toggle("expanded", on);
    card.setAttribute("aria-expanded", on);
  }

  function decorateCards() {
    grid.querySelectorAll(".origin-card").forEach((card) => {
      if (!card.hasAttribute("tabindex")) {
        card.setAttribute("tabindex", "0");
        card.setAttribute("aria-expanded", "false");
      }
      if (!card.querySelector(".card-add")) {
        const box = document.createElement("div");
        box.className = "card-add";
        box.innerHTML =
          '<div class="card-add-row">' +
            '<div class="card-add-qty">' +
              '<button type="button" data-step="-1" aria-label="Fewer bags">−</button>' +
              '<span class="card-add-count" aria-live="polite">1</span>' +
              '<button type="button" data-step="1" aria-label="More bags">+</button>' +
            "</div>" +
            '<button type="button" class="card-add-btn">Add to bag</button>' +
          "</div>" +
          '<div class="card-add-note" aria-live="polite"></div>';
        card.appendChild(box);
      }
      syncCard(card);
    });
  }

  grid.addEventListener("click", (e) => {
    const card = e.target.closest(".origin-card");
    if (!card) return;

    // Clicking the card itself (not the picker/button) shows or hides the add controls
    if (!e.target.closest(".card-add")) { toggleCard(card); return; }

    const step = e.target.closest(".card-add-qty button");
    if (step) {
      setQty(card, getQty(card) + parseInt(step.dataset.step, 10));
      return;
    }

    const addBtn = e.target.closest(".card-add-btn");
    if (addBtn) {
      const key = cardKey(card);
      const price = parseFloat(card.dataset.price) || 0;
      const want = getQty(card);
      let added = 0;
      for (let i = 0; i < want; i++) {
        if (!RHRCart.add({ type: "bean", id: key, name: key, price })) break;
        added++;
      }
      if (added) {
        setQty(card, 1);
        addBtn.textContent = "Added ✓";
        addBtn.classList.add("added");
        setTimeout(() => { addBtn.textContent = "Add to bag"; addBtn.classList.remove("added"); }, 1200);
      }
    }
  });

  grid.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.classList.contains("origin-card")) {
      e.preventDefault();
      toggleCard(e.target);
    }
  });

  // Re-sync every card whenever the cart changes. When the cart ends up empty
  // (items removed, order sent, or emptied in another tab), also reset the
  // pickers back to 1 and fold the cards closed.
  function syncAll() {
    const empty = RHRCart.units() === 0;
    grid.querySelectorAll(".origin-card").forEach((card) => {
      if (empty) {
        const count = card.querySelector(".card-add-count");
        if (count) count.textContent = "1";
        toggleCard(card, false);
      }
      syncCard(card);
    });
  }
  document.addEventListener("rhr-cart-change", syncAll);
  // coming back via the browser's Back button can show a stale page
  window.addEventListener("pageshow", (e) => { if (e.persisted) syncAll(); });
  new MutationObserver(decorateCards).observe(grid, { childList: true });
  decorateCards();
})();
