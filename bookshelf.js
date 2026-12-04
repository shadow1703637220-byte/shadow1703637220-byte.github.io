// 「我看过的书」3D 书架（2026-12-04 第七轮反馈，填 #about 左列空白）。
// 交互设计来源：EasyUI Bookshelf（Suraj Maurya / EasyUI，MIT；
// https://easyui.site/components/bookshelf）。上游是 React + framer-motion
// 组件，与本站（原生 JS + Vite）不兼容，未引入 React；此处按本站既有
// 方式用原生 JS/CSS 复刻其交互模型：书脊排架、悬停微微抽出、点击/回车
// 展开详情、左右方向键切换、Esc 收起，reduced-motion 时降级为平排。
// 数据来自 content/site.json 的 books 段（BookItem 模型：
// id/title/author/color，另加 note 一句话简介），可在 /admin/ 里改。
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export function initBookshelf(books) {
  const host = document.querySelector('#bookshelf');
  if (!host || !Array.isArray(books) || !books.length) return;

  const wrap = document.createElement('div');
  wrap.className = 'shelf-wrap';

  const label = document.createElement('p');
  label.className = 'shelf-label';
  label.append(document.createTextNode("BOOKS I'VE READ "), Object.assign(document.createElement('span'), { textContent: '/ 我看过的书' }));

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
  detailText.append(detailTitle, detailAuthor, detailNote);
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
    button.style.setProperty('--book-color', book.color);
    button.style.setProperty('--book-h', `${150 + ((index * 37) % 26)}px`);
    button.style.setProperty('--book-w', `${38 + ((index * 13) % 9)}px`);
    const spine = document.createElement('span');
    spine.className = 'book-spine';
    const title = document.createElement('span');
    title.className = 'book-title';
    title.textContent = book.title;
    const author = document.createElement('span');
    author.className = 'book-author';
    author.textContent = book.author;
    spine.append(title, author);
    button.append(spine);
    row.append(button);
    return button;
  });

  const board = document.createElement('div');
  board.className = 'shelf-board';
  board.setAttribute('aria-hidden', 'true');
  shelf.append(row, board);
  wrap.append(label, shelf, detail);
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
