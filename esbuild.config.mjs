import * as esbuild from 'esbuild';
import fs from 'fs';

const isWatch = process.argv.includes('--watch');

// Build sandbox code (code.ts -> dist/code.js)
const sandboxConfig = {
  entryPoints: ['src/code.ts'],
  bundle: true,
  outfile: 'dist/code.js',
  target: 'es2020',
  format: 'iife',
};

// Build UI code (ui.ts -> dist/ui.js, then inline into ui.html)
const uiConfig = {
  entryPoints: ['src/ui.ts'],
  bundle: true,
  outfile: 'dist/ui.js',
  target: 'es2020',
  format: 'iife',
};

async function buildUI() {
  await esbuild.build(uiConfig);
  const uiJs = fs.readFileSync('dist/ui.js', 'utf8');
  const uiHtml = fs.readFileSync('src/ui.html', 'utf8');
  const inlined = uiHtml.replace(
    '<!-- INLINE_SCRIPT -->',
    `<script>${uiJs}</script>`
  );
  fs.writeFileSync('dist/ui.html', inlined);
  fs.unlinkSync('dist/ui.js');
}

async function build() {
  await esbuild.build(sandboxConfig);
  await buildUI();
  console.log('Build complete.');
}

if (isWatch) {
  const ctx1 = await esbuild.context(sandboxConfig);
  const ctx2 = await esbuild.context({
    ...uiConfig,
    plugins: [{
      name: 'inline-html',
      setup(build) {
        build.onEnd(async () => {
          try {
            const uiJs = fs.readFileSync('dist/ui.js', 'utf8');
            const uiHtml = fs.readFileSync('src/ui.html', 'utf8');
            const inlined = uiHtml.replace(
              '<!-- INLINE_SCRIPT -->',
              `<script>${uiJs}</script>`
            );
            fs.writeFileSync('dist/ui.html', inlined);
            console.log('UI rebuilt.');
          } catch (e) {
            console.error('UI inline failed:', e);
          }
        });
      }
    }]
  });
  await ctx1.watch();
  await ctx2.watch();
  console.log('Watching for changes...');
} else {
  await build();
}
