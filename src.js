import { site } from './site.config.js';
import { initEffects } from './effects.js';
import { initPageTransitions, projectHash } from './transitions.js';
import { initFootprints } from './footprints.js';
import { initHero } from './hero.js';
import { initUIEnhancements, showToast, copyContact, toggleAbout } from './ui-enhancements.js';
import { initCreativeDesktop } from './creative-desktop.js';
import { initDeskPile } from './desk-pile.js';
import { initProjectCards } from './project-cards.js';
import { initSound } from './sound.js';
import { applyContent, preloadLinks } from './content.js';
import { initSandTrail } from './sand-trail.js';
import { initScrollScenes } from './scroll-scenes.js';
import { initHeroParticles } from './hero-particles.js';
import { initFlowingMenu } from './flowing-menu.js';
import { initPressureType } from './pressure-type.js';
import { initFanCards } from './fan-cards.js';
import { initTileWall } from './tile-wall.js';
import { initCircleReveal } from './circle-reveal.js';
import { initCookieConsent } from './cookie-consent.js';
import { initBookshelf } from './bookshelf.js';

applyContent(site);

const $ = (selector) => document.querySelector(selector);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
document.querySelectorAll('.marquee-track span').forEach(el => { el.textContent = `${site.name} —`; });
document.title = `${site.name} ・ 个人主页`;
$('h1').textContent = `${site.name} — ${site.role}`;
$('#copy-email').firstChild.textContent = `${site.email} `;
$('#about-button').setAttribute('aria-expanded', 'false');
$('#about-button').setAttribute('aria-controls', 'about-details');
/* WhatsApp（2026-12-04）：site.json 里只存 https://wa.me/ 空路径，
   完整号码由分段数组在点击时现场拼装，源码与产物中不出现完整号码串。 */
const WA_PARTS = ['86', '181', '5348', '5626'];
site.socials.forEach(social => {
  const link = document.createElement('a');
  link.href = social.url;
  link.textContent = `${social.label} ↗`;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  if (social.label === 'WhatsApp') {
    link.href = '#';
    link.removeAttribute('target');
    link.addEventListener('click', event => {
      event.preventDefault();
      window.open(`https://wa.me/${WA_PARTS.join('')}`, '_blank', 'noopener,noreferrer');
    });
  }
  $('#social-links').append(link);
});

site.projects.forEach((project, index) => {
  const button = document.createElement('a');
  button.className = 'work-row project-folder';
  button.href = projectHash(index);
  const image = document.createElement('img');
  image.src = project.image; image.alt = `${project.name} · Aven 名字设计封面`; image.loading = 'lazy';
  const number = document.createElement('span'); number.className = 'work-number'; number.textContent = String(index + 1).padStart(2, '0');
  const title = document.createElement('h3'); title.textContent = project.name;
  const service = document.createElement('span'); service.className = 'work-service'; service.textContent = project.service;
  const arrow = document.createElement('span'); arrow.className = 'work-arrow'; arrow.textContent = '↗'; arrow.setAttribute('aria-hidden', 'true');
  button.append(image, number, title, service, arrow);
  $('#work-list').append(button);
});

const menuButton = $('.menu-toggle');
const menu = $('.side-menu');
function setMenu(open) {
  const wasOpen = menuButton.getAttribute('aria-expanded') === 'true';
  if (wasOpen === open) return;
  document.body.classList.toggle('menu-open', open);
  document.body.classList.toggle('locked', open);
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? '关闭导航' : '打开导航');
  menu.inert = !open;
  for (const selector of ['header', 'main', 'footer']) $(selector).inert = open;
  if (open) menu.querySelector('a').focus({ preventScroll: true });
  else menuButton.focus({ preventScroll: true });
}
menuButton.addEventListener('click', () => setMenu(menuButton.getAttribute('aria-expanded') !== 'true'));
$('.menu-shade').addEventListener('click', () => setMenu(false));
menu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));
document.addEventListener('keydown', event => {
  if (menuButton.getAttribute('aria-expanded') !== 'true') return;
  if (event.key === 'Escape') setMenu(false);
  if (event.key === 'Tab') {
    const items = [menuButton, ...menu.querySelectorAll('a')];
    const current = items.indexOf(document.activeElement);
    event.preventDefault();
    items[(current + (event.shiftKey ? -1 : 1) + items.length) % items.length].focus();
  }
});

$('#about-button').addEventListener('click', () => {
  toggleAbout();
});
function openDialog(dialog) { dialog.showModal(); document.body.classList.add('locked'); }
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => document.body.classList.remove('locked'));
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
});
$('#contact-dialog').setAttribute('aria-label', '联系我');
$('#contact-button').addEventListener('click', () => openDialog($('#contact-dialog')));
const toast = showToast;
$('#copy-email').addEventListener('click', async () => {
  await copyContact($('#copy-email'), site.email, site.toastEmailCopied || '邮箱已复制，可以开始一段新对话了。');
});
$('#copy-wechat').firstChild.textContent = `微信 ${site.wechat} `;
$('#copy-wechat').addEventListener('click', async () => {
  await copyContact($('#copy-wechat'), site.wechat, site.toastWechatCopied || '微信号已复制，添加请备注来意。');
});
$('#contact-form').addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const subject = encodeURIComponent(`项目合作 · ${data.get('name')}`);
  const body = encodeURIComponent(`称呼：${data.get('name')}\n邮箱：${data.get('email')}\n\n${data.get('message')}`);
  location.href = `mailto:${site.email}?subject=${subject}&body=${body}`;
  toast(site.toastMailOpened || '已请求打开邮件应用，请在邮件应用中确认发送。');
});
function updateTime() {
  $('#local-time').textContent = new Intl.DateTimeFormat('en-GB', { timeZone: site.timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZoneName: 'short' }).format(new Date());
}
updateTime(); setInterval(updateTime, 1000);

if (!reducedMotion) {
  document.documentElement.classList.add('js-motion');
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) { entry.target.classList.add('in-view'); observer.unobserve(entry.target); }
  }), { threshold: .12 });
  document.querySelectorAll('.reveal:not(.intro-main):not(.intro-aside)').forEach(el => observer.observe(el));
}
let scheduled = false;
function updateScroll() {
  menuButton.classList.toggle('visible', scrollY > innerHeight * .55);
  /* 程序坞首幕隐藏（2026-12-13 用户定）：首屏粒子人像这一幕不显示 Dock，
     滚过首幕（人像层完全退场，约 .85 屏）才浮出；阈值与 hero.js 首幕
     淡出终点（进度 65% × 130svh）对齐，往回滚到首幕即再次收起。 */
  document.body.classList.toggle('hero-past', scrollY > innerHeight * .85);
  scheduled = false;
}
addEventListener('scroll', () => { if (!scheduled) { scheduled = true; requestAnimationFrame(updateScroll); } }, { passive: true });
updateScroll();
/* 初始化隔离（2026-12-05）：单个 init 抛错只死它自己，不再中断整条链。
   2026-12-04 压感文字 init 抛 TypeError 曾连累排在其后的全部 init 未启动
   （图块墙黑屏真因）。顺序与参数与加固前完全一致，仅外包一层 try/catch，
   异步 init 追加 .catch 兜底 rejection。 */
function runInit(name, init) {
  try {
    const result = init();
    if (result && typeof result.catch === 'function') {
      result.catch(error => console.error(`[init] ${name} failed:`, error));
    }
  } catch (error) {
    console.error(`[init] ${name} failed:`, error);
  }
}
runInit('initHero', () => initHero());
runInit('initSandTrail', () => initSandTrail());
runInit('initPageTransitions', () => initPageTransitions(site, () => setMenu(false)));
runInit('initEffects', () => initEffects(site));
runInit('initFootprints', () => initFootprints(site.footprints));
runInit('initUIEnhancements', () => initUIEnhancements());
runInit('initCreativeDesktop', () => initCreativeDesktop(site));
runInit('initDeskPile', () => initDeskPile());
runInit('initProjectCards', () => initProjectCards(site));
runInit('initScrollScenes', () => initScrollScenes());
runInit('initSound', () => initSound());
/* 2026-12-03 八件动效上站（顺序与集成顺序一致；均在 applyContent 与
   initEffects 之后运行，挂载点为内容渲染后的最终 DOM） */
runInit('initHeroParticles', () => initHeroParticles());
runInit('initFlowingMenu', () => initFlowingMenu());
runInit('initPressureType', () => initPressureType());
runInit('initFanCards', () => initFanCards(site));
runInit('initBookshelf', () => initBookshelf(site.books));
runInit('initTileWall', () => initTileWall());
runInit('initCircleReveal', () => initCircleReveal());
runInit('initCookieConsent', () => initCookieConsent());
/* 放在最后：等上面各模块把后台数据渲染进页面，再扫描全部链接做预加载 */
runInit('preloadLinks', () => preloadLinks(site));
