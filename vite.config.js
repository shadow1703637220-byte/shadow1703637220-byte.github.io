import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/* 文章页模板（public/blog/post-*.html，静态文件不进打包）要在运行时
   按 slug 取正文，这里把 content/*.json 原样发到 dist/content/，
   供模板 fetch。数据与打包进 JS 的是同一份，不新增暴露面。 */
const emitContentJson = {
  name: 'emit-content-json',
  generateBundle() {
    for (const name of ['site', 'projects', 'journal', 'footprints', 'gallery']) {
      this.emitFile({
        type: 'asset',
        fileName: `content/${name}.json`,
        source: readFileSync(new URL(`./content/${name}.json`, import.meta.url), 'utf8'),
      });
    }
  },
};

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        blog: fileURLToPath(new URL('./blog.html', import.meta.url)),
        privacy: fileURLToPath(new URL('./privacy.html', import.meta.url)),
      },
    },
  },
  plugins: [emitContentJson, {
    name: 'admin-directory-index',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0] === '/admin' || request.url?.split('?')[0] === '/admin/') request.url = '/admin/index.html';
        next();
      });
    },
  }],
});
