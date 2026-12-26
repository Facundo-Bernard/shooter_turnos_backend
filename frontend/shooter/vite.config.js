import {defineConfig} from 'vite';
export default defineConfig({
  define: {'process.env.NODE_ENV': JSON.stringify('production')},
  build: {
    minify: true,
    outDir: '../../app/static/admin/grafo-editor',
    emptyOutDir: true,
    lib: {entry: 'src/main.jsx', formats: ['iife'], name: 'ShooterGraph', fileName: () => 'editor.js', cssFileName: 'editor'},
  },
});
