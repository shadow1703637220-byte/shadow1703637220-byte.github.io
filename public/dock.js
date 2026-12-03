/* macOS 程序坞 — 2026-11-06 从旧站（aven.nixinhai.top v49）平移：
   悬停合成音效 + 点击弹跳 + 联系面板 + Spotify 迷你播放器 + 首次提示气泡。
   邻近放大 2026-12-03 换装为线性帐篷版（Motion Prompt #1-049），详见下方放大段注释。
   独立文件，类名/ID 全部 aven- 前缀，不依赖站内其他模块。 */
(function () {
  'use strict';
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canHover = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;

  var dockEl = document.getElementById('avenDock');
  if (!dockEl) return;
  var icons = Array.prototype.slice.call(dockEl.querySelectorAll('.aven-dock-icon'));

  /* —— 悬停音效：Web Audio 合成的轻“啵”声，无需音频文件 —— */
  if (canHover && !reduceMotion) {
    var actx = null;
    function ensureAudio() {
      try {
        if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
        if (actx.state === 'suspended') actx.resume();
      } catch (e) { /* 不支持就安静 */ }
    }
    document.addEventListener('pointerdown', ensureAudio, { once: true });
    function blip(i) {
      if (!actx || actx.state !== 'running') return;
      try {
        var t0 = actx.currentTime;
        var o = actx.createOscillator(), g = actx.createGain();
        var f = 1900 + i * 120; // 清脆嘀嗒，每个图标音高略不同
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.045);
        o.connect(g); g.connect(actx.destination);
        o.start(t0); o.stop(t0 + 0.06);
      } catch (e) {}
    }
    var lastHover = -1;
    icons.forEach(function (el, i) {
      el.addEventListener('mouseenter', function () {
        ensureAudio();
        if (lastHover !== i) { lastHover = i; blip(i); }
      });
    });
    dockEl.addEventListener('mouseleave', function () { lastHover = -1; });
  }

  /* —— 邻近放大（2026-12-03 换装）：线性帐篷衰减 + 真实尺寸排版推开邻居，
     配方为 Motion Prompt #1-049（Hannah）：scale = 1 + 0.9 · m · max(0, 1 − |dx| / R)，
     dx 按图标「原位」（中性布局）中心算、切断反馈环；包络 m 以 200ms easeOutCubic
     渐入渐出、可打断续接；指针横坐标经 60ms 指数平滑压峰顶抖动。
     替换了旧版的高斯 transform 缩放（峰值 1.55）与呼吸抖动。 —— */
  if (canHover && !reduceMotion) {
    var AMP = 0.9, ENV_DUR = 200, PTR_TAU = 60;
    var easeOutCubic = function (p) { return 1 - Math.pow(1 - p, 3); };
    var env = { from: 0, to: 0, t0: -1e9 };
    function envValue(now) {
      var p = Math.min(1, Math.max(0, (now - env.t0) / ENV_DUR));
      return env.from + (env.to - env.from) * easeOutCubic(p);
    }
    function envTarget(to, now) {
      if (to === env.to) return;
      env.from = envValue(now); env.to = to; env.t0 = now;
    }
    function dockBP() { return window.innerWidth < 640 ? { base: 42, gap: 8 } : { base: 52, gap: 22 }; }
    var mx = window.innerWidth / 2, smx = mx, dockInside = false;
    var dockRaf = 0, dockLastT = 0;
    var appliedW = icons.map(function () { return -1; });
    function dockFrame(now) {
      dockRaf = 0;
      var dt = Math.min(50, dockLastT ? now - dockLastT : 16); dockLastT = now;
      smx += (mx - smx) * (1 - Math.exp(-dt / PTR_TAU));
      var m = envValue(now);
      var bp = dockBP(), base = bp.base, gap = bp.gap;
      var R = 2.75 * base;
      var step = base + gap, mid = (icons.length - 1) / 2;
      var allBase = true;
      icons.forEach(function (el, i) {
        var center = window.innerWidth / 2 + (i - mid) * step; // 中性中心：只依赖视口与基础尺寸
        var s = 1 + AMP * m * Math.max(0, 1 - Math.abs(smx - center) / R);
        var w = base * s;
        if (Math.abs(w - base) > 0.05) allBase = false;
        if (Math.abs(w - appliedW[i]) > 0.05) {
          el.style.width = w.toFixed(2) + 'px';
          el.style.height = w.toFixed(2) + 'px';
          appliedW[i] = w;
        }
      });
      var settled = now - env.t0 >= ENV_DUR && Math.abs(mx - smx) < 0.05 && (!dockInside || m >= 0.999) && (dockInside || allBase);
      if (!settled) dockRaf = requestAnimationFrame(dockFrame);
      else if (!dockInside) { // 完全静止且指针已离开：交还 CSS 尺寸控制
        icons.forEach(function (el, i) { el.style.width = ''; el.style.height = ''; appliedW[i] = -1; });
      }
    }
    function dockWake() { if (!dockRaf) { dockLastT = 0; dockRaf = requestAnimationFrame(dockFrame); } }
    dockEl.addEventListener('pointerenter', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      dockInside = true; mx = e.clientX; smx = mx;
      envTarget(1, performance.now()); dockWake();
    });
    dockEl.addEventListener('pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      mx = e.clientX; dockWake();
    });
    dockEl.addEventListener('pointerleave', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      dockInside = false;
      envTarget(0, performance.now()); dockWake();
    });
    window.addEventListener('resize', dockWake);
  }

  /* —— 点击弹跳（Mac 程序坞手感） —— */
  icons.forEach(function (el) {
    el.addEventListener('click', function () {
      if (reduceMotion) return;
      var img = el.querySelector('img');
      if (!img) return;
      el.classList.remove('aven-bounce');
      void el.offsetWidth;
      el.classList.add('aven-bounce');
    });
  });

  /* —— 信息面板：Genie 神奇效果抽出 / 点击空白收回 —— */
  var infoBtn = document.getElementById('avenDockInfo');
  var panel = document.getElementById('avenInfoPanel');
  if (infoBtn && panel) {
    infoBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (panel.classList.contains('open')) {
        panel.classList.remove('open');
        setTimeout(function () { panel.hidden = true; }, 420);
      } else {
        panel.hidden = false;
        requestAnimationFrame(function () { requestAnimationFrame(function () { panel.classList.add('open'); }); });
      }
    });
    document.addEventListener('click', function (e) {
      if (panel.classList.contains('open') && !panel.contains(e.target)) {
        panel.classList.remove('open');
        setTimeout(function () { panel.hidden = true; }, 420);
      }
    });
  }

  /* —— 音乐：Spotify 官方嵌入，点击播放/再点暂停 —— */
  var musicBtn = document.getElementById('avenDockMusic');
  var miniPlayer = document.getElementById('avenMiniPlayer');
  var spController = null, spPlaying = false;
  window.onSpotifyIframeApiReady = function (IFrameAPI) {
    var mount = document.getElementById('avenSpotifyEmbed');
    if (!mount) return;
    IFrameAPI.createController(mount,
      { uri: 'spotify:track:3gNdY7cdQckKDto9BP2dDW', width: '100%', height: '152' },
      function (controller) {
        spController = controller;
        controller.addListener('playback_update', function (e) {
          spPlaying = !e.data.isPaused;
          if (musicBtn) musicBtn.classList.toggle('playing', spPlaying);
        });
      });
  };
  setTimeout(function () { // API 加载失败兜底：放普通嵌入框，手动点播放
    var mount = document.getElementById('avenSpotifyEmbed');
    if (!spController && mount && !mount.firstChild) {
      mount.innerHTML = '<iframe src="https://open.spotify.com/embed/track/3gNdY7cdQckKDto9BP2dDW" width="100%" height="152" frameborder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy" title="Spotify 播放器"></iframe>';
    }
  }, 9000);
  if (musicBtn && miniPlayer) {
    musicBtn.addEventListener('click', function () {
      if (miniPlayer.hidden) {
        miniPlayer.hidden = false;
        requestAnimationFrame(function () { miniPlayer.classList.add('open'); });
        if (spController) spController.play();
      } else if (spController) {
        if (spPlaying) spController.pause(); else spController.play();
      }
    });
    var miniClose = document.getElementById('avenMiniClose');
    if (miniClose) miniClose.addEventListener('click', function (e) {
      e.stopPropagation();
      if (spController && spPlaying) spController.pause();
      miniPlayer.classList.remove('open');
      setTimeout(function () { miniPlayer.hidden = true; }, 320);
    });
  }

  /* —— 首次提示气泡：延迟弹出，首次交互后消失 —— */
  var hint = document.getElementById('avenDockHint');
  if (hint && !sessionStorage.getItem('dockHintSeen')) {
    var hideHint = function () {
      hint.classList.remove('show');
      try { sessionStorage.setItem('dockHintSeen', '1'); } catch (e) {}
      setTimeout(function () { hint.hidden = true; }, 500);
    };
    setTimeout(function () {
      hint.hidden = false;
      requestAnimationFrame(function () { hint.classList.add('show'); });
    }, 2500);
    document.addEventListener('pointerdown', function (e) {
      if (hint.classList.contains('show') && !hint.contains(e.target)) hideHint();
    }, { passive: true });
    var closeBtn = hint.querySelector('.aven-dock-hint-close');
    if (closeBtn) closeBtn.addEventListener('click', function (e) { e.stopPropagation(); hideHint(); });
    setTimeout(function () { if (hint.classList.contains('show')) hideHint(); }, 18000);
  }
})();
