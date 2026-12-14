/* ================================================================
   分享卡信息同步（2026-12-14）。各页 <head> 里的 og:* / canonical 是
   静态兜底，供不执行脚本的抓取器读取；页面拿到后台数据后调用
   window.AvenSeo.set(...)，把标题、简介、封面图、规范地址按后台当前
   值覆写一遍，供会执行脚本的抓取器与浏览器内分享工具读取。
   - title / description 不传时沿用当时的 document.title 与
     meta description（与页面可见内容保持一致，不另存一份文案）
   - image / url 一律转成绝对地址（分享卡只认绝对地址）
   - 封面图尺寸在图片加载完成后写入；加载失败则保留静态值
   普通脚本（非模块），与 page-wipe.js 一样在 <head> 引入，不参与打包。
   ================================================================ */
(function () {
  'use strict';
  function absolute(value) {
    try { return new URL(value, location.href).href; } catch (e) { return null; }
  }
  function put(selector, value) {
    if (value == null) return;
    var node = document.querySelector(selector);
    if (node) node.setAttribute('content', String(value));
  }
  function set(props) {
    props = props || {};
    var meta = document.querySelector('meta[name="description"]');
    put('meta[property="og:title"]', props.title != null ? props.title : document.title);
    put('meta[property="og:description"]', props.description != null ? props.description : meta && meta.content);
    put('meta[property="og:type"]', props.type);
    put('meta[property="og:site_name"]', props.siteName);
    if (props.image) {
      var image = absolute(props.image);
      put('meta[property="og:image"]', image);
      if (image) {
        var current = document.querySelector('meta[property="og:image"]');
        var pic = new Image();
        pic.onload = function () {
          /* 异步加载期间封面又换了：过期结果丢弃 */
          if (!current || current.getAttribute('content') !== image) return;
          put('meta[property="og:image:width"]', pic.naturalWidth);
          put('meta[property="og:image:height"]', pic.naturalHeight);
        };
        pic.src = image;
      }
    }
    if (props.url) {
      var url = absolute(props.url);
      if (url) {
        /* 文章页的静态头部没有规范地址（每篇各不相同），首次同步时补建 */
        var ogUrl = document.querySelector('meta[property="og:url"]');
        if (!ogUrl) { ogUrl = document.createElement('meta'); ogUrl.setAttribute('property', 'og:url'); document.head.appendChild(ogUrl); }
        ogUrl.setAttribute('content', url);
        var canonical = document.querySelector('link[rel="canonical"]');
        if (!canonical) { canonical = document.createElement('link'); canonical.setAttribute('rel', 'canonical'); document.head.appendChild(canonical); }
        canonical.setAttribute('href', url);
      }
    }
  }
  window.AvenSeo = { set: set };
})();
