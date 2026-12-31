/* 文章发布通道（2026-12-31 接入）：复用 Decap 登录 token，经 GitHub Contents API
   写 content/notes.json；草稿只存本机 IndexedDB，发布才写公开仓。
   状态机：草稿已保存 → 正在发布 → 已提交等待构建 → 已上线 / 发布失败可重试。 */
'use strict';
(() => {
  const REPO = 'shadow1703637220-byte/shadow1703637220-byte.github.io';
  const API = 'https://api.github.com/repos/' + REPO + '/contents/';
  const LIMITS = { image: 5 * 1024 * 1024, av: 12 * 1024 * 1024 };
  const btn = document.getElementById('publish');
  const status = t => window.AvenStudio && window.AvenStudio.syncStatus(t);
  const note = t => window.AvenStudio && window.AvenStudio.note(t);

  function token() {
    for (const k of Object.keys(localStorage)) {
      if (!/cms-user|netlify|decap/i.test(k)) continue;
      try { const u = JSON.parse(localStorage.getItem(k)); const t = u.token || (u.user && u.user.token); if (t) return t; } catch (e) {}
    }
    return '';
  }
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (!local && !token()) { location.replace('/admin/'); return; }

  const gh = async (path, opts = {}) => {
    const r = await fetch(API + path, { ...opts, headers: { Authorization: 'Bearer ' + token(), Accept: 'application/vnd.github+json', ...(opts.headers || {}) } });
    if (!r.ok) throw new Error('GitHub ' + r.status + '：' + (await r.text()).slice(0, 160));
    return r.json();
  };
  const b64 = s => btoa(unescape(encodeURIComponent(s)));
  const unb64 = s => decodeURIComponent(escape(atob(s.replace(/\n/g, ''))));
  const sha256 = async buf => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(x => x.toString(16).padStart(2, '0')).join('');

  /* data: 媒体逐个上传到 public/uploads/studio/，返回替换后的 HTML；超限直接抛错阻止发布 */
  async function uploadMedia(html) {
    const seen = new Map();
    const matches = [...html.matchAll(/src="(data:(image|video|audio)\/([a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+))"/g)];
    for (const m of matches) {
      const [full, data, kind, subtype, payload] = m;
      if (seen.has(data)) continue;
      const bytes = Uint8Array.from(atob(payload), c => c.charCodeAt(0));
      const limit = kind === 'image' ? LIMITS.image : LIMITS.av;
      if (bytes.length > limit) throw new Error((kind === 'image' ? '图片' : '音视频') + '超过 ' + (limit / 1048576) + ' MB 上限，已阻止发布，草稿保留。大文件需对象存储方案，请先确认再开通。');
      const ext = subtype.replace('jpeg', 'jpg').replace('mpeg', 'mp3').replace('x-m4a', 'm4a');
      const path = 'public/uploads/studio/' + (await sha256(bytes)).slice(0, 24) + '.' + ext;
      let exists = true;
      try { await gh(path); } catch (e) { exists = false; }
      if (!exists) await gh(path, { method: 'PUT', body: JSON.stringify({ message: 'media: 文章媒体 ' + path.split('/').pop(), content: payload }) });
      seen.set(data, '/' + path.replace('public/', ''));
      html = html.split(full).join('src="' + seen.get(data) + '"');
    }
    return html;
  }

  async function pollLive(title) {
    for (let i = 0; i < 24; i++) {
      await new Promise(r => setTimeout(r, 30000));
      try {
        const r = await fetch('https://notes.nixinhai.top/?t=' + Date.now(), { cache: 'no-store' });
        if (r.ok && (await r.text()).includes(title)) { status('已上线 · notes.nixinhai.top'); note('文章已上线'); return; }
      } catch (e) {}
      status('已提交，等待构建上线…（博客每 10 分钟同步一次）');
    }
    status('已提交，构建较久，请稍后打开博客确认');
  }

  btn.onclick = async () => {
    const S = window.AvenStudio;
    if (!S || !S.current()) return;
    if (!token()) { note('未登录，请先到 /admin/ 登录'); location.replace('/admin/'); return; }
    if (!confirm('发布到博客 notes.nixinhai.top？草稿仍保留在本机。')) return;
    btn.disabled = true;
    try {
      await S.save(true);
      const d = S.current();
      if (!d.title.trim()) throw new Error('请先填写标题');
      status('正在发布…');
      let html = S.clean(S.body());
      if (/blob:|localhost|127\.0\.0\.1/.test(html)) throw new Error('正文含临时资源地址（blob/localhost），已阻止发布');
      html = await uploadMedia(html);
      let cover = d.cover || '';
      if (cover.startsWith('data:')) cover = (await uploadMedia('<img src="' + cover + '">')).match(/src="([^"]+)"/)[1];
      const file = await gh('content/notes.json');
      const notes = JSON.parse(unb64(file.content));
      const slug = (d.slug || d.publishedSlug || '').trim() || ('post-' + Date.now().toString(36));
      const entry = {
        date: d.date, series: d.series || '', kind: d.kind || 'note', slug,
        title: d.title, coverTitle: d.coverTitle || '', summary: d.summary || '',
        cover, url: '', body: S.words(html), bodyHtml: html, formatVersion: 2,
        author: d.author || '', tags: d.tags || '', description: d.description || '',
        location: d.location || '', original: d.original || '',
      };
      const i = notes.entries.findIndex(e => (e.slug && e.slug === slug) || (!e.url && e.title === d.title && d.publishedSlug !== undefined && e.title === (d.publishedTitle || d.title)));
      if (i >= 0 && notes.entries[i].url) throw new Error('这是外链频道文章，不能在本站编辑器发布');
      if (i >= 0) notes.entries[i] = { ...notes.entries[i], ...entry }; else notes.entries.unshift(entry);
      await gh('content/notes.json', { method: 'PUT', body: JSON.stringify({ message: 'content: 发布文章《' + d.title + '》', content: b64(JSON.stringify(notes, null, 2) + '\n'), sha: file.sha }) });
      d.publishedSlug = slug; d.slug = slug;
      status('已提交，等待构建…');
      pollLive(d.title);
    } catch (e) {
      status('发布失败，可重试（草稿未丢）');
      note('发布失败：' + e.message);
    } finally { btn.disabled = false; }
  };
})();
