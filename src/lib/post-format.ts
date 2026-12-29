import path from 'node:path';
import yaml from 'js-yaml';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import type { Definition, Root } from 'mdast';

/**
 * Format checker for posts from 2020 onwards (everything outside `archives/`).
 *
 *   <group>/<dirname>/content.md              zh main file
 *   <group>/<dirname>/content.{ja,en}.md      optional translations
 *   <group>/<dirname>/assets/*                images
 *
 * Only runs in unit tests, so it may use devDependencies. Fields it does not
 * know are always allowed.
 */

const MAIN_FILE = 'content.md';
const MARKDOWN_FILES = [MAIN_FILE, 'content.ja.md', 'content.en.md'];
const ASSETS_PREFIX = './assets/';
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|svg|avif)$/i;
/** Same as the types resolveCover can use. */
const COVER_EXT = /\.(png|jpe?g|webp)$/i;
const EXTERNAL_URL = /^(https?:)?\/\//i;

const REMOVED_FIELDS: Record<string, string> = {
  tags: '請拿掉',
  author: '請拿掉',
  lastmod: '請拿掉',
  image: '請拿掉',
  images: '請拿掉',
  subtitle: '請改用 description',
};
const OPTIONAL_FIELDS = ['category', 'description', 'cover'];

/** Post files keyed by path relative to `src/content/posts`. Markdown files carry their content, others null. */
export type PostFiles = ReadonlyMap<string, string | null>;

export interface FormatError {
  file: string;
  reason: string;
}

interface PostDir {
  dir: string;
  /** Paths relative to `dir`. */
  files: Map<string, string | null>;
}

export function checkPosts(files: PostFiles): FormatError[] {
  const errors: FormatError[] = [];
  const posts = new Map<string, PostDir>();

  for (const [file, content] of files) {
    const [group, dirname, ...rest] = file.split('/');
    if (group === 'archives') continue;
    if (!dirname || rest.length === 0) {
      // Files directly under a group never become a page.
      if (file.endsWith('.md')) {
        errors.push({ file, reason: `文章要放在自己的目錄裡，檔名是 ${MAIN_FILE}` });
      }
      continue;
    }
    const dir = `${group}/${dirname}`;
    let post = posts.get(dir);
    if (!post) posts.set(dir, (post = { dir, files: new Map() }));
    post.files.set(rest.join('/'), content);
  }

  for (const post of posts.values()) errors.push(...checkPost(post));
  return errors;
}

export function formatErrors(errors: FormatError[]): string {
  return errors.map((e) => `${e.file}: ${e.reason}`).join('\n');
}

function checkPost({ dir, files }: PostDir): FormatError[] {
  const errors: FormatError[] = [];
  const names = new Set(files.keys());

  if (!names.has(MAIN_FILE)) {
    errors.push({ file: dir, reason: `缺少主檔 ${MAIN_FILE}` });
  }

  for (const [name, content] of files) {
    const reasons: string[] = [];
    if (name.endsWith('.md')) {
      if (MARKDOWN_FILES.includes(name)) {
        reasons.push(...checkMarkdown(name, content ?? '', names));
      } else {
        reasons.push(
          `主檔要叫 ${MAIN_FILE}，翻譯檔要叫 content.ja.md 或 content.en.md，不能有其他 .md 檔`,
        );
      }
    } else if (IMAGE_EXT.test(name) && !name.startsWith('assets/')) {
      reasons.push('圖片要放在 assets/');
    }
    errors.push(...reasons.map((reason) => ({ file: `${dir}/${name}`, reason })));
  }
  return errors;
}

function checkMarkdown(
  name: string,
  source: string,
  names: ReadonlySet<string>,
): string[] {
  const match = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m.exec(source);
  if (!match || match.index !== 0) return ['開頭缺少 frontmatter（用 --- 包起來）'];

  let data: unknown;
  try {
    data = yaml.load(match[1]!);
  } catch (e) {
    return [`frontmatter 不是有效的 YAML：${(e as Error).message.split('\n')[0]}`];
  }
  const fields =
    data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : {};

  return [
    ...checkFrontmatter(name === MAIN_FILE, fields),
    ...checkCover(fields['cover'], names),
    ...checkBodyImages(source.slice(match[0].length), names),
  ];
}

function isBlank(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    (typeof value === 'string' && value.trim() === '') ||
    (Array.isArray(value) && value.length === 0)
  );
}

function checkFrontmatter(isMain: boolean, data: Record<string, unknown>): string[] {
  const reasons: string[] = [];

  const required: [string, (value: unknown) => boolean, string][] = [
    ['title', (v) => typeof v === 'string', '要是文字，必要時加上引號'],
  ];
  if (isMain) {
    required.push(
      ['slug', (v) => typeof v === 'string', '要是文字，必要時加上引號'],
      ['date', isDate, '不是有效的日期'],
      [
        'categories',
        // resolveCategory() in posts.ts reads the first item and silently files anything else as tech.
        (v) => Array.isArray(v) && (v[0] === 'tech' || v[0] === 'life'),
        '要是清單，第一項是 tech 或 life，例如 [tech]',
      ],
    );
  }
  for (const [field, isValid, hint] of required) {
    if (isBlank(data[field])) reasons.push(`缺少必填欄位 ${field}`);
    else if (!isValid(data[field])) reasons.push(`欄位 ${field} ${hint}`);
  }

  for (const [field, hint] of Object.entries(REMOVED_FIELDS)) {
    if (field in data) reasons.push(`不使用欄位 ${field}，${hint}`);
  }
  for (const field of OPTIONAL_FIELDS) {
    if (field in data && isBlank(data[field])) {
      reasons.push(`欄位 ${field} 是空白的，請填寫或拿掉`);
    }
  }
  return reasons;
}

function isDate(value: unknown): boolean {
  if (typeof value !== 'string' && !(value instanceof Date)) return false;
  return !Number.isNaN(new Date(value).getTime());
}

/** `cover` is joined to the post directory as is (see resolveCover), so it is not URL-decoded. */
function checkCover(cover: unknown, names: ReadonlySet<string>): string[] {
  if (isBlank(cover)) return [];
  if (typeof cover !== 'string') return ['欄位 cover 要是圖片路徑'];
  if (!COVER_EXT.test(cover)) return [`欄位 cover 要是 png、jpg 或 webp 圖片：${cover}`];
  const reason = checkImagePath(cover, names);
  return reason ? [`欄位 cover ${reason}`] : [];
}

function checkBodyImages(body: string, names: ReadonlySet<string>): string[] {
  const reasons: string[] = [];
  const tree = unified().use(remarkParse).parse(body) as Root;

  const definitions = new Map<string, Definition>();
  visit(tree, 'definition', (node) => {
    if (!definitions.has(node.identifier)) definitions.set(node.identifier, node);
  });

  const checkUrl = (url: string) => {
    if (EXTERNAL_URL.test(url)) return;
    let decoded: string;
    try {
      decoded = decodeURI(url); // same as Astro's remarkCollectImages
    } catch {
      reasons.push(`圖片路徑的 % 編碼不正確：${url}`);
      return;
    }
    const reason = checkImagePath(decoded, names);
    if (reason) reasons.push(`圖片${reason}`);
  };

  // Code never produces these node types, so examples inside code are ignored.
  visit(tree, (node) => {
    if (node.type === 'image') {
      checkUrl(node.url);
    } else if (node.type === 'imageReference') {
      const definition = definitions.get(node.identifier);
      if (definition) checkUrl(definition.url);
    } else if (node.type === 'html') {
      const html = node.value.replace(/<!--[\s\S]*?-->/g, '');
      for (const m of html.matchAll(/<img\b[^>]*?\ssrc\s*=\s*["']?([^"'\s>]+)/gi)) {
        if (!EXTERNAL_URL.test(m[1]!)) {
          reasons.push(`圖片要用 Markdown 語法，不能用 <img>：${m[1]}`);
        }
      }
    } else if (node.type === 'text') {
      // obsidianRemark also matches node.value, so escaped embeds render as images too.
      for (const m of node.value.matchAll(/!\[\[[^\]]*\]\]/g)) {
        reasons.push(`不能用 Obsidian 圖片嵌入 ${m[0]}，請改成 ![替代文字](${ASSETS_PREFIX}檔名)`);
      }
      // Left as text by the parser, e.g. because of an unescaped space in the path.
      // Read the source, not node.value, so that an intended `\![` is not reported.
      const raw = body.slice(node.position!.start.offset, node.position!.end.offset);
      for (const m of raw.matchAll(/(?<!\\)!\[(?!\[)[^\]]*\]\([^)\n]*\)/g)) {
        reasons.push(`圖片語法不正確，會顯示成文字（路徑的空格要寫成 %20）：${m[0]}`);
      }
    }
  });
  return reasons;
}

/** Returns why a local image path is wrong, or null when it is fine. */
function checkImagePath(imagePath: string, names: ReadonlySet<string>): string | null {
  const normalized = path.posix.normalize(imagePath);
  if (!imagePath.startsWith(ASSETS_PREFIX) || !normalized.startsWith('assets/')) {
    return `要放在 assets/，路徑寫成 ${ASSETS_PREFIX}檔名：${imagePath}`;
  }
  // Compared with the listed names, so letter case matters on every OS.
  if (!names.has(normalized)) return `檔案不存在：${imagePath}`;
  return null;
}
