/* ================================================================
   星空跃迁加载屏（2026-12-06 上站）：主页加载期间的全屏加载层，
   取代旧问候帘 .loader 的视觉角色。静态兜底首屏在任何一帧都不许
   露出：本层由 index.html 内联关键 CSS 随 HTML 立即上屏（深空底
   色、不透明），JS 只负责动画与进站门控。
   进站规矩（2026-12-06 晚用户改定）：不再自动放行——用户可以在
   本屏一直停留、按住任意处飞行玩；想进站只能亲手按住下方
   「按住跃迁」按钮满 500ms，且必须先拿到放行凭据才算数。
   放行凭据（2026-12-07 用户改定）：不再认 hero-particles-ready
   ——ready 只证明粒子模块「已下令绘制」，坏加载里绘制会被浏览器
   静默丢弃、信号照发，等于假放行（用户真机实证：门开了、字没
   画上）。改认 hero-particles-verified（或 __heroParticlesVerified
   预检）：那是 hero-particles 看门狗从画布备份像素采样通过（字
   真的画在画布上）后才发的信号。verified 没到之前，状态文案一
   律停留在「正在加载」，不许提前显示已加载完成；按钮 .is-ready
   同步跟 verified 走。hero-particles-unavailable（粒子确定失
   败）同样视为「加载已结束」、允许按钮进站（进去是静态版，状
   态文案如实提示）。唯一的绕门例外是逃生口：verified 与
   unavailable 20 秒都没来（主包加载链断裂或表面坏死愈不好），
   状态行下方出现「加载似乎卡住了 · 直接进入」小字，点击直接
   撤层。
   reduced-motion 例外：hero-particles 在该模式下根本不启动、永
   不发信号（其 init 提前返回），静态首屏就是这类用户的最终画
   面而非待替换的兜底，故本层在该模式下以 window load 作为就绪
   判定，按钮改为普通点击进入（仍等 load，不抢跑）——这是该模
   式的既定例外，放行与文案都以 load 代理为准，不等 verified。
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
   ================================================================ */
(function () {
  'use strict';

  var layer = document.getElementById('warpLoader');
  if (!layer) return;

  /* 失败开放：加载层自身出任何错都立刻撤掉，绝不把用户关在门外。 */
  function failOpen() {
    try { layer.style.display = 'none'; } catch (e) { /* noop */ }
    document.body && document.body.classList.remove('locked');
    document.body && document.body.classList.remove('warp-active');
  }

  try {
    var canvas = document.getElementById('warpCanvas');
    var button = document.getElementById('warpButton');
    var hintEl = document.getElementById('warpHint');
    var escapeBtn = document.getElementById('warpEscape');
    var modeEl = document.getElementById('warpMode');
    var speedEl = document.getElementById('warpSpeed');
    var ctx = canvas.getContext('2d');
    var reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
    var reduced = reducedQuery.matches;

    /* ---------------- 进站门控（不自动放行） ---------------- */
    var HOLD_MS = 500;        /* 按钮按住满此时长才算进站意图（防误触） */
    var ESCAPE_MS = 20000;    /* verified/unavailable 全静默此时长 → 亮逃生口 */
    var DEPART_MS = 950;      /* 退场淡出时长（CSS .9s）+ 余量 */
    var readyKind = '';       /* '' 未就绪 | 'ready' | 'failed' */
    var state = 'loading';    /* loading | departing | done */
    var raf = 0;
    var checkTimer = 0;
    var btnHeld = false;
    var escapeShown = false;

    /* 累计式防故障时钟：performance.now 个别环境会给出非有限/倒退
       读数（同 hero-particles 字形层 2026-12-06 的坑），故不直接比
       时间戳，改按相邻两次判定的墙钟增量累计（异常增量按一帧步长
       兜底、超大增量封顶），rAF 与定时器共用同一累计轴、增量互不
       重叠。elapsed=进屏总时长，holdElapsed=按钮当前连续按住时长。 */
    var lastNow = NaN, elapsed = 0, holdElapsed = 0;
    function tick(now) {
      var d = now - lastNow;
      lastNow = now;
      if (!(d >= 0)) d = 16;
      else if (d > 300) d = 300;
      elapsed += d;
      if (btnHeld) holdElapsed += d; else holdElapsed = 0;
    }

    function setReady(kind) {
      if (readyKind || state !== 'loading') return;
      readyKind = kind;
      if (hintEl) {
        hintEl.textContent = kind === 'ready'
          ? (reduced ? '已加载完成 · 点击按钮进入' : '已加载完成 · 按住跃迁进入')
          : '加载未完全成功 · 可按住跃迁进入查看';
      }
      if (button) button.classList.add('is-ready');
      if (escapeShown) { escapeShown = false; if (escapeBtn) escapeBtn.hidden = true; }
    }
    function onReadyEvt() { setReady('ready'); }
    function onFailEvt() { setReady('failed'); }
    /* 放行只认 verified（像素采样通过）；ready 事件不再监听——它
       到达时后台可能根本没画上，提前置位就是假放行。 */
    if (window.__heroParticlesVerified) setReady('ready');
    else {
      addEventListener('hero-particles-verified', onReadyEvt, { once: true });
      addEventListener('hero-particles-unavailable', onFailEvt, { once: true });
    }
    if (reduced) {
      /* 该模式下粒子永不发信号（见文件头注），以整页 load 为就绪。 */
      if (document.readyState === 'complete') setReady('ready');
      else addEventListener('load', function () { setReady('ready'); });
    }

    /* warp-active：门显示期间藏 Dock 及其附属浮层（z 390/400 高于
       本层 200，会压在星空门上、还挡逃生口小字；规则在 warp-loader.css
       与 index.html 内联关键样式各一份）。摘除时机见 depart/failOpen。 */
    document.body.classList.add('locked');
    document.body.classList.add('warp-active');

    /* 与音效模块配合（2026-12-16）：任何一次真实按住 / 点击 / 按键门板都顺手
       解锁音频上下文，免得进站后还要再点一下才有声音（Camino 等内核尤其明显）。
       注意：这里只是借用进站那次真实手势，不是脚本伪造点击。 */
    function unlockAudio() { if (window.__avenUnlockAudio) window.__avenUnlockAudio(); }
    ['pointerdown', 'mousedown', 'touchstart', 'click', 'keydown'].forEach(function (type) {
      layer.addEventListener(type, unlockAudio, { capture: true, passive: true });
    });

    function showEscape() {
      escapeShown = true;
      if (escapeBtn) escapeBtn.hidden = false;
    }
    if (escapeBtn) escapeBtn.addEventListener('click', function () { depart(); });

    function gateCheck() {
      if (state !== 'loading') return;
      if (readyKind && holdElapsed >= HOLD_MS) { depart(); return; }
      if (!readyKind && !escapeShown && elapsed >= ESCAPE_MS) showEscape();
    }

    function depart() {
      if (state !== 'loading') return;
      state = 'departing';
      layer.classList.add('departing');
      /* 淡出开始即摘 warp-active：Dock 随门淡出同时就位，不等 finish。
         全部正常出口（按钮按满/键盘点击/reduced 点击/逃生口）都经此
         函数，无一例外；异常出口走 failOpen，那里同样摘。 */
      document.body.classList.remove('warp-active');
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
      removeEventListener('hero-particles-verified', onReadyEvt);
      removeEventListener('hero-particles-unavailable', onFailEvt);
      layer.remove();
      document.body.classList.remove('locked');
    }

    /* rAF 被节流（后台标签页）时，门控判定由定时器兜底推进。 */
    checkTimer = setInterval(function () { tick(performance.now()); gateCheck(); }, 250);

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
      /* 退场途中不再回落巡航：速度冻结在触发瞬间的档位，跃迁着淡出。 */
      if (state !== 'departing') {
        var warping = pressed && state === 'loading';
        var target = warping ? WARP_V : CRUISE;
        v += (target - v) * (1 - Math.pow(warping ? 0.25 : 0.12, dt));
      }
      var ax = ptrSeen ? (ptrX - 0.5) * 2 : 0;
      var ay = ptrSeen ? (ptrY - 0.5) * 2 : 0;
      steerX += (ax - steerX) * (1 - Math.pow(0.05, dt));
      steerY += (ay - steerY) * (1 - Math.pow(0.05, dt));
      dist += v * dt;
      drawFrame();
      tick(now);
      gateCheck();
    }

    /* ---------------- 输入：整层按压只飞行，进站只认按钮 ---------------- */
    function onDown(e) {
      if (state !== 'loading') return;
      pressed = true;
      if (e.clientX != null && W) { ptrX = e.clientX / W; ptrY = e.clientY / H; ptrSeen = true; }
    }
    function onMove(e) {
      if (e.clientX != null && W) { ptrX = e.clientX / W; ptrY = e.clientY / H; ptrSeen = true; }
    }
    function onUp() { pressed = false; btnHeld = false; }
    layer.addEventListener('pointerdown', onDown);
    layer.addEventListener('pointermove', onMove, { passive: true });
    addEventListener('pointerup', onUp);
    addEventListener('pointercancel', onUp);
    layer.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    if (button) {
      /* 按钮按住单独计时（事件继续冒泡到层上，飞行同步加速）。 */
      button.addEventListener('pointerdown', function () { btnHeld = true; });
      button.addEventListener('click', function (e) {
        if (state !== 'loading' || !readyKind) return;
        /* reduced-motion 改普通点击；detail===0 是键盘触发的 click，
           键盘用户无法「按住」，同样按一次点击放行（仍受就绪门约束）。 */
        if (reduced || e.detail === 0) depart();
      });
    }

    var resizeTimer = 0;
    addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { if (state !== 'done') applySize(); }, 200);
    });

    /* ---------------- 启动 ---------------- */
    applySize();
    if (reduced) {
      /* reduced-motion：静态一帧，不跑动画；进入靠按钮点击（见门控）。 */
      drawFrame();
      return;
    }
    raf = requestAnimationFrame(frame);
  } catch (err) {
    failOpen();
  }
})();
