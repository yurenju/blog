import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { checkPosts, formatErrors, type PostFiles } from '../post-format';

const DIR = '2026/2026-01-02_hello';
const FRONTMATTER = [
  'title: 標題',
  'slug: 2026-01-02_hello',
  'date: 2026-01-02',
  'categories:',
  '  - tech',
];

function md(frontmatter: string[], body = '內文'): string {
  return ['---', ...frontmatter, '---', '', body, ''].join('\n');
}

/** Check one post. `files` is merged over a valid content.md; undefined removes a file. */
function check(files: Record<string, string | null | undefined> = {}): string[] {
  const all = { 'content.md': md(FRONTMATTER), ...files };
  const map = new Map<string, string | null>();
  for (const [name, content] of Object.entries(all)) {
    if (content !== undefined) map.set(`${DIR}/${name}`, content);
  }
  return checkPosts(map).map((e) => `${e.file}: ${e.reason}`);
}

function without(field: string): string[] {
  const i = FRONTMATTER.findIndex((line) => line.startsWith(`${field}:`));
  return FRONTMATTER.filter((_, j) => j !== i && !(field === 'categories' && j > i));
}

const checkBody = (body: string, ...assets: string[]) =>
  check({
    'content.md': md(FRONTMATTER, body),
    ...Object.fromEntries(assets.map((a) => [`assets/${a}`, null])),
  });

describe('checkPosts: files', () => {
  it('accepts a valid post with translations and images', () => {
    expect(
      check({
        'content.md': md([...FRONTMATTER, 'description: 說明'], '![圖](./assets/a.png)'),
        'content.ja.md': md(['title: タイトル'], '![画像](./assets/a.png)'),
        'content.en.md': md(['title: Title']),
        'assets/a.png': null,
      }),
    ).toEqual([]);
  });

  it.each(['標題.md', 'index.md'])('reports a main file named %s', (name) => {
    const errors = check({ 'content.md': undefined, [name]: md(FRONTMATTER) });
    expect(errors).toHaveLength(2);
    expect(errors[0]).toBe(`${DIR}: 缺少主檔 content.md`);
    expect(errors[1]).toContain(`${DIR}/${name}: 主檔要叫 content.md`);
  });

  it.each([
    ['only translations', { 'content.ja.md': md(['title: タイトル']) }],
    ['only images', { 'assets/a.png': null }],
  ])('reports a directory with %s', (_, files) => {
    expect(check({ 'content.md': undefined, ...files })).toEqual([`${DIR}: 缺少主檔 content.md`]);
  });

  it('reports a post that is not in its own directory', () => {
    const errors = checkPosts(new Map([['2026/hello.md', md(FRONTMATTER)]]));
    expect(formatErrors(errors)).toContain('2026/hello.md: 文章要放在自己的目錄裡');
  });

  it('reports images outside assets/ even when nothing refers to them', () => {
    expect(check({ 'images/1.png': null })).toEqual([
      `${DIR}/images/1.png: 圖片要放在 assets/`,
    ]);
  });

  it('skips archived posts', () => {
    expect(checkPosts(new Map([['archives/2008-01-01_old/content.md', '![[a.png]]']]))).toEqual([]);
  });
});

describe('checkPosts: frontmatter', () => {
  it.each(['title', 'slug', 'date', 'categories'])('reports missing %s', (field) => {
    expect(check({ 'content.md': md(without(field)) })).toEqual([
      `${DIR}/content.md: 缺少必填欄位 ${field}`,
    ]);
  });

  it.each([
    ['title', 'title: ""'],
    ['slug', 'slug:'],
    ['date', 'date:'],
    ['categories', 'categories: []'],
  ])('treats a blank %s as missing', (field, line) => {
    expect(check({ 'content.md': md([...without(field), line]) })).toEqual([
      `${DIR}/content.md: 缺少必填欄位 ${field}`,
    ]);
  });

  it.each([
    ['title', 'title: 2024'],
    ['slug', 'slug: 2024-01-01'],
    ['date', 'date: 某一天'],
    ['categories', 'categories: life'],
    ['categories', 'categories: [lief]'],
  ])('reports %s of the wrong type', (field, line) => {
    const errors = check({ 'content.md': md([...without(field), line]) });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(`${DIR}/content.md: 欄位 ${field} `);
  });

  it('accepts dates with a time and zone', () => {
    const lines = [...without('date'), 'date: 2020-01-20T01:01:55.551Z'];
    expect(check({ 'content.md': md(lines) })).toEqual([]);
  });

  it.each(['tags: [a]', 'author: Yuren', 'lastmod: 2026-01-01', 'image: a.png', 'images: []', 'subtitle: 副標'])(
    'reports removed field "%s"',
    (line) => {
      const field = line.split(':')[0];
      const errors = check({
        'content.md': md([...FRONTMATTER, line]),
        'content.ja.md': md(['title: タイトル', line]),
      });
      expect(errors).toHaveLength(2);
      expect(errors[0]).toContain(`${DIR}/content.md: 不使用欄位 ${field}`);
      expect(errors[1]).toContain(`${DIR}/content.ja.md: 不使用欄位 ${field}`);
    },
  );

  it.each(['description', 'cover', 'category'])('reports blank %s', (field) => {
    expect(check({ 'content.md': md([...FRONTMATTER, `${field}: ""`]) })).toEqual([
      `${DIR}/content.md: 欄位 ${field} 是空白的，請填寫或拿掉`,
    ]);
  });

  it('accepts unknown fields', () => {
    expect(
      check({
        'content.md': md([...FRONTMATTER, 'kushi_id: abc', 'note:']),
        'content.ja.md': md(['title: タイトル', 'source_version: 3']),
      }),
    ).toEqual([]);
  });

  it('requires only title in translations', () => {
    expect(check({ 'content.en.md': md(['source_version: 3']) })).toEqual([
      `${DIR}/content.en.md: 缺少必填欄位 title`,
    ]);
  });

  it('reports missing or broken frontmatter', () => {
    expect(check({ 'content.md': '內文\n\n---\n\n分隔線\n\n---\n' })[0]).toContain('缺少 frontmatter');
    expect(check({ 'content.md': md(['title: a: b']) })[0]).toContain('不是有效的 YAML');
  });

  it('accepts Windows line endings', () => {
    expect(check({ 'content.md': md(FRONTMATTER).replaceAll('\n', '\r\n') })).toEqual([]);
  });
});

describe('checkPosts: images', () => {
  it.each([
    ['title', '![a](./assets/a.png "說明")', 'a.png'],
    ['angle brackets', '![a](<./assets/my image.png>)', 'my image.png'],
    ['encoded space', '![a](./assets/my%20image.png)', 'my image.png'],
    ['encoded Chinese', '![a](./assets/%E5%9C%96.png)', '圖.png'],
    ['parentheses', '![a](./assets/a(1).png)', 'a(1).png'],
    ['link around the image', '[![a](./assets/a.png)](https://example.com)', 'a.png'],
    ['reference style', '![a][pic]\n\n[pic]: ./assets/a.png', 'a.png'],
    ['subdirectory', '![a](./assets/sub/a.png)', 'sub/a.png'],
  ])('accepts an existing image: %s', (_, body, asset) => {
    expect(checkBody(body, asset)).toEqual([]);
    // The same reference must be noticed when the file is gone.
    const errors = checkBody(body);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(`${DIR}/content.md: 圖片檔案不存在：./assets/`);
  });

  it('accepts external images', () => {
    expect(checkBody('![a](https://example.com/a.png)\n\n![](http://example.com/a.png)')).toEqual([]);
  });

  it.each([
    './a.png',
    'images/a.png',
    'assets/a.png',
    '/posts/a.png',
    '../2026-01-01_other/assets/a.png',
    './assets/../a.png',
  ])('reports an image that is not written as ./assets/: %s', (url) => {
    const errors = checkBody(`![a](${url})`, 'a.png');
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('圖片要放在 assets/');
  });

  it('compares file names case-sensitively', () => {
    expect(checkBody('![a](./assets/A.png)', 'a.png')[0]).toContain('檔案不存在');
  });

  it('reports Obsidian embeds, also when the file exists', () => {
    const errors = checkBody('文字 ![[a.png]] 文字', 'a.png');
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('不能用 Obsidian 圖片嵌入 ![[a.png]]');
  });

  it('reports image syntax that the site would show as text', () => {
    const errors = checkBody('![a](./assets/my image.png)', 'my image.png');
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('圖片語法不正確');
  });

  it('reports local <img> but not external ones', () => {
    expect(checkBody('<img src="./assets/a.png">', 'a.png')[0]).toContain('不能用 <img>');
    expect(checkBody('<img alt="" src="https://example.com/a.png">')).toEqual([]);
  });

  it('ignores code, comments and escaped syntax', () => {
    const body = [
      '`![[a.png]]` 和 `![a](a.png)`',
      '```md\n![[a.png]]\n![a](a.png)\n<img src="a.png">\n```',
      '    ![[a.png]]',
      '<!-- ![[a.png]] <img src="a.png"> -->',
    ].join('\n\n');
    expect(checkBody(body)).toEqual([]);
  });

  it('reports escaped Obsidian embeds, because the site still renders them', () => {
    expect(checkBody('\\![[a.png]]', 'a.png')[0]).toContain('不能用 Obsidian 圖片嵌入');
  });

  it('reports a cover type the site cannot use', () => {
    const errors = check({
      'content.md': md([...FRONTMATTER, 'cover: ./assets/a.gif']),
      'assets/a.gif': null,
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('欄位 cover');
  });

  it('checks the cover field', () => {
    const withCover = (cover: string) =>
      check({ 'content.md': md([...FRONTMATTER, `cover: ${cover}`]), 'assets/a.png': null });
    expect(withCover('./assets/a.png')).toEqual([]);
    expect(withCover('./assets/b.png')[0]).toContain('欄位 cover 檔案不存在');
    expect(withCover('a.png')[0]).toContain('欄位 cover 要放在 assets/');
  });
});

describe('real posts', () => {
  function readPosts(): PostFiles {
    const root = path.resolve('src/content/posts');
    const files = new Map<string, string | null>();
    for (const group of fs.readdirSync(root)) {
      if (group === 'archives') continue; // 1,400 posts that are never checked
      const groupDir = path.join(root, group);
      if (!fs.statSync(groupDir).isDirectory()) continue;
      for (const entry of fs.readdirSync(groupDir, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const full = path.join(entry.parentPath, entry.name);
        const rel = path.relative(root, full).replaceAll('\\', '/');
        files.set(rel, rel.endsWith('.md') ? fs.readFileSync(full, 'utf8') : null);
      }
    }
    return files;
  }

  it('from 2020 onwards follow the format', () => {
    const files = readPosts();
    expect(files.size).toBeGreaterThan(0);
    expect(formatErrors(checkPosts(files))).toBe('');
  });
});
