/* ================================================================
   Cookie 横幅（2026-12-03 上站）：首次访问左下角弹卡，饼干图标弹入
   带咬痕、晃两下；选择写入 localStorage（aven-cookie-consent，
   {choice, version, ts}），版本不符或无记录才再弹。页脚「Cookie
   设置」可清除记录并重弹。动画配方逐字移植自 Cookie 横幅真交互版，
   原始来源 Motion Prompt #1-016（MIT © 2026 Hannah，kit ui.js）：
   入场 back.out(1.4) 分段时刻、饼干 wiggle 2 周期、按钮按压
   0.08s 压到 0.92（原版缺失的下压过程按 Demo 补齐版）、退场
   easeInCubic 同步下滑淡出。Demo 的演示重置钮/状态行已去除。
   ================================================================ */
import { site } from './site.config.js';
const CONSENT_KEY = 'aven-cookie-consent';
const CONSENT_VERSION = 1;
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const COOK_back = x => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2);
const easeOutCubic = x => 1 - Math.pow(1 - x, 3);
const easeInCubic = x => x * x * x;
const wiggleAt = wg => 0.3 * Math.sin(wg * Math.PI * 4) * (1 - wg);
function iconTransformAt(t) {
  const b = COOK_back(seg(t, 0.5, 1.1));
  return { rot: -0.6 * (1 - b) + wiggleAt(seg(t, 1.2, 1.8)), sc: 0.4 + 0.6 * b };
}
function entryStateAt(t, dist) {
  return { ty: dist * (1 - COOK_back(seg(t, 0.3, 0.9))), opacity: seg(t, 0.3, 0.6) };
}
function exitStateAt(x, dist) {
  const e = easeInCubic(clamp01(x));
  return { ty: dist * e, opacity: 1 - e };
}
function parseConsent(raw) {
  if (!raw) return null;
  try { const v = JSON.parse(raw); return v && typeof v === 'object' ? v : null; }
  catch (e) { return null; }
}
function isValidConsent(v) {
  return !!v && v.version === CONSENT_VERSION && (v.choice === 'all' || v.choice === 'necessary');
}
function shouldShowBanner(store) {
  return !isValidConsent(parseConsent(store.getItem(CONSENT_KEY)));
}
function writeConsent(store, choice) {
  const v = { choice, version: CONSENT_VERSION, ts: Date.now() };
  store.setItem(CONSENT_KEY, JSON.stringify(v));
  return v;
}

const safeStorage = (() => {
  try {
    const k = '__probe__'; localStorage.setItem(k, '1'); localStorage.removeItem(k);
    return localStorage;
  } catch (e) {
    const mem = {};
    return {
      getItem: k => (k in mem ? mem[k] : null),
      setItem: (k, v) => { mem[k] = String(v); },
      removeItem: k => { delete mem[k]; },
    };
  }
})();

export function initCookieConsent() {
  const slot = document.getElementById('cookieSlot');
  const tpl = document.getElementById('cookieTpl');
  if (!slot || !tpl) return;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function tween(dur, ease, onUpdate, onDone) {
    const t0 = performance.now();
    let raf = 0, dead = false;
    const step = now => {
      if (dead) return;
      const x = clamp01((now - t0) / (dur * 1000));
      onUpdate(ease(x));
      if (x < 1) raf = requestAnimationFrame(step);
      else if (onDone) onDone();
    };
    raf = requestAnimationFrame(step);
    return () => { dead = true; cancelAnimationFrame(raf); };
  }

  function attachPress(btn) {
    btn._scale = 1;
    let cancel = null;
    const runTo = (target, dur) => {
      if (cancel) cancel();
      const from = btn._scale;
      cancel = tween(dur, easeOutCubic, e => {
        btn._scale = from + (target - from) * e;
        btn.style.transform = 'scale(' + btn._scale + ')';
      }, () => { if (target === 1) { btn.style.transform = ''; btn._scale = 1; } });
    };
    btn.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      runTo(0.92, 0.08);
    });
    const release = () => runTo(1, 0.15);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointerleave', release);
    btn.addEventListener('pointercancel', release);
  }

  function showBanner() {
    const old = slot.querySelector('.cookie-card');
    if (old) old.remove();
    const card = tpl.content.firstElementChild.cloneNode(true);
    /* 横幅文案（2026-12-04 数据化）：读 content/site.json 的 cookie* 字段
       （/admin/ 可改），缺失时保留模板里的原文，显示与旧版一致。 */
    if (site.cookieTitle) {
      card.querySelector('.cc-title').textContent = site.cookieTitle;
      const body = card.querySelector('.cc-body');
      const policy = document.createElement('a');
      policy.href = '/privacy.html'; policy.textContent = site.cookiePolicyLabel || '《隐私政策》';
      body.replaceChildren(document.createTextNode(site.cookieBodyStart || ''), policy, document.createTextNode(site.cookieBodyEnd || ''));
      card.querySelector('[data-choice="necessary"]').textContent = site.cookieNecessaryLabel || '仅必要';
      card.querySelector('[data-choice="all"]').textContent = site.cookieAllLabel || '全部同意';
    }
    slot.appendChild(card);
    const icon = card.querySelector('[data-icon]');
    const dist = card.offsetHeight + 50;
    let exiting = false;

    card.querySelectorAll('[data-choice]').forEach(btn => {
      attachPress(btn);
      btn.addEventListener('click', () => {
        if (exiting) return;
        exiting = true;
        writeConsent(safeStorage, btn.getAttribute('data-choice'));
        card.querySelectorAll('button').forEach(b => { b.disabled = true; });
        if (REDUCED) {
          tween(0.3, easeOutCubic, e => { card.style.opacity = String(1 - e); },
            () => { card.remove(); });
          return;
        }
        tween(0.4, x => x, x => {
          const s = exitStateAt(x, dist);
          card.style.transform = 'translateY(' + s.ty + 'px)';
          card.style.opacity = String(s.opacity);
        }, () => { card.remove(); });
      });
    });

    if (REDUCED) {
      card.style.transform = '';
      tween(0.35, easeOutCubic, e => { card.style.opacity = String(e); },
        () => { card.style.opacity = ''; });
      return;
    }
    const t0 = performance.now();
    const loop = now => {
      if (!card.isConnected) return;
      const t = (now - t0) / 1000;
      const es = entryStateAt(t, dist);
      card.style.transform = 'translateY(' + es.ty + 'px)';
      card.style.opacity = String(es.opacity);
      const it = iconTransformAt(t);
      icon.style.transform = 'rotate(' + it.rot + 'rad) scale(' + it.sc + ')';
      if (t < 1.85) requestAnimationFrame(loop);
      else { card.style.transform = ''; card.style.opacity = ''; icon.style.transform = ''; }
    };
    requestAnimationFrame(loop);
  }

  /* 页脚「Cookie 设置」：清除记录并立即重弹（本页内完成，不跳转） */
  document.querySelectorAll('[data-cookie-settings]').forEach(el => {
    el.addEventListener('click', e => {
      e.preventDefault();
      safeStorage.removeItem(CONSENT_KEY);
      showBanner();
    });
  });

  if (shouldShowBanner(safeStorage)) showBanner();
}
