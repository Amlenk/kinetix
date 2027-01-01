import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** After a build, writes dist/sw.js with the list of files to keep for offline use. */
function offline(): Plugin {
  let out = 'dist';
  return {
    name: 'kinetix-offline',
    apply: 'build',
    configResolved(config) {
      out = join(config.root, config.build.outDir);
    },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== 'sw.js')
        .map((f) => relative(out, join(f.parentPath, f.name)).split(sep).join('/'))
        .sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(join(out, f)));
      const template = readFileSync(join(import.meta.dirname, 'src/sw.template.js'), 'utf8');
      hash.update(template);
      writeFileSync(
        join(out, 'sw.js'),
        template.replace('__VERSION__', () => hash.digest('hex').slice(0, 12)).replace('__FILES__', () => JSON.stringify(files.map((f) => `./${f}`), null, 2)),
      );
    },
  };
}

/** The dev server injects inline scripts that the page's security policy rightly blocks, so it applies to builds only. */
function policyInBuildsOnly(): Plugin {
  return {
    name: 'kinetix-policy',
    apply: 'serve',
    transformIndexHtml: (html) => html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, ''),
  };
}

// `base: './'` makes every asset URL relative, so the build works at
// https://user.github.io/any-repo-name/ without further configuration.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), offline(), policyInBuildsOnly()],
  // The USDA food list is one big file on purpose. It loads only when food search opens.
  build: { target: 'es2022', chunkSizeWarningLimit: 700 },
});
