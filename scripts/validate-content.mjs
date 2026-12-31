import { readFile, access } from 'node:fs/promises';
const read = async path => JSON.parse(await readFile(new URL(`../${path}`, import.meta.url), 'utf8'));
const settings = await read('content/site.json');
const { projects } = await read('content/projects.json');
const { footprints } = await read('content/footprints.json');
const { posts } = await read('content/journal.json');
const notes = await read('content/notes.json');
const { moments } = await read('content/moments.json');
const countries = new Set((await read('assets/world-countries.json')).features.map(feature => feature.properties.code));
const assert = (condition, message) => { if (!condition) throw new Error(message); };
function unique(items, key, label) {
  assert(new Set(items.map(item => item[key])).size === items.length, `${label}不能重复`);
}
function link(value, label) {
  if (!value) return;
  let url;
  try { url = new URL(value); } catch { throw new Error(`${label}需要完整链接`); }
  assert(url.protocol === 'https:' && !url.username && !url.password, `${label}必须是 HTTPS 链接`);
}
async function media(value) {
  if (!value) return;
  if (value.startsWith('https://')) { link(value, '媒体'); return; }
  assert(/^\/uploads\/(?!.*(?:\.\.|[?#\\])).+/.test(value), `媒体路径无效：${value}`);
  await access(new URL(`../public${value}`, import.meta.url));
}
assert(settings.name && settings.role && settings.bio, '请填写名字、身份和简介');
assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.email), '联系邮箱格式错误');
new Intl.DateTimeFormat('zh-CN', { timeZone: settings.timeZone });
assert(projects.length > 0, '请至少保留一个作品');
unique(projects, 'slug', '作品地址标识'); unique(footprints, 'country', '足迹地区');
for (const project of projects) {
  assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(project.slug), '作品地址标识只能包含小写英文、数字和短横线');
  assert(project.name && project.description && project.image, '请填写作品名称、介绍和封面');
  link(project.url, project.name); link(project.previewVideoUrl, `${project.name}预览视频外链`); await media(project.image); await media(project.previewVideo);
}
for (const location of footprints) {
  assert(countries.has(location.country), `未知地区代码：${location.country}`);
  if (location.coordinates !== undefined) {
    assert(Array.isArray(location.coordinates) && location.coordinates.length === 2 && location.coordinates.every(value => typeof value === 'number' && Number.isFinite(value)), `${location.country} 坐标需为 [经度, 纬度] 两个数字`);
  }
  for (const entry of location.entries) {
    assert(!entry.placeholder || ['photo', 'message'].includes(entry.placeholder), `${location.country} 卡片类型无效`);
    await media(entry.photo);
  }
}
for (const social of settings.socials) link(social.url, social.label);
for (const post of posts) {
  link(post.url, post.title);
  if (post.source === 'site') {
    assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug || ''), `本站文章「${post.title}」需要填写文章标识`);
    assert(post.body && post.body.trim().length > 0, `本站文章「${post.title}」需要填写正文`);
  }
}
for (const book of settings.books || []) {
  if (book.noteUrl) {
    assert(book.noteUrl.startsWith('https://') || book.noteUrl.startsWith('/'), `《${book.title}》读书笔记链接需为 https 链接或站内路径`);
    if (book.noteUrl.startsWith('https://')) link(book.noteUrl, `《${book.title}》读书笔记`);
  }
}
/* 博客页（content/notes.json，原「作品与手记页」）：只校验结构与链接格式。
   既无外链又无正文的条目在页面上显示为静态卡片，不算错误，不拦发布。 */
for (const platform of notes.platforms || []) link(platform.url, `博客页平台「${platform.label}」`);
for (const entry of notes.entries || []) {
  assert(entry.title, '每篇文章都需要填写标题');
  assert(!entry.kind || ['note', 'guide'].includes(entry.kind), `文章「${entry.title}」的类型只能是文章或教程`);
  link(entry.url, `文章「${entry.title}」的外部链接`);
  await media(entry.cover);
  if (entry.bodyHtml !== undefined) {
    assert(typeof entry.bodyHtml === 'string', `文章「${entry.title}」的富文本正文必须是字符串`);
    assert(!/<script|javascript:|blob:|localhost|127\.0\.0\.1|data:(image|video|audio)\//i.test(entry.bodyHtml),
      `文章「${entry.title}」的富文本正文含脚本、临时地址或内嵌媒体，不能发布`);
    assert(!entry.formatVersion || entry.formatVersion === 2, `文章「${entry.title}」的正文格式版本未知`);
  }
  if (entry.slug) assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.slug), `文章「${entry.title}」的永久链接标识只能包含小写英文、数字和短横线`);
}
assert(Array.isArray(settings.tiles) && settings.tiles.length > 0, '请至少保留一张图块墙卡片');
for (const tile of settings.tiles) assert(tile.name && tile.line && /^#/.test(tile.target || ''), '图块墙卡片需填写名称、副行与站内跳转目标');
for (const group of settings.fanGroups || []) for (const card of group.cards || []) link(card.url, card.title);
unique(settings.contactCards || [], 'key', '联系卡片标识');
for (const item of settings.blogPlatformLinks || []) link(item.url, item.label);
assert(settings.privacyBodyTop && settings.privacyBodyBottom, '请填写隐私页正文');
for (const moment of moments) assert(moment && moment.text && moment.text.trim(), '碎碎念的内容不能为空');
link(settings.telegramUrl, 'Telegram'); link(settings.blogUrl, '博客');
for (const value of [settings.avatar, settings.heroImage, settings.shareImage, settings.telegramQr]) await media(value);
console.log(`内容校验通过：${projects.length} 个作品，${posts.length} 篇文章推荐，${footprints.length} 处足迹。`);
