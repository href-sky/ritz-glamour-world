/**
 * fly-to-cart.js — Ritz Glamour World
 *
 * Circular thumbnail flies from click position to cart icon.
 * Lift-off phase → bezier flight → simultaneous vanish + badge + bounce.
 */
(function () {
  "use strict";

  var CART_KEY    = "ritz_cart_items";
  var LIFTOFF     = 50;   // ms — brief upward pop before flight
  var FLIGHT      = 560;  // ms — arc to cart (total ≤ 610ms)
  var SIZE_START  = 44;   // px — initial diameter
  var SIZE_END    = 20;   // px — diameter on arrival (scale target)
  var REDUCED     = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ── Storage (mirrors app.js) ── */
  function getCart() {
    try { return JSON.parse(localStorage.getItem(CART_KEY) || "[]"); } catch (e) { return []; }
  }
  function setCart(items) {
    try { localStorage.setItem(CART_KEY, JSON.stringify(items)); } catch (e) {}
  }
  function totalCount(items) {
    return items.reduce(function (s, i) { return s + (i.quantity || 1); }, 0);
  }

  /* ── Add item to localStorage cart ── */
  function addToCart(card) {
    var raw = (card.getAttribute("data-price") || "0").replace(/[^0-9.]/g, "");
    var item = {
      id      : card.getAttribute("data-id")    || ("item-" + Date.now()),
      title   : card.getAttribute("data-title") || "Product",
      price   : raw ? Math.round(parseFloat(raw)) : 0,
      image   : card.getAttribute("data-img")   || (function () { var i = card.querySelector("img"); return i ? i.src : ""; }()),
      size    : "Standard",
      finish  : "Default",
      quantity: 1
    };
    var items = getCart();
    var match = items.filter(function (i) { return i.id === item.id; })[0];
    if (match) { match.quantity = Math.min(9, (match.quantity || 1) + 1); }
    else { items.push(item); }
    setCart(items);
    return totalCount(items);
  }

  /* ── Sync badge counters ── */
  function syncBadges(count) {
    document.querySelectorAll(".cart-count").forEach(function (el) {
      el.textContent = String(count);
    });
  }

  /* ── Cart icon target ── */
  function getCartTarget() {
    return document.querySelector(".nav-utilities .cart-button")
        || document.querySelector(".cart-button");
  }

  /* ── Resolve image src from card ── */
  function resolveImage(card) {
    var src = card.getAttribute("data-img");
    if (src) return src;
    var img = card.querySelector("img");
    return img ? img.src : null;
  }

  /* ── easeOutCubic — fast start, gentle deceleration into cart ── */
  function easeOut(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  /* ── Simultaneous arrival: remove thumb + update badge + bounce cart ── */
  function onArrival(thumb, card) {
    /* Remove thumbnail */
    if (thumb.parentNode) thumb.parentNode.removeChild(thumb);

    /* Update badge */
    syncBadges(addToCart(card));

    /* Bounce cart icon */
    var target = getCartTarget();
    if (target) {
      target.classList.remove("ftc-bounce");
      void target.offsetWidth;
      target.classList.add("ftc-bounce");
      target.addEventListener("animationend", function () {
        target.classList.remove("ftc-bounce");
      }, { once: true });
    }
  }

  /* ── Core animation: liftoff → flight ── */
  function fly(clickX, clickY, card) {
    var imgSrc = resolveImage(card);
    var target = getCartTarget();
    if (!imgSrc || !target) {
      syncBadges(addToCart(card));
      return;
    }

    var destRect = target.getBoundingClientRect();
    var endX = destRect.left + destRect.width  / 2;
    var endY = destRect.top  + destRect.height / 2;

    /* Spawn thumbnail centred on click point */
    var thumb = document.createElement("img");
    thumb.src = imgSrc;
    thumb.setAttribute("aria-hidden", "true");
    thumb.setAttribute("alt", "");

    var initLeft = clickX - SIZE_START / 2;
    var initTop  = clickY - SIZE_START / 2;

    thumb.style.cssText = [
      "position:fixed",
      "left:"   + initLeft + "px",
      "top:"    + initTop  + "px",
      "width:"  + SIZE_START + "px",
      "height:" + SIZE_START + "px",
      "border-radius:50%",
      "object-fit:cover",
      "pointer-events:none",
      "z-index:9999",
      "will-change:transform,opacity",
      "transform-origin:center center",
      "box-shadow:0 4px 12px rgba(0,0,0,0.18),0 1px 3px rgba(0,0,0,0.12)"
    ].join(";");

    document.body.appendChild(thumb);

    /* Total pixel delta from thumbnail center to cart center */
    var dx = endX - (initLeft + SIZE_START / 2);
    var dy = endY - (initTop  + SIZE_START / 2);

    /*
     * Bezier control point: arc upward and slightly toward cart.
     * Pull cp above the midpoint — creates a natural parabolic lift.
     */
    var cpDX = dx * 0.3;
    var cpDY = -Math.abs(dx) * 0.45 - 30;   // always pulls up

    /* Scale ratio: end size / start size */
    var scaleEnd = SIZE_END / SIZE_START;

    /* ── Phase 1: liftoff (tiny upward pop, LIFTOFF ms) ── */
    var liftStart = null;
    var liftDist  = 10; // px upward

    function liftTick(now) {
      if (!liftStart) liftStart = now;
      var t = Math.min((now - liftStart) / LIFTOFF, 1);
      var y = -liftDist * Math.sin(t * Math.PI); // smooth half-sine pop

      thumb.style.transform = "translateY(" + y + "px)";

      if (t < 1) {
        requestAnimationFrame(liftTick);
      } else {
        requestAnimationFrame(flightTick.bind(null, null));
      }
    }

    /* ── Phase 2: flight (bezier arc, FLIGHT ms) ── */
    function flightTick(startTime, now) {
      if (!startTime) startTime = now;
      var raw = Math.min((now - startTime) / FLIGHT, 1);
      var t   = easeOut(raw);

      /* Quadratic bezier offset from spawn point */
      var mt  = 1 - t;
      var bDX = 2 * mt * t * cpDX + t * t * dx;
      var bDY = 2 * mt * t * cpDY + t * t * dy;

      /* Scale: 1 → scaleEnd */
      var scale = 1 + (scaleEnd - 1) * t;

      /* Fade only in last 25% */
      var opacity = raw > 0.75 ? 1 - (raw - 0.75) / 0.25 : 1;

      thumb.style.transform = "translate(" + bDX + "px," + bDY + "px) scale(" + scale + ")";
      thumb.style.opacity   = opacity;

      if (raw < 1) {
        requestAnimationFrame(flightTick.bind(null, startTime));
      } else {
        onArrival(thumb, card);
      }
    }

    requestAnimationFrame(liftTick);
  }

  /* ── Delegated listener — one handler for every card on every page ── */
  document.addEventListener("click", function (e) {
    var btn  = e.target.closest(".card-atc");
    if (!btn) return;
    var card = btn.closest("[data-id]");
    if (!card) return;

    /* Stop the click reaching ecommerce.js grid listener (which navigates to product.html) */
    e.stopPropagation();

    if (REDUCED) {
      syncBadges(addToCart(card));
      return;
    }

    fly(e.clientX, e.clientY, card);
  }, true);

}());
