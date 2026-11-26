import { existsSync } from 'node:fs';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { getAllApps } from '../src/data/apps';

const root = fileURLToPath(new URL('../', import.meta.url));
const iconsDirectory = process.env.ICONAURA_ICON_DIR || path.join(root, 'src/assets/icons');
const size = 96;
const source = await readFile(path.join(root, 'src/data/app-icons.ts'), 'utf8');
const imports = Object.fromEntries(
  Array.from(source.matchAll(/import (\w+) from '\.\.\/assets\/icons\/([^']+\.svg)';/g), ([, name, file]) => [name, file]),
);
const icons = Object.fromEntries(Array.from(source.matchAll(/^  (?:'([^']+)'|([\w-]+)): (?:(\w+)|require\('\.\.\/assets\/icons\/([^']+\.svg)'\)),/gm),
  ([, quoted, bare, component, file]) => [quoted || bare, file || imports[component]]));

const brandFile = path.join(root, 'src/data/furBrandColors.json');
const slug = (title: string) => title.toLowerCase().normalize('NFD')
  .replace(/\+/g, 'plus').replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');

if (process.argv[2]) {
  // Brand hex values are from https://github.com/simple-icons/simple-icons/blob/develop/data/simple-icons.json .
  const rows = JSON.parse(await readFile(process.argv[2], 'utf8'));
  const official: Record<string, string> = Object.fromEntries(rows.map(
    (row: { title: string; slug?: string; hex: string }) => [row.slug || slug(row.title), '#' + row.hex],
  ));
  const colors = Object.fromEntries(getAllApps().flatMap(app => {
    const file = icons[app.id];
    const key = file?.match(/^simple-icons--(.+)\.svg$/)?.[1];
    return key && official[key] ? [[app.id, official[key]]] : [];
  }));
  await writeFile(brandFile, JSON.stringify(colors, null, 2) + '\n');
}

const brandColors: Record<string, string> = JSON.parse(await readFile(brandFile, 'utf8'));
const curated: Record<string, { icon: string; background: string }> = {
  spotify: { icon: '#1DB954', background: '#191414' },
  whatsapp: { icon: '#FFFFFF', background: '#25D366' },
  youtube: { icon: '#FFFFFF', background: '#FF0000' },
  instagram: { icon: '#FFFFFF', background: '#C13584' },
  facebook: { icon: '#FFFFFF', background: '#1877F2' },
  snapchat: { icon: '#171717', background: '#FFFC00' },
  netflix: { icon: '#E50914', background: '#141414' },
  tiktok: { icon: '#FFFFFF', background: '#171717' },
  paypal: { icon: '#003087', background: '#EAF3FC' },
  gmail: { icon: '#EA4335', background: '#F5F3F1' },
  clock: { icon: '#FFFFFF', background: '#273247' },
  camera: { icon: '#FFFFFF', background: '#414854' },
  calculator: { icon: '#FFFFFF', background: '#525A6A' },
  contacts: { icon: '#FFFFFF', background: '#8C5A40' },
  files: { icon: '#FFFFFF', background: '#2563B8' },
  gallery: { icon: '#FFFFFF', background: '#B43C68' },
  messages: { icon: '#FFFFFF', background: '#2563B8' },
  music: { icon: '#FFFFFF', background: '#C92F61' },
  notes: { icon: '#32333A', background: '#F8D960' },
  phone: { icon: '#FFFFFF', background: '#1B954F' },
  settings: { icon: '#FFFFFF', background: '#545F71' },
  weather: { icon: '#FFFFFF', background: '#2868A4' },
};

function palette(appId: string, fallback: string) {
  if (curated[appId]) return curated[appId];
  const background = fallback !== '#000000' ? fallback : brandColors[appId] || '#46566D';
  const number = Number.parseInt(background.slice(1), 16);
  const channels = [number >> 16, number >> 8 & 255, number & 255].map(value => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  return { background, icon: luminance > 0.50 ? '#171717' : '#FFFFFF' };
}

function compressMask(alpha: Buffer): string {
  const runs: number[] = [];
  for (let start = 0; start < alpha.length;) {
    const step = Math.round(alpha[start] / 17);
    let end = start + 1;
    while (end < alpha.length && end - start < 16 && Math.round(alpha[end] / 17) === step) end++;
    runs.push((step << 4) | (end - start - 1));
    start = end;
  }
  return Buffer.from(runs).toString('base64');
}

async function mask(svg: string) {
  const contents = (await readFile(svg, 'utf8')).replace(/(width|height)="1em"/g, '$1="256"');
  const cropped = await sharp(Buffer.from(contents), { density: 144 }).ensureAlpha().trim({ background: '#00000000' }).png().toBuffer();
  const { data, info } = await sharp(cropped)
    .resize(Math.round(size * 0.665), Math.round(size * 0.665), { fit: 'inside' })
    .extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
  const pixels = Buffer.alloc(size * size);
  const x = Math.floor((size - info.width) / 2);
  const y = Math.floor((size - info.height) / 2);
  for (let row = 0; row < info.height; row++) {
    data.copy(pixels, (y + row) * size + x, row * info.width, (row + 1) * info.width);
  }
  return compressMask(pixels);
}

const entries = await Promise.all(getAllApps().map(async app => {
  if (!icons[app.id]) throw new Error(`Missing SVG mapping for ${app.id}`);
  const file = app.id === 'facebook'
    ? path.join(root, 'src/assets/icons/fur-facebook.svg')
    : path.join(iconsDirectory, icons[app.id]);
  return [app.id, { name: app.name, ...palette(app.id, app.icon.fallbackColor), mask: await mask(file) }] as const;
}));
const catalogFile = path.join(root, 'src/data/furCatalog.json');
await writeFile(catalogFile, '{\n' + entries.map(([id, item]) => `  ${JSON.stringify(id)}:${JSON.stringify(item)}`).join(',\n') + '\n}\n');

const adminPublic = process.env.ICONAURA_ADMIN_PUBLIC || path.resolve(root, '../IconAuraAdmin/public');
if (existsSync(adminPublic)) {
  await copyFile(catalogFile, path.join(adminPublic, 'fur-catalog.json'));
  const manifest = getAllApps().map(({ id, name, packageName, packageAlternatives }) => ({
    id, name, packageName, packageAlternatives: Object.values(packageAlternatives ?? {}),
  }));
  await writeFile(path.join(adminPublic, 'bundled-icons.json'),
    '[\n' + manifest.map(app => '  ' + JSON.stringify(app)).join(',\n') + '\n]\n');
  await copyFile(path.join(root, 'src/data/furRenderer.js'), path.join(adminPublic, 'fur-renderer.js'));
}
console.log(`Built fur palettes and SVG masks for ${entries.length} apps.`);
