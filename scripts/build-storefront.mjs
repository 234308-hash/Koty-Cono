// Publish only the storefront and the Scoop Quest arcade.
import{mkdirSync,copyFileSync,cpSync}from'node:fs';import{fileURLToPath}from'node:url';import path from'node:path';
const root=path.resolve(fileURLToPath(new URL('../',import.meta.url))),out=path.join(root,'public-site');mkdirSync(out,{recursive:true});
for(const name of ['index.html','styles.css','cinematic.css','store.js','app.js','cinematic.js','customer-data-config.js','customer-data.js','customer-data.css'])copyFileSync(path.join(root,name),path.join(out,name));
cpSync(path.join(root,'assets'),path.join(out,'assets'),{recursive:true});
const arcadeOut = path.join(out, 'play');
mkdirSync(arcadeOut, { recursive: true });
for (const name of ['index.html', 'game.css', 'game.mjs', 'engine.mjs', 'art.mjs', 'audio.mjs', 'locale.mjs', 'admin.html', 'admin.mjs', 'admin.css', 'checkout.js', 'promo.css']) {
  copyFileSync(path.join(root, 'arcade', name), path.join(arcadeOut, name));
}

const fontsOut = path.join(arcadeOut, 'fonts');
mkdirSync(fontsOut, { recursive: true });
const fonts = [
  ['@fontsource/press-start-2p', 'press-start-2p-latin-400-normal.woff2', 'arcade-pixel.woff2'],
  ['@fontsource-variable/noto-sans', 'noto-sans-latin-wght-normal.woff2', 'arcade-sans.woff2'],
  ['@fontsource-variable/noto-sans-arabic', 'noto-sans-arabic-arabic-wght-normal.woff2', 'arcade-arabic.woff2']
];
for (const [packageName, sourceName, publicName] of fonts) {
  const directory = path.join(root, 'node_modules', packageName);
  copyFileSync(path.join(directory, 'files', sourceName), path.join(fontsOut, publicName));
  copyFileSync(path.join(directory, 'LICENSE'), path.join(fontsOut, publicName.replace('.woff2', '.LICENSE.txt')));
}
console.log('Built the storefront and Scoop Quest with a strict public-file allowlist.');
