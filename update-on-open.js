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
     * THE DELIVERY. A spinner said "wait"; the owner wanted something to watch
     * ("the oppdaterer spinner is boring"). So Gopher Cloud delivers the new
     * version: a cloud bobbing in the arcade's evening sky with a honey parcel,
     * tied in mint ribbon, swinging under it on a string, sparkles shaken off
     * it and stars coming out. Its own drawing, not the game's sting: the
     * sting is what plays AFTER, on the new version, and cutting it off with
     * the reload and starting it again would look like a fault.
     * Canvas 2D, density capped at 2, nothing allocated per frame, one still
     * frame under prefers-reduced-motion. The words stay real DOM text, for a
     * screen reader.
     */
    var STARS = 46, SPARKS = 16;
    var frame = 0;
    var dotsShown = -1;

    function show() {
      var lang = document.documentElement.lang === 'en' ? 'en' : 'nb';
      var word = WORDS[lang].replace(/\s*[.…]+$/, '');
      curtain = document.createElement('div');
      curtain.setAttribute('role', 'status');
      curtain.setAttribute('aria-live', 'polite');
      curtain.style.cssText =
        'position:fixed;inset:0;z-index:2147483000;background:#0e1122;' +
        'touch-action:none;user-select:none;-webkit-user-select:none';
      var canvas = document.createElement('canvas');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
      var text = document.createElement('div');
      text.style.cssText =
        'position:absolute;left:0;right:0;text-align:center;color:#eef2ee;' +
        'font:600 18px/1.3 system-ui,-apple-system,sans-serif;letter-spacing:.06em;' +
        'white-space:pre;text-shadow:0 0 14px rgba(18,217,184,.55)';
      text.textContent = WORDS[lang];
      curtain.appendChild(canvas);
      curtain.appendChild(text);
      curtain.addEventListener('pointerdown', swallow, true);
      window.addEventListener('keydown', swallow, true);
      (document.body || document.documentElement).appendChild(curtain);

      var ctx = canvas.getContext('2d');
      if (!ctx) return;
      var w = 0, h = 0, dpr = 1;
      function size() {
        dpr = Math.min(2, window.devicePixelRatio || 1);
        w = window.innerWidth;
        h = window.innerHeight;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        // The words hang just under the parcel's lowest swing, whatever the shape of the screen.
        var k = Math.max(0.7, Math.min(1.6, Math.min(w, h) / 420));
        text.style.top = Math.round(h * 0.4 + 140 * k) + 'px';
      }
      size();
      window.addEventListener('resize', size);
      // A fixed scatter, made once: x, y (0..1), size, twinkle phase.
      var seed = 7;
      function rnd() {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      }
      var stars = new Float32Array(STARS * 4);
      for (var i = 0; i < STARS; i++) {
        stars[i * 4] = rnd();
        stars[i * 4 + 1] = rnd() * 0.62;
        stars[i * 4 + 2] = 0.6 + rnd() * 1.4;
        stars[i * 4 + 3] = rnd() * 6.28;
      }
      // Sparks: x, y, fall speed, life (0 = free).
      var sparks = new Float32Array(SPARKS * 4);
      var next = 0, last = 0;
      var PUFFS = [[-46, 6, 26], [-20, -10, 32], [14, -16, 36], [44, 0, 27], [0, 10, 30], [-30, 14, 22], [30, 14, 24]];

      function puffs(cx, cy, k, dy, grow, fill) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        for (var p = 0; p < PUFFS.length; p++) {
          var q = PUFFS[p], r = (q[2] + grow) * k;
          ctx.moveTo(cx + q[0] * k + r, cy + (q[1] + dy) * k);
          ctx.arc(cx + q[0] * k, cy + (q[1] + dy) * k, r, 0, 6.2832);
        }
        ctx.fill();
      }

      function draw(t) {
        var k = Math.max(0.7, Math.min(1.6, Math.min(w, h) / 420));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        var sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#060910');
        sky.addColorStop(0.55, '#0e1122');
        sky.addColorStop(1, '#123247');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        // Stars coming out.
        for (var i = 0; i < STARS; i++) {
          var r = stars[i * 4 + 2];
          ctx.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.7 + stars[i * 4 + 3]));
          ctx.fillStyle = i % 7 === 0 ? '#12d9b8' : '#eef2ee';
          ctx.fillRect(stars[i * 4] * w - r / 2, stars[i * 4 + 1] * h - r / 2, r, r);
        }
        ctx.globalAlpha = 1;
        var cx = w / 2, cy = h * 0.4 + Math.sin(t * 1.6) * 7 * k;
        // A soft mint glow behind the cloud: the arcade's neon.
        var halo = ctx.createRadialGradient(cx, cy, 10 * k, cx, cy, 150 * k);
        halo.addColorStop(0, 'rgba(18,217,184,.22)');
        halo.addColorStop(1, 'rgba(18,217,184,0)');
        ctx.fillStyle = halo;
        ctx.fillRect(cx - 160 * k, cy - 160 * k, 320 * k, 320 * k);
        // The parcel on its string, swinging from under the cloud.
        var swing = Math.sin(t * 2.3) * 0.2;
        var ax = cx, ay = cy + 30 * k, len = 58 * k;
        var px = ax + Math.sin(swing) * len, py = ay + Math.cos(swing) * len;
        ctx.strokeStyle = 'rgba(238,242,238,.7)';
        ctx.lineWidth = 1.5 * k;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(ax + Math.sin(swing) * len * 0.5 + 3 * k, ay + len * 0.5, px, py);
        ctx.stroke();
        var b = 34 * k;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(-swing * 0.8);
        ctx.fillStyle = '#c96f08';
        ctx.fillRect(-b / 2 + 3 * k, 3 * k, b, b); // its shaded side
        ctx.fillStyle = '#fa9110';
        ctx.fillRect(-b / 2, 0, b, b);
        ctx.fillStyle = 'rgba(255,255,255,.28)';
        ctx.fillRect(-b / 2, 0, b, 6 * k); // the lit top
        ctx.fillStyle = '#12d9b8';
        ctx.fillRect(-4 * k, 0, 8 * k, b);
        ctx.fillRect(-b / 2, b / 2 - 4 * k, b, 8 * k);
        ctx.beginPath(); // the bow
        ctx.ellipse(-7 * k, -3 * k, 8 * k, 5 * k, -0.5, 0, 6.2832);
        ctx.ellipse(7 * k, -3 * k, 8 * k, 5 * k, 0.5, 0, 6.2832);
        ctx.fill();
        ctx.restore();
        // The cloud: underside, body, sunlit tops.
        puffs(cx, cy, k, 6, 0, '#8fa3bd');
        puffs(cx, cy, k, 0, 0, '#dfe6ef');
        puffs(cx - 6 * k, cy - 6 * k, k * 0.82, -4, -6, 'rgba(255,255,255,.75)');
        // Sparks shaken off the parcel as it swings.
        if (t - last > 0.14) {
          last = t;
          var s = next++ % SPARKS;
          sparks[s * 4] = px + (rnd() - 0.5) * b;
          sparks[s * 4 + 1] = py + b + 4 * k;
          sparks[s * 4 + 2] = (18 + rnd() * 22) * k;
          sparks[s * 4 + 3] = 1;
        }
        for (var j = 0; j < SPARKS; j++) {
          var life = sparks[j * 4 + 3];
          if (life <= 0) continue;
          sparks[j * 4 + 1] += sparks[j * 4 + 2] / 60;
          sparks[j * 4 + 3] = life - 1 / 70;
          ctx.globalAlpha = Math.max(0, life);
          ctx.fillStyle = j % 2 ? '#12d9b8' : '#fa9110';
          var sx = sparks[j * 4], sy = sparks[j * 4 + 1], sr = 3 * k * life;
          ctx.fillRect(sx - sr, sy - sr / 4, sr * 2, sr / 2);
          ctx.fillRect(sx - sr / 4, sy - sr, sr / 2, sr * 2);
        }
        ctx.globalAlpha = 1;
        var dots = Math.floor(t * 2.5) % 4;
        if (dots !== dotsShown) {
          dotsShown = dots;
          text.textContent = word + ' ' + '...'.slice(0, dots) + '   '.slice(dots);
        }
      }

      var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (still) return draw(1.1);
      var t0 = performance.now();
      function loop(now) {
        if (!curtain) return;
        draw((now - t0) / 1000);
        frame = requestAnimationFrame(loop);
      }
      frame = requestAnimationFrame(loop);
    }

    function giveUp() {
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
