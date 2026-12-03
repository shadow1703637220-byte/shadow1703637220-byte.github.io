/* ================================================================
   页面转场（2026-12-04 上站）：点击站内链接后，深墨色面板自左覆盖
   全视口（中央为站主头像），盖满瞬间执行跳转；目标页带转场标记
   时面板自左向右退出露出新页。移植自 Motion Prompt #1-082
   「页面转场」（MIT License (c) 2026 Shohei Ohtaki；kit lp.js）：
   - 进入 0.4s、退出 0.45s，均为三次缓入缓出（真代码 eIO 多项式，
     CSS 等价 cubic-bezier(.645,.045,.355,1)）；面板为整幅矩形，
     左缘自 −VW 进到 0、再出到 +VW（真代码 xs 公式逐项对应）
   - 标志在面板坐标系中央、随面板一起平移（真代码 logo 画在
     xs + VW/2 处）；素材按站内替换：面板橙 #FF5A2C → 站内深墨
     --ink #1C1D20，方块＋SAMPLE 字样 → 头像 aven-avatar
   与真代码/摘要的出入（以真代码与真站结构为准）：真代码是单画布
   演示——点击在 0.8s、面板 0.9s 才起动、盖满与换页同在 1.3s、
   退出自 1.4s 起，含 0.1s 编排停顿；真站点击即起动、盖满即跳转，
   停顿不移植。真站的「页面」分两类：作品详情是首页内哈希视图
   （由 transitions.js 在盖满瞬间换视图，共用本文件的 cover/
   reveal）；博客/隐私/文章是真实文档跳转，用 sessionStorage
   标记接力（目标页无标记则不播任何动画，直达/刷新/外链返回
   不受影响）。外链与新标签页链接不拦截；reduced-motion 时
   整体禁用、直接跳转。本脚本为普通脚本（非模块），供全部
   页面在 <head> 引入，跳转目标页也能在首帧前就位面板。
   ================================================================ */
(function () {
  'use strict';
  var FLAG = 'aven-page-wipe';
  var COVER_MS = 400, REVEAL_MS = 450;
  var EASE = 'cubic-bezier(.645,.045,.355,1)';
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  var style = document.createElement('style');
  style.textContent =
    '.page-wipe{position:fixed;inset:0;z-index:400;background:#1c1d20;' +
    'display:grid;place-items:center;visibility:hidden;' +
    'transform:translateX(-101%);will-change:transform;touch-action:none}' +
    '.page-wipe-logo{width:96px;height:96px;border-radius:50%;' +
    'object-fit:cover;background:#fff;pointer-events:none}';
  document.documentElement.appendChild(style);

  var panel = null;
  function ensurePanel() {
    if (panel) return panel;
    panel = document.createElement('div');
    panel.className = 'page-wipe';
    panel.setAttribute('aria-hidden', 'true');
    var img = document.createElement('img');
    img.className = 'page-wipe-logo';
    img.src = '/assets/aven-avatar.svg';
    img.alt = '';
    panel.appendChild(img);
    document.documentElement.appendChild(panel);
    return panel;
  }
  function setX(x, visible) {
    var p = ensurePanel();
    p.getAnimations().forEach(function (a) { a.cancel(); });
    p.style.transform = 'translateX(' + x + '%)';
    p.style.visibility = visible ? 'visible' : 'hidden';
  }
  function animateX(toX, ms) {
    var p = ensurePanel();
    var from = getComputedStyle(p).transform;
    p.style.visibility = 'visible';
    var anim = p.animate(
      [{ transform: from === 'none' ? 'translateX(-101%)' : from },
       { transform: 'translateX(' + toX + '%)' }],
      { duration: ms, easing: EASE, fill: 'forwards' });
    return anim.finished.catch(function () {}).then(function () {
      p.style.transform = 'translateX(' + toX + '%)';
      anim.cancel();
    });
  }
  var covered = false;
  function cover() {
    if (reduced.matches) return Promise.resolve();
    covered = true;
    return animateX(0, COVER_MS);
  }
  function reveal() {
    if (reduced.matches || !panel) return Promise.resolve();
    covered = false;
    return animateX(101, REVEAL_MS).then(function () { setX(-101, false); });
  }

  /* ---- 目标页接力：带标记到达 → 面板先盖满、DOM 就绪后退出 ---- */
  var hasFlag = false;
  try { hasFlag = sessionStorage.getItem(FLAG) === '1'; } catch (e) {}
  if (hasFlag) {
    try { sessionStorage.removeItem(FLAG); } catch (e) {}
    if (!reduced.matches) {
      covered = true;
      setX(0, true);
      var kick = function () {
        requestAnimationFrame(function () { requestAnimationFrame(reveal); });
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kick);
      else kick();
    }
  }

  /* ---- 跨文档点击拦截：同源、异路径、同标签页才接管 ---- */
  var wiping = false;
  document.addEventListener('click', function (event) {
    if (wiping || covered || reduced.matches) return;
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
    if (link.hasAttribute('data-no-wipe')) return;
    var url;
    try { url = new URL(link.href); } catch (e) { return; }
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname) return; /* 同页锚点/哈希视图归页面自身逻辑 */
    event.preventDefault();
    wiping = true;
    cover().then(function () {
      try { sessionStorage.setItem(FLAG, '1'); } catch (e) {}
      location.href = url.href;
    });
  });

  /* bfcache 返回时面板复位，避免停在盖满状态 */
  addEventListener('pageshow', function (event) {
    if (event.persisted && panel) { covered = false; setX(-101, false); }
  });

  window.AvenPageWipe = { cover: cover, reveal: reveal, isCovered: function () { return covered; } };
})();
