import { geoCentroid, geoContains, geoDistance, geoGraticule10, geoOrthographic, geoPath } from 'd3-geo';
import countries from './assets/world-countries.json';
import { playSound } from './sound.js';
import { site } from './site.config.js';

/* 面板占位文案（2026-12-04 数据化）：没有记录的地区显示的照片卡/留言卡
   文案与未选地区提示，统一读 content/site.json 的 footprintsUi，可在
   /admin/ 修改；字段缺失时回退到此处原文，显示与旧版一致。 */
const FP_UI = {
  emptyText: '选一处，看看这里会留下什么。',
  photoTitle: '影像待记录',
  photoMessage: '以后在这里放一张照片。',
  photoEmpty: '照片待添加',
  messageTitle: '留言待写',
  messageText: '这里会写下我在此刻想说的话。',
  ...(site.footprintsUi || {}),
};

const ease = t => 1 - (1 - t) ** 3;
const wrap = angle => ((angle + 180) % 360 + 360) % 360 - 180;

export function initFootprints(locations = []) {
  const canvas = document.querySelector('#footprint-globe');
  const stage = canvas.parentElement;
  const ctx = canvas.getContext('2d');
  const picker = document.querySelector('#footprint-region');
  const trigger = picker.querySelector('.region-trigger');
  const valueEl = picker.querySelector('.region-value');
  const panel = picker.querySelector('.region-panel');
  const search = picker.querySelector('.region-search');
  const list = picker.querySelector('.region-list');
  const empty = picker.querySelector('.region-empty');
  const detail = document.querySelector('#footprint-detail');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const projection = geoOrthographic().clipAngle(90).precision(.7);
  const path = geoPath(projection, ctx);
  const sphere = { type: 'Sphere' };
  const graticule = geoGraticule10();
  const features = countries.features.filter(feature => feature.properties.code !== 'ATA');
  features.sort((a, b) => a.properties.name.localeCompare(b.properties.name, 'zh'));
  const byCode = new Map(features.map(feature => [feature.properties.code, feature]));
  const byLocation = new Map(locations.map(location => [location.country, location]));
  /* 可搜索的「选择地区」（2026-12-15 用户要求）：原生 select 换成
     触发按钮＋搜索框＋列表；搜索同时匹配中文名、英文名与三字代码。 */
  const placeholderOption = site.footprintsPlaceholderOption || '在地球上选一处';
  const searchPlaceholder = site.footprintSearchPlaceholder || '搜索国家或地区';
  valueEl.textContent = placeholderOption;
  search.placeholder = searchPlaceholder;
  search.setAttribute('aria-label', searchPlaceholder);
  empty.textContent = site.footprintNoMatch || '没有找到匹配的地区';
  const options = features.map((feature, index) => {
    const item = document.createElement('li');
    item.id = `region-option-${index}`;
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', 'false');
    item.dataset.code = feature.properties.code;
    item.textContent = feature.properties.name;
    return item;
  });
  list.append(...options);
  let active = -1;
  const shownOptions = () => options.filter(item => !item.hidden);
  function setActive(index) {
    const shown = shownOptions();
    options.forEach(item => item.classList.remove('active'));
    if (!shown.length) { active = -1; search.removeAttribute('aria-activedescendant'); return; }
    active = Math.max(0, Math.min(index, shown.length - 1));
    shown[active].classList.add('active');
    search.setAttribute('aria-activedescendant', shown[active].id);
    shown[active].scrollIntoView({ block: 'nearest' });
  }
  function filter() {
    const query = search.value.trim().toLowerCase();
    let count = 0;
    for (const item of options) {
      const feature = byCode.get(item.dataset.code);
      const hit = !query || feature.properties.name.includes(query) ||
        (feature.properties.english || '').toLowerCase().includes(query) ||
        (feature.properties.code || '').toLowerCase().startsWith(query);
      item.hidden = !hit;
      if (hit) count++;
    }
    empty.hidden = count > 0;
    setActive(-1);
  }
  function openPicker() {
    picker.classList.add('open');
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    search.value = '';
    filter();
    const current = picker.dataset.code;
    if (current) {
      const index = shownOptions().findIndex(item => item.dataset.code === current);
      if (index >= 0) setActive(index);
    }
    search.focus();
  }
  function closePicker(focusTrigger) {
    picker.classList.remove('open');
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (focusTrigger) trigger.focus({ preventScroll: true });
  }
  function setRegionLabel(feature) {
    valueEl.textContent = feature ? feature.properties.name : placeholderOption;
    if (feature) picker.dataset.code = feature.properties.code;
    else delete picker.dataset.code;
    options.forEach(item => item.setAttribute('aria-selected', feature && item.dataset.code === feature.properties.code ? 'true' : 'false'));
  }

  let rotation = [-105, -25, 0];
  let selected = null;
  let turn = null;
  let pointer = null;
  let dragging = false;
  let visible = false;
  let pendingFrame = 0;
  let cardVersion = 0;
  const emptyMarkup = `<div class="footprints-empty"><p>${FP_UI.emptyText}</p></div>`;

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const pixelRatio = Math.min((devicePixelRatio || 1) * 1.25, 2.5);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    projection.translate([width / 2, height / 2]).scale(Math.min(width, height) * .465);
    draw();
  }
  function draw() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);
    projection.rotate(rotation);
    ctx.beginPath(); path(sphere);
    ctx.fillStyle = '#fcfcfc'; ctx.fill();
    ctx.strokeStyle = '#a4a6a8'; ctx.lineWidth = 1.25; ctx.stroke();

    ctx.beginPath(); path(graticule);
    ctx.strokeStyle = '#d4d6d7'; ctx.lineWidth = .65; ctx.stroke();
    ctx.beginPath(); path({ type: 'FeatureCollection', features });
    ctx.fillStyle = '#e0e2e2'; ctx.fill();
    ctx.strokeStyle = '#babdbf'; ctx.lineWidth = .65; ctx.stroke();

    if (selected) {
      ctx.beginPath(); path(selected);
      ctx.fillStyle = '#cdd4dc'; ctx.fill();
      ctx.strokeStyle = '#4553ff'; ctx.lineWidth = 1.25; ctx.stroke();
      const location = byLocation.get(selected.properties.code);
      const coords = location?.coordinates || geoCentroid(selected);
      if (geoDistance(coords, [-rotation[0], -rotation[1]]) < Math.PI / 2) {
        const point = projection(coords);
        if (point) {
          ctx.beginPath(); ctx.arc(point[0], point[1], 11, 0, Math.PI * 2);
          ctx.strokeStyle = '#4553ff'; ctx.lineWidth = 1; ctx.stroke();
          ctx.beginPath(); ctx.arc(point[0], point[1], 3.5, 0, Math.PI * 2);
          ctx.fillStyle = '#4553ff'; ctx.fill();
        }
      }
    }
  }

  function showCards(feature) {
    const version = ++cardVersion;
    detail.replaceChildren();
    const location = byLocation.get(feature.properties.code);
    const entries = location?.entries?.length ? location.entries : [{ placeholder: 'photo' }, { placeholder: 'message' }];
    const heading = document.createElement('div');
    heading.className = 'footprints-detail-heading';
    const title = document.createElement('h3'); title.textContent = feature.properties.name;
    const close = document.createElement('button'); close.type = 'button'; close.className = 'footprints-close'; close.title = '关闭地区卡片'; close.setAttribute('aria-label', '关闭地区卡片'); close.textContent = '×';
    close.addEventListener('click', () => { clearSelection(); trigger.focus({ preventScroll: true }); });
    heading.append(title, close);
    detail.append(heading);
    entries.forEach((entry, index) => {
      const card = document.createElement('article'); card.className = 'footprint-card';
      const image = document.createElement('div'); image.className = 'footprint-photo';
      if (entry?.photo) {
        const photo = document.createElement('img'); photo.src = entry.photo; photo.alt = entry.title || `${feature.properties.name}的照片`; photo.loading = 'lazy'; image.append(photo);
      } else if (entry?.placeholder === 'message') {
        image.classList.add('footprint-message-mark'); image.textContent = '“';
      } else {
        image.classList.add('footprint-photo-empty'); image.textContent = FP_UI.photoEmpty;
      }
      const body = document.createElement('div'); body.className = 'footprint-card-body';
      const name = document.createElement('h4'); name.textContent = entry?.title || (entry?.placeholder === 'message' ? FP_UI.messageTitle : FP_UI.photoTitle);
      const message = document.createElement('p'); message.textContent = entry?.message || (entry?.placeholder === 'message' ? FP_UI.messageText : FP_UI.photoMessage);
      if (entry?.date) { const date = document.createElement('span'); date.className = 'eyebrow'; date.textContent = entry.date; body.append(date); }
      body.append(name, message); card.append(image, body); detail.append(card);
      if (!motion.matches) card.animate([
        { opacity: 0, transform: 'translateY(42px)', clipPath: 'inset(22% 0 0 0)' },
        { opacity: 1, transform: 'translateY(0)', clipPath: 'inset(0 0 0 0)' },
      ], { duration: 750, delay: 100 + index * 120, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' }).finished.then(() => {
        if (cardVersion === version) card.getAnimations().forEach(animation => animation.cancel());
      }).catch(() => {});
    });
    if (!motion.matches) heading.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 500, fill: 'both' });
  }

  function choose(feature) {
    playSound('locate');
    selected = feature;
    setRegionLabel(feature);
    const coords = byLocation.get(feature.properties.code)?.coordinates || geoCentroid(feature);
    const target = [-coords[0], -Math.max(-75, Math.min(75, coords[1])), 0];
    target[0] = rotation[0] + wrap(target[0] - rotation[0]);
    if (motion.matches) { rotation = target; turn = null; draw(); }
    else { turn = { start: rotation.slice(), target, time: performance.now(), duration: 900 }; requestFrame(); }
    showCards(feature);
    if (!panel.hidden) closePicker(true);
  }
  function clearSelection() {
    selected = null; turn = null; setRegionLabel(null); ++cardVersion;
    detail.innerHTML = emptyMarkup; draw();
  }
  function commitCode(code) {
    const feature = byCode.get(code);
    if (feature) choose(feature);
  }
  trigger.addEventListener('click', () => {
    if (panel.hidden) openPicker();
    else closePicker(true);
  });
  trigger.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (panel.hidden) openPicker();
    } else if (event.key === 'Escape' && !panel.hidden) {
      event.preventDefault();
      closePicker(true);
    }
  });
  search.addEventListener('input', filter);
  search.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive(active + 1); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(active <= 0 ? shownOptions().length - 1 : active - 1); }
    else if (event.key === 'Enter') {
      event.preventDefault();
      const shown = shownOptions();
      const target = active >= 0 ? shown[active] : shown[0];
      if (target) commitCode(target.dataset.code);
    } else if (event.key === 'Escape') { event.preventDefault(); closePicker(true); }
    else if (event.key === 'Tab') closePicker(false);
  });
  list.addEventListener('click', event => {
    const item = event.target.closest('li[role="option"]');
    if (item) commitCode(item.dataset.code);
  });
  list.addEventListener('mousemove', event => {
    const item = event.target.closest('li[role="option"]');
    if (!item) return;
    const index = shownOptions().indexOf(item);
    if (index >= 0 && index !== active) setActive(index);
  });
  document.addEventListener('pointerdown', event => {
    if (!panel.hidden && !picker.contains(event.target)) closePicker(false);
  });
  function hit(event) {
    const rect = canvas.getBoundingClientRect();
    const point = [(event.clientX - rect.left) * canvas.clientWidth / rect.width, (event.clientY - rect.top) * canvas.clientHeight / rect.height];
    const center = projection.translate();
    if (Math.hypot(point[0] - center[0], point[1] - center[1]) > projection.scale()) return null;
    const coords = projection.invert(point);
    if (!coords || geoDistance(coords, [-rotation[0], -rotation[1]]) > Math.PI / 2) return null;
    return features.find(feature => geoContains(feature, coords));
  }
  stage.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || pointer || motion.matches) return;
    const rect = stage.getBoundingClientRect();
    const clamp = value => Math.max(-1, Math.min(1, value));
    stage.style.setProperty('--earth-hover-x', `${clamp((event.clientX - rect.left) / rect.width * 2 - 1) * 8}px`);
    stage.style.setProperty('--earth-hover-y', `${clamp((event.clientY - rect.top) / rect.height * 2 - 1) * 12}px`);
  });
  stage.addEventListener('pointerleave', () => {
    stage.style.removeProperty('--earth-hover-x');
    stage.style.removeProperty('--earth-hover-y');
  });
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    pointer = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, rotation: rotation.slice() };
    dragging = false; turn = null; canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!pointer) { canvas.style.cursor = hit(event) ? 'pointer' : 'grab'; return; }
    if (Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) > 5) dragging = true;
    if (!dragging) return;
    const speed = 115 / projection.scale() * canvas.clientWidth / canvas.getBoundingClientRect().width;
    rotation = [pointer.rotation[0] + (event.clientX - pointer.startX) * speed, Math.max(-85, Math.min(85, pointer.rotation[1] - (event.clientY - pointer.startY) * speed)), 0];
    canvas.style.cursor = 'grabbing'; draw();
  });
  canvas.addEventListener('pointerup', event => {
    if (!pointer) return;
    if (!dragging) { const feature = hit(event); if (feature) choose(feature); }
    pointer = null; canvas.style.cursor = 'grab';
  });
  canvas.addEventListener('pointercancel', () => { pointer = null; canvas.style.cursor = 'grab'; });
  canvas.tabIndex = 0;
  canvas.addEventListener('keydown', event => {
    const delta = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[event.key];
    if (delta) { event.preventDefault(); turn = null; rotation = [rotation[0] + delta[0], Math.max(-85, Math.min(85, rotation[1] + delta[1])), 0]; draw(); }
    if (event.key === 'Enter') { event.preventDefault(); const coords = [-rotation[0], -rotation[1]]; const feature = features.find(item => geoContains(item, coords)); if (feature) choose(feature); }
  });
  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(entries => { visible = entries[0].isIntersecting; requestFrame(); }).observe(stage);
  document.addEventListener('visibilitychange', requestFrame);
  function requestFrame() {
    if (!pendingFrame && visible && !document.hidden && turn) pendingFrame = requestAnimationFrame(tick);
  }
  function tick(time) {
    pendingFrame = 0;
    if (visible && !document.hidden) {
      if (turn) {
        const progress = Math.min(1, (time - turn.time) / turn.duration);
        rotation = turn.start.map((value, index) => value + (turn.target[index] - value) * ease(progress));
        if (progress === 1) turn = null;
        draw();
      }
    }
    requestFrame();
  }
  resize();
}
