import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/* 文章页模板（public/blog/post-*.html，静态文件不进打包）要在运行时
   按 slug 取正文，这里把 content/*.json 原样发到 dist/content/，
   供模板 fetch。数据与打包进 JS 的是同一份，不新增暴露面。 */
const emitContentJson = {
  name: 'emit-content-json',
  generateBundle() {
    for (const name of ['site', 'projects', 'journal', 'footprints', 'gallery', 'notes']) {
      this.emitFile({
        type: 'asset',
        fileName: `content/${name}.json`,
        source: readFileSync(new URL(`./content/${name}.json`, import.meta.url), 'utf8'),
      });
    }
  },
};

/* sitemap.xml 与 robots.txt 在构建时生成（2026-12-14）：站点地址取仓根
   CNAME（自定义域名的唯一来源），本站文章逐篇取自 content/journal.json。
   后台发文或改域名后只要重新构建（推送与后台发布都会触发）即自动更新，
   不需要手动维护，也不在 public/ 里放可能与 CNAME 不一致的副本。 */
const emitSeo = {
  name: 'emit-seo',
  generateBundle() {
    const origin = `https://${readFileSync(new URL('./CNAME', import.meta.url), 'utf8').trim()}`;
    const read = name => JSON.parse(readFileSync(new URL(`./content/${name}.json`, import.meta.url), 'utf8'));
    const escape = value => String(value).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const pages = [
      ['/', '1.0'],
      ['/notes.html', '0.9'],
      ['/blog.html', '0.9'],
      ['/privacy.html', '0.3'],
    ].map(([path, priority]) => `  <url>\n    <loc>${escape(origin + path)}</loc>\n    <priority>${priority}</priority>\n  </url>`);
    /* 阅读层用手记的 hash 地址（#read/序号），抓取器不会带上片段，故不列入 */
    for (const post of read('journal').posts || []) {
      if (post.source !== 'site' || !post.slug) continue;
      const lastmod = post.date ? `\n    <lastmod>${escape(post.date)}</lastmod>` : '';
      pages.push(`  <url>\n    <loc>${escape(`${origin}/blog/post.html?slug=${encodeURIComponent(post.slug)}`)}</loc>${lastmod}\n  </url>`);
    }
    this.emitFile({
      type: 'asset',
      fileName: 'sitemap.xml',
      source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.join('\n')}\n</urlset>\n`,
    });
    this.emitFile({
      type: 'asset',
      fileName: 'robots.txt',
      source: `User-agent: *\nAllow: /\nDisallow: /admin/\n\nSitemap: ${origin}/sitemap.xml\n`,
    });
  },
};

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        blog: fileURLToPath(new URL('./blog.html', import.meta.url)),
        privacy: fileURLToPath(new URL('./privacy.html', import.meta.url)),
        notes: fileURLToPath(new URL('./notes.html', import.meta.url)),
      },
    },
  },
  plugins: [emitContentJson, emitSeo, {
    name: 'admin-directory-index',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0] === '/admin' || request.url?.split('?')[0] === '/admin/') request.url = '/admin/index.html';
        next();
      });
    },
  }],
});
