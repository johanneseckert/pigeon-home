import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/** Licence texts that have to travel with the site. */
const licences = {
  name: 'licences',
  generateBundle() {
    const text = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').trim(), mit = text('node_modules/three/LICENSE').replace(/^[\s\S]*?(?=Permission is hereby granted)/, '');
    const parts = [
      ['three.js', text('node_modules/three/LICENSE')],
      ['Minimal AgX Implementation (tone mapping)', `The MIT License\n\nCopyright (c) 2024 Missing Deadlines (Benjamin Wrensch)\n\n${mit}`],
      ...['jost', 'overpass', 'stardos-stencil'].map((f) => [`Typeface: ${f}`, text(`node_modules/@fontsource/${f}/LICENSE`)]),
    ];
    this.emitFile({ type: 'asset', fileName: 'licenses.md', source: parts.map(([name, body]) => `# ${name}\n\n${body}\n`).join('\n') });
  },
};

export default defineConfig({
  base: './',
  plugins: [licences],
  server: { port: 5178, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
