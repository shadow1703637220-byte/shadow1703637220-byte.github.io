/* ================================================================
   星空跃迁加载屏（2026-12-06 上站）：主页加载期间的全屏加载层，
   取代旧问候帘 .loader 的视觉角色。静态兜底首屏在任何一帧都不许
   露出：本层由 index.html 内联关键 CSS 随 HTML 立即上屏（深空底
   色、不透明），JS 只负责动画与放行。
   放行只认 hero-particles.js 的就绪信号：hero-particles-ready
   到达（且最短停留 1050ms 满）才退场；hero-particles-unavailable
   （粒子确定失败）同样放行，不把用户关死在加载屏；另设 12000ms
   硬上限兜底（信号永不到达——如主 bundle 加载失败——也放行）。
   动效本体移植自 Motion Prompt #1-092「星空跃迁 / Warp starfield」
   （MIT © 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/，
   依赖 uxmotion kit 同为 MIT）：280 颗星、焦距 150、巡航速度 0.22、
   按住时速度以每秒剩 25% 的指数逼近 3.2、松开以每秒剩 12% 回落、
   蓝度 = (v − 0.22) / 1.6、中心 120px 蓝晕、指针航向偏移 ×70/×60、
   星尾长 v × (0.05 + 0.08 × 蓝度)、按 1−z 变亮变粗——全部运动
   参数照原码。原码是演示时间轴驱动（模拟指针 1.2s 按住 / 3.6s
   松开、画面是时间纯函数），本站改为真实指针按压实时积分驱动；
   坐标按原演示 539×208 的比例映射到全屏（星位 x 占屏宽 ±39%、
   y 占屏高 ±57.7%，与原作构图一致），线宽/光晕/航向偏移按屏高
   比例缩放并封顶，避免大屏上过粗。
   prefers-reduced-motion：不跑动画，绘一帧静态巡航画面后立即
   放行（与旧帘子在 reduced-motion 下直接隐藏的行为一致；该模式
   下 hero-particles 本就不启动、也不会发信号，无信号可等）。
   ================================================================ */
(function () {
  'use strict';

  var layer = document.getElementById('warpLoader');
  if (!layer) return;

  /* 失败开放：加载层自身出任何错都立刻撤掉，绝不把用户关在门外。 */
  function failOpen() {
    try { layer.style.display = 'none'; } catch (e) { /* noop */ }
    document.body && document.body.classList.remove('locked');
  }

  try {
    var canvas = document.getElementById('warpCanvas');
    var button = document.getElementById('warpButton');
    var modeEl = document.getElementById('warpMode');
    var speedEl = document.getElementById('warpSpeed');
    var ctx = canvas.getContext('2d');
    var reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');

    /* ---------------- 放行门控 ---------------- */
    var MIN_STAY = 1050;      /* 最短停留：沿用旧问候节奏，防闪退 */
    var HARD_CAP = 12000;     /* 硬上限：信号永不到达也放行 */
    var DEPART_MS = 950;      /* 退场淡出时长（CSS .9s）+ 余量 */
    var t0 = performance.now();
    var settled = !!window.__heroParticlesSettled;
    var state = 'loading';    /* loading | departing | done */
    var raf = 0;
    var checkTimer = 0;

    function onReady() { settled = true; }
    if (!settled) {
      addEventListener('hero-particles-ready', onReady, { once: true });
      addEventListener('hero-particles-unavailable', onReady, { once: true });
    }

    document.body.classList.add('locked');

    function releaseCheck(now) {
      if (state !== 'loading') return;
      if ((settled && now - t0 >= MIN_STAY) || now - t0 >= HARD_CAP) depart();
    }

    function depart() {
      if (state !== 'loading') return;
      state = 'departing';
      pressed = false;
      layer.classList.add('departing');
      /* 与旧帘子退场一致的首屏元素入场动画（现行 DOM 无这些元素时为空操作）。 */
      var ease = 'cubic-bezier(.22,1,.36,1)';
      document.querySelectorAll('.location, .hero-role, .name-marquee').forEach(function (el, i) {
        el.animate(
          [{ opacity: .15, translate: '0 90px' }, { opacity: 1, translate: '0 0' }],
          { duration: 1250, delay: i * 45, easing: ease }
        );
      });
      setTimeout(finish, DEPART_MS);
    }

    function finish() {
      if (state === 'done') return;
      state = 'done';
      cancelAnimationFrame(raf);
      clearInterval(checkTimer);
      removeEventListener('hero-particles-ready', onReady);
      removeEventListener('hero-particles-unavailable', onReady);
      layer.remove();
      document.body.classList.remove('locked');
    }

    /* rAF 被节流（后台标签页）时，放行判定由定时器兜底推进。 */
    checkTimer = setInterval(function () { releaseCheck(performance.now()); }, 250);

    /* ---------------- 跃迁星空（#1-092 真码移植） ---------------- */
    var WARP_N = 280;
    var CRUISE = 0.22, WARP_V = 3.2;
    var SEED_M = 1024; /* 重生序号取模（原码为整周期总行程，本站非循环，取大常数等效） */
    function hash(i) { var x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); }
    function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

    var W = 0, H = 0, DPR = 1;
    var bgLayer = null;
    var v = CRUISE, dist = 0.35, steerX = 0, steerY = 0;
    var pressed = false;
    var ptrX = 0.5, ptrY = 0.5, ptrSeen = false;
    var lastTs = 0;
    var hudMode = '', hudSpeed = '';

    function buildBg() {
      bgLayer = document.createElement('canvas');
      bgLayer.width = Math.max(1, Math.round(W * DPR));
      bgLayer.height = Math.max(1, Math.round(H * DPR));
      var g = bgLayer.getContext('2d');
      var r = Math.hypot(W, H) / 2 * DPR;
      var rg = g.createRadialGradient(W * DPR / 2, H * DPR / 2, 0, W * DPR / 2, H * DPR / 2, r);
      rg.addColorStop(0, '#0B1230');
      rg.addColorStop(1, '#02030A');
      g.fillStyle = rg;
      g.fillRect(0, 0, bgLayer.width, bgLayer.height);
    }

    function applySize() {
      var w = layer.clientWidth || innerWidth;
      var h = layer.clientHeight || innerHeight;
      DPR = Math.min(2, window.devicePixelRatio || 1);
      W = w; H = h;
      canvas.width = Math.round(w * DPR);
      canvas.height = Math.round(h * DPR);
      buildBg();
    }

    function drawFrame() {
      var unit = clamp(Math.min(W, H) / 208, 1, 3);       /* 线宽/光晕/航向的缩放（封顶防大屏过粗） */
      var ox = W / 2 + steerX * 70 * unit;
      var oy = H / 2 + steerY * 60 * unit;
      var blue = clamp((v - CRUISE) / 1.6, 0, 1);
      var tail = v * (0.05 + 0.08 * blue);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      if (bgLayer) ctx.drawImage(bgLayer, 0, 0, W, H);
      ctx.lineCap = 'round';
      for (var i = 0; i < WARP_N; i++) {
        var ph = hash(i * 3 + 1) + dist;
        var n = Math.floor(ph);
        var z = 1 - (ph - n) * 0.98;
        var sd = i * 97 + (((n % SEED_M) + SEED_M) % SEED_M) * 13;
        var sx = (hash(sd + 1) - 0.5) * 2.8;
        var sy = (hash(sd + 2) - 0.5) * 1.6;
        var c = hash(sd + 3);
        var x = ox + sx * 0.279 * W / z;
        var y = oy + sy * 0.72 * H / z;
        if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
        var pz = Math.min(1.02, z + tail);
        var px = ox + sx * 0.279 * W / pz;
        var py = oy + sy * 0.72 * H / pz;
        var a = Math.min(1, (1 - z) * 1.4);
        var lw = Math.max(0.6, (1 - z) * 2.6) * unit;
        ctx.strokeStyle = 'rgba(' + Math.round(255 - blue * 120 * c) + ',' + Math.round(255 - blue * 40) + ',255,' + a.toFixed(2) + ')';
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(x + 0.01, y);
        ctx.stroke();
      }
      if (blue > 0.05) {
        var gr = 120 * unit;
        var g = ctx.createRadialGradient(ox, oy, 0, ox, oy, gr);
        g.addColorStop(0, 'rgba(120,190,255,' + (0.25 * blue).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(120,190,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(ox - gr, oy - gr, gr * 2, gr * 2);
      }
      /* HUD（DOM）：模式与倍速，变更时才写 */
      var mode = pressed ? '跃迁' : '巡航';
      if (mode !== hudMode) {
        hudMode = mode;
        if (modeEl) modeEl.textContent = mode;
        if (button) button.classList.toggle('warping', pressed);
        layer.classList.toggle('is-warping', pressed);
      }
      var spd = '×' + (v / CRUISE).toFixed(1);
      if (spd !== hudSpeed) {
        hudSpeed = spd;
        if (speedEl) speedEl.textContent = spd;
      }
    }

    function frame(ts) {
      if (state === 'done') return;
      raf = requestAnimationFrame(frame);
      var now = performance.now();
      var dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
      lastTs = ts;
      var target = (pressed && state === 'loading') ? WARP_V : CRUISE;
      v += (target - v) * (1 - Math.pow(pressed && state === 'loading' ? 0.25 : 0.12, dt));
      var ax = ptrSeen ? (ptrX - 0.5) * 2 : 0;
      var ay = ptrSeen ? (ptrY - 0.5) * 2 : 0;
      steerX += (ax - steerX) * (1 - Math.pow(0.05, dt));
      steerY += (ay - steerY) * (1 - Math.pow(0.05, dt));
      dist += v * dt;
      drawFrame();
      releaseCheck(now);
    }

    /* ---------------- 输入：整层按压即跃迁 ---------------- */
    function onDown(e) {
      if (state !== 'loading') return;
      pressed = true;
      if (e.clientX != null && W) { ptrX = e.clientX / W; ptrY = e.clientY / H; ptrSeen = true; }
    }
    function onMove(e) {
      if (e.clientX != null && W) { ptrX = e.clientX / W; ptrY = e.clientY / H; ptrSeen = true; }
    }
    function onUp() { pressed = false; }
    layer.addEventListener('pointerdown', onDown);
    layer.addEventListener('pointermove', onMove, { passive: true });
    addEventListener('pointerup', onUp);
    addEventListener('pointercancel', onUp);
    layer.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    var resizeTimer = 0;
    addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { if (state !== 'done') applySize(); }, 200);
    });

    /* ---------------- 启动 ---------------- */
    applySize();
    if (reducedQuery.matches) {
      /* reduced-motion：静态一帧 + 立即放行（旧帘子同口径）。 */
      drawFrame();
      depart();
      return;
    }
    raf = requestAnimationFrame(frame);
  } catch (err) {
    failOpen();
  }
})();
