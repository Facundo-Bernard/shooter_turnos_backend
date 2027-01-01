import {readFileSync, readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';

const scope = ':where(.shooter-bootstrap)';
const source = fileURLToPath(new URL('./src/', import.meta.url));
const pages = ['admin/test-narrativo.html', 'demo-narrativo.html', 'admin/narrativo-presentacion.js']
  .map(path => fileURLToPath(new URL(`../../app/static/${path}`, import.meta.url)));

const scopedBootstrap = {
  postcssPlugin: 'scoped-bootstrap',
  Once(root, {result}) {
    if (!/[/\\]bootstrap[/\\]dist[/\\]css[/\\]bootstrap\.css$/.test(root.source.input.file ?? '')) return;
    const scripts = readdirSync(source, {recursive: true})
      .filter(path => /(?<!\.test)\.jsx?$/.test(path))
      .map(path => resolve(source, path));
    const files = [...scripts, ...pages];
    const tokens = new Set(files.flatMap(file => readFileSync(file, 'utf8').match(/[\w-]+/g) ?? []));
    for (const file of files) result.messages.push({type: 'dependency', plugin: 'scoped-bootstrap', file});

    // Keep Bootstrap class names complete in JSX and templates so the build can find them.
    root.walkRules(rule => {
      const selectors = rule.selectors.flatMap(selector => {
        if (selector === ':root') return [scope];
        const theme = selector.match(/^\[data-bs-theme=(?:light|dark)\]/)?.[0] ?? '';
        const suffix = selector.slice(theme.length).trimStart();
        if (theme && !suffix) return [scope + theme];
        const firstClass = suffix.match(/^\.([\w-]+)/)?.[1];
        return tokens.has(firstClass) ? [`${scope}${theme} ${suffix}`] : [];
      });
      if (selectors.length) rule.selectors = selectors;
      else rule.remove();
    });
    root.walkAtRules(rule => { if (rule.nodes?.length === 0) rule.remove(); });
  },
};

export default defineConfig({
  define: {'process.env.NODE_ENV': JSON.stringify('production')},
  css: {postcss: {plugins: [scopedBootstrap]}},
  build: {
    minify: true,
    outDir: '../../app/static/admin/grafo-editor',
    emptyOutDir: true,
    lib: {entry: 'src/main.jsx', formats: ['iife'], name: 'ShooterGraph', fileName: () => 'editor.js', cssFileName: 'editor'},
  },
});
