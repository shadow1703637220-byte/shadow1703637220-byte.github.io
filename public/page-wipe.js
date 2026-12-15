/* ================================================================
   页面转场（2026-12-04 上站；2026-12-15 扩展到所有跳转）：点击任意链接后，
   深墨色面板自左覆盖全视口（中央为站主头像），盖满瞬间执行跳转；目标页
   带转场标记时面板自左向右退出露出新页。移植自 Motion Prompt #1-082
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
   reveal）；其余跳转一律先盖上面板——同源页面用 sessionStorage
   接力，本站的两个域名（个人站 aven / 博客站 notes）用
   .nixinhai.top 范围的短时 Cookie 接力，目标页据此播放退出动画；
   第三方链接也播覆盖动画，但落地页不受我们控制，没有退出动画。
   外链新标签、下载、本页锚点、带 data-no-wipe 的链接不拦截；
   reduced-motion 时整体禁用、直接跳转。本脚本为普通脚本（非模块），
   供全部页面在 <head> 引入，跳转目标页也能在首帧前就位面板。
   ================================================================ */
(function () {
  'use strict';
  var FLAG = 'aven-page-wipe';
  var COOKIE_DOMAIN = '.nixinhai.top';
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
    /* 头像实际在 /uploads/（两站都有），旧写的 /assets/aven-avatar.svg 是 404 */
    img.src = '/uploads/aven-avatar.svg';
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

  /* ---- 跳转标记：同源用 sessionStorage，本站跨子域用 Cookie 接力 ---- */
  function isOwnDomain(hostname) {
    return hostname === 'nixinhai.top' || /\.nixinhai\.top$/.test(hostname);
  }
  function setFlag(url) {
    if (url.origin === location.origin) {
      try { sessionStorage.setItem(FLAG, '1'); } catch (e) {}
    } else if (isOwnDomain(url.hostname) && isOwnDomain(location.hostname)) {
      /* sessionStorage 不跨域名；Cookie 限定本站两个子域，20 秒后自动失效。
         不带 query/hash 改动，所以已预取/预渲染的页面仍能命中缓存。 */
      try {
        document.cookie = FLAG + '=1; path=/; domain=' + COOKIE_DOMAIN +
          '; max-age=20; SameSite=Lax; Secure';
      } catch (e) {}
    }
  }
  function consumeFlag() {
    var found = false;
    try {
      if (sessionStorage.getItem(FLAG) === '1') { sessionStorage.removeItem(FLAG); found = true; }
    } catch (e) {}
    try {
      var parts = document.cookie ? document.cookie.split('; ') : [];
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].split('=')[0] === FLAG) {
          document.cookie = FLAG + '=; path=/; domain=' + COOKIE_DOMAIN +
            '; max-age=0; SameSite=Lax; Secure';
          found = true;
        }
      }
    } catch (e) {}
    return found;
  }

  /* ---- 目标页接力：带标记到达 → 面板先盖满、DOM 就绪后退出 ---- */
  function arriveWithFlag() {
    if (!consumeFlag()) return false;
    if (!reduced.matches) {
      covered = true;
      setX(0, true);
      var kick = function () {
        requestAnimationFrame(function () { requestAnimationFrame(reveal); });
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kick);
      else kick();
    }
    return true;
  }
  /* 页面被浏览器提前渲染时（个人站打开后会预渲染隐私政策页、文章页），本脚本运行早于访客点击，
     跳转标记还没写入；等页面被真正启用的那一刻再读一次，转场退出生效如常。 */
  if (document.prerendering) {
    document.addEventListener('prerenderingchange', function () { arriveWithFlag(); });
  } else {
    arriveWithFlag();
  }

  /* ---- 点击拦截：任意 http(s) 链接、同标签页、非下载、非新窗口都接管 ---- */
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
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return; /* mailto / tel 等不拦 */
    if (url.origin === location.origin) {
      /* 本页锚点与哈希视图（作品详情）归页面自身逻辑，不翻面板 */
      if (url.pathname === location.pathname && url.search === location.search) return;
    }
    event.preventDefault();
    wiping = true;
    cover().then(function () {
      setFlag(url);
      location.href = url.href;
    });
  });

  /* bfcache 返回时面板复位，避免停在盖满状态 */
  addEventListener('pageshow', function (event) {
    if (event.persisted && panel) { covered = false; setX(-101, false); }
  });

  window.AvenPageWipe = { cover: cover, reveal: reveal, isCovered: function () { return covered; } };
})();
