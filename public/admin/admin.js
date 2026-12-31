const text = (name, label, extra = {}) => ({ name, label, widget: 'string', ...extra });
const area = (name, label, extra = {}) => text(name, label, { widget: 'text', ...extra });
const image = (name, label, extra = {}) => text(name, label, { widget: 'image', ...extra });
const list = (name, label, fields, extra = {}) => ({ name, label, widget: 'list', fields, ...extra });
const url = (name, label, extra = {}) => text(name, label, { pattern: ['^https://[^\\s]+$', '请输入完整的 https:// 地址'], ...extra });
const file = (name, label, fields) => ({ name, label, file: `content/${name}.json`, fields });
const strings = (name, label, extra = {}) => ({ name, label, widget: 'list', field: text('value', label), ...extra });
const collections = [{
  /* 预览面板打开：正文用所见即所得编辑时，右侧同步显示公众号风格排版（见下方预览注册） */
  name: 'website', label: '网站内容', editor: { preview: true }, files: [
    file('site', '首页与个人信息', [
      text('name', '名字'), text('role', '身份'), text('email', '联系邮箱', { pattern: ['^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$', '请输入有效邮箱'] }), text('wechat', '微信号'),
      text('timeZone', '时区', { hint: '例如 Asia/Shanghai' }), image('avatar', '头像'), image('heroImage', '首页背景'),
      image('shareImage', '分享卡封面图（可选）', { required: false, hint: '把网站或文章分享到微信、X、Telegram 等平台时显示的封面，建议 1200×630 的 JPG 或 PNG。留空时用首页背景图。' }),
      text('heroName', '首页英文名'), text('heroChineseName', '首页中文名'), text('heroHeading', '介绍标题第一行', { required: false, hint: '首屏大标题第一行；可留空，留空后首屏没有大标题' }), text('heroHeadingSecond', '第二行前半句', { required: false }), text('heroHighlight', '第二行强调文字', { required: false }),
      area('heroIntro', '介绍第一段'), area('heroDescription', '介绍第二段'),
      strings('aboutTitle', '关于我的标题（每项一行）', { min: 1, max: 4 }), area('bio', '个人简介'), area('bioNote', '简介补充', { required: false, hint: '可留空，留空则不显示这一行' }),
      list('books', '我看过的书（About 书架）', [text('id', '标识', { hint: '全站唯一，例如 sapiens。发布后尽量不要修改。', pattern: ['^[a-z0-9]+(?:-[a-z0-9]+)*$', '使用小写英文、数字和短横线'] }), text('title', '书名'), text('author', '作者'), text('color', '封面颜色', { hint: '十六进制颜色，例如 #33546d' }), area('note', '一句话简介'), text('noteUrl', '读书笔记链接', { required: false, hint: '填了之后，点击这本书会直接跳到你的读书笔记页（外链新标签打开，站内链接如 /blog/post-1.html 同标签打开）；留空则点击展开详情。' })], { summary: '{{fields.title}}' }),
      list('journey', '个人经历', [text('date', '时间'), text('title', '标题'), area('description', '说明')], { summary: '{{fields.date}} · {{fields.title}}' }),
      text('deskTitle', '桌面标题前半句'), text('deskTitleSecond', '桌面标题后半句'), area('deskDescription', '桌面介绍'), text('noteTitle', '便签标题'), text('noteSignature', '便签签名'),
      area('contactInvitation', '联系邀请语'), text('telegramLabel', 'Telegram 按钮文字'), url('telegramUrl', 'Telegram 链接'), image('telegramQr', '联系二维码'), url('blogUrl', '全部教程链接'),
      list('socials', '社交链接', [text('label', '名称'), url('url', '链接')], { summary: '{{fields.label}}' }),
      strings('loaderWords', '开场问候轮换词（按顺序显示）'),
      text('viewProjectText', '作品悬停光标文字'), text('heroAboutLabel', '首页「认识一下」链接文字'), text('aboutButtonLabel', '「More about me」按钮文字'),
      list('navItems', '全屏菜单导航项', [text('href', '跳转目标', { hint: '站内锚点，例如 #home、#work、#footprints、#about、#contact；也可以填站内页面地址，例如 /notes.html' }), text('en', '英文'), text('zh', '中文')], { summary: '{{fields.en}} · {{fields.zh}}' }),
      text('journalAllLabel', '文章区右上链接文字', { hint: '留空则不显示这行链接' }),
      list('fanGroups', '文章区平台扇形卡（两摞）', [text('key', '分组标识', { hint: 'blog＝博客摞，tutorial＝教程摞，不要改' }), text('label', '分组标题'), list('cards', '平台卡', [text('title', '卡面标题'), text('plat', '卡面英文标'), text('url', '链接', { pattern: ['^https://[^\\s]+$', '请输入完整的 https:// 地址'] }), { name: 'col', label: '渐变色号', widget: 'select', options: [{ label: '橙红', value: 0 }, { label: '紫', value: 1 }, { label: '青', value: 2 }, { label: '粉', value: 3 }, { label: '蓝', value: 4 }], default: 1 }, { name: 'internal', label: '站内链接（同标签打开＋页面转场）', widget: 'boolean', default: false }], { summary: '{{fields.title}}' })], { summary: '{{fields.label}}' }),
      list('tiles', '图块墙卡片', [text('name', '名称'), text('line', '副行文字'), text('target', '点击跳转', { hint: '站内锚点：项目详情如 #project/token-manager，其余如 #work' })], { summary: '{{fields.name}}' }),
      text('tileWallTitleEn', '图块墙标题（英文）'), text('tileWallTitleZh', '图块墙标题（中文）'),
      text('viewSwitchListLabel', '作品区「列表」按钮文字'), text('viewSwitchGridLabel', '作品区「卡片」按钮文字'),
      text('projectCoverNote', '作品详情页封面说明'), text('caseBackLabel', '作品详情页返回链接文字'), text('projectLinkDefault', '作品访问按钮默认文字'),
      text('deskOsLabel', '桌面顶栏左字', { hint: '留空则不显示' }), text('deskResetLabel', '「整理桌面」按钮文字', { hint: '留空则连按钮一起隐藏，桌面暂不能一键复位' }),
      text('noteWindowTitle', '便签窗口标题'), text('stickerCodeText', '桌面贴纸文字（代码）'), text('stickerCoffeeText', '桌面贴纸文字（咖啡）'),
      strings('deskDockLabels', '桌面快捷栏标签（便签/作品/文章/联系，按顺序）'),
      text('footprintsTitleA', '足迹标题第一行', { hint: '不带句号，末尾的蓝色句号是装饰' }), text('footprintsTitleB', '足迹标题第二行'), text('footprintsSelectLabel', '足迹「选择地区」标签'), text('footprintsPlaceholderOption', '足迹地区下拉默认项'), text('footprintSearchPlaceholder', '足迹搜索框占位文案', { hint: '留空则用「搜索国家或地区」' }), text('footprintNoMatch', '足迹搜索无结果提示', { hint: '留空则用「没有找到匹配的地区」' }),
      { name: 'footprintsUi', label: '足迹面板占位文案（没有记录的地区显示这些）', widget: 'object', fields: [text('emptyText', '未选地区时的提示'), text('photoTitle', '照片卡标题'), area('photoMessage', '照片卡说明'), text('photoEmpty', '照片框占位字'), text('messageTitle', '留言卡标题'), area('messageText', '留言卡说明')] },
      text('contactTitleLine1', '页脚大标题第一行'), text('contactTitleLine2', '页脚大标题第二行'), text('contactCtaLabel', '「和我聊聊」按钮文字'), text('cookieSettingsLabel', '页脚「Cookie 设置」文字'),
      text('dialogTitle', '联系弹窗标题'), text('formNameLabel', '表单「称呼」标签'), text('formNamePlaceholder', '表单「称呼」占位字'), text('formEmailLabel', '表单「邮箱」标签'), text('formEmailPlaceholder', '表单「邮箱」占位字'), text('formMessageLabel', '表单「想聊什么」标签'), text('formMessagePlaceholder', '表单「想聊什么」占位字'), text('formSubmitLabel', '表单提交按钮文字'),
      text('toastEmailCopied', '复制邮箱后的提示'), text('toastWechatCopied', '复制微信后的提示'), text('toastMailOpened', '提交表单后的提示'),
      list('contactCards', '页脚联系卡片（9 张）', [text('key', '标识', { hint: '与页面卡片一一对应（telegram / telegram-group / x / email / github / wechat / whatsapp / qq / coffee），不要改' }), text('title', '标题'), text('sub', '副文字'), text('url', '链接', { required: false, hint: '链接卡填完整地址（邮箱卡填 mailto: 开头）；微信/咖啡卡留空' }), text('copy', '点击复制的内容', { required: false, hint: '只有微信卡用：填微信号' })], { summary: '{{fields.title}}' }),
      text('coffeeTitle', '咖啡弹窗标题'), area('coffeeText', '咖啡弹窗说明'), text('coffeeWechatLabel', '咖啡弹窗「微信支付」标签'), text('coffeeAlipayLabel', '咖啡弹窗「支付宝」标签'), area('coffeeNote', '咖啡弹窗底部小注'), image('coffeeWechatQr', '微信收款码图'), image('coffeeAlipayQr', '支付宝收款码图'),
      { name: 'dock', label: '底部程序坞 Dock', widget: 'object', fields: [text('mailTip', '邮件图标悬停提示'), text('musicTip', '音乐图标悬停提示'), text('infoTip', '联系图标悬停提示'), text('tutorialTip', '教程图标悬停提示'), text('tutorialUrl', '教程图标链接'), text('githubTip', 'GitHub 图标悬停提示'), text('githubUrl', 'GitHub 图标链接'), text('xTip', 'X 图标悬停提示'), text('xUrl', 'X 图标链接'), text('youtubeTip', 'YouTube 图标悬停提示'), text('youtubeUrl', 'YouTube 图标链接'), text('spotifyUri', '音乐曲目（Spotify）', { hint: '格式 spotify:track:曲目ID，在 Spotify 里对歌曲点「分享→复制歌曲链接」后取 track/ 后面那串' }), text('infoTitle', '联系面板标题'), text('infoTelegramHandle', '联系面板 Telegram 账号'), text('infoWechatNote', '联系面板微信备注'), text('playerTitle', '迷你播放器标题')] },
      text('cookieTitle', 'Cookie 横幅标题'), area('cookieBodyStart', 'Cookie 横幅正文（链接前）'), text('cookiePolicyLabel', 'Cookie 横幅政策链接文字'), text('cookieBodyEnd', 'Cookie 横幅正文（链接后）'), text('cookieNecessaryLabel', 'Cookie「仅必要」按钮'), text('cookieAllLabel', 'Cookie「全部同意」按钮'),
      text('blogTitle', '博客页标题'), area('blogIntro', '博客页介绍'), text('blogBackLabel', '博客页返回链接文字'), text('blogMoreLabel', '博客页「更多内容」前缀'), text('blogLoadingText', '博客页加载中文字'), text('blogEmptyText', '博客页无文章时文字'), text('readMoreLabel', '「阅读全文」文字'),
      list('blogPlatformLinks', '博客页底部平台链接', [text('label', '名称'), text('url', '链接')], { summary: '{{fields.label}}' }),
      text('postBackLabel', '文章页返回链接文字'), text('postEndText', '文章页结尾行'),
      text('privacyTitle', '隐私页标题'), area('privacyBodyTop', '隐私页正文上半（Markdown，按钮之前）'), text('privacyResetLabel', '隐私页按钮文字'), area('privacyBodyBottom', '隐私页正文下半（Markdown，按钮之后）'), text('privacyBackLabel', '隐私页返回链接文字'),
    ]),
    file('projects', '作品管理', [list('projects', '作品（可拖动排序）', [
      text('slug', '作品地址标识', { hint: '全站唯一，例如 token-manager。发布后尽量不要修改。', pattern: ['^[a-z0-9]+(?:-[a-z0-9]+)*$', '使用小写英文、数字和短横线'] }),
      text('name', '作品名称'), text('service', '类型与状态'), text('year', '年份'), image('image', '封面'),
      { name: 'artwork', label: '卡片插画', widget: 'select', options: [{ label: '钥匙盒', value: 0 }, { label: '工具包', value: 1 }, { label: '纸飞机', value: 2 }, { label: '星球', value: 3 }], default: 0 },
      text('previewVideo', '预览视频（上传）', { widget: 'file', required: false, media_library: { config: { max_file_size: 20000000 } } }),
      text('previewVideoUrl', '预览视频（外链）', { required: false, hint: '视频文件的 https 直链；与「预览视频（上传）」二选一，上传优先。悬停作品时优先放视频，没有视频就显示封面图。' }),
      url('url', '访问链接', { required: false }), text('linkLabel', '访问按钮文字', { required: false }), area('description', '作品介绍'), area('note', '补充说明', { required: false }),
    ], { min: 1, summary: '{{fields.name}}' })]),
    file('journal', '文章推荐', [list('posts', '首页文章卡片', [text('date', '日期'), text('category', '分类'), { name: 'kind', label: '类型', widget: 'select', options: [{ label: '个人博客', value: 'blog' }, { label: '教程文章', value: 'tutorial' }], default: 'tutorial' }, { name: 'source', label: '发布出处', widget: 'select', options: [{ label: '本站', value: 'site' }, { label: 'Blogger', value: 'blogger' }, { label: 'X', value: 'x' }], default: 'site' }, text('title', '标题'), area('description', '摘要'), image('cover', '封面图（可选）', { required: false, hint: '文章封面图：填了之后博客列表该行右侧显示封面、文章页标题下显示整幅封面，点进文章时封面与标题走共享转场；留空则列表保持纯文字行、文章页无封面' }), url('url', '全文链接', { required: false, hint: '本站文章可留空（按标识自动成页）；外链文章必填' }), text('slug', '文章标识（仅本站文章）', { required: false, hint: '新建本站文章必填，发布后自动成页，地址 /blog/post.html?slug=<标识>。改名会改变网址，老链接会失效，慎改。', pattern: ['^[a-z0-9]+(?:-[a-z0-9]+)*$', '使用小写英文、数字和短横线'] }), { name: 'body', label: '正文（仅本站文章）', widget: 'richtext', modes: ['rich_text', 'raw'], buttons: ['bold', 'code', 'link', 'heading-two', 'heading-three', 'quote', 'bulleted-list', 'numbered-list'], editor_components: ['code-block'], required: false, hint: '所见即所得编辑：工具栏可直接加标题、加粗、引用、列表、链接和代码块；点右上角「源码」可切回 Markdown 原文。本站只显示二级/三级标题、**加粗**、`代码`、引用、列表和链接，其他样式请不要用。外链文章留空。' }], { summary: '{{fields.title}}' })]),
    file('footprints', '旅行足迹', [list('footprints', '地区', [
      text('country', '地区代码', { hint: '例如中国 CHN、日本 JPN、法国 FRA、俄罗斯 RUS；每个地区添加一次。', pattern: ['^[A-Z]{3}$', '使用三位大写地区代码'] }),
      { name: 'coordinates', label: '标记坐标（经度、纬度）', widget: 'list', required: false, field: { name: 'value', label: '数值', widget: 'number' }, max: 2, hint: '可留空，留空时自动用地区中心点。要填就填两个数：先经度后纬度，例如莫斯科 37.6、55.7。' },
      list('entries', '照片与留言', [{ name: 'placeholder', label: '卡片类型', widget: 'select', options: [{ label: '照片卡', value: 'photo' }, { label: '留言卡', value: 'message' }], default: 'photo' }, text('title', '标题'), text('date', '日期', { required: false }), image('photo', '照片', { required: false }), area('message', '留言')], { min: 1, summary: '{{fields.title}}' }),
    ], { summary: '{{fields.country}}' })]),
    file('moments', '碎碎念便签', [list('moments', '碎碎念（桌面便签显示，按顺序，越靠后越新）', [
      text('date', '日期（可选）', { required: false, hint: '例如 2026-12-16，可留空' }),
      area('text', '内容'),
    ], { summary: '{{fields.text}}' })]),
    file('notes', '博客页', [
      text('title', '页面标题'), text('eyebrow', '标题上方小标'), area('intro', '页面简介'),
      text('worksTitle', '作品区标题'), text('worksSub', '作品区副标题'), text('moreTitle', '更多作品区标题'),
      text('notesTitle', '文章区标题'), text('notesSub', '文章区副标题'), text('aboutTitle', '关于区标题'), area('aboutText', '关于区正文'),
      text('backLabel', '返回个人站链接文字'), text('searchPlaceholder', '搜索框占位文字'), text('emptyText', '没有文章时的提示文字'), text('readLabel', '原地阅读提示文字'), text('readerBackLabel', '阅读层返回文字'),
      list('platforms', '其他平台链接', [text('label', '名称'), text('url', '链接')], { summary: '{{fields.label}}' }),
      list('entries', '文章（可拖动排序，按「系列」自动归组）', [
        text('date', '日期', { hint: '例如 2026-12-14，新内容排在前面更直观' }),
        text('series', '系列', { hint: '同名的文章自动归为一组，例如：认知提升' }),
        { name: 'kind', label: '类型', widget: 'select', options: [{ label: '文章', value: 'note' }, { label: '教程', value: 'guide' }], default: 'note' },
        text('title', '标题'), text('coverTitle', '封面书名（可选）', { required: false, hint: '印在书本封面上的短书名，建议 4 到 8 个字。留空时自动取标题里第一个分隔符（｜、——、：）之前的部分。' }), area('summary', '摘要'), image('cover', '封面（可选）', { required: false, hint: '留空时卡片显示章节号色块' }),
        url('url', '外部链接（可选）', { required: false, hint: '填了之后点击卡片会跳到这个地址（新标签打开）；留空则在页面内原地阅读下方正文' }),
        area('body', '正文（可选）', { widget: 'richtext', modes: ['rich_text', 'raw'], buttons: ['bold', 'code', 'link', 'heading-two', 'heading-three', 'quote', 'bulleted-list', 'numbered-list'], editor_components: ['code-block'], required: false, hint: '所见即所得编辑，点右上角「源码」可切回 Markdown。本站只显示二级/三级标题、**加粗**、`代码`、引用、列表和链接。' }),
        { name: 'slug', label: '永久链接标识（图文编辑器维护）', widget: 'hidden', required: false },
        { name: 'bodyHtml', label: '富文本正文（图文编辑器维护，勿手动改）', widget: 'hidden', required: false },
        { name: 'formatVersion', label: '正文格式版本', widget: 'hidden', required: false },
      ], { summary: '{{fields.title}}' }),
    ]),
  ],
}];

try {
  const response = await fetch('./settings.json');
  if (!response.ok) throw new Error('无法读取后台设置');
  const settings = await response.json();
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  document.querySelector('#mode').textContent = local ? '本地编辑 · 保存会更新当前电脑的网站文件，尚未发布到线上。' : 'Aven 内容后台 · 点击发布后，网站会自动构建更新。';
  if (!local && !settings.authUrl) {
    document.querySelector('#setup').innerHTML = '<h1>内容后台已准备好</h1><p>还需连接 GitHub 登录服务，才能编辑并发布。完成一次性接入后，就可以在这里修改内容和上传图片。</p><p>接入步骤见项目中的 docs/content-admin.md。</p><a href="/">返回网站 ↗</a>';
  } else {
    if (!window.CMS) throw new Error('编辑器加载失败，请刷新重试');
    document.querySelector('#setup').remove();
    /* 公众号风格预览（2026-12-14）：给预览区套文章排版，并把「作品与手记页 / 文章推荐」
       做成文章式预览。只在后台生效，不影响网站；预览模板异常时编辑器仍可正常使用。 */
    try {
      const CMS = window.CMS;
      const createClass = window.createClass;
      const h = window.h;
      const valueOf = (entry, key) => {
        if (!entry) return '';
        const data = entry.getIn ? entry.getIn(['data']) : entry.data;
        if (!data) return '';
        return (data.get ? data.get(key) : data[key]) || '';
      };
      if (CMS.registerPreviewStyle) CMS.registerPreviewStyle('/admin/preview.css');
      if (CMS.registerPreviewTemplate && createClass && h) {
        const bodyOf = (item) => {
          const widgets = item && (item.getIn ? item.getIn(['widgets']) : item.widgets);
          const Body = widgets && (widgets.get ? widgets.get('body') : widgets.body);
          /* widgetsFor 拿到的已经是 React 元素，不能再包一层 h()，否则 React 报 #130 */
          return Body ? h('div', { className: 'aven-preview-body' }, Body) : null;
        };
        const NotesPreview = createClass({
          render: function () {
            const entry = this.props.entry;
            const items = this.props.widgetsFor('entries') || [];
            return h('div', { className: 'aven-preview-wrap' }, [
              h('article', { className: 'aven-preview' },
                h('h1', null, valueOf(entry, 'title')),
                h('p', { className: 'aven-preview-meta' }, valueOf(entry, 'intro'))),
              ...items.map((item, i) => h('section', { key: i, className: 'aven-preview-item' }, [
                h('h2', null, valueOf(item, 'title')),
                h('p', { className: 'aven-preview-meta' }, [valueOf(item, 'series'), ' · ', valueOf(item, 'date')].join('')),
                bodyOf(item) || h('p', { className: 'aven-preview-body' }, valueOf(item, 'summary')),
              ])),
            ]);
          },
        });
        CMS.registerPreviewTemplate('notes', NotesPreview);
        const JournalPreview = createClass({
          render: function () {
            const posts = this.props.widgetsFor('posts') || [];
            return h('div', { className: 'aven-preview-wrap' }, posts.map((post, i) =>
              h('section', { key: i, className: 'aven-preview-item' }, [
                h('h2', null, valueOf(post, 'title')),
                h('p', { className: 'aven-preview-meta' }, [valueOf(post, 'category'), ' · ', valueOf(post, 'date')].join('')),
                bodyOf(post) || h('p', { className: 'aven-preview-body' }, valueOf(post, 'description')),
              ])));
          },
        });
        CMS.registerPreviewTemplate('journal', JournalPreview);
        /* 首页与个人信息：右侧嵌真站（同源 iframe），左边改字实时覆写进真站对应位置。
           真站 content.js 暴露 window.__avenApplyContent，草稿数据整包喂给它；
           字段变化时滚到对应区块并描边高亮。预览里跳过跃迁门/开场。 */
        const SECTION_OF = [
          [/^(name|role|email|wechat|timeZone|avatar|hero|shareImage|loaderWords|navItems)/, '#home'],
          [/^(about|bio|books|journey)/, '#about'],
          [/^(desk|note|sticker)/, '#desk'],
          [/^(tiles|tileWall)/, '#twWall'],
          [/^(viewSwitch|project|caseBack|viewProject)/, '#work'],
          [/^footprint/, '#footprints'],
          [/^(blog|fanGroups|journal|readMore|post)/, '#blog'],
          [/^(contact|coffee|dock|cookie|dialog|form|toast|socials|telegram)/, '#contact'],
        ];
        /* 双击内联编辑（2026-12-27 用户要求）：右边真站文字双击原地改，
           保存按钮用后台现有 GitHub 授权直接提交 content/site.json。
           绑定表与真站 content.js 的覆写选择器一一对应。 */
        const INLINE_FIELDS = [
          ['heroHeading', '.hero-heading-line:first-child > span'],
          ['heroIntro', '.hero-intro-line'],
          ['heroDescription', '.hero-intro-line + .hero-intro-line'],
          ['bio', '.intro-aside > p'],
          ['bioNote', '.intro-aside > .muted'],
          ['deskDescription', '.desk-heading > p:last-child'],
          ['noteWindowTitle', '#note-title'],
          ['stickerCodeText', '.sticker-code'],
          ['stickerCoffeeText', '.sticker-coffee small'],
          ['contactInvitation', '.contact-invitation'],
          ['telegramLabel', '.direct-contact a'],
          ['footprintsSelectLabel', '#footprint-region-label'],
          ['dialogTitle', '.dialog-content > h2'],
          ['coffeeTitle', '.coffee-head h3'],
          ['coffeeText', '.coffee-head p'],
          ['coffeeNote', '.coffee-note'],
          ['viewSwitchListLabel', null], ['viewSwitchGridLabel', null],
        ];
        const SitePreview = createClass({
          getInitialState: function () { return { ready: false, dirty: 0, saving: false, msg: '' }; },
          componentDidMount: function () { this.edits = {}; this.timer = setInterval(() => this.sync(false), 400); },
          componentDidUpdate: function () { this.sync(true); },
          componentWillUnmount: function () { clearInterval(this.timer); },
          bindInline: function (doc) {
            if (doc.__avenInlineBound) return;
            doc.__avenInlineBound = true;
            const self = this;
            const style = doc.createElement('style');
            style.textContent = '[data-aven-field]{cursor:text} [data-aven-field]:hover{outline:1.5px dashed rgba(77,91,255,.65);outline-offset:3px} [data-aven-field][contenteditable="true"]{outline:2px solid #4D5BFF;outline-offset:3px;background:rgba(77,91,255,.06)}';
            doc.head.append(style);
            /* 预览里点链接不跳转，免得双击改字时飞走 */
            doc.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a'); if (a) e.preventDefault(); }, true);
            INLINE_FIELDS.forEach(([field, sel]) => {
              if (!sel) return;
              const el = doc.querySelector(sel);
              if (!el || el.dataset.avenField) return;
              el.dataset.avenField = field;
              el.title = '双击修改';
              el.addEventListener('dblclick', (e) => {
                e.preventDefault(); e.stopPropagation();
                el.contentEditable = 'true'; el.focus();
                const range = doc.createRange(); range.selectNodeContents(el);
                const selObj = doc.defaultView.getSelection(); selObj.removeAllRanges(); selObj.addRange(range);
              });
              el.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); el.blur(); }
                if (e.key === 'Escape') { el.blur(); }
              });
              el.addEventListener('blur', () => {
                if (el.contentEditable !== 'true') return;
                el.contentEditable = 'false';
                const value = el.textContent.trim();
                self.edits[field] = value;
                self.setState({ dirty: Object.keys(self.edits).length, msg: '' });
              });
            });
          },
          save: async function () {
            const fields = Object.keys(this.edits || {});
            if (!fields.length || this.state.saving) return;
            this.setState({ saving: true, msg: '保存中…' });
            try {
              let token = '';
              for (const k of Object.keys(localStorage)) {
                if (!/cms-user|netlify|decap/i.test(k)) continue;
                try { const u = JSON.parse(localStorage.getItem(k)); token = u.token || (u.user && u.user.token) || token; } catch (e) {}
              }
              if (!token) throw new Error('没找到后台登录授权，请刷新后台重新登录后再保存');
              const api = 'https://api.github.com/repos/shadow1703637220-byte/shadow1703637220-byte.github.io/contents/content/site.json';
              const head = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' };
              const cur = await (await fetch(api, { headers: head })).json();
              if (!cur.content) throw new Error('读取现行内容失败：' + (cur.message || '未知'));
              const site = JSON.parse(decodeURIComponent(escape(atob(cur.content.replace(/\n/g, '')))));
              fields.forEach(f => { site[f] = this.edits[f]; });
              const body = {
                message: 'content: 后台双击内联编辑（' + fields.join(', ') + '）',
                content: btoa(unescape(encodeURIComponent(JSON.stringify(site, null, 2) + '\n'))),
                sha: cur.sha, branch: 'main',
              };
              const res = await fetch(api, { method: 'PUT', headers: head, body: JSON.stringify(body) });
              if (!res.ok) throw new Error('提交失败 ' + res.status + '：' + (await res.text()).slice(0, 160));
              this.edits = {};
              this.setState({ dirty: 0, saving: false, msg: '已发布，约一分钟后真站更新。左边表单是旧值，刷新后台再改。' });
            } catch (e) {
              this.setState({ saving: false, msg: String(e.message || e) });
            }
          },
          sync: function (scroll) {
            const frame = this.frame;
            if (!frame || !frame.contentWindow) return;
            const win = frame.contentWindow;
            const doc = win.document;
            if (!doc || !doc.body) return;
            const gate = doc.getElementById('warpLoader');
            if (gate) gate.remove();
            doc.body.classList.remove('warp-active');
            doc.documentElement.style.overflow = 'auto';
            doc.body.style.overflow = 'auto';
            doc.body.style.height = 'auto';
            if (!win.__avenApplyContent) return;
            this.bindInline(doc);
            const data = this.props.entry.getIn(['data']);
            const plain = { ...(data && data.toJS ? data.toJS() : {}), ...(this.edits || {}) };
            const key = JSON.stringify(plain);
            if (key === this.lastKey) { if (!this.state.ready) this.setState({ ready: true }); return; }
            const prev = this.lastPlain || {};
            this.lastKey = key; this.lastPlain = plain;
            try { win.__avenApplyContent(plain); } catch (e) { console.warn('预览覆写失败', e); return; }
            this.bindInline(doc);
            if (!this.state.ready) this.setState({ ready: true });
            if (!scroll) return;
            const changed = Object.keys(plain).find(k => JSON.stringify(plain[k]) !== JSON.stringify(prev[k]));
            if (!changed || (this.edits && changed in this.edits)) return;
            const hit = SECTION_OF.find(([re]) => re.test(changed));
            const target = hit && doc.querySelector(hit[1]);
            if (target) {
              target.scrollIntoView({ behavior: 'smooth', block: 'start' });
              const old = target.style.outline;
              target.style.outline = '3px solid #4D5BFF';
              target.style.outlineOffset = '-3px';
              setTimeout(() => { target.style.outline = old; }, 1600);
            }
          },
          render: function () {
            const bar = h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 12px', font: '13px system-ui', background: '#14233f', color: '#fff', position: 'sticky', top: 0, zIndex: 5 } }, [
              h('span', null, this.state.ready ? '双击右边文字直接改' : '正在加载真站预览…'),
              this.state.dirty ? h('span', { style: { color: '#ffd166' } }, '已改 ' + this.state.dirty + ' 处未发布') : null,
              h('button', {
                onClick: () => this.save(), disabled: !this.state.dirty || this.state.saving,
                style: { marginLeft: 'auto', padding: '5px 16px', border: 0, borderRadius: '6px', background: this.state.dirty ? '#4D5BFF' : '#3a4763', color: '#fff', cursor: this.state.dirty ? 'pointer' : 'default', font: '13px system-ui' },
              }, this.state.saving ? '保存中…' : '保存发布'),
              this.state.msg ? h('span', { style: { color: '#9fe8b1' } }, this.state.msg) : null,
            ]);
            return h('div', { style: { position: 'relative', height: '100%' } }, [
              bar,
              h('iframe', {
                ref: (el) => { this.frame = el; },
                src: '/?aven-preview=1',
                title: '网站实时预览',
                style: { width: '100%', height: 'calc(100vh - 46px)', border: '0', display: 'block', background: '#fff' },
              }),
            ]);
          },
        });
        CMS.registerPreviewTemplate('site', SitePreview);
      }
    } catch (error) { console.warn('公众号风格预览未加载：', error); }
    window.CMS.init({ config: {
      load_config_file: false, locale: 'zh_Hans',
      backend: { name: 'github', repo: settings.repo, branch: settings.branch, ...(settings.authUrl ? { base_url: settings.authUrl, auth_endpoint: 'auth' } : {}) },
      local_backend: local ? { url: 'http://localhost:8081/api/v1' } : false,
      media_folder: 'public/uploads', public_folder: '/uploads', site_url: settings.siteUrl,
      display_url: settings.siteUrl, logo_url: '/uploads/aven-avatar.svg', collections,
    } });
    // Reload the persisted entry so subsequent edits compare against its new value.
    window.CMS.registerEventListener({ name: 'postSave', handler: () => setTimeout(() => location.reload(), 100) });
  }
} catch (error) {
  document.querySelector('#setup').textContent = `无法打开后台：${error.message}`;
}
