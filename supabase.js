/**
 * supabase.js — Ritz Glamour World
 * Loads the Supabase client and exposes it as window.rgwSupabase.
 * Every page that needs auth or database access loads this script first.
 */
(function () {
  "use strict";

  var SUPABASE_URL  = "https://cglketrghgarzjpbftsi.supabase.co";
  var SUPABASE_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNnbGtldHJnaGdhcnpqcGJmdHNpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMyODIyMDUsImV4cCI6MjA5ODg1ODIwNX0.AOXQQCUNyiz6S0HWVG_UT2nIcYVhEvedFa87E3NdJsw";

  /* Load Supabase CDN, then initialise the client */
  function loadSupabase(callback) {
    if (window.supabase) { callback(); return; }
    var script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js";
    script.onload = function () { callback(); };
    script.onerror = function () { console.error("RGW: Failed to load Supabase SDK."); };
    document.head.appendChild(script);
  }

  loadSupabase(function () {
    window.rgwSupabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON);
    /* Fire a custom event so page scripts can wait for the client */
    document.dispatchEvent(new Event("rgw:supabase-ready"));
  });
})();
