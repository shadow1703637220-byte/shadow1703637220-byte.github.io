// 小型 Markdown 渲染（2026-12-04）：供文章页与隐私页把后台可编辑的
// Markdown 正文渲染成 HTML。支持：## / ### 标题、段落、无序/有序列表、
// 引用、代码块、行内 `代码`、**加粗**、[链接](url)。先转义后替换，
// 不允许原文注入 HTML。public/js/markdown.js 是同一逻辑的经典脚本版
// （供 public/ 下的静态文章页模板使用），改一处须同步另一处。
function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function renderInline(text) {
  const codes = [];
  let out = escapeHtml(text).replace(/`([^`]+)`/g, (match, code) => {
    codes.push(code);
    return `\u0000${codes.length - 1}\u0000`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\[([^\]]+)\]\((https?:[^)\s]+|mailto:[^)\s]+|\/[^)\s]*)\)/g, '<a href="$2">$1</a>');
  out = out.replace(/\u0000(\d+)\u0000/g, (match, index) => `<code>${codes[Number(index)]}</code>`);
  return out;
}
export function renderMarkdown(source) {
  const lines = String(source || '').replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let paragraph = [];
  let list = null;
  let quote = [];
  let code = null;
  const flushParagraph = () => { if (paragraph.length) { html.push(`<p>${renderInline(paragraph.join(''))}</p>`); paragraph = []; } };
  const flushList = () => { if (list) { html.push(`<${list.tag}>${list.items.map(item => `<li>${renderInline(item)}</li>`).join('')}</${list.tag}>`); list = null; } };
  const flushQuote = () => { if (quote.length) { html.push(`<blockquote><p>${renderInline(quote.join(''))}</p></blockquote>`); quote = []; } };
  const flushAll = () => { flushParagraph(); flushList(); flushQuote(); };
  for (const line of lines) {
    if (code !== null) {
      if (line.trim().startsWith('```')) { html.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`); code = null; }
      else code.push(line);
      continue;
    }
    if (line.trim().startsWith('```')) { flushAll(); code = []; continue; }
    if (!line.trim()) { flushAll(); continue; }
    const heading = line.match(/^(#{2,3})\s+(.*)$/);
    if (heading) { flushAll(); const level = heading[1].length; html.push(`<h${level}>${renderInline(heading[2].trim())}</h${level}>`); continue; }
    const bullet = line.match(/^[-*]\s+(.*)$/);
    const numbered = line.match(/^\d+[.、]\s+(.*)$/);
    if (bullet || numbered) {
      flushParagraph(); flushQuote();
      const tag = bullet ? 'ul' : 'ol';
      if (!list || list.tag !== tag) { flushList(); list = { tag, items: [] }; }
      list.items.push((bullet || numbered)[1].trim());
      continue;
    }
    if (line.trim().startsWith('>')) { flushParagraph(); flushList(); quote.push(line.trim().replace(/^>\s?/, '')); continue; }
    flushList(); flushQuote();
    paragraph.push(line.trim());
  }
  if (code !== null) html.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
  flushAll();
  return html.join('\n');
}
