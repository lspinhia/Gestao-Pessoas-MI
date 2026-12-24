/*
 * Janela de apresentação da app (v3.2.0): abre ao clicar no logótipo «MI» ou no nome da app, no topo do menu.
 * Fundo animado adaptado de «Complexidade em Movimento», de Luís Santos Pinheiro: quatro constelações, com as cores das Áreas A a D,
 * ligadas a um só núcleo. Sem ficheiros externos: funciona sem internet. A animação pára sozinha quando a janela se fecha.
 */
(function (global) {
  'use strict';

  var App = global.App = global.App || {};

  var DESCRIPTION = 'Quem está, quem falta e quem assegura o dia seguinte.\nQuatro áreas, um só Serviço, numa única vista.';

  var C = {
    cobalt: [27, 79, 156], azure: [47, 127, 208], sky: [121, 191, 234], ice: [214, 241, 244],
    petrol: [15, 95, 110], teal: [23, 144, 140], emerald: [45, 187, 134], mint: [159, 235, 201]
  };
  var TAU = Math.PI * 2;
  var VEC = -58 * Math.PI / 180;
  var VX = Math.cos(VEC);
  var VY = Math.sin(VEC);

  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function mix(a, b, t) { return [0, 1, 2].map(function (i) { return Math.round(a[i] + (b[i] - a[i]) * t); }); }
  function fromHex(hex, fallback) {
    var m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : fallback;
  }

  // Números pseudo-aleatórios com semente fixa: a composição é sempre a mesma.
  function seeded(a) {
    return function () {
      a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // Uma constelação por área, cada uma no seu quadrante, com um nó central ligado ao núcleo.
  function buildClusters(rng) {
    var places = [['A', -1, -1], ['B', 1, -1], ['C', -1, 1], ['D', 1, 1]];
    return places.map(function (p) {
      var hub = { x: p[1] * 262, y: p[2] * 235, ph: rng() * TAU, amp: 7, r: 7 };
      var nodes = [hub];
      for (var i = 0; i < 7; i++) {
        var a = i / 7 * TAU + rng() * 0.6;
        var d = 62 + rng() * 92;
        nodes.push({ x: hub.x + Math.cos(a) * d * 1.2, y: hub.y + Math.sin(a) * d, ph: rng() * TAU, amp: 5 + rng() * 9, r: 2.4 + rng() * 2 });
      }
      var edges = [];
      for (var j = 1; j < nodes.length; j++) {
        if (j % 2) edges.push([0, j]);
        edges.push([j, j === nodes.length - 1 ? 1 : j + 1]);
      }
      var plane = [0, 1, 2, 3].map(function (k) { return { a: k / 4 * TAU + rng() * 0.9, d: 95 + rng() * 110 }; });
      return { id: p[0], color: fromHex(App.getAreaMeta(p[0]).color, C.sky), nodes: nodes, edges: edges, plane: plane, vr: (rng() - 0.5) * 0.07 };
    });
  }

  // Núcleo cristalino: anéis de pontos unidos em facetas.
  function buildCrystal(rng) {
    var rings = [0, 34, 72, 116];
    var pts = [];
    var rows = rings.map(function (r, k) {
      var n = k === 0 ? 1 : 5 + k * 3;
      var row = [];
      for (var i = 0; i < n; i++) {
        var a = i / n * TAU + k * 0.4 + rng() * 0.3;
        var d = r * (0.78 + rng() * 0.44);
        row.push(pts.length);
        pts.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, ph: rng() * TAU });
      }
      return row;
    });
    var tris = [];
    var add = function (a, b, c, k) { tris.push({ v: [a, b, c], edge: k / 3, facet: rng() }); };
    for (var k = 1; k < rows.length; k++) {
      var inner = rows[k - 1];
      var outer = rows[k];
      outer.forEach(function (o, i) {
        var next = outer[(i + 1) % outer.length];
        var from = inner[Math.floor(i / outer.length * inner.length)];
        var to = inner[Math.floor(((i + 1) % outer.length) / outer.length * inner.length)];
        add(o, next, from, k);
        if (from !== to) add(next, from, to, k);
      });
    }
    return { pts: pts, tris: tris };
  }

  function animate(box, trails, scene) {
    var tctx = trails.getContext('2d');
    var ctx = scene.getContext('2d');
    if (!tctx || !ctx) return;
    // Quem pediu menos movimento no dispositivo vê a mesma composição, quase parada.
    var motion = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.2 : 1;
    var rng = seeded(7);
    var clusters = buildClusters(rng);
    var crystal = buildCrystal(rng);
    var orbits = [];
    for (var i = 0; i < 9; i++) orbits.push({ r: 120 + i * 46, st: rng() * TAU, ext: 0.7 + rng() * 2.6, sp: (i % 2 ? 1 : -1) * (0.03 + rng() * 0.06), c: clusters[i % 4].color, w: i % 3 === 0 ? 1.6 : 0.8 });
    var W = 0, H = 0, U = 1, time = 0, last = 0;
    var focus = null, target = null, particles = [], pulses = [], ripples = [];

    function home() { return W > 640 ? { x: W * 0.72, y: H * 0.5 } : { x: W * 0.5, y: H * 0.24 }; }

    function spawn() { return { x: Math.random() * W, y: Math.random() * H, life: 40 + Math.random() * 120, c: Math.floor(Math.random() * 4) }; }

    function resize() {
      W = box.clientWidth;
      H = box.clientHeight;
      U = Math.min(W > 640 ? W * 0.62 : W, W > 640 ? H : H * 0.52) / 820;
      var dpr = Math.min(global.devicePixelRatio || 1, 2);
      [[trails, tctx], [scene, ctx]].forEach(function (p) {
        p[0].width = Math.round(W * dpr);
        p[0].height = Math.round(H * dpr);
        p[1].setTransform(dpr, 0, 0, dpr, 0, 0);
      });
      focus = home();
      particles = [];
      for (var n = Math.round(Math.min(1100, W * H / 520)); n > 0; n--) particles.push(spawn());
    }

    function at(n) {
      return { x: focus.x + (n.x + Math.sin(time * 0.45 + n.ph) * (n.amp || 3)) * U, y: focus.y + (n.y + Math.cos(time * 0.37 + n.ph) * (n.amp || 3)) * U };
    }

    function glow(x, y, r, c, a) {
      var g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(c, a));
      g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    function dot(x, y, r, fill, stroke, w) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w || 1; ctx.stroke(); }
    }

    function drawTrails(dt) {
      tctx.globalCompositeOperation = 'destination-out';
      tctx.fillStyle = 'rgba(0,0,0,0.05)';
      tctx.fillRect(0, 0, W, H);
      tctx.globalCompositeOperation = 'lighter';
      tctx.lineWidth = 0.9;
      var speed = 62 * dt;
      clusters.forEach(function (cl, k) {
        tctx.beginPath();
        particles.forEach(function (p) {
          if (p.c !== k) return;
          var u = (p.x - focus.x) / (900 * U);
          var v = (p.y - focus.y) / (900 * U);
          var w = Math.exp(-Math.sqrt(u * u + v * v) * 2.4);
          var a = (Math.atan2(v, u) + Math.PI / 2 + 0.55) * w +
            ((2.2 * Math.sin(3.1 * u + 1.7 * Math.sin(4.3 * v + time * 0.13)) + 1.3 * Math.cos(5.7 * v - 2 * u - time * 0.09)) * 0.9 - 0.95) * (1 - w);
          tctx.moveTo(p.x, p.y);
          p.x += Math.cos(a) * speed;
          p.y += Math.sin(a) * speed;
          tctx.lineTo(p.x, p.y);
          p.life -= dt * 60;
          if (p.life <= 0 || p.x < -10 || p.y < -10 || p.x > W + 10 || p.y > H + 10) Object.assign(p, spawn());
        });
        tctx.strokeStyle = rgba(cl.color, 0.2);
        tctx.stroke();
      });
    }

    function drawPlanes() {
      clusters.forEach(function (cl) {
        var c = at(cl.nodes[0]);
        var L = 200 * U;
        ctx.beginPath();
        cl.plane.forEach(function (v, k) {
          var a = v.a + time * cl.vr;
          ctx[k ? 'lineTo' : 'moveTo'](c.x + Math.cos(a) * v.d * U, c.y + Math.sin(a) * v.d * U);
        });
        ctx.closePath();
        var g = ctx.createLinearGradient(c.x - L, c.y - L, c.x + L, c.y + L);
        g.addColorStop(0, rgba(cl.color, 0.05));
        g.addColorStop(1, rgba(cl.color, 0.3));
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = rgba(cl.color, 0.5);
        ctx.lineWidth = 0.9;
        ctx.stroke();
      });
    }

    function drawOrbits() {
      orbits.forEach(function (o) {
        var st = o.st + time * o.sp;
        ctx.beginPath();
        ctx.arc(focus.x, focus.y, o.r * U, st, st + o.ext);
        ctx.strokeStyle = rgba(o.c, 0.42);
        ctx.lineWidth = o.w;
        ctx.stroke();
        if (o.w > 1) dot(focus.x + Math.cos(st + o.ext) * o.r * U, focus.y + Math.sin(st + o.ext) * o.r * U, 2.4, rgba(C.ice, 0.9));
      });
    }

    function drawCrystal() {
      var s = U * (1 + 0.03 * Math.sin(time * 0.8));
      var P = crystal.pts.map(function (p) {
        return { x: focus.x + (p.x + Math.sin(time * 0.6 + p.ph) * 4) * s, y: focus.y + (p.y + Math.cos(time * 0.5 + p.ph) * 4) * s };
      });
      ctx.globalCompositeOperation = 'lighter';
      glow(focus.x, focus.y, 230 * U, C.mint, 0.26);
      ctx.lineWidth = 0.7;
      crystal.tris.forEach(function (t) {
        var a = P[t.v[0]], b = P[t.v[1]], c = P[t.v[2]];
        var tone = 0.5 * t.facet + 0.25 + 0.25 * Math.sin(time * 0.4 + t.facet * 6);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.closePath();
        ctx.fillStyle = rgba(a.y + b.y + c.y > focus.y * 3 ? mix(C.teal, C.mint, tone) : mix(C.cobalt, C.sky, tone), 0.16 + 0.3 * (1 - t.edge) + 0.14 * t.facet);
        ctx.fill();
        ctx.strokeStyle = rgba(C.ice, 0.22);
        ctx.stroke();
      });
      ctx.globalCompositeOperation = 'source-over';
    }

    function drawClusters(dt) {
      clusters.forEach(function (cl, k) {
        var P = cl.nodes.map(at);
        var hub = P[0];
        ctx.beginPath();
        cl.edges.forEach(function (e) { ctx.moveTo(P[e[0]].x, P[e[0]].y); ctx.lineTo(P[e[1]].x, P[e[1]].y); });
        ctx.strokeStyle = rgba(mix(cl.color, C.ice, 0.4), 0.5);
        ctx.lineWidth = 0.9;
        ctx.stroke();
        // Ligação ao núcleo comum e à área seguinte.
        var other = at(clusters[[1, 3, 0, 2][k]].nodes[0]);
        ctx.setLineDash([5, 7]);
        ctx.lineDashOffset = time * 12;
        ctx.beginPath();
        ctx.moveTo(focus.x, focus.y);
        ctx.lineTo(hub.x, hub.y);
        ctx.lineTo(other.x, other.y);
        ctx.strokeStyle = rgba(C.sky, 0.38);
        ctx.stroke();
        ctx.setLineDash([]);

        if (Math.random() < 0.9 * dt) pulses.push({ k: k, e: cl.edges[Math.floor(Math.random() * cl.edges.length)], t: 0 });
        if (Math.random() < 0.6 * dt) pulses.push({ k: k, e: null, t: 0 });
        ctx.globalCompositeOperation = 'lighter';
        P.forEach(function (q, n) { glow(q.x, q.y, n ? 13 : 30, cl.color, n ? 0.4 : 0.55); });
        pulses.forEach(function (p) {
          if (p.k !== k) return;
          p.t += dt * 0.55;
          var a = p.e ? P[p.e[0]] : hub;
          var b = p.e ? P[p.e[1]] : focus;
          glow(a.x + (b.x - a.x) * p.t, a.y + (b.y - a.y) * p.t, 10, C.mint, 0.9);
        });
        ctx.globalCompositeOperation = 'source-over';
        P.forEach(function (q, n) {
          if (n) dot(q.x, q.y, cl.nodes[n].r, rgba(C.petrol, 1), rgba(C.ice, 0.85));
        });
        dot(hub.x, hub.y, 11, 'rgba(3,12,21,0.9)', rgba(cl.color, 1), 1.8);
        ctx.fillStyle = rgba(C.ice, 0.95);
        ctx.font = '600 11px system-ui, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cl.id, hub.x, hub.y + 0.5);
      });
      pulses = pulses.filter(function (p) { return p.t < 1; });
    }

    // O vector com régua do original: a direção comum que atravessa o Serviço.
    function drawVector() {
      var back = W + H;
      var fwd = 330 * U;
      var x1 = focus.x + VX * fwd;
      var y1 = focus.y + VY * fwd;
      ctx.beginPath();
      ctx.moveTo(focus.x - VX * back, focus.y - VY * back);
      ctx.lineTo(x1, y1);
      for (var d = (time * 10) % 80, k = 0; d < back + fwd; d += 16, k++) {
        var px = focus.x + VX * (d - back);
        var py = focus.y + VY * (d - back);
        var tl = k % 5 ? 2.5 : 6;
        ctx.moveTo(px - VY * tl, py + VX * tl);
        ctx.lineTo(px + VY * tl, py - VX * tl);
      }
      ctx.strokeStyle = rgba(C.ice, 0.6);
      ctx.lineWidth = 0.9;
      ctx.stroke();
      dot(x1, y1, 5 + Math.sin(time * 2), null, rgba(C.ice, 0.95), 1.3);
      dot(focus.x, focus.y, 10, null, rgba(C.mint, 1), 1.4);
      dot(focus.x, focus.y, 2.2, rgba(C.ice, 1));
    }

    function drawRipples(dt) {
      ripples = ripples.filter(function (r) { return r.t < 1; });
      ripples.forEach(function (r) {
        r.t = Math.min(1, r.t + dt * 0.8);
        dot(r.x, r.y, 6 + (1 - Math.pow(1 - r.t, 3)) * 90, null, rgba(C.mint, 0.7 * (1 - r.t)), 1.2);
      });
    }

    function frame(now) {
      if (!scene.isConnected) return;
      var dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016) * motion;
      last = now;
      time += dt;
      if (box.clientWidth !== W || box.clientHeight !== H) resize();
      var h = home();
      var goal = target ? { x: h.x + (target.x - h.x) * 0.16, y: h.y + (target.y - h.y) * 0.16 } : h;
      var pull = 1 - Math.pow(0.06, dt);
      focus.x += (goal.x - focus.x) * pull;
      focus.y += (goal.y - focus.y) * pull;
      drawTrails(dt);
      ctx.clearRect(0, 0, W, H);
      drawPlanes();
      drawOrbits();
      drawCrystal();
      drawClusters(dt);
      drawVector();
      drawRipples(dt);
      global.requestAnimationFrame(frame);
    }

    function place(e) {
      var r = box.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    box.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') target = place(e); });
    box.addEventListener('pointerleave', function () { target = null; });
    box.addEventListener('click', function (e) {
      if (e.target.closest('button')) return;
      var p = place(e);
      ripples.push({ x: p.x, y: p.y, t: 0 });
      clusters.forEach(function (cl, k) { pulses.push({ k: k, e: null, t: 0 }); });
    });

    resize();
    global.requestAnimationFrame(frame);
  }

  function open() {
    var esc = App.escapeHtml;
    var cfg = App.CONFIG;
    App.Modals.openModalHtml(cfg.APP_NAME,
      '<canvas class="about-box-canvas" aria-hidden="true"></canvas><canvas class="about-box-canvas" aria-hidden="true"></canvas>' +
      '<div class="about-box-text">' +
      '  <p class="about-box-eyebrow">ULS Santa Maria</p>' +
      '  <h2>Gestão de Pessoas</h2>' +
      '  <p class="about-box-sub"><strong>Medicina Interna</strong> — 4 áreas, 1 Serviço</p>' +
      '  <p class="about-box-desc">' + esc(DESCRIPTION) + '</p>' +
      '  <p class="about-box-version">Versão ' + esc(cfg.APP_VERSION) + ' · ' + esc(App.Dates.formatDatePT(cfg.APP_RELEASE_DATE)) + '</p>' +
      '  <div class="about-box-actions">' +
      '    <button type="button" class="btn btn-sm" data-about-open="resumo">Acerca</button>' +
      '    <button type="button" class="btn btn-sm" data-about-open="manual">Manual de Utilização</button>' +
      '  </div>' +
      '  <p class="about-box-copy">' + esc(App.getCopyrightText()) + '</p>' +
      '</div>');
    var card = document.querySelector('#modal-root .modal-card');
    card.classList.add('about-box');
    card.querySelectorAll('[data-about-open]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.Modals.closeModal();
        App.Views.About.open(btn.getAttribute('data-about-open'));
      });
    });
    var canvases = card.querySelectorAll('canvas');
    animate(card, canvases[0], canvases[1]);
  }

  App.AboutBox = { open: open };
})(window);
