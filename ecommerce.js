/**
 * ecommerce.js — Ritz Glamour World
 * Central dynamic routing engine for gallery → product hydration.
 * Handles two modes: Gallery (click → route) and Product Sheet (URL → hydrate).
 */

(function () {
  "use strict";

  /* ─────────────────────────────────────────────
     UTILITIES
  ───────────────────────────────────────────── */

  /**
   * Safely read a URL search param.
   * Returns decoded string or empty string if absent.
   */
  function getParam(params, key) {
    return params.get(key) ? decodeURIComponent(params.get(key)) : "";
  }

  /**
   * Set textContent on a selector, silently skipping if element not found.
   */
  function setText(selector, value) {
    var el = document.querySelector(selector);
    if (el && value) el.textContent = value;
  }

  /**
   * Set an attribute on a selector, silently skipping if element not found.
   */
  function setAttr(selector, attr, value) {
    var el = document.querySelector(selector);
    if (el && value) el.setAttribute(attr, value);
  }


  /* ─────────────────────────────────────────────
     MODE DETECTION
  ───────────────────────────────────────────── */

  var path = window.location.pathname;
  var isProductPage = path.indexOf("product.html") !== -1;
  var isGalleryPage =
    path.indexOf("index.html") !== -1 ||
    path.indexOf("men.html") !== -1 ||
    path.indexOf("women.html") !== -1 ||
    /* also catches root "/" serving index */
    path === "/" ||
    path === "";


  /* ─────────────────────────────────────────────
     A) GALLERY LOGIC
     Attaches delegated click listeners to product cards.
     Reads data attributes and routes to product.html via URLSearchParams.
  ───────────────────────────────────────────── */

  function initGallery() {
    /* Support multiple grids on a single page */
    var grids = document.querySelectorAll(
      ".products-grid, .related-grid, .featured-grid"
    );

    if (!grids.length) return;

    grids.forEach(function (grid) {
      grid.addEventListener("click", function (event) {
        /* Walk up from the clicked element to find .product-card */
        var card = event.target.closest(".product-card");
        if (!card) return;

        /* Let Add to Cart button handle its own click — do not navigate */
        if (event.target.closest(".card-atc")) return;

        /* Prevent navigation links inside cards from double-firing */
        if (event.target.tagName === "A" && event.target.href) return;

        var id    = card.dataset.id    || "";
        var title = card.dataset.title || "";
        var price = card.dataset.price || "";
        var img   = card.dataset.img   || "";
        var desc  = card.dataset.desc  || "";
        var category = card.dataset.category || "";

        if (!title && !id) return; /* nothing to route with */

        var params = new URLSearchParams();
        if (id)       params.set("id",       id);
        if (title)    params.set("title",    title);
        if (price)    params.set("price",    price);
        if (img)      params.set("img",      img);
        if (desc)     params.set("desc",     desc);
        if (category) params.set("category", category);

        window.location.href = "product.html?" + params.toString();
      });
    });

    /* Make cards visually interactive (cursor pointer) if not already styled */
    document.querySelectorAll(".product-card").forEach(function (card) {
      if (!card.style.cursor) card.style.cursor = "pointer";
    });
  }


  /* ─────────────────────────────────────────────
     B) PRODUCT SHEET HYDRATION LOGIC
     Reads URLSearchParams on product.html and injects
     product data into the single-product template layout.
  ───────────────────────────────────────────── */

  function initProductSheet() {
    var search = window.location.search;
    if (!search) return; /* No params — leave template defaults in place */

    var params = new URLSearchParams(search);

    var title    = getParam(params, "title");
    var price    = getParam(params, "price");
    var img      = getParam(params, "img");
    var desc     = getParam(params, "desc");
    var category = getParam(params, "category");
    var id       = getParam(params, "id");

    /* ── Title ── */
    /* Target the main product heading inside .info-column */
    setText(".info-column .product-title", title);
    /* Also update the browser tab */
    if (title) document.title = title + " | Ritz Glamour World";

    /* ── Price ── */
    setText(".price-now", price);

    /* ── Main product image ── */
    if (img) {
      setAttr("#mainProductImage", "src", img);
      setAttr("#mainProductImage", "alt", title || "Product image");

      /* Sync the first thumbnail to the same image */
      var firstThumb = document.querySelector(".thumb-button");
      if (firstThumb) {
        var thumbImg = firstThumb.querySelector("img");
        firstThumb.dataset.image = img;
        firstThumb.dataset.alt   = title || "Product image";
        if (thumbImg) {
          thumbImg.src = img;
          thumbImg.alt = title ? "Thumbnail — " + title : "Thumbnail";
        }
      }
    }

    /* ── Description ── */
    setText(".product-description", desc);

    /* ── Breadcrumb last segment ── */
    var crumbs = document.querySelectorAll(".breadcrumb span");
    if (crumbs.length) {
      crumbs[crumbs.length - 1].textContent = title || "Product";
    }

    /* ── Category kicker (e.g. "Watches") ── */
    if (category) {
      /* Capitalise first letter */
      var cap = category.charAt(0).toUpperCase() + category.slice(1);
      setText(".product-kicker", "Ritz Signature — " + cap);
    }

    /* ── Page-level class for CSS theming hooks ── */
    if (category) {
      document.body.classList.add("category-" + category.toLowerCase());
    }
  }


  /* ─────────────────────────────────────────────
     BOOT — run after DOM is ready
  ───────────────────────────────────────────── */

  /* Staple cards (homepage Daily Staples) route to product.html the same
     way catalogue cards do. */
  function initStapleCards() {
    document.querySelectorAll(".staple-card").forEach(function (card) {
      card.style.cursor = "pointer";
      card.addEventListener("click", function (e) {
        if (e.target.closest(".card-atc")) return;
        var params = new URLSearchParams({
          id: card.dataset.id || "",
          title: card.dataset.title || "",
          price: card.dataset.price || "",
          img: card.dataset.img || "",
          desc: card.dataset.desc || ""
        });
        window.location.href = "product.html?" + params.toString();
      });
    });
  }

  /* Catalogue cards must always show a real price — fill any missing
     visible price ("—" placeholders) from the card's own data-price,
     so markup and display can never drift apart again. */
  function hydrateVisiblePrices() {
    document.querySelectorAll(".product-card").forEach(function (card) {
      var el = card.querySelector(".product-price");
      if (!el || !card.dataset.price) return;
      var t = el.textContent.trim();
      if (t === "" || t === "—" || t === "-") el.textContent = card.dataset.price;
    });
  }

  function boot() {
    if (isProductPage) {
      initProductSheet();
    }
    /* Gallery logic runs everywhere cards exist — catalogue pages and the
       related-products grid on product.html alike. */
    initGallery();
    initStapleCards();
    hydrateVisiblePrices();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

})();