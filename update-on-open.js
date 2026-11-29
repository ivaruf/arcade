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
     * THE GOPHER, FLYING. A spinner said "wait"; the owner wanted something to
     * watch, and then wanted it to be the arcade's own: "the gopher flying a
     * bit on his cloud, low fidelity". So the scarf gopher from the sky
     * (assets/3d/gopher-scarf-cloud.glb, its colours taken from that file)
     * sits in his cloud in a daytime sky, sways and banks, his scarf tails
     * streaming behind, while smaller clouds and speed streaks slide past so
     * it reads as flight. Drawn flat with an ink outline, like a sticker.
     * Its own drawing, not the game's sting: the sting plays AFTER, on the
     * new version, rather than being cut off by the reload and started again.
     * Canvas 2D, density capped at 2, nothing allocated per frame, one still
     * frame under prefers-reduced-motion. The words stay real DOM text, for a
     * screen reader.
     */
    var CLOUDS = 7, STREAKS = 10;
    var FUR = '#f7f3e9', WARM = '#e9e0cf', SCARF = '#222529', EAR = '#e2c7c1', INK = '#2b3446';
    var frame = 0;
    var dotsShown = -1;

    function show() {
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

      var ctx = canvas.getContext('2d');
      if (!ctx) return;
      var w = 0, h = 0, dpr = 1, k = 1;
      function size() {
        dpr = Math.min(2, window.devicePixelRatio || 1);
        w = window.innerWidth;
        h = window.innerHeight;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        k = Math.max(0.75, Math.min(1.7, Math.min(w, h) / 380));
        // The words ride just under the cloud, whatever the shape of the screen.
        text.style.top = Math.round(h * 0.44 + 62 * k) + 'px';
      }
      size();
      window.addEventListener('resize', size);
      var seed = 11;
      function rnd() {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      }
      // Passing clouds: x (0..1), y (0..1), scale, speed. Made once.
      var clouds = new Float32Array(CLOUDS * 4);
      for (var i = 0; i < CLOUDS; i++) {
        clouds[i * 4] = rnd();
        clouds[i * 4 + 1] = 0.08 + rnd() * 0.84;
        clouds[i * 4 + 2] = 0.45 + rnd() * 0.75;
        clouds[i * 4 + 3] = 0.05 + rnd() * 0.07;
      }
      // Speed streaks: x, y, length, life.
      var streaks = new Float32Array(STREAKS * 4);
      var nextStreak = 0, lastStreak = 0;
      var PUFFS = [[-46, 6, 26], [-20, -8, 30], [14, -12, 33], [44, 2, 26], [0, 12, 30], [-30, 15, 22], [30, 15, 24]];

      function puffs(cx, cy, s, dy, grow, fill) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        for (var p = 0; p < PUFFS.length; p++) {
          var q = PUFFS[p], r = (q[2] + grow) * s;
          ctx.moveTo(cx + q[0] * s + r, cy + (q[1] + dy) * s);
          ctx.arc(cx + q[0] * s, cy + (q[1] + dy) * s, r, 0, 6.2832);
        }
        ctx.fill();
      }
      function oval(x, y, rx, ry, fill, line) {
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, 6.2832);
        ctx.fillStyle = fill;
        ctx.fill();
        if (line) ctx.stroke();
      }

      // The gopher in his cloud, drawn at the origin, facing the viewer.
      function gopher(t) {
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = INK;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        // Scarf tails first, streaming back (left) behind him, rippling.
        for (var tail = 0; tail < 2; tail++) {
          ctx.beginPath();
          var y0 = -40 + tail * 5;
          ctx.moveTo(-10, y0);
          for (var seg = 1; seg <= 8; seg++) {
            var x = -10 - seg * 7;
            ctx.lineTo(x, y0 - seg * 0.8 + Math.sin(t * 9 - seg * 0.9 + tail * 1.7) * (1.2 + seg * 0.7));
          }
          ctx.strokeStyle = SCARF;
          ctx.lineWidth = 6 - tail * 1.6;
          ctx.stroke();
        }
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = INK;
        // Body, then the warm stripe across his back.
        oval(0, -26, 19, 21, FUR, true);
        oval(0, -33, 16, 4, WARM, false);
        // Ears.
        oval(-13, -80, 6, 6, FUR, true);
        oval(13, -80, 6, 6, FUR, true);
        oval(-13, -80, 3, 3, EAR, false);
        oval(13, -80, 3, 3, EAR, false);
        // Head.
        oval(0, -62, 21, 19, FUR, true);
        // Eyes, big, glancing the way he flies, with a shine.
        var blink = (t % 3.4) < 0.12 ? 0.15 : 1;
        for (var e = -1; e <= 1; e += 2) {
          ctx.beginPath();
          ctx.ellipse(e * 8.5, -66, 7, 7 * blink, 0, 0, 6.2832);
          ctx.fillStyle = '#fffefa';
          ctx.fill();
          ctx.stroke();
          if (blink === 1) {
            oval(e * 8.5 + 2, -65.5, 3.4, 3.6, SCARF, false);
            oval(e * 8.5 + 3.2, -67, 1.1, 1.1, '#ffffff', false);
          }
        }
        // Muzzle, nose, the two teeth, whiskers.
        oval(0, -54, 8.5, 6, '#fffaf2', true);
        oval(0, -57, 3.2, 2.2, '#4a3b36', false);
        ctx.fillStyle = '#fffef8';
        ctx.fillRect(-3.4, -50, 3.1, 4.6);
        ctx.fillRect(0.3, -50, 3.1, 4.6);
        ctx.strokeRect(-3.4, -50, 3.1, 4.6);
        ctx.strokeRect(0.3, -50, 3.1, 4.6);
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (var wv = -1; wv <= 1; wv++) {
          ctx.moveTo(-8, -55 + wv * 2.5); ctx.lineTo(-19, -56 + wv * 4.5);
          ctx.moveTo(8, -55 + wv * 2.5); ctx.lineTo(19, -56 + wv * 4.5);
        }
        ctx.stroke();
        ctx.lineWidth = 2.2;
        // The scarf round his neck, knotted on the side the tails leave from.
        ctx.beginPath();
        ctx.ellipse(0, -42, 17, 5, 0, 0, 6.2832);
        ctx.fillStyle = SCARF;
        ctx.fill();
        oval(-11, -40, 4.5, 4, SCARF, false);
        // The cloud he sits in, in front of his lower half.
        puffs(0, 4, 0.62, 6, 0, '#b8c9e0');
        puffs(0, 4, 0.62, 0, 0, '#ffffff');
        puffs(-4, 0, 0.5, -6, -6, 'rgba(255,255,255,.9)');
        // Paws holding on to the cloud's edge.
        ctx.lineWidth = 1.4;
        oval(-14, -12, 5.5, 4.2, WARM, true);
        oval(14, -12, 5.5, 4.2, WARM, true);
        ctx.lineWidth = 2.2;
      }

      function draw(t) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        var sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#5a8fdc');
        sky.addColorStop(1, '#bfe0ff');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        // Clouds sliding past, far ones slower and paler.
        for (var i = 0; i < CLOUDS; i++) {
          var sc = clouds[i * 4 + 2] * k * 0.55;
          var x = ((clouds[i * 4] - t * clouds[i * 4 + 3]) % 1.3 + 1.3) % 1.3 - 0.15;
          ctx.globalAlpha = 0.35 + clouds[i * 4 + 2] * 0.4;
          puffs(x * w, clouds[i * 4 + 1] * h, sc, 0, 0, '#ffffff');
        }
        ctx.globalAlpha = 1;
        var cx = w / 2 + Math.sin(t * 0.9) * Math.min(w * 0.08, 60 * k);
        var cy = h * 0.44 + Math.sin(t * 1.8) * 7 * k;
        // Speed streaks behind him.
        if (t - lastStreak > 0.22) {
          lastStreak = t;
          var n = nextStreak++ % STREAKS;
          streaks[n * 4] = cx - 60 * k;
          streaks[n * 4 + 1] = cy + (rnd() - 0.6) * 70 * k;
          streaks[n * 4 + 2] = (18 + rnd() * 26) * k;
          streaks[n * 4 + 3] = 1;
        }
        ctx.strokeStyle = '#ffffff';
        ctx.lineCap = 'round';
        ctx.lineWidth = 2.4 * k;
        for (var j = 0; j < STREAKS; j++) {
          var life = streaks[j * 4 + 3];
          if (life <= 0) continue;
          streaks[j * 4] -= 3.2 * k;
          streaks[j * 4 + 3] = life - 1 / 40;
          ctx.globalAlpha = Math.max(0, life) * 0.7;
          ctx.beginPath();
          ctx.moveTo(streaks[j * 4], streaks[j * 4 + 1]);
          ctx.lineTo(streaks[j * 4] - streaks[j * 4 + 2], streaks[j * 4 + 1]);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        // Him, banking into the sway.
        ctx.translate(cx, cy);
        ctx.rotate(Math.cos(t * 0.9) * 0.07);
        ctx.scale(k * 1.25, k * 1.25);
        gopher(t);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        var dots = Math.floor(t * 2.5) % 4;
        if (dots !== dotsShown) {
          dotsShown = dots;
          text.textContent = word + ' ' + '...'.slice(0, dots) + '   '.slice(dots);
        }
      }

      var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (still) return draw(1.3);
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
