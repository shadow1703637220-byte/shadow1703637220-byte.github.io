// 「我看过的书」3D 书架（2026-12-04 第七轮反馈，填 #about 左列空白；
// 第八轮修正悬停交互）。交互设计来源：EasyUI Bookshelf（Suraj Maurya /
// EasyUI，MIT；https://easyui.site/components/bookshelf）。上游是 React +
// framer-motion 组件，与本站（原生 JS + Vite）不兼容，未引入 React；
// 此处按本站既有方式用原生 JS/CSS 复刻其交互模型。
// 第八轮按原组件核心交互重做：每本书是真 3D 双面体——静止时书脊面朝前
// 排在架上，封面面藏在铰链（书脊右缘）后侧；悬停/键盘聚焦/点开时槽位
// 平滑扩宽让位、本体绕铰链旋转 -90°，封面丝滑摆正对观者；移开收回。
// 点击/回车展开下方详情，左右方向键切换，Esc 收起；reduced-motion 时
// 降级为封面平排、无旋转。数据来自 content/site.json 的 books 段
// （BookItem 模型：id/title/author/color，另加 note 一句话简介），
// 可在 /admin/ 里改。
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export function initBookshelf(books) {
  const host = document.querySelector('#bookshelf');
  if (!host || !Array.isArray(books) || !books.length) return;

  const wrap = document.createElement('div');
  wrap.className = 'shelf-wrap';

  const shelf = document.createElement('div');
  shelf.className = 'shelf';
  shelf.setAttribute('role', 'group');
  shelf.setAttribute('aria-label', '我看过的书');

  const row = document.createElement('div');
  row.className = 'shelf-books';

  const detail = document.createElement('div');
  detail.className = 'shelf-detail';
  detail.id = 'shelf-detail';
  const detailInner = document.createElement('div');
  detailInner.className = 'shelf-detail-inner';
  const cover = document.createElement('div');
  cover.className = 'shelf-cover';
  cover.setAttribute('aria-hidden', 'true');
  const coverTitle = document.createElement('span');
  coverTitle.className = 'shelf-cover-title';
  const coverAuthor = document.createElement('span');
  coverAuthor.className = 'shelf-cover-author';
  cover.append(coverTitle, coverAuthor);
  const detailText = document.createElement('div');
  detailText.className = 'shelf-detail-text';
  const detailTitle = document.createElement('p');
  detailTitle.className = 'shelf-detail-title';
  const detailAuthor = document.createElement('p');
  detailAuthor.className = 'shelf-detail-author';
  const detailNote = document.createElement('p');
  detailNote.className = 'shelf-detail-note';
  const noteLink = document.createElement('a');
  noteLink.className = 'shelf-note-link';
  noteLink.textContent = '读笔记 ↗';
  noteLink.hidden = true;
  detailText.append(detailTitle, detailAuthor, detailNote, noteLink);
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'shelf-close';
  closeButton.setAttribute('aria-label', '收起书籍详情');
  closeButton.textContent = '×';
  detailInner.append(cover, detailText, closeButton);
  detail.append(detailInner);

  const items = books.map((book, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'book-item';
    button.dataset.bookId = book.id;
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', 'shelf-detail');
    button.setAttribute('aria-label', `${book.title}，${book.author}`);
    // Deterministic per-book size so the shelf looks hand-placed, not stamped.
    const height = 150 + ((index * 37) % 26);
    button.style.setProperty('--book-color', book.color);
    button.style.setProperty('--book-h', `${height}px`);
    button.style.setProperty('--book-w', `${38 + ((index * 13) % 9)}px`);
    button.style.setProperty('--cover-w', `${Math.round(height * 0.7)}px`);
    // 真 3D 双面体：书脊面（静止朝前）＋封面面（藏在铰链后侧，
    // 悬停/聚焦/点开时随本体旋转摆正）。两面文本对屏幕阅读器重复，
    // 按钮已有 aria-label，两面均 aria-hidden。
    const body = document.createElement('span');
    body.className = 'book-body';
    body.setAttribute('aria-hidden', 'true');
    const spineFace = document.createElement('span');
    spineFace.className = 'book-face book-spine-face';
    const spineTitle = document.createElement('span');
    spineTitle.className = 'book-title';
    spineTitle.textContent = book.title;
    const spineAuthor = document.createElement('span');
    spineAuthor.className = 'book-author';
    spineAuthor.textContent = book.author;
    spineFace.append(spineTitle, spineAuthor);
    const coverFace = document.createElement('span');
    coverFace.className = 'book-face book-cover-face';
    const faceTitle = document.createElement('span');
    faceTitle.className = 'book-cover-title';
    faceTitle.textContent = book.title;
    const faceAuthor = document.createElement('span');
    faceAuthor.className = 'book-cover-author';
    faceAuthor.textContent = book.author;
    coverFace.append(faceTitle, faceAuthor);
    body.append(spineFace, coverFace);
    button.append(body);
    row.append(button);
    return button;
  });

  const board = document.createElement('div');
  board.className = 'shelf-board';
  board.setAttribute('aria-hidden', 'true');
  shelf.append(row, board);
  wrap.append(shelf, detail);
  host.replaceChildren(wrap);

  let openIndex = -1;

  function render() {
    items.forEach((button, index) => {
      button.classList.toggle('open', index === openIndex);
      button.setAttribute('aria-expanded', String(index === openIndex));
    });
    if (openIndex < 0) {
      detail.classList.remove('open');
      return;
    }
    const book = books[openIndex];
    cover.style.setProperty('--book-color', book.color);
    coverTitle.textContent = book.title;
    coverAuthor.textContent = book.author;
    detailTitle.textContent = book.title;
    detailAuthor.textContent = book.author;
    detailNote.textContent = book.note || '';
    if (book.noteUrl) {
      noteLink.href = book.noteUrl;
      if (/^https?:\/\//.test(book.noteUrl)) { noteLink.target = '_blank'; noteLink.rel = 'noopener noreferrer'; }
      else { noteLink.removeAttribute('target'); noteLink.removeAttribute('rel'); }
      noteLink.hidden = false;
    } else noteLink.hidden = true;
    detail.classList.add('open');
  }

  function open(index) {
    openIndex = index;
    render();
  }

  function close() {
    openIndex = -1;
    render();
  }

  items.forEach((button, index) => {
    button.addEventListener('click', () => {
      /* 读书笔记链接（2026-12-04）：填了 noteUrl 的书点击直接去笔记页
         （外链新标签、站内同标签），不展开详情；没填的保持展开/收起。 */
      const target = books[index].noteUrl;
      if (target) {
        if (/^https?:\/\//.test(target)) window.open(target, '_blank', 'noopener,noreferrer');
        else location.href = target;
        return;
      }
      if (openIndex === index) close();
      else open(index);
    });
  });
  closeButton.addEventListener('click', () => {
    const was = openIndex;
    close();
    if (was >= 0) items[was].focus();
  });

  wrap.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (openIndex >= 0) {
        const was = openIndex;
        close();
        items[was].focus();
      }
      return;
    }
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const current = items.indexOf(document.activeElement);
    const base = openIndex >= 0 ? openIndex : current;
    if (base < 0) return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const next = (base + step + items.length) % items.length;
    open(next);
    items[next].focus();
  });

  reducedMotion.addEventListener?.('change', () => {
    wrap.classList.toggle('shelf-flat', reducedMotion.matches);
  });
  wrap.classList.toggle('shelf-flat', reducedMotion.matches);
  render();
}
