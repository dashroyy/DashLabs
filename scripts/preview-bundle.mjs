// Turns the built site (dist/) into a copy that works from any folder, for
// showing it somewhere that isn't its own domain (e.g. a private hosted preview).
//   npm run build && npm run preview:bundle     → .preview/
//
// The real site uses addresses from the root ("/shop/"), which only work at the
// top of a domain. Here every link becomes relative and names its index.html.
// Previews are kept out of search engines, and the page's own security policy
// is dropped because the preview host applies its own. dist/ is not changed.
import { cpSync, readFileSync, writeFileSync, rmSync, readdirSync, existsSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';

const OUT = '.preview';
if (!existsSync('dist/index.html')) throw new Error('Build first: npm run build');
rmSync(OUT, { recursive: true, force: true });
cpSync('dist', OUT, { recursive: true });

const files = readdirSync(OUT, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => join(f.parentPath, f.name));

/** "/shop/?c=x" → "shop/index.html?c=x"; "/og.png" → "og.png" */
const target = (url) => {
  const [, path, tail] = /^\/([^?#]*)(.*)$/s.exec(url);
  return (path === '' || path.endsWith('/') ? `${path}index.html` : path) + tail;
};

/** Links and files named in scripts; always in template strings after minifying. */
const scriptLinks = (js) =>
  js.replace(/([`"])\/((?:shop|custom|cart|learn|saved|faq|gifts|lab|about|policies)\/(?:[\w-]+\/|\$\{[^{}]*\}\/)*)(?=[?#`"])/g, '$1${self.__root}$2index.html')
    .replace(/`\/(fonts|thumbs)\//g, '`${self.__root}$1/');

for (const f of files) {
  if (f.endsWith('.html')) {
    const up = relative(dirname(f), OUT);
    const root = up ? `${up.replaceAll('\\', '/')}/` : './';
    let s = readFileSync(f, 'utf8');
    s = s.replace(/<meta http-equiv="content-security-policy"[^>]*>/i, '');
    s = s.replace(/\b(href|src|poster)="(\/(?!\/)[^"]*)"/g, (_, a, u) => `${a}="${root}${target(u)}"`);
    s = s.replace(/\b(srcset|imagesrcset)="([^"]*)"/g, (_, a, v) => `${a}="${v.replace(/(^|,\s*)\/(?!\/)/g, `$1${root}`)}"`);
    s = s.replace(/url\((["']?)\/(?!\/)/g, `url($1${root}`);
    // links inside the page's JSON data (search index, popular searches)
    s = s.replace(/"h":"(\/[^"]*)"/g, (_, u) => `"h":"${root}${target(u)}"`);
    s = s.replace(/<head>/, `<head><meta name="robots" content="noindex"><script>self.__root=new URL(${JSON.stringify(root)},document.baseURI).href</script>`);
    s = s.replace(/(<script(?![^>]*json)[^>]*>)([\s\S]*?)(<\/script>)/g, (_, a, js, z) => a + scriptLinks(js) + z);
    writeFileSync(f, s);
  } else if (f.endsWith('.css')) {
    // stylesheets sit in _astro/ beside the fonts they load
    writeFileSync(f, readFileSync(f, 'utf8').replace(/url\((["']?)\/_astro\//g, 'url($1'));
  } else if (f.endsWith('.js')) {
    let s = readFileSync(f, 'utf8');
    // code-split chunks: the loader prefixes them with the site root
    s = s.replace(/return`\/`\+(\w+)/g, 'return self.__root+$1');
    s = scriptLinks(s);
    writeFileSync(f, s);
  }
}

// anything still pointing at the root would break in a preview
const left = files
  .filter((f) => /\.(html|js|css)$/.test(f))
  .flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/(?:href|src)="\/(?!\/)[^"]*"|url\(["']?\/(?!\/)[^)]*|[`"]\/(?:shop|custom|cart|learn|_astro|fonts|thumbs)\/[^`"]*/g)].map((m) => `${f}: ${m[0].slice(0, 80)}`));
if (left.length) {
  console.error('Root links left:\n' + left.join('\n'));
  process.exit(1);
}
console.log(`Preview copy ready in ${OUT}/ (${files.length} files)`);
