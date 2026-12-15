// ================================================================
// 合成界面音效（2026-12-07 重写）：WebAudio 全合成、零音频文件。
// 语义分工——hover=tick（极轻）、click=release、返回=droplet、
// 开关=toggle、按下=press（极轻触感）；站点各组件另有专属音色
// （纸/木/快门/终端/拨弦等），触发覆盖与旧版逐项对齐、只增不减。
// 声音常开：第 11 轮已删除开关按钮，本模块不提供任何界面开关，
// 仅保留内部 setSoundEnabled() 供调试，不接界面。
// 全局捕获监听：作用于链接/按钮/选择/开关/角色按钮等可交互元素；
// 悬停 150ms 全局节流且同一元素重复进入不重发；拖拽超过 6px 视
// 为拖拽不发 click 声；键盘触发的 click（detail=0）不发声；元素
// 可用 data-ui-sound="<音色名>" 指定 click 音、="none" 禁声。
// ================================================================
import './sound.css';

const AC = window.AudioContext || window.webkitAudioContext;
let ctx = null, master = null, noiseBuf = null, sandGain = null;
let enabled = true;
let booted = false;
let rev = 0;
const live = new Set();
const lastAt = new Map();

export function setSoundEnabled(value) { enabled = !!value; if (!enabled) hush(); }

function openAudio() {
  if (!AC || !enabled || document.hidden) return;
  try {
    if (!ctx) {
      try { ctx = new AC({ latencyHint: 'interactive' }); }
      catch (error) { ctx = new AC(); } /* 老内核不支持 options 时退回无参构造 */
      master = ctx.createGain(); master.gain.value = .4;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 14;
      comp.ratio.value = 6; comp.attack.value = .003; comp.release.value = .16;
      master.connect(comp).connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  } catch { /* 音频不可用时静默，绝不打断页面 */ }
}

function hush() {
  rev++;
  live.forEach(src => { try { src.stop(); } catch { /* 已结束 */ } });
  if (sandGain && ctx) sandGain.gain.setTargetAtTime(.0001, ctx.currentTime, .05);
}

/* ---- 声部：k='t' 正弦/三角/方波音高层，k='n' 滤波噪声层 ----
   f 起始频率，f2 滑音终点，d 时长，g 峰值，at 延迟，q 滤波 Q，
   lp=true 时噪声走低通（默认带通），a 包络爬升时间。 */
function layer(spec, when, pan, tuning, vol) {
  const start = when + (spec.at || 0);
  const dur = spec.d;
  const out = ctx.createGain();
  out.gain.setValueAtTime(.0001, start);
  out.gain.exponentialRampToValueAtTime(Math.max(.0002, spec.g * vol), start + (spec.a || .002));
  out.gain.exponentialRampToValueAtTime(.0001, start + dur);
  let head;
  if (spec.k === 'n') {
    head = ctx.createBufferSource(); head.buffer = noiseBuf; head.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = spec.lp ? 'lowpass' : 'bandpass';
    filter.Q.value = spec.q ?? 1.2;
    filter.frequency.setValueAtTime(spec.f * tuning, start);
    if (spec.f2) filter.frequency.exponentialRampToValueAtTime(spec.f2 * tuning, start + dur);
    head.connect(filter).connect(out);
  } else {
    head = ctx.createOscillator(); head.type = spec.type || 'sine';
    head.frequency.setValueAtTime(spec.f * tuning, start);
    if (spec.f2) head.frequency.exponentialRampToValueAtTime(spec.f2 * tuning, start + dur);
    head.connect(out);
  }
  if (ctx.createStereoPanner) {
    const panner = ctx.createStereoPanner(); panner.pan.value = pan;
    out.connect(panner).connect(master);
  } else out.connect(master);
  live.add(head);
  head.onended = () => { live.delete(head); try { out.disconnect(); } catch { /* 已断开 */ } };
  if (spec.k === 'n') head.start(start, Math.random() * .4); else head.start(start);
  head.stop(start + dur + .02);
}

const pluck = (f, g = .08, at = 0) => [
  { k: 't', type: 'triangle', f, d: .2, g, at },
  { k: 't', f: f * 2, d: .075, g: g * .2, at },
];
const glass = (f, g = .07) => [
  { k: 't', f, d: .36, g },
  { k: 't', f: f * 2.76, d: .15, g: g * .22 },
  { k: 't', f: f * 4.07, d: .07, g: g * .1 },
];

/* 音色表：语义核心（tick/press/release/droplet/toggle/page/
   success/error）＋站点专属音色（与旧版触发覆盖逐项对齐）。 */
const PALETTE = {
  tick: [{ k: 'n', f: 5400, q: 1.8, d: .018, g: .05 }],
  press: [{ k: 'n', f: 1700, q: 1.4, d: .02, g: .055 }],
  release: [{ k: 'n', f: 4600, q: 1.8, d: .016, g: .06 }, { k: 't', f: 3200, d: .05, g: .012, at: .006 }],
  droplet: [{ k: 't', f: 1150, f2: 540, d: .16, g: .07 }],
  toggle: [{ k: 'n', f: 2300, q: 1.6, d: .016, g: .055 }, { k: 'n', f: 3900, q: 1.6, d: .02, g: .045, at: .024 }],
  page: [{ k: 'n', lp: true, f: 1800, d: .08, g: .09 }, { k: 't', f: 2350, d: .045, g: .015, at: .07 }],
  success: [{ k: 't', f: 880, d: .09, g: .05 }, { k: 't', f: 1108.73, d: .1, g: .05, at: .06 }, { k: 't', f: 1318.51, d: .18, g: .06, at: .12 }],
  error: [{ k: 't', type: 'triangle', f: 330, d: .09, g: .05 }, { k: 't', type: 'triangle', f: 261.63, d: .14, g: .045, at: .085 }],
  hover: [{ k: 'n', f: 5600, d: .012, g: .04 }],
  tap: [{ k: 't', f: 700, f2: 460, d: .06, g: .1 }, { k: 'n', f: 1800, d: .014, g: .04 }],
  open: [{ k: 't', f: 520, f2: 880, d: .11, g: .11 }, { k: 'n', f: 3000, f2: 6200, d: .085, g: .03 }],
  close: [{ k: 't', f: 780, f2: 430, d: .11, g: .1 }],
  flip: [{ k: 'n', f: 2600, f2: 5400, d: .065, g: .1 }, { k: 'n', f: 4200, f2: 2400, d: .045, g: .055, at: .035 }],
  key: [{ k: 'n', f: 3200, d: .012, g: .07 }, { k: 't', f: 1650, d: .01, g: .015 }],
  erase: [{ k: 'n', f: 1800, f2: 850, d: .04, g: .08 }],
  drop: [{ k: 't', f: 460, f2: 340, d: .065, g: .11 }, { k: 'n', f: 1400, d: .035, g: .08 }],
  reset: [{ k: 't', type: 'triangle', f: 440, f2: 880, d: .13, g: .06 }, { k: 't', f: 1318.51, d: .22, g: .05, at: .12 }],
  'nav-hover': pluck(392, .06),
  navigate: [...pluck(392), ...pluck(587.33, .06, .065)],
  'project-hover': glass(659.25, .05),
  project: [...glass(659.25), ...pluck(987.77, .065, .085)],
  'paper-hover': [{ k: 'n', f: 1700, f2: 3300, d: .08, g: .06, q: .6, a: .015 }],
  paper: [{ k: 'n', f: 900, f2: 3400, d: .16, g: .12, q: .5, a: .025 }, { k: 'n', f: 2800, f2: 1200, d: .1, g: .07, q: .7, at: .065 }],
  'wood-hover': [{ k: 't', f: 370, f2: 290, d: .045, g: .09 }, { k: 'n', f: 1100, d: .025, g: .06, q: 4 }],
  wood: [{ k: 't', f: 310, f2: 170, d: .09, g: .14 }, { k: 'n', f: 880, d: .045, g: .1, q: 3 }],
  'camera-hover': [{ k: 'n', f: 2400, d: .018, g: .085 }, { k: 'n', f: 1600, d: .025, g: .05, at: .04 }],
  shutter: [{ k: 'n', f: 3200, d: .025, g: .15, q: 2 }, { k: 'n', f: 1400, d: .045, g: .12, at: .065 }, { k: 't', f: 180, d: .03, g: .06, at: .065 }],

  boot: [{ k: 't', type: 'square', f: 440, d: .055, g: .027 }, { k: 't', type: 'square', f: 880, d: .07, g: .022, at: .075 }],
  enter: [{ k: 'n', f: 1500, d: .025, g: .1 }, { k: 't', type: 'square', f: 523.25, d: .045, g: .022, at: .04 }],
  'menu-open': [{ k: 'n', f: 450, f2: 2400, d: .23, g: .1, q: .6, a: .055 }, { k: 't', f: 196, f2: 293.66, d: .15, g: .08 }],
  'menu-close': [{ k: 'n', f: 2400, f2: 450, d: .18, g: .095, q: .6, a: .025 }],
  'switch-hover': [{ k: 'n', f: 4200, d: .008, g: .075, q: 3 }],
  'switch-grid': [{ k: 'n', f: 3300, d: .015, g: .12, q: 3 }, { k: 'n', f: 4800, d: .012, g: .085, q: 3, at: .045 }],
  'switch-list': [{ k: 'n', f: 2200, d: .018, g: .11, q: 3 }, { k: 't', f: 260, d: .025, g: .075 }],
  'contact-hover': [{ k: 't', f: 740, f2: 1110, d: .065, g: .055 }],
  contact: [...pluck(523.25), ...pluck(659.25, .07, .075), ...pluck(783.99, .06, .15)],
  send: [{ k: 'n', f: 900, f2: 4800, d: .16, g: .075, a: .025 }, { k: 't', f: 600, f2: 1200, d: .13, g: .06 }],
  locate: [{ k: 't', f: 880, d: .2, g: .085, a: .008 }, { k: 't', f: 1760, d: .26, g: .03, at: .07 }],
  'soft-close': [{ k: 'n', lp: true, f: 650, f2: 300, d: .13, g: .13, a: .012 }],
};

export async function playSound(name, x, { pitch = 1, volume = 1, hover = false, variation = false } = {}) {
  if (!enabled || !ctx || document.hidden || !PALETTE[name]) return;
  const now = performance.now();
  const channel = hover ? 'hover' : name;
  /* 悬停全局 150ms 节流；其余同名音 45ms 防连发 */
  if (now - (lastAt.get(channel) ?? -Infinity) < (hover ? 150 : 45)) return;
  lastAt.set(channel, now);
  const token = rev;
  try {
    if (ctx.state !== 'running') await ctx.resume();
    if (!enabled || document.hidden || token !== rev || ctx.state !== 'running') return;
    const pan = Number.isFinite(x) ? Math.max(-.55, Math.min(.55, (x / innerWidth * 2 - 1) * .55)) : 0;
    const tuning = pitch * (variation ? .96 + Math.random() * .08 : 1);
    const when = ctx.currentTime + .004;
    PALETTE[name].forEach(spec => layer(spec, when, pan, tuning, volume));
  } catch { /* 音频异常保持静默 */ }
}

/* ---- 触发路由：与旧版 interactionSound 逐项对齐，通用兜底换成
   新语义（hover=tick / click=release），新增返回 droplet 与开关
   toggle 两条分流。 ---- */
function profileFor(target) {
  const profile = (hover, click, pitch = 1) => ({ hover, click, pitch });
  if (target.closest('[data-sound="back"]') || target.matches('.back-link')) return profile('tick', 'droplet');
  if (target.matches('input[type="checkbox"], input[type="radio"], [role="switch"]')) return profile('tick', 'toggle');
  if (target.matches('.project-folder, .case-next')) {
    const cards = [...document.querySelectorAll('.project-folder')];
    const index = target.matches('.case-next') ? cards.findIndex(card => card.hash === target.hash) : cards.indexOf(target);
    return profile('project-hover', 'project', [1, 1.1892, 1.4983, 1.7818][Math.max(0, index)] ?? 1);
  }
  if (target.matches('.menu-toggle')) return profile('wood-hover', target.getAttribute('aria-expanded') === 'true' ? 'menu-close' : 'menu-open');
  if (target.matches('[data-view]')) return profile('switch-hover', target.dataset.view === 'grid' ? 'switch-grid' : 'switch-list');
  if (target.matches('.book-item')) return profile('paper-hover', 'paper');
  if (target.matches('[data-window="desk-note"]') || target.closest('.journal')) return profile('paper-hover', 'paper');
  if (target.matches('.desk-close')) return profile('paper-hover', 'paper');
  if (target.matches('.desk-reset')) return profile('wood-hover', 'reset');
  if (target.matches('#about-button')) return profile('wood-hover', target.getAttribute('aria-expanded') === 'true' ? 'soft-close' : 'wood');
  if (target.matches('#contact-button')) return profile('contact-hover', 'contact');
  if (target.matches('#copy-email, #copy-wechat')) return profile('contact-hover', null);
  if (target.closest('.social-links, .direct-contact') || target.matches('#case-link, #contact-form button[type="submit"]')) return profile('contact-hover', 'send');
  if (target.matches('.dialog-close')) return profile('wood-hover', null);
  if (target.matches('.footprints-close')) return profile('switch-hover', 'soft-close');
  if (target.matches('a[href^="#"]')) {
    const section = ['#home', '#about', '#desk', '#work', '#footprints', '#blog', '#contact'].indexOf(target.hash);
    return profile('nav-hover', 'navigate', [1, 1.1225, 1.2599, 1.4983, 1.6818, 2, 2.245][Math.max(0, section)]);
  }
  return profile('tick', 'release');
}

const UI_SEL = 'a[href], button, select, input[type="checkbox"], input[type="radio"], [role="button"], [role="menuitem"], [role="switch"], [role="tab"], [data-ui-sound], .bfan-card';

function resolveTarget(event) {
  const el = event.target && event.target.closest ? event.target.closest(UI_SEL) : null;
  if (!el || el.disabled || el.matches('.desk-handle') || el.closest('[inert]')) return null;
  return el;
}
function soundDirective(el) {
  const holder = el.closest('[data-ui-sound]');
  return holder ? holder.getAttribute('data-ui-sound') : null;
}

/* ---- 首屏沙沙声（2026-12-16 用户要求）----------------------------
   鼠标在首页首屏滑动时，用一段常驻白噪声 + 带通滤波合成「沙子摩擦」：
   音量与中心频率随指针速度升高，停下或滑出首屏立刻衰减；不做界面开关，
   沿用全局 enabled / openAudio 的手势解锁（浏览器要求先有一次点击）。 */
export function initSandSound(host, hitTest) {
  if (!AC || !host) return;
  let source = null, band = null, lfo = null, lfoGain = null;
  let last = null, idleTimer = 0;
  function ensure() {
    openAudio();
    if (!ctx || !noiseBuf || source) return;
    source = ctx.createBufferSource(); source.buffer = noiseBuf; source.loop = true;
    band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.Q.value = .8; band.frequency.value = 1200;
    sandGain = ctx.createGain(); sandGain.gain.value = .0001;
    lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 7;
    lfoGain = ctx.createGain(); lfoGain.gain.value = 140;
    lfo.connect(lfoGain).connect(band.frequency);
    source.connect(band).connect(sandGain).connect(master);
    source.start(); lfo.start();
  }
  function hushSand() {
    last = null;
    if (sandGain && ctx && ctx.state === 'running') sandGain.gain.setTargetAtTime(.0001, ctx.currentTime, .12);
  }
  const moveEvent = window.PointerEvent ? 'pointermove' : 'mousemove';
  host.addEventListener(moveEvent, event => {
    if (!enabled || (event.pointerType && event.pointerType !== 'mouse') || window.scrollY > 4) return;
    if (hitTest && !hitTest(event.clientX, event.clientY)) { hushSand(); return; }
    ensure();
    if (!sandGain || !ctx || ctx.state !== 'running') return;
    const t = performance.now();
    if (!last) { last = { x: event.clientX, y: event.clientY, t }; return; }
    const dt = Math.max(16, t - last.t);
    const speed = Math.hypot(event.clientX - last.x, event.clientY - last.y) / (dt / 1000);
    last = { x: event.clientX, y: event.clientY, t };
    const k = Math.min(1, speed / 1500);
    sandGain.gain.setTargetAtTime(.0001 + k * .085, ctx.currentTime, .045);
    band.frequency.setTargetAtTime(900 + k * 2800, ctx.currentTime, .08);
    lfoGain.gain.setTargetAtTime(120 + k * 320, ctx.currentTime, .08);
    /* 停了 150ms 没动就收声，避免指针停在首屏上一直沙沙响 */
    clearTimeout(idleTimer);
    idleTimer = setTimeout(hushSand, 150);
  }, { passive: true });
  host.addEventListener(window.PointerEvent ? 'pointerleave' : 'mouseleave', hushSand, { passive: true });
  addEventListener('blur', hushSand);
  addEventListener('scroll', () => { if (window.scrollY > 4) hushSand(); }, { passive: true });
}

export function initSound() {
  if (booted || !AC) return;
  booted = true;
  /* 尽早、尽可能多种真实手势都尝试解锁音频：老内核浏览器（如 Camino）可能
     不发 PointerEvent，只发 mouse / touch，这里全部覆盖。注意：脚本模拟的
     click（isTrusted=false）不算用户手势，浏览器不允许借此启动声音。 */
  window.__avenUnlockAudio = openAudio;
  ['pointerdown', 'mousedown', 'touchstart', 'touchend', 'keydown', 'keyup', 'click'].forEach(type => document.addEventListener(type, event => {
    if (event.isTrusted) openAudio();
  }, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hush(); ctx?.suspend().catch(() => {}); }
  });
  addEventListener('pagehide', hush);

  document.addEventListener(window.PointerEvent ? 'pointerover' : 'mouseover', event => {
    if ((event.pointerType && event.pointerType !== 'mouse') || !event.isTrusted) return;
    const target = resolveTarget(event);
    if (!target || target.contains(event.relatedTarget)) return;
    if (soundDirective(target) === 'none') return;
    /* 仅在已有手势解锁音频后才发悬停声，从不排队补发 */
    if (ctx?.state === 'running') {
      const profile = profileFor(target);
      if (profile.hover) playSound(profile.hover, event.clientX, { pitch: profile.pitch, hover: true });
    }
  }, { passive: true });

  let downAt = null;
  document.addEventListener(window.PointerEvent ? 'pointerdown' : 'mousedown', event => {
    if (!event.isTrusted || (event.pointerType && event.pointerType !== 'mouse')) return;
    downAt = { x: event.clientX, y: event.clientY };
    const target = resolveTarget(event);
    if (target && soundDirective(target) !== 'none' && ctx?.state === 'running') {
      playSound('press', event.clientX, { volume: .7 });
    }
  }, { capture: true, passive: true });

  document.addEventListener('click', event => {
    if (!event.isTrusted || event.button !== 0) return;
    if (event.detail === 0) return; /* 键盘触发的 click 不发声 */
    if (downAt && Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > 6) { downAt = null; return; }
    downAt = null;
    const target = resolveTarget(event);
    if (!target) return;
    const directive = soundDirective(target);
    if (directive === 'none') return;
    if (directive && PALETTE[directive]) { playSound(directive, event.clientX); return; }
    const profile = profileFor(target);
    if (profile.click) playSound(profile.click, event.clientX, { pitch: profile.pitch });
  }, { capture: true });

  document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('close', () => playSound('soft-close')));
  const deskCommand = document.querySelector('#desk-command');
  if (deskCommand) deskCommand.addEventListener('keydown', event => {
    if (!event.isTrusted || event.repeat || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key.length === 1) playSound('key', undefined, { variation: true });
    else if (event.key === 'Backspace') playSound('erase', undefined, { variation: true });
  });
}
