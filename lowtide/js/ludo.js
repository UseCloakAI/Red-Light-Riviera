/* Ludo bridge: when the game runs inside Ludo (the game console app), this is how the player reaches Ludo's
   quick menu from the game, and how Quit goes back to Ludo.

   Quick menu, three ways:
   - the mouse pushed against the left edge of the screen (when it isn't captured): a Ludo tab slides out with a
     2 second ring; hold it there until the ring fills
   - the ` key (or Home)
   - holding Create / Share (View on Xbox): js/pad.js fires "ludo-quick"; a short press is still the map

   Ludo answers by pausing the game (js/intro.js listens for {ludo:"pause"} / {ludo:"resume"}).
   Outside Ludo, Quit opens Ludo straight to its home screen. */
(function () {
  "use strict";
  var LUDO = "https://usecloakai.github.io/ludo/";
  var HOSTED = window.parent !== window;
  function post(m) { try { window.parent.postMessage({ ludo: m }, "*"); } catch (e) {} }
  // Ludo holds the game's input while its menu is up (it sets __ludoHeld): nothing here should fire then
  function held() { return !!window.__ludoHeld; }
  function quick() { if (HOSTED && !held()) { disarm(); post("quick"); } }
  function quit() { if (HOSTED) post("quit"); else location.href = LUDO + "?home"; }
  window.LT_LUDO = { hosted: HOSTED, quick: quick, quit: quit };
  if (!HOSTED) return;

  addEventListener("keydown", function (e) {
    if ((e.code === "Backquote" || e.key === "Home") && !e.repeat && !held()) { e.preventDefault(); e.stopImmediatePropagation(); quick(); }
  }, true);
  addEventListener("ludo-quick", quick);

  /* ---- the left edge ---- */
  var HOLD = 2000, armed = false, timer = 0, tab = null;
  var css = "#ludo-edge{position:fixed;left:0;top:50%;z-index:99999;width:64px;height:64px;margin-top:-32px;border-radius:0 18px 18px 0;" +
    "background:rgba(14,14,18,.88);backdrop-filter:blur(10px);box-shadow:0 8px 30px rgba(0,0,0,.45);display:grid;place-items:center;" +
    "transform:translateX(-110%);transition:transform .32s cubic-bezier(.22,.61,.36,1);pointer-events:none}" +
    "#ludo-edge.on{transform:none}" +
    "#ludo-edge svg{position:absolute;inset:6px;width:52px;height:52px;transform:rotate(-90deg)}" +
    "#ludo-edge circle{fill:none;stroke-width:3}#ludo-edge .tr{stroke:rgba(255,255,255,.14)}" +
    "#ludo-edge .rg{stroke:#fff;stroke-linecap:round;stroke-dasharray:138.2;stroke-dashoffset:138.2}" +
    "#ludo-edge.on .rg{transition:stroke-dashoffset " + HOLD + "ms linear;stroke-dashoffset:0}" +
    "#ludo-edge .mk{width:24px;height:24px;color:#fff}" +
    "#ludo-edge small{position:absolute;left:72px;white-space:nowrap;font:500 13px/1 Chivo,system-ui,sans-serif;color:#fff;background:rgba(14,14,18,.88);padding:8px 10px;border-radius:8px;opacity:0;transition:opacity .3s .2s}" +
    "#ludo-edge.on small{opacity:1}";
  function build() {
    var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    tab = document.createElement("div"); tab.id = "ludo-edge"; tab.setAttribute("aria-hidden", "true");
    tab.innerHTML = '<svg viewBox="0 0 52 52"><circle class="tr" cx="26" cy="26" r="22"/><circle class="rg" cx="26" cy="26" r="22"/></svg>' +
      '<svg class="mk" viewBox="0 0 100 100" style="position:static;transform:none"><rect x="16" y="10" width="24" height="80" rx="12" fill="currentColor"/>' +
      '<path d="M52 34 A12 12 0 0 1 71.2 24.4 A32 32 0 0 1 71.2 75.6 A12 12 0 0 1 52 66 Z" fill="currentColor"/></svg><small>Ludo</small>';
    document.body.appendChild(tab);
  }
  function arm() {
    if (armed || held() || document.pointerLockElement) return;
    if (!tab) build();
    armed = true; void tab.offsetWidth; tab.classList.add("on");
    timer = setTimeout(quick, HOLD);
  }
  function disarm() { if (!armed) return; armed = false; clearTimeout(timer); if (tab) tab.classList.remove("on"); }
  addEventListener("mousemove", function (e) {
    if (document.pointerLockElement) return disarm();
    if (e.clientX <= 3) arm(); else if (e.clientX > 48) disarm();
  }, true);
  // the pointer leaving the window over the left edge still counts as being there
  document.addEventListener("mouseout", function (e) { if (!e.relatedTarget && e.clientX <= 3) arm(); else if (!e.relatedTarget) disarm(); });
  document.addEventListener("pointerlockchange", function () { if (document.pointerLockElement) disarm(); });
  addEventListener("blur", disarm);
})();
