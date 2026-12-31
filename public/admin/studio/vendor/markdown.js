// 小型 Markdown 渲染（2026-12-04）：供 public/blog/ 文章页模板把后台
// 可编辑的 Markdown 正文渲染成 HTML。支持：## / ### 标题、段落、
// 无序/有序列表、引用、代码块、行内 `代码`、**加粗**、[链接](url)。
// 先转义后替换，不允许原文注入 HTML。根目录 markdown.js 是同一逻辑
// 的 ES 模块版（供 Vite 页面使用），改一处须同步另一处。
(function () {
  function escapeHtml(text) {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function renderInline(text) {
    var codes = [];
    var out = escapeHtml(text).replace(/`([^`]+)`/g, function (match, code) {
      codes.push(code);
      return '\u0000' + (codes.length - 1) + '\u0000';
    });
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\[([^\]]+)\]\((https?:[^)\s]+|mailto:[^)\s]+|\/[^)\s]*)\)/g, '<a href="$2">$1</a>');
    out = out.replace(/\u0000(\d+)\u0000/g, function (match, index) { return '<code>' + codes[Number(index)] + '</code>'; });
    return out;
  }
  function renderMarkdown(source) {
    var lines = String(source || '').replace(/\r\n/g, '\n').split('\n');
    var html = [];
    var paragraph = [];
    var list = null;
    var quote = [];
    var code = null;
    function flushParagraph() { if (paragraph.length) { html.push('<p>' + renderInline(paragraph.join('')) + '</p>'); paragraph = []; } }
    function flushList() { if (list) { html.push('<' + list.tag + '>' + list.items.map(function (item) { return '<li>' + renderInline(item) + '</li>'; }).join('') + '</' + list.tag + '>'); list = null; } }
    function flushQuote() { if (quote.length) { html.push('<blockquote><p>' + renderInline(quote.join('')) + '</p></blockquote>'); quote = []; } }
    function flushAll() { flushParagraph(); flushList(); flushQuote(); }
    lines.forEach(function (line) {
      if (code !== null) {
        if (line.trim().indexOf('```') === 0) { html.push('<pre><code>' + escapeHtml(code.join('\n')) + '</code></pre>'); code = null; }
        else code.push(line);
        return;
      }
      if (line.trim().indexOf('```') === 0) { flushAll(); code = []; return; }
      if (!line.trim()) { flushAll(); return; }
      var heading = line.match(/^(#{2,3})\s+(.*)$/);
      if (heading) { flushAll(); var level = heading[1].length; html.push('<h' + level + '>' + renderInline(heading[2].trim()) + '</h' + level + '>'); return; }
      var bullet = line.match(/^[-*]\s+(.*)$/);
      var numbered = line.match(/^\d+[.、]\s+(.*)$/);
      if (bullet || numbered) {
        flushParagraph(); flushQuote();
        var tag = bullet ? 'ul' : 'ol';
        if (!list || list.tag !== tag) { flushList(); list = { tag: tag, items: [] }; }
        list.items.push((bullet || numbered)[1].trim());
        return;
      }
      if (line.trim().charAt(0) === '>') { flushParagraph(); flushList(); quote.push(line.trim().replace(/^>\s?/, '')); return; }
      flushList(); flushQuote();
      paragraph.push(line.trim());
    });
    if (code !== null) html.push('<pre><code>' + escapeHtml(code.join('\n')) + '</code></pre>');
    flushAll();
    return html.join('\n');
  }
  window.AvenMarkdown = { render: renderMarkdown };
})();
