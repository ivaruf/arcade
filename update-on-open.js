/* =============================================================================
 * update-on-open.js — a new version is taken when the game is opened, not on
 * the visit after.
 *
 * The owner, 2026-11-29: "Can we do something with picking up updates on open
 * every time from now on? Could even say it's updating, a little frustrating
 * to have to launch and relaunch."
 *
 * WHY IT WAS LAUNCH-AND-RELAUNCH. Hub §3: a new service worker installs and
 * WAITS, and only the "Ny versjon klar" tap lets it take over, because a
 * worker that takes over by itself can reload the page mid-round. So a game
 * opened after a deploy ran the old version and offered the new one; the
 * arcade, whose worker does take over at once, still ran the page it had
 * already loaded. Either way the new version arrived on the second launch.
 *
 * WHY THIS IS SAFE. There is one moment when nothing can be lost: the first
 * seconds after opening, while the opening sting is still up and swallows
 * every press (hub §2), so no round can have started. So an update that is
 * already waiting at load, or turns up within OPEN_MS of it, is taken at once:
 * a curtain says so, the waiting worker is asked to take over, and the page
 * reloads into it — a second or two, once. The curtain swallows pointer and
 * keys, so nothing can start underneath. After OPEN_MS nothing here acts, and
 * an update found mid-session is the game's own button, as before.
 *
 * SHARED, LIKE exit.js. One file in the arcade's repo that every game loads
 * with a classic deferred tag, never a module: if it is missing (a game served
 * on its own, or offline) the game simply updates the old way. It imports and
 * exports nothing and touches nothing of the game's but a curtain of its own.
 * It speaks the page's language (<html lang>), nb or en.
 *
 * It needs from a game's worker only what hub §3 already requires: a
 * SKIP_WAITING message. A worker that skips by itself (the arcade's) is simply
 * waited for. fishtank and swirls do not load it: their code comes from the
 * network first, so opening them already runs the deployed version.
 * ========================================================================== */
(function () {
  'use strict';
  try {
    var sw = navigator.serviceWorker;
    // No controller is a first visit: there is nothing to update from.
    if (!sw || !sw.controller) return;

    var OPEN_MS = 5000; // an update found later than this is the game's button's
    var GIVE_UP_MS = 15000; // a slow download: let the game carry on, unupdated
    var WORDS = { nb: 'Oppdaterer …', en: 'Updating…' };
    var taking = false;
    var curtain = null;

    function swallow(event) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }

    function show() {
      var lang = document.documentElement.lang === 'en' ? 'en' : 'nb';
      curtain = document.createElement('div');
      curtain.setAttribute('role', 'status');
      curtain.setAttribute('aria-live', 'polite');
      curtain.style.cssText =
        'position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;' +
        'align-items:center;justify-content:center;gap:16px;background:rgba(6,10,22,.84);' +
        'color:#eaf2ff;font:600 18px/1.3 system-ui,-apple-system,sans-serif;letter-spacing:.04em;' +
        'touch-action:none;user-select:none;-webkit-user-select:none';
      var ring = document.createElement('div');
      ring.style.cssText =
        'width:34px;height:34px;border-radius:50%;border:3px solid rgba(234,242,255,.25);' +
        'border-top-color:#eaf2ff';
      var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!still && ring.animate)
        ring.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], { duration: 900, iterations: Infinity });
      var text = document.createElement('div');
      text.textContent = WORDS[lang];
      curtain.appendChild(ring);
      curtain.appendChild(text);
      curtain.addEventListener('pointerdown', swallow, true);
      window.addEventListener('keydown', swallow, true);
      (document.body || document.documentElement).appendChild(curtain);
    }

    function giveUp() {
      if (!curtain) return;
      window.removeEventListener('keydown', swallow, true);
      curtain.remove();
      curtain = null;
    }

    function reload() {
      location.reload();
    }

    function take(worker) {
      if (taking || !worker) return;
      taking = true;
      show();
      sw.addEventListener('controllerchange', reload);
      var asked = false;
      var ask = function () {
        if (asked) return;
        asked = true;
        worker.postMessage({ type: 'SKIP_WAITING' });
        // controllerchange does not always come (a hard refresh, a worker gone
        // redundant), and a curtain stuck at "updating" reads as a broken game
        // (hub §3): the reload follows anyway.
        setTimeout(reload, 3000);
      };
      if (worker.state === 'installed' || worker.state === 'activated') ask();
      worker.addEventListener('statechange', function () {
        if (worker.state === 'installed' || worker.state === 'activated') ask();
        if (worker.state === 'redundant') giveUp();
      });
      setTimeout(function () {
        if (!asked) giveUp();
      }, GIVE_UP_MS);
    }

    sw.getRegistration().then(function (reg) {
      if (!reg) return;
      if (reg.waiting) return take(reg.waiting);
      if (reg.installing) return take(reg.installing);
      reg.addEventListener('updatefound', function () {
        if (performance.now() < OPEN_MS) take(reg.installing);
      });
      // The game asks too; asking twice costs nothing and covers one that does not.
      reg.update().catch(function () {});
    }, function () {});
  } catch (e) {
    // Never the reason a game fails to start.
  }
})();
