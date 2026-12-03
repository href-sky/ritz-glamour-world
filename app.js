/**
 * app.js — Ritz Glamour World
 * SPA-style cart drawer + checkout slide engine.
 *
 * Goals:
 *   1. Cart icon click -> slide-out drawer (no page reload).
 *   2. "Proceed to Checkout" -> horizontal slide to checkout view (no reload).
 *   3. Place order -> clears cart, shows success, all in-drawer.
 *
 * It reuses the SAME localStorage cart key ('ritz_cart_items') and the SAME
 * pricing maths (shipping 3000, tax 7.5%) as cart.html / checkout.html so the
 * drawer and the standalone pages stay perfectly in sync. Existing page
 * scripts, IDs and classes are left untouched — this only ADDS behaviour.
 */
(function () {
  "use strict";

  var CART_KEY = "ritz_cart_items";

  /* ── Storage helpers (mirror cart.html / checkout.html) ── */
  function getCartItems() {
    try {
      var raw = window.localStorage.getItem(CART_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function setCartItems(items) {
    try {
      window.localStorage.setItem(CART_KEY, JSON.stringify(items));
    } catch (e) {}
  }

  function formatPrice(value) {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      maximumFractionDigits: 0
    }).format(value);
  }

  function computeTotals(items) {
    var subtotal = items.reduce(function (sum, item) {
      return sum + item.price * item.quantity;
    }, 0);
    var shipping = subtotal > 0 ? 3000 : 0;
    var tax = Math.round(subtotal * 0.075);
    var total = subtotal + shipping + tax;
    return { subtotal: subtotal, shipping: shipping, tax: tax, total: total };
  }

  function cartCountValue() {
    return getCartItems().reduce(function (sum, item) {
      return sum + (item.quantity || 1);
    }, 0);
  }

  /* Keep every visible .cart-count badge in sync site-wide. */
  function syncBadges() {
    var count = String(cartCountValue());
    document.querySelectorAll(".cart-count").forEach(function (el) {
      el.textContent = count;
    });
  }

  /* ─────────────────────────────────────────────
     BUILD THE DRAWER (injected once per page)
  ───────────────────────────────────────────── */
  var overlay, drawer, track, titleEl, backBtn, cartPaneInner, checkoutPaneInner, summaryEl;

  function buildDrawer() {
    if (document.querySelector(".spa-drawer")) return;

    overlay = document.createElement("div");
    overlay.className = "spa-overlay";
    overlay.setAttribute("aria-hidden", "true");

    drawer = document.createElement("aside");
    drawer.className = "spa-drawer";
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-label", "Shopping cart and checkout");
    drawer.setAttribute("aria-modal", "true");

    drawer.innerHTML =
      '<div class="spa-viewport">' +
        '<div class="spa-track">' +
          '<div class="spa-pane" data-pane="cart">' +
            '<div class="spa-drawer-head">' +
              '<span class="spa-title">Your cart</span>' +
              '<div class="spa-head-actions">' +
                '<button type="button" class="spa-clear" aria-label="Clear cart">Clear</button>' +
                '<button type="button" class="spa-close" aria-label="Close">&times;</button>' +
              '</div>' +
            '</div>' +
            '<div class="spa-pane-inner" data-cart-body></div>' +
            '<div class="spa-summary" data-summary></div>' +
          '</div>' +
          '<div class="spa-pane" data-pane="checkout">' +
            '<div class="spa-drawer-head">' +
              '<button type="button" class="spa-back" aria-label="Back to cart">&#8592;</button>' +
              '<span class="spa-title">Checkout</span>' +
              '<button type="button" class="spa-close" aria-label="Close">&times;</button>' +
            '</div>' +
            '<div class="spa-pane-inner" data-checkout-body></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    document.body.appendChild(drawer);

    track = drawer.querySelector(".spa-track");
    titleEl = drawer.querySelector(".spa-title");
    backBtn = drawer.querySelector(".spa-back");
    cartPaneInner = drawer.querySelector("[data-cart-body]");
    checkoutPaneInner = drawer.querySelector("[data-checkout-body]");
    summaryEl = drawer.querySelector("[data-summary]");

    overlay.addEventListener("click", closeDrawer);
    drawer.addEventListener("click", function (e) {
      if (!e.target.closest(".spa-pane")) closeDrawer();
    });
    drawer.querySelectorAll(".spa-close").forEach(function (btn) {
      btn.addEventListener("click", closeDrawer);
    });
    drawer.querySelector(".spa-clear").addEventListener("click", function () {
      setCartItems([]);
      syncBadges();
      refreshStandalonePages();
      renderCartView();
    });
    backBtn.addEventListener("click", showCartView);

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && drawer.classList.contains("is-open")) closeDrawer();
    });

    /* Focus trap: while the drawer is open, Tab cycles inside it. */
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Tab" || !drawer.classList.contains("is-open")) return;
      var focusables = drawer.querySelectorAll("button, input, select, textarea, a[href]");
      var visible = Array.prototype.filter.call(focusables, function (el) {
        return el.offsetParent !== null;
      });
      if (!visible.length) return;
      var first = visible[0];
      var last = visible[visible.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !drawer.contains(document.activeElement))) {
        e.preventDefault(); first.focus();
      }
    });
  }

  /* ─────────────────────────────────────────────
     RENDER: CART VIEW
  ───────────────────────────────────────────── */
  function renderCartView() {
    var items = getCartItems();

    if (!items.length) {
      cartPaneInner.innerHTML =
        '<div class="spa-empty">' +
          "<h3>Your cart is empty</h3>" +
          "<p>Add a signature piece to begin your order.</p>" +
        "</div>";
      summaryEl.innerHTML = "";
      return;
    }

    cartPaneInner.innerHTML = items
      .map(function (item, index) {
        return (
          '<article class="spa-cart-item" data-index="' + index + '">' +
            '<div class="spa-cart-item-media"><img src="' + item.image +
              '" alt="' + item.title + '"></div>' +
            '<div class="spa-cart-item-info">' +
              "<h3>" + item.title + "</h3>" +
              '<p class="spa-cart-item-meta">' + (item.size || "") +
                (item.finish ? " &bull; " + item.finish : "") + "</p>" +
              '<p class="spa-cart-item-price">' +
                formatPrice(item.price * item.quantity) + "</p>" +
              '<div class="spa-cart-item-actions">' +
                '<div class="spa-qty">' +
                  '<button type="button" data-act="dec" aria-label="Decrease">&minus;</button>' +
                  '<input type="number" min="1" max="9" value="' + item.quantity +
                    '" data-act="qty" aria-label="Quantity">' +
                  '<button type="button" data-act="inc" aria-label="Increase">+</button>' +
                "</div>" +
                '<button type="button" class="spa-remove" data-act="remove">Remove</button>' +
              "</div>" +
            "</div>" +
          "</article>"
        );
      })
      .join("");

    var t = computeTotals(items);
    summaryEl.innerHTML =
      '<div class="row"><span>Subtotal</span><strong>' + formatPrice(t.subtotal) + "</strong></div>" +
      '<div class="row"><span>Shipping</span><strong>' + formatPrice(t.shipping) + "</strong></div>" +
      '<div class="row"><span>Estimated tax</span><strong>' + formatPrice(t.tax) + "</strong></div>" +
      '<div class="row total"><span>Total</span><strong>' + formatPrice(t.total) + "</strong></div>" +
      '<button type="button" class="spa-cta" data-act="to-checkout">Proceed to Checkout</button>' +
      '<button type="button" class="spa-cta secondary" data-act="close">Continue shopping</button>';
  }

  /* Delegated handlers for the cart pane */
  function wireCartPane() {
    cartPaneInner.addEventListener("click", function (e) {
      var btn = e.target.closest("button");
      if (!btn) return;
      var card = btn.closest(".spa-cart-item");
      if (!card) return;
      var index = Number(card.dataset.index);
      var items = getCartItems();
      if (!items[index]) return;
      var act = btn.dataset.act;

      if (act === "remove") {
        items.splice(index, 1);
      } else if (act === "inc") {
        items[index].quantity = Math.min(9, items[index].quantity + 1);
      } else if (act === "dec") {
        items[index].quantity = Math.max(1, items[index].quantity - 1);
      } else {
        return;
      }
      setCartItems(items);
      renderCartView();
      syncBadges();
      refreshStandalonePages();
    });

    cartPaneInner.addEventListener("change", function (e) {
      var input = e.target.closest('[data-act="qty"]');
      if (!input) return;
      var card = input.closest(".spa-cart-item");
      var index = Number(card.dataset.index);
      var items = getCartItems();
      if (!items[index]) return;
      var next = Math.max(1, Math.min(9, Number(input.value) || 1));
      items[index].quantity = next;
      setCartItems(items);
      renderCartView();
      syncBadges();
      refreshStandalonePages();
    });
  }

  /* Summary buttons (proceed / continue) */
  function wireSummary() {
    summaryEl.addEventListener("click", function (e) {
      var btn = e.target.closest("button");
      if (!btn) return;
      if (btn.dataset.act === "to-checkout") {
        if (!getCartItems().length) return;
        showCheckoutView();
      } else if (btn.dataset.act === "close") {
        closeDrawer();
      }
    });
  }

  /* ─────────────────────────────────────────────
     RENDER: CHECKOUT VIEW (slides in from the right)
  ───────────────────────────────────────────── */
  function renderCheckoutView() {
    var items = getCartItems();
    var t = computeTotals(items);

    var summaryRows = items
      .map(function (item) {
        return (
          '<div class="row"><span>' + item.title + " &times; " + item.quantity +
          "</span><strong>" + formatPrice(item.price * item.quantity) + "</strong></div>"
        );
      })
      .join("");

    checkoutPaneInner.innerHTML =
      '<form class="spa-checkout-form" data-spa-checkout novalidate>' +
        '<div class="spa-field"><label for="spaName">Full name</label>' +
          '<input id="spaName" type="text" placeholder="Adaeze Onyema" required></div>' +
        '<div class="spa-field"><label for="spaEmail">Email address</label>' +
          '<input id="spaEmail" type="email" placeholder="hello@ritzg.com" required></div>' +
        '<div class="spa-field"><label for="spaPhone">Phone number</label>' +
          '<input id="spaPhone" type="tel" placeholder="08012345678" required></div>' +
        '<div class="spa-field"><label for="spaDelivery">Delivery method</label>' +
          '<select id="spaDelivery"><option>Standard delivery</option><option>Express delivery</option></select></div>' +
        '<div class="spa-field"><label for="spaAddress">Shipping address</label>' +
          '<textarea id="spaAddress" placeholder="Street, apartment, city, and state" required></textarea></div>' +
        '<div class="spa-field"><label for="spaPayment">Payment method</label>' +
          '<select id="spaPayment"><option>Credit or debit card</option><option>Bank transfer</option><option>Cash on delivery</option></select></div>' +
        '<div class="spa-summary" style="background:transparent;padding:0;border-top:1px solid rgba(62,41,36,0.1);margin-top:0.4rem;padding-top:0.8rem;">' +
          summaryRows +
          '<div class="row"><span>Shipping</span><strong>' + formatPrice(t.shipping) + "</strong></div>" +
          '<div class="row"><span>Estimated tax</span><strong>' + formatPrice(t.tax) + "</strong></div>" +
          '<div class="row total"><span>Total</span><strong>' + formatPrice(t.total) + "</strong></div>" +
        "</div>" +
        '<button type="submit" class="spa-cta">Place order</button>' +
        '<button type="button" class="spa-cta secondary" data-act="back-to-cart">Return to cart</button>' +
        '<p class="spa-status" data-spa-status aria-live="polite"></p>' +
      "</form>";

    var form = checkoutPaneInner.querySelector("[data-spa-checkout]");
    var statusEl = checkoutPaneInner.querySelector("[data-spa-status]");

    form.querySelector('[data-act="back-to-cart"]').addEventListener("click", showCartView);

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var items = getCartItems();
      if (!items.length) {
        statusEl.textContent = "Your cart is empty. Add an item first.";
        return;
      }
      var name     = form.querySelector("#spaName").value.trim();
      var email    = form.querySelector("#spaEmail").value.trim();
      var phone    = form.querySelector("#spaPhone").value.trim();
      var address  = form.querySelector("#spaAddress").value.trim();
      var delivery = form.querySelector("#spaDelivery").value;
      var payment  = form.querySelector("#spaPayment").value;
      if (!name || !email || !phone || !address) {
        statusEl.style.color = "#9d3434";
        statusEl.textContent = "Please complete all required fields.";
        return;
      }

      var t = computeTotals(items);
      var orderNum = "RGW-" + Date.now().toString(36).toUpperCase();

      /* Save order to Supabase (fire-and-forget; doesn't block WhatsApp flow) */
      if (window.rgwSupabase) {
        window.rgwSupabase.from("orders").insert({
          order_ref:        orderNum,
          customer_name:    name,
          customer_email:   email,
          customer_phone:   phone,
          delivery_address: address,
          delivery_method:  delivery,
          payment_method:   payment,
          items:            items,
          subtotal:         t.subtotal,
          shipping:         t.shipping,
          tax:              t.tax,
          total:            t.total,
          status:           "pending"
        }).then(function (res) {
          if (res.error) console.warn("RGW order save error:", res.error.message);
        });
      }

      /* Build WhatsApp message */
      var lines = ["🛍 *New Order — " + orderNum + "*", ""];
      lines.push("*Customer:* " + name);
      lines.push("*Email:* " + email);
      lines.push("*Phone:* " + phone);
      lines.push("*Address:* " + address);
      lines.push("*Delivery:* " + delivery);
      lines.push("*Payment:* " + payment);
      lines.push("");
      lines.push("*Items:*");
      items.forEach(function (it) {
        lines.push("• " + it.title + " x" + it.quantity + " — " + formatPrice(it.price * it.quantity));
      });
      lines.push("");
      lines.push("Subtotal: " + formatPrice(t.subtotal));
      lines.push("Shipping: " + formatPrice(t.shipping));
      lines.push("Tax: " + formatPrice(t.tax));
      lines.push("*Total: " + formatPrice(t.total) + "*");

      var waUrl = "https://wa.me/2349022777513?text=" + encodeURIComponent(lines.join("\n"));

      /* Clear cart */
      window.localStorage.removeItem(CART_KEY);
      syncBadges();
      refreshStandalonePages();
      form.reset();

      /* Show confirmation screen — quiet, monogrammed, no confetti */
      checkoutPaneInner.innerHTML =
        '<div class="spa-confirm">' +
          '<span class="spa-confirm-mark" aria-hidden="true">RG</span>' +
          '<h2>Order received</h2>' +
          '<p>Order reference: <strong>' + orderNum + '</strong></p>' +
          '<p>We’ll confirm your order on WhatsApp shortly. Send us your order details to complete it.</p>' +
          '<a href="' + waUrl + '" target="_blank" rel="noopener" class="spa-cta spa-cta-wa">Send order on WhatsApp</a>' +
          '<button type="button" class="spa-cta secondary" data-act="confirm-close">Continue shopping</button>' +
        '</div>';
      checkoutPaneInner.querySelector('[data-act="confirm-close"]').addEventListener("click", closeDrawer);
    });
  }

  /* ─────────────────────────────────────────────
     VIEW STATE TRANSITIONS
  ───────────────────────────────────────────── */
  function showCartView() {
    track.classList.remove("show-checkout");
    backBtn.classList.remove("is-visible");
    summaryEl.style.display = "";
    renderCartView();
  }

  function showCheckoutView() {
    renderCheckoutView();
    track.classList.add("show-checkout");
    backBtn.classList.add("is-visible");
    // The checkout pane carries its own summary; hide the shared one.
    summaryEl.style.display = "none";
  }

  function openDrawer() {
    buildDrawer();
    renderCartView();
    showCartView();
    syncBadges();
    requestAnimationFrame(function () {
      overlay.classList.add("is-open");
      drawer.classList.add("is-open");
      var closeBtn = drawer.querySelector(".spa-close");
      if (closeBtn) closeBtn.focus({ preventScroll: true });
    });
    document.body.style.overflow = "hidden";
  }

  function closeDrawer() {
    if (!drawer) return;
    overlay.classList.remove("is-open");
    drawer.classList.remove("is-open");
    document.body.style.overflow = "";
    var cartTrigger = document.querySelector(".nav-utilities .cart-button");
    if (cartTrigger) cartTrigger.focus({ preventScroll: true });
  }

  /* If the user is physically on cart.html / checkout.html, re-run their
     native renderers (if present) so the standalone view matches the drawer. */
  function refreshStandalonePages() {
    if (typeof window.renderCart === "function") {
      try { window.renderCart(); } catch (e) {}
    }
    if (typeof window.renderSummary === "function") {
      try { window.renderSummary(); } catch (e) {}
    }
  }

  /* ─────────────────────────────────────────────
     ATTACH TO CART TRIGGERS
  ───────────────────────────────────────────── */
  function init() {
    buildDrawer();
    wireCartPane();
    wireSummary();
    syncBadges();

    // ── Smart Header ─────────────────────────────────────────────────
    // Three states:
    //   default      → expanded  (~90px)  — at the very top
    //   .is-scrolled → compact   (~65px)  — scrolled but moving upward
    //   .is-hidden   → off-screen         — actively scrolling down
    // rAF guard ensures we only run once per animation frame.
    // ─────────────────────────────────────────────────────────────────
    var pillHeader = document.querySelector(".header-container");
    if (pillHeader) {
      var prevY     = window.scrollY;
      var ticking   = false;
      var COMPRESS  = 60;   // px — threshold to switch expanded → compact
      var SNAP      = 10;   // px — minimum delta to trigger hide / reveal

      function updateHeader() {
        var y     = window.scrollY;
        var delta = y - prevY;

        // State 1 vs State 2: transparent at top, frosted compact elsewhere
        pillHeader.classList.toggle("is-scrolled", y > COMPRESS);

        // State 3: directional hide / reveal (never while the nav is open)
        if (y <= COMPRESS || document.body.classList.contains("nav-open")) {
          pillHeader.classList.remove("is-hidden");
        } else if (delta > SNAP) {
          // Scrolling DOWN — slide header off screen
          pillHeader.classList.add("is-hidden");
        } else if (delta < -SNAP) {
          // Scrolling UP — slide header back in (stays compact)
          pillHeader.classList.remove("is-hidden");
        }

        prevY   = y;
        ticking = false;
      }

      window.addEventListener("scroll", function () {
        if (!ticking) {
          window.requestAnimationFrame(updateHeader);
          ticking = true;
        }
      }, { passive: true });
    }

    // ── Hamburger / mobile nav ────────────────────────────────────────
    wireMobileNav();

    // ── Search bar ────────────────────────────────────────────────────
    wireSearch();

    // ── Soft rise-in for sections as they enter view ──────────────────
    wireReveals();

    // Intercept every cart button / cart link in the header.
    document.querySelectorAll(".cart-button").forEach(function (trigger) {
      trigger.addEventListener("click", function (e) {
        // For <a href="cart.html"> we prevent navigation; for <button> this is harmless.
        e.preventDefault();
        e.stopPropagation();
        openDrawer();
      });
    });

    // Keep drawer fresh if cart changes in another tab.
    window.addEventListener("storage", function (e) {
      if (e.key === CART_KEY) {
        syncBadges();
        if (drawer && drawer.classList.contains("is-open")) renderCartView();
      }
    });

    wireProductAddToCart();
  }

  /* On product.html, persist "Add to Cart" into the shared cart and open the
     drawer, so the SPA flow actually has items to work with. We READ existing
     DOM (hydrated by ecommerce.js) and selected chips — no markup changes. */
  function wireProductAddToCart() {
    var addBtn = document.getElementById("addToCartButton");
    if (!addBtn) return;

    function parsePrice(text) {
      var n = (text || "").replace(/[^0-9.]/g, "");
      return n ? Math.round(parseFloat(n)) : 0;
    }

    function selectedChip(groupLabel, fallback) {
      var groups = document.querySelectorAll(".chip-group");
      for (var i = 0; i < groups.length; i++) {
        var label = groups[i].getAttribute("aria-label") || "";
        if (label.toLowerCase().indexOf(groupLabel) !== -1) {
          var active = groups[i].querySelector(".option-chip.is-active");
          if (active) return active.textContent.trim();
        }
      }
      return fallback;
    }

    addBtn.addEventListener(
      "click",
      function () {
        var titleEl2 = document.querySelector(".info-column .product-title");
        var priceEl = document.querySelector(".price-now");
        var imgEl = document.getElementById("mainProductImage");

        var params = new URLSearchParams(window.location.search);
        var id = params.get("id") || (titleEl2 ? titleEl2.textContent.trim() : "product");
        var title = titleEl2 ? titleEl2.textContent.trim() : "Product";
        var price = parsePrice(priceEl ? priceEl.textContent : "");
        var image = imgEl ? imgEl.getAttribute("src") : "";
        var size = selectedChip("size", "Standard");
        var finish = selectedChip("finish", "Default");

        var items = getCartItems();
        var match = items.filter(function (it) {
          return it.id === id && it.size === size && it.finish === finish;
        })[0];

        if (match) {
          match.quantity = Math.min(9, (match.quantity || 1) + 1);
        } else {
          items.push({
            id: id,
            title: title,
            price: price,
            image: image,
            size: size,
            finish: finish,
            quantity: 1
          });
        }
        setCartItems(items);
        syncBadges();
        refreshStandalonePages();
        openDrawer();
      },
      true /* capture: run before the page's own non-persisting handler */
    );
  }

  /* ─────────────────────────────────────────────
     MOBILE NAV
  ───────────────────────────────────────────── */
  /* Canonical mobile nav controller — the ONLY one site-wide.
     Uses the body.nav-open contract the CSS drawer is built on. */
  function wireMobileNav() {
    var hamburger = document.querySelector(".hamburger");
    var navPill   = document.querySelector(".nav-pill");
    var backdrop  = document.querySelector(".nav-backdrop");
    var closeBtn  = document.querySelector(".nav-close");
    if (!hamburger || !navPill) return;

    function setNav(open) {
      document.body.classList.toggle("nav-open", open);
      hamburger.setAttribute("aria-expanded", String(open));
    }
    function closeNav() { setNav(false); }

    hamburger.addEventListener("click", function () {
      setNav(!document.body.classList.contains("nav-open"));
    });

    if (backdrop) backdrop.addEventListener("click", closeNav);
    if (closeBtn) closeBtn.addEventListener("click", closeNav);

    // Close on nav link click
    navPill.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", closeNav);
    });

    // Close on Escape
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeNav();
    });

    // Close if screen grows past breakpoint
    window.addEventListener("resize", function () {
      if (window.innerWidth > 768) closeNav();
    });
  }

  /* ─────────────────────────────────────────────
     SECTION REVEALS
     Sections below the fold rise in softly, once, as they enter
     the viewport. Anything already visible on load never pops.
  ───────────────────────────────────────────── */
  function wireReveals() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window)) return;
    var targets = document.querySelectorAll("main > section, .site-footer");
    if (!targets.length) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-inview");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08 });
    targets.forEach(function (el) {
      if (el.getBoundingClientRect().top < window.innerHeight * 0.85) return;
      el.classList.add("reveal-on-scroll");
      io.observe(el);
    });
  }

  /* ─────────────────────────────────────────────
     SEARCH
     Injects a slide-down search bar under the header.
     On product pages (men/women) filters cards live.
     On all other pages redirects to women.html?search=query
  ───────────────────────────────────────────── */
  function wireSearch() {
    var searchIcon = document.querySelector(".search-icon");
    if (!searchIcon) return;

    /* Build the bar once */
    var bar = document.createElement("div");
    bar.className = "search-bar";
    bar.innerHTML =
      '<div class="search-bar-inner">' +
        '<input type="search" class="search-input" placeholder="Search jewelry…" aria-label="Search products">' +
        '<button type="button" class="search-close" aria-label="Close search">&times;</button>' +
      '</div>';
    document.body.appendChild(bar);

    var input = bar.querySelector(".search-input");
    var closeBtn = bar.querySelector(".search-close");

    /* Detect if this page has a product grid to filter */
    function getCards() {
      return Array.from(document.querySelectorAll(".product-card, .staple-card"));
    }
    function hasGrid() { return getCards().length > 0; }

    function openSearch() {
      bar.classList.add("is-open");
      setTimeout(function () { input.focus(); }, 80);
      searchIcon.setAttribute("aria-expanded", "true");
    }

    function closeSearch() {
      bar.classList.remove("is-open");
      input.value = "";
      if (hasGrid()) filterCards("");
      searchIcon.setAttribute("aria-expanded", "false");
    }

    function filterCards(query) {
      var q = query.trim().toLowerCase();
      getCards().forEach(function (card) {
        var text = (
          (card.dataset.title || "") + " " +
          (card.dataset.category || "") + " " +
          (card.dataset.desc || "") + " " +
          (card.querySelector(".product-title, .staple-card-copy h3")?.textContent || "")
        ).toLowerCase();
        card.classList.toggle("is-hidden", q.length > 0 && !text.includes(q));
      });
    }

    searchIcon.addEventListener("click", function (e) {
      e.preventDefault();
      bar.classList.contains("is-open") ? closeSearch() : openSearch();
    });

    closeBtn.addEventListener("click", closeSearch);

    input.addEventListener("input", function () {
      if (hasGrid()) {
        filterCards(input.value);
      }
    });

    input.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { closeSearch(); return; }
      if (e.key === "Enter" && !hasGrid() && input.value.trim()) {
        window.location.href = "women.html?search=" + encodeURIComponent(input.value.trim());
      }
    });

    /* On women/men pages, check URL for ?search= and pre-filter */
    var params = new URLSearchParams(window.location.search);
    var preSearch = params.get("search");
    if (preSearch && hasGrid()) {
      openSearch();
      input.value = preSearch;
      filterCards(preSearch);
    }

    /* Close on click outside the inner box or on the bar backdrop */
    bar.addEventListener("click", function (e) {
      if (!e.target.closest(".search-bar-inner")) closeSearch();
    });

    document.addEventListener("click", function (e) {
      if (bar.classList.contains("is-open") &&
          !bar.contains(e.target) &&
          !searchIcon.contains(e.target)) {
        closeSearch();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();