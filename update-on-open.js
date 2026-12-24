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
  // Read while this script runs: the picture is found relative to this file,
  // the arcade's, not to the game page that loaded it.
  var HERE = document.currentScript && document.currentScript.src;
  try {
    var SPRITE = new URL('assets/images/updating-gopher.png', HERE || location.href).href;
    // In the arcade this file sits beside the page; in a game it is ../arcade/.
    var IN_ARCADE = !HERE || new URL('.', HERE).href === new URL('.', location.href).href;
    var sw = navigator.serviceWorker;
    var preview = /[?&]update-preview\b/.test(location.search);
    // No controller is a first visit: there is nothing to update from.
    if (!preview && (!sw || !sw.controller)) return;

    var OPEN_MS = 5000; // an update found later than this is the game's button's
    var GIVE_UP_MS = 15000; // a slow download: let the game carry on, unupdated
    var WORDS = { nb: 'Oppdaterer …', en: 'Updating…' };
    var taking = false;
    var curtain = null;

    function swallow(event) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }

    /*
     * THE GOPHER, FLYING. A spinner said "wait"; the owner wanted something to
     * watch, and in the end wanted it to be the real thing: "a 2d view of the
     * actual in-game 3d model". So it is the scarf gopher on his cloud as the
     * sky's own model renders him — assets/images/updating-gopher.png, made by
     * assets/3d/source/gopher_scarf.py --variant cloud --sprite (the three-
     * quarter view, transparent) — flying left through the arcade's daytime
     * sky: he bobs and leans, clouds slide past behind him and streaks trail
     * off his scarf. The image is fetched only when an update is taken, never
     * on an ordinary open. This is the ARCADE's update screen only: in a game
     * the game's own sting is the update screen (show, below).
     * Canvas 2D, density capped at 2, nothing allocated per frame, one still
     * frame under prefers-reduced-motion; the words stay real DOM text.
     */
    var CLOUDS = 6, STREAKS = 8;
    var frame = 0;
    var dotsShown = -1;

    function showGopher() {
      var lang = document.documentElement.lang === 'en' ? 'en' : 'nb';
      var word = WORDS[lang].replace(/\s*[.…]+$/, '');
      curtain = document.createElement('div');
      curtain.setAttribute('role', 'status');
      curtain.setAttribute('aria-live', 'polite');
      curtain.style.cssText =
        'position:fixed;inset:0;z-index:2147483000;background:#6fa3e8;' +
        'touch-action:none;user-select:none;-webkit-user-select:none';
      var canvas = document.createElement('canvas');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
      var text = document.createElement('div');
      text.style.cssText =
        'position:absolute;left:0;right:0;text-align:center;color:#fff;' +
        'font:700 18px/1.3 system-ui,-apple-system,sans-serif;letter-spacing:.06em;' +
        'white-space:pre;text-shadow:0 1px 2px rgba(20,40,80,.55),0 0 12px rgba(20,40,80,.35)';
      text.textContent = WORDS[lang];
      curtain.appendChild(canvas);
      curtain.appendChild(text);
      curtain.addEventListener('pointerdown', swallow, true);
      window.addEventListener('keydown', swallow, true);
      (document.body || document.documentElement).appendChild(curtain);

      var gopher = new Image();
      gopher.src = SPRITE;
      var ctx = canvas.getContext('2d');
      if (!ctx) return;
      var w = 0, h = 0, dpr = 1, size = 200;
      function fit() {
        dpr = Math.min(2, window.devicePixelRatio || 1);
        w = window.innerWidth;
        h = window.innerHeight;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        size = Math.max(140, Math.min(280, Math.min(w, h) * 0.5));
        // The words ride just under him, whatever the shape of the screen.
        text.style.top = Math.round(h * 0.42 + size * 0.55 + 10) + 'px';
      }
      fit();
      window.addEventListener('resize', fit);
      var seed = 11;
      function rnd() {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      }
      // Clouds behind him: x (0..1), y (0..1), scale, speed. Made once.
      var clouds = new Float32Array(CLOUDS * 4);
      for (var i = 0; i < CLOUDS; i++) {
        clouds[i * 4] = rnd();
        clouds[i * 4 + 1] = 0.1 + rnd() * 0.8;
        clouds[i * 4 + 2] = 0.5 + rnd() * 0.8;
        clouds[i * 4 + 3] = 0.05 + rnd() * 0.07;
      }
      // Streaks off his scarf: x, y, length, life.
      var streaks = new Float32Array(STREAKS * 4);
      var nextStreak = 0, lastStreak = 0;
      var PUFFS = [[-46, 6, 26], [-20, -8, 30], [14, -12, 33], [44, 2, 26], [0, 12, 30]];

      function cloud(cx, cy, sc) {
        ctx.beginPath();
        for (var p = 0; p < PUFFS.length; p++) {
          var q = PUFFS[p], r = q[2] * sc;
          ctx.moveTo(cx + q[0] * sc + r, cy + q[1] * sc);
          ctx.arc(cx + q[0] * sc, cy + q[1] * sc, r, 0, 6.2832);
        }
        ctx.fill();
      }

      function draw(t) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        var sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#5a8fdc');
        sky.addColorStop(1, '#bfe0ff');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        // He flies left, so the sky slides right, far clouds slower and paler.
        ctx.fillStyle = '#ffffff';
        for (var i = 0; i < CLOUDS; i++) {
          var x = ((clouds[i * 4] + t * clouds[i * 4 + 3]) % 1.3 + 1.3) % 1.3 - 0.15;
          ctx.globalAlpha = 0.3 + clouds[i * 4 + 2] * 0.35;
          cloud(x * w, clouds[i * 4 + 1] * h, clouds[i * 4 + 2] * size / 260);
        }
        ctx.globalAlpha = 1;
        var cx = w / 2 + Math.sin(t * 0.9) * Math.min(w * 0.06, 40);
        var cy = h * 0.42 + Math.sin(t * 1.8) * size * 0.03;
        // Streaks trailing off to his right, where the scarf points.
        if (t - lastStreak > 0.2) {
          lastStreak = t;
          var n = nextStreak++ % STREAKS;
          streaks[n * 4] = cx + size * 0.38;
          streaks[n * 4 + 1] = cy + (rnd() - 0.55) * size * 0.6;
          streaks[n * 4 + 2] = size * (0.1 + rnd() * 0.14);
          streaks[n * 4 + 3] = 1;
        }
        ctx.strokeStyle = '#ffffff';
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(2, size / 90);
        for (var j = 0; j < STREAKS; j++) {
          var life = streaks[j * 4 + 3];
          if (life <= 0) continue;
          streaks[j * 4] += size / 70;
          streaks[j * 4 + 3] = life - 1 / 40;
          ctx.globalAlpha = Math.max(0, life) * 0.75;
          ctx.beginPath();
          ctx.moveTo(streaks[j * 4], streaks[j * 4 + 1]);
          ctx.lineTo(streaks[j * 4] + streaks[j * 4 + 2], streaks[j * 4 + 1]);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        // Him, leaning into the sway; the sky alone until the picture arrives.
        if (gopher.complete && gopher.naturalWidth) {
          var gh = size, gw = size * gopher.naturalWidth / gopher.naturalHeight;
          ctx.translate(cx, cy);
          ctx.rotate(Math.cos(t * 0.9) * -0.06);
          ctx.drawImage(gopher, -gw / 2, -gh / 2, gw, gh);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        var dots = Math.floor(t * 2.5) % 4;
        if (dots !== dotsShown) {
          dotsShown = dots;
          text.textContent = word + ' ' + '...'.slice(0, dots) + '   '.slice(dots);
        }
      }

      var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      var t0 = performance.now();
      if (still) {
        draw(1.3);
        gopher.onload = function () { draw(1.3); };
        return;
      }
      function loop(now) {
        if (!curtain) return;
        draw((now - t0) / 1000);
        frame = requestAnimationFrame(loop);
      }
      frame = requestAnimationFrame(loop);
    }

    /*
     * IN A GAME, THE GAME'S OWN STING. The owner, 2026-11-29: "I wanted the
     * game's own animation to play while updating, not the arcade's". Every
     * game opens on a sting (#intro, hub §2) that is already playing when an
     * update is taken, already swallows every press, and plays again from the
     * start on the new version after the reload. So in a game this draws
     * nothing while #intro is on screen. Only when the sting is over (or never
     * ran: prefers-reduced-motion) and the new version is not in yet does a
     * quiet veil dim the start screen, with the words in the game's own type,
     * so nothing can be started under the reload. The gopher above is the
     * arcade's alone, which has no sting of its own.
     */
    function show() {
      if (IN_ARCADE) return showGopher();
      var lang = document.documentElement.lang === 'en' ? 'en' : 'nb';
      var word = WORDS[lang].replace(/\s*[.…]+$/, '');
      curtain = document.createElement('div');
      curtain.setAttribute('role', 'status');
      curtain.setAttribute('aria-live', 'polite');
      curtain.style.cssText =
        'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;' +
        'justify-content:center;background:rgba(4,7,14,.55);color:#fff;font-family:inherit;' +
        'font-size:18px;font-weight:700;letter-spacing:.06em;white-space:pre;' +
        'text-shadow:0 1px 3px rgba(0,0,0,.7);touch-action:none;user-select:none;' +
        '-webkit-user-select:none;visibility:hidden';
      curtain.textContent = WORDS[lang];
      curtain.addEventListener('pointerdown', swallow, true);
      window.addEventListener('keydown', swallow, true);
      (document.body || document.documentElement).appendChild(curtain);
      var t0 = performance.now();
      function watch(now) {
        if (!curtain) return;
        // Hidden while the sting plays; a hidden veil takes no pointers, so
        // the sting keeps its own taps (a tap skips it, as always).
        curtain.style.visibility = document.getElementById('intro') ? 'hidden' : 'visible';
        var dots = Math.floor((now - t0) / 400) % 4;
        if (dots !== dotsShown) {
          dotsShown = dots;
          curtain.textContent = word + ' ' + '...'.slice(0, dots) + '   '.slice(dots);
        }
        frame = requestAnimationFrame(watch);
      }
      frame = requestAnimationFrame(watch);
    }

    function giveUp() {
      delete document.documentElement.dataset.updating;
      if (!curtain) return;
      cancelAnimationFrame(frame);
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
      // A sting that can loop (battle_maze/js/intro.js) stays up for as long as
      // this is set; one that cannot ends as always, and the veil takes over.
      document.documentElement.dataset.updating = '';
      document.dispatchEvent(new CustomEvent('arcade:updating'));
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

    // ?update-preview shows the delivery and leaves it up, nothing taken: for
    // looking at it, the way the arcade's ?perf=1 shows the stats.
    if (preview) return show();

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
