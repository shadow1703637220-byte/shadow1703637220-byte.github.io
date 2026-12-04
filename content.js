// Render editor content before animation and interaction modules bind to the DOM.
const $ = selector => document.querySelector(selector);
function element(tag, text, className) {
  const node = document.createElement(tag); node.textContent = text;
  if (className) node.className = className;
  return node;
}
// 文章区（2026-12-03 换装）：弹跳扇形卡（fan-cards.js 驱动）。
// 取代 2026-11-06 的平台扇形卡（封面卡 + CSS 扇形展开）：滚动入场
// 逐张弹入、悬停弹簧弹正，配方见 fan-cards.js。博客摞自 2026-12-04
// 第三轮反馈起只放内容卡，平台（本站/Substack/Medium）改为悬停
// 内容卡时在原位展开的平台整卡（第四轮反馈：源卡渐隐、原地替换），
// 不再混排进扇里。
// 卡面数据在 fan-cards.js 的 GROUPS（与定版 Demo v4 一致）。
function renderJournal() {
  const host = $('.journal-grid');
  if (!host) return;
  host.classList.add('journal-host');
  const fit = document.createElement('div'); fit.className = 'bfan-fit';
  const row = document.createElement('div'); row.className = 'bfan-row';
  const HINTS = {
    blog: '把鼠标移到文章上 · 选个平台去读',
    tutorial: '鼠标碰到哪张，哪张弹正 · 点卡片跳转',
  };
  [['blog', '个人博客'], ['tutorial', '教程文章']].forEach(([key, title]) => {
    const group = document.createElement('section');
    group.className = 'bfan-group'; group.dataset.fanGroup = key;
    const stage = document.createElement('div'); stage.className = 'bfan-stage';
    const inner = document.createElement('div'); inner.className = 'bfan-stage-inner';
    stage.append(inner);
    group.append(
      element('p', title, 'bfan-group-title'),
      stage,
      element('p', HINTS[key], 'bfan-hint'),
    );
    row.append(group);
  });
  fit.append(row);
  host.replaceChildren(fit);
}
export function applyContent(site) {
  document.querySelector('meta[name="description"]').content = site.bio;
  for (const selector of ['.hero-photo img', '.desk-portrait img', '.contact-heading img']) {
    $(selector).src = site.avatar; $(selector).alt = site.name;
  }
  $('.hero-portrait').src = site.heroImage;
  document.documentElement.style.setProperty('--hero-artwork', `url(${JSON.stringify(site.heroImage)})`);
  $('.hero-static-name').replaceChildren(document.createTextNode(site.heroName), element('span', site.heroChineseName));
  $('.hero-heading-line:first-child > span').textContent = site.heroHeading;
  $('.hero-heading-line:nth-child(2) > span').replaceChildren(document.createTextNode(site.heroHeadingSecond), element('strong', site.heroHighlight));
  $('.hero-intro-line').textContent = site.heroIntro;
  $('.hero-intro-line + .hero-intro-line').textContent = site.heroDescription;
  $('.hero-photo figcaption').textContent = site.heroCaption;
  $('.intro-main h2').replaceChildren(...site.aboutTitle.flatMap((line, index) => [
    ...(index ? [document.createElement('br')] : []), element('span', line, index === 1 ? 'serif' : undefined),
  ]));
  $('.intro-aside > p').textContent = site.bio;
  $('.intro-aside > .muted').textContent = site.bioNote;
  $('.interest-tags').replaceChildren(...site.interests.map(text => element('span', text)));
  $('.services').replaceChildren(...site.journey.map(item => {
    const article = document.createElement('article');
    article.append(element('span', item.date), element('h3', item.title), element('p', item.description)); return article;
  }));
  $('#desk-title').replaceChildren(document.createTextNode(site.deskTitle), element('span', site.deskTitleSecond));
  $('.desk-heading > p:last-child').textContent = site.deskDescription;
  $('.desk-note-body h3').textContent = site.noteTitle;
  $('.desk-note-body > p').replaceChildren(...site.interests.flatMap((text, index) => [
    ...(index && index % 2 === 0 ? [document.createElement('br')] : []), document.createTextNode(`${text}　 `),
  ]));
  $('.note-signature').replaceChildren(document.createTextNode(site.noteSignature), element('span', `— ${site.name}`));
  $('.desk-portrait > p').textContent = site.role;
  $('.contact-invitation').textContent = site.contactInvitation;
  $('.dialog-content > p:not(.eyebrow)').textContent = site.contactInvitation;
  $('.direct-contact img').src = site.telegramQr;
  $('.direct-contact a').href = site.telegramUrl;
  $('.direct-contact a').textContent = site.telegramLabel;
  $('.demo-note').textContent = `邮件发给 ${site.email}，将打开你的邮件应用，由你确认发送。`;
  const journalLink = $('.journal .section-label a');
  journalLink.href = site.blogUrl; journalLink.textContent = '在 Blogger 看全部教程 ↗';
  renderJournal();
  $('#archive-title').textContent = site.gallery.title;
  $('.archive-copy > p:not(.eyebrow)').textContent = site.gallery.description;
  $('.photo-box').replaceChildren(...site.gallery.photos.map((photo, index) => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'photo-print';
    button.setAttribute('aria-label', `放大${photo.title}`);
    const image = document.createElement('img'); image.src = photo.image; image.alt = photo.title; image.loading = 'lazy';
    button.append(image, element('span', `${String(index + 1).padStart(2, '0')} / ${site.heroName.toUpperCase()}`));
    button.style.setProperty('--print-x', `${(index - (site.gallery.photos.length - 1) / 2) * 20}%`);
    button.style.setProperty('--print-r', `${(index - (site.gallery.photos.length - 1) / 2) * 10 - 2}deg`);
    return button;
  }));
  $('.photo-archive').hidden = !site.gallery.photos.length;
}
