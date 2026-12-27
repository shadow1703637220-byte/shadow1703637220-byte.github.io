// Render editor content before animation and interaction modules bind to the DOM.
const $ = selector => document.querySelector(selector);
function element(tag, text, className) {
  const node = document.createElement(tag); node.textContent = text;
  if (className) node.className = className;
  return node;
}
// 文章区（2026-12-03 换装）：弹跳扇形卡（fan-cards.js 驱动）。
// 取代 2026-11-06 的平台扇形卡（封面卡 + CSS 扇形展开）：滚动入场
// 逐张弹入、悬停弹簧弹正，配方见 fan-cards.js。2026-12-04 第六轮
// 反馈起两摞只做跳板、各放 3 张平台卡点卡直达，不再展示具体文章。
// 卡面数据在 fan-cards.js 的 GROUPS（与定版 Demo v4 一致）。
function renderJournal(site) {
  const host = $('.journal-grid');
  if (!host) return;
  host.classList.add('journal-host');
  const fit = document.createElement('div'); fit.className = 'bfan-fit';
  const row = document.createElement('div'); row.className = 'bfan-row';
  const groups = site.fanGroups?.length ? site.fanGroups.map(group => [group.key, group.label]) : [['blog', '个人博客'], ['tutorial', '教程文章']];
  groups.forEach(([key, title]) => {
    const group = document.createElement('section');
    group.className = 'bfan-group'; group.dataset.fanGroup = key;
    const stage = document.createElement('div'); stage.className = 'bfan-stage';
    const inner = document.createElement('div'); inner.className = 'bfan-stage-inner';
    stage.append(inner);
    group.append(
      element('p', title, 'bfan-group-title'),
      stage,
    );
    row.append(group);
  });
  fit.append(row);
  host.replaceChildren(fit);
}
export function applyContent(site) {
  document.querySelector('meta[name="description"]').content = site.bio;
  /* 分享卡按后台当前值覆写（静态值见 index.html 头部）；封面优先用后台的分享封面，留空用首页背景 */
  window.AvenSeo?.set({ title: document.title, description: site.bio, siteName: site.name, image: site.shareImage || site.heroImage, url: '/' });
  for (const selector of ['.hero-photo img', '.contact-heading img']) {
    $(selector).src = site.avatar; $(selector).alt = site.name;
  }
  $('.hero-portrait').src = site.heroImage;
  document.documentElement.style.setProperty('--hero-artwork', `url(${JSON.stringify(site.heroImage)})`);
  $('.hero-static-name').replaceChildren(document.createTextNode(site.heroName), element('span', site.heroChineseName));
  $('.hero-heading-line:first-child > span').textContent = site.heroHeading;
  $('.hero-heading-line:nth-child(2) > span').replaceChildren(document.createTextNode(site.heroHeadingSecond), element('strong', site.heroHighlight));
  const heroHeadingEl = $('.hero-introduction-copy h2');
  if (heroHeadingEl) heroHeadingEl.style.display = (site.heroHeading || site.heroHeadingSecond || site.heroHighlight) ? '' : 'none';
  $('.hero-intro-line').textContent = site.heroIntro;
  $('.hero-intro-line + .hero-intro-line').textContent = site.heroDescription;
  $('.intro-main h2').replaceChildren(...site.aboutTitle.flatMap((line, index) => [
    ...(index ? [document.createElement('br')] : []), element('span', line, index === 1 ? 'serif' : undefined),
  ]));
  $('.intro-aside > p').textContent = site.bio;
  $('.intro-aside > .muted').textContent = site.bioNote;
  $('.services').replaceChildren(...site.journey.map(item => {
    const article = document.createElement('article');
    article.append(element('span', item.date), element('h3', item.title), element('p', item.description)); return article;
  }));
  $('#desk-title').replaceChildren(document.createTextNode(site.deskTitle), element('span', site.deskTitleSecond));
  $('.desk-heading > p:last-child').textContent = site.deskDescription;
  const noteBody = $('.desk-note-body');
  if (noteBody) renderDeskNote(noteBody, site);
  $('.contact-invitation').textContent = site.contactInvitation;
  $('.dialog-content > p').textContent = site.contactInvitation;
  $('.direct-contact img').src = site.telegramQr;
  $('.direct-contact a').href = site.telegramUrl;
  $('.direct-contact a').textContent = site.telegramLabel;
  $('.demo-note').textContent = `邮件发给 ${site.email}，将打开你的邮件应用，由你确认发送。`;
  /* 文章区右上链接（2026-12-15 用户要求删掉这行小字）：后台「文章区右上链接文字」
     留空时整行不显示；填了文字才生成链接，地址取后台的 blogUrl。 */
  $('.journal .section-label')?.remove();
  if (site.journalAllLabel) {
    const label = document.createElement('div'); label.className = 'section-label';
    const journalLink = document.createElement('a'); journalLink.className = 'eyebrow';
    journalLink.href = site.blogUrl; journalLink.target = '_blank'; journalLink.rel = 'noopener noreferrer';
    journalLink.textContent = site.journalAllLabel;
    label.append(journalLink);
    $('.journal').prepend(label);
  }
  renderJournal(site);
  applySiteTexts(site);
}

/* 全站文案数据化（2026-12-04）：导航、桌面区、足迹标题、页脚、联系
   卡片、咖啡弹窗、程序坞等原先写死在 HTML/JS 里的可见文字，统一在
   这里从 content/site.json 覆写。HTML 里的静态副本与数据保持一致，
   作为脚本执行前的兜底；字段缺失时不动作，页面与旧版逐字一致。 */
function setText(selector, value) {
  if (value == null) return;
  const node = document.querySelector(selector);
  if (node) node.textContent = value;
}
function setTextNode(parent, value) {
  if (!parent || value == null) return;
  for (const node of parent.childNodes) if (node.nodeType === 3) { node.textContent = value; return; }
}
/* 桌面便签（2026-12-15 用户要求）：桌面区只保留这一张便签，内容改为后台「碎碎念」集合。
   按后台顺序渲染（旧在上、新在下），容器滚动到底让最新的始终可见；没有内容时给一句提示。 */
function renderDeskNote(body, siteData) {
  const children = [];
  if (siteData.noteTitle) children.push(element('h3', siteData.noteTitle));
  const list = document.createElement('div');
  list.className = 'note-moments';
  const moments = Array.isArray(siteData.moments) ? siteData.moments.filter(moment => moment && moment.text) : [];
  if (moments.length) {
    for (const moment of moments) {
      const item = document.createElement('p');
      item.className = 'note-moment';
      if (moment.date) item.append(element('time', moment.date, 'note-moment-date'));
      item.append(document.createTextNode(moment.text));
      list.append(item);
    }
  } else {
    list.append(element('p', '还没有碎碎念，去后台写一条吧。', 'note-moment is-empty'));
  }
  const signature = document.createElement('p');
  signature.className = 'note-signature';
  signature.replaceChildren(document.createTextNode(siteData.noteSignature || ''), element('span', `— ${siteData.name}`));
  children.push(list, signature);
  body.replaceChildren(...children);
  list.scrollTop = list.scrollHeight;
}
function applySiteTexts(site) {
  // 全屏菜单
  const nav = document.querySelector('.side-menu nav');
  if (nav && site.navItems?.length) {
    nav.replaceChildren(...site.navItems.map(item => {
      const link = document.createElement('a');
      link.href = item.href;
      link.append(document.createTextNode(`${item.en} `), element('span', item.zh));
      return link;
    }));
  }
  if (site.heroAboutLabel) {
    const link = $('.hero-about-link');
    if (link) link.replaceChildren(document.createTextNode(`${site.heroAboutLabel} `), element('span', '↗'));
  }
  if (site.aboutButtonLabel) {
    const button = $('#about-button');
    if (button) button.replaceChildren(document.createTextNode(`${site.aboutButtonLabel} `), element('span', '↗'));
  }
  // 桌面区
  /* 桌面顶栏两处小字（2026-12-15 用户要求删）：后台字段留空 → 元素一起隐藏；
     填回文字即恢复，沿用「文章区右上链接文字」的留空隐藏约定。 */
  const deskOs = $('.desk-menubar b');
  if (deskOs) {
    if (site.deskOsLabel) deskOs.textContent = site.deskOsLabel;
    else deskOs.hidden = true;
  }
  const deskReset = $('.desk-reset');
  if (deskReset) {
    if (site.deskResetLabel) deskReset.textContent = site.deskResetLabel;
    else deskReset.hidden = true;
  }
  setText('#note-title', site.noteWindowTitle);
  setText('.sticker-code', site.stickerCodeText);
  setText('.sticker-coffee small', site.stickerCoffeeText);
  if (site.deskDockLabels?.length) {
    document.querySelectorAll('.desk-dock .dock-label').forEach((label, index) => {
      if (site.deskDockLabels[index] != null) label.textContent = site.deskDockLabels[index];
    });
  }
  // 图块墙与作品区
  const twTitle = document.querySelector('#twTitle h2');
  if (twTitle && site.tileWallTitleEn) {
    const zh = document.createElement('span'); zh.className = 'tw-zh'; zh.textContent = site.tileWallTitleZh || '';
    twTitle.replaceChildren(document.createTextNode(site.tileWallTitleEn), zh);
  }
  const listButton = $('.view-switch button[data-view="list"]');
  if (listButton && site.viewSwitchListLabel) listButton.textContent = site.viewSwitchListLabel;
  const gridButton = $('.view-switch button[data-view="grid"]');
  if (gridButton && site.viewSwitchGridLabel) gridButton.textContent = site.viewSwitchGridLabel;
  // 足迹标题与选择器
  const fpTitle = $('#footprints-title');
  if (fpTitle && site.footprintsTitleA) {
    const blue = element('span', '。', 'blue');
    fpTitle.replaceChildren(document.createTextNode(site.footprintsTitleA), blue, document.createElement('br'), document.createTextNode(site.footprintsTitleB || ''));
  }
  setText('#footprint-region-label', site.footprintsSelectLabel);
  // 页脚与联系区
  const contactH2 = $('.contact-heading h2');
  if (contactH2 && site.contactTitleLine1) {
    setTextNode(contactH2.querySelector('span'), site.contactTitleLine1);
    setTextNode(contactH2, site.contactTitleLine2);
  }
  if (site.contactCtaLabel) {
    const cta = $('#contact-button');
    if (cta) cta.replaceChildren(document.createTextNode(`${site.contactCtaLabel} `), element('span', '↗'));
  }

  setText('[data-cookie-settings]', site.cookieSettingsLabel);
  // 联系弹窗表单
  setText('.dialog-content > h2', site.dialogTitle);
  const form = $('#contact-form');
  if (form) {
    const [nameLabel, emailLabel, messageLabel] = form.querySelectorAll('label');
    const applyLabel = (label, text, input, placeholder) => {
      if (!label) return;
      setTextNode(label, text);
      if (input && placeholder != null) input.placeholder = placeholder;
    };
    applyLabel(nameLabel, site.formNameLabel, form.elements.name, site.formNamePlaceholder);
    applyLabel(emailLabel, site.formEmailLabel, form.elements.email, site.formEmailPlaceholder);
    applyLabel(messageLabel, site.formMessageLabel, form.elements.message, site.formMessagePlaceholder);
    setText('#contact-form button[type="submit"]', site.formSubmitLabel);
  }
  // 联系卡片（行为仍由 public/contact-cards.js 按属性接线，这里只覆写文字/链接/复制值）
  if (site.contactCards?.length) {
    const byKey = new Map(site.contactCards.map(card => [card.key, card]));
    document.querySelectorAll('[data-card]').forEach(item => {
      const card = byKey.get(item.dataset.card);
      if (!card) return;
      const title = item.querySelector('b'); if (title && card.title) title.textContent = card.title;
      const sub = item.querySelector('i'); if (sub && card.sub) sub.textContent = card.sub;
      if (card.copy) item.setAttribute('data-copy', card.copy);
      if (card.url && item.tagName === 'A' && !item.hasAttribute('data-wa-link')) item.href = card.url;
    });
  }
  // 咖啡弹窗
  setText('.coffee-head h3', site.coffeeTitle);
  setText('.coffee-head p', site.coffeeText);
  setText('.coffee-note', site.coffeeNote);
  const coffeeFigures = document.querySelectorAll('.coffee-qrs figure');
  const coffeeData = [[site.coffeeWechatQr, site.coffeeWechatLabel], [site.coffeeAlipayQr, site.coffeeAlipayLabel]];
  coffeeFigures.forEach((figure, index) => {
    const [src, caption] = coffeeData[index] || [];
    const img = figure.querySelector('img'); if (img && src) img.src = src;
    const cap = figure.querySelector('figcaption'); if (cap && caption) cap.textContent = caption;
  });
  // 程序坞（public/dock.js 按 data-tip / data-spotify-uri 在交互时读取）
  const dock = site.dock;
  if (dock) {
    const dockData = {
      mail: { tip: dock.mailTip, href: site.email ? `mailto:${site.email}` : null },
      music: { tip: dock.musicTip },
      info: { tip: dock.infoTip },
      tutorial: { tip: dock.tutorialTip, href: dock.tutorialUrl },
      github: { tip: dock.githubTip, href: dock.githubUrl },
      x: { tip: dock.xTip, href: dock.xUrl },
      youtube: { tip: dock.youtubeTip, href: dock.youtubeUrl },
    };
    document.querySelectorAll('[data-dock-key]').forEach(icon => {
      const data = dockData[icon.dataset.dockKey];
      if (!data) return;
      if (data.tip) icon.setAttribute('data-tip', data.tip);
      if (data.href && icon.tagName === 'A') icon.href = data.href;
      if (icon.dataset.dockKey === 'music' && dock.spotifyUri) icon.setAttribute('data-spotify-uri', dock.spotifyUri);
    });
    setText('#avenInfoPanel h3', dock.infoTitle);
    setText('#avenMiniPlayer .aven-mini-player-head span', dock.playerTitle);
    const infoItems = document.querySelectorAll('#avenInfoPanel .aven-info-item');
    if (infoItems[0]) {
      const img = infoItems[0].querySelector('img'); if (img && site.telegramQr) img.src = site.telegramQr;
      setTextNode(infoItems[0].querySelector('p'), dock.infoTelegramHandle);
    }
    if (infoItems[1]) {
      setText('.aven-wechat-id', site.wechat);
      setTextNode(infoItems[1].querySelector('p'), dock.infoWechatNote);
    }
  }
}

/* 后台实时预览（2026-12-27）：Decap 预览面板同源 iframe 嵌真站，
   改字时直接调用本函数把草稿数据覆写进真站 DOM，所见即访客所见。 */
if (typeof window !== 'undefined') window.__avenApplyContent = applyContent;

/* 博客页首屏大图预取（2026-12-15 用户要求）：跨域的博客页只能预取 HTML，
   页面里由 CSS / JS 带出的首屏大图仍然点了才下载，慢网下要好几秒。用户在
   「Blog 博客」导航或博客卡片上悬停、聚焦、按下时，按博客站域名预取这些图。
   只取博客站内路径（以 / 开头），外链封面不处理；同一张图只取一次。 */
const BLOG_HOST = 'notes.nixinhai.top';
const blogAssetsWarmed = new Set();
export function blogAssetPaths(heroImage, projects) {
  const paths = [heroImage, ...(projects || []).map(project => project && project.image)];
  return [...new Set(paths.filter(path => typeof path === 'string' && path.startsWith('/')))];
}
export function warmBlogAssets(pageUrl, siteData) {
  let base;
  try { base = new URL(pageUrl, location.href); } catch (error) { return; }
  if (base.hostname !== BLOG_HOST) return;
  for (const path of blogAssetPaths(siteData?.heroImage, siteData?.projects)) {
    const href = new URL(path, base).href;
    if (blogAssetsWarmed.has(href)) continue;
    blogAssetsWarmed.add(href);
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.as = 'image';
    link.href = href;
    document.head.append(link);
  }
}

/* 跳转目标提前准备（2026-12-15，用户要求「所有跳转都预先加载，不是点了才加载」）。
   个人站显示完毕后扫描页面上全部链接（含后台数据渲染出的导航、平台卡、文章卡、程序坞），
   按三类处理：
   - 本站内的其他页面（隐私政策、文章页）：让浏览器在后台把整页预先渲染好，点击即显示；
   - 同属本站但域名不同的页面（博客 notes.nixinhai.top）：预先取回页面，点击时从缓存出现
     （跨域名的整页预渲染要求对方返回许可头，GitHub Pages 加不了，所以只做到预取）；
     博客页首屏大图另在悬停 / 聚焦 / 按下时预取，见 warmBlogAssets；
   - 第三方网站：不处理（浏览器不允许，也不应替别人的网站预加载）。
   只对支持预加载规则的浏览器生效（Chrome、Edge），其余浏览器照常加载，不受影响。
   新标签打开的链接、本页内的锚点、当前页本身不列入。 */
export function preloadLinks(siteData) {
  if (!HTMLScriptElement.supports?.('speculationrules')) return;
  const here = new URL(location.href);
  const root = host => host.split('.').slice(-2).join('.');
  const prerender = new Set(), prefetch = new Set();
  document.querySelectorAll('a[href]').forEach(link => {
    if (link.target === '_blank' || link.hasAttribute('download')) return;
    let url;
    try { url = new URL(link.href, here); } catch (error) { return; }
    if (!/^https?:$/.test(url.protocol)) return;
    /* 只处理与本站同属一个主域名的地址 */
    if (root(url.hostname) !== root(here.hostname)) return;
    if (url.origin === here.origin) {
      /* 本页内的锚点跳转和当前页本身不需要预加载；旧博客地址只是跳转页，由博客地址自己预取 */
      if (url.hash || url.pathname === here.pathname || url.pathname === '/blog.html') return;
      prerender.add(url.href);
    } else {
      prefetch.add(url.href);
      if (url.hostname === BLOG_HOST && !link.dataset.blogAssets) {
        link.dataset.blogAssets = '1';
        const warm = () => warmBlogAssets(url.href, siteData);
        link.addEventListener('pointerenter', warm, { once: true });
        link.addEventListener('focus', warm, { once: true });
        link.addEventListener('pointerdown', warm, { once: true });
      }
    }
  });
  const rules = {};
  if (prerender.size) rules.prerender = [{ source: 'list', urls: [...prerender] }];
  if (prefetch.size) rules.prefetch = [{ source: 'list', urls: [...prefetch] }];
  if (!Object.keys(rules).length) return;
  const script = document.createElement('script');
  script.type = 'speculationrules';
  script.textContent = JSON.stringify(rules);
  document.head.append(script);
}
