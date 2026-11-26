/* Shared by the mobile app and the admin preview. Refresh the admin copy with scripts/build-fur-catalog.mts. */
(function (root, factory) {
  const renderer = factory();
  if (typeof module === 'object' && module.exports) module.exports = renderer;
  else root.IconAuraFur = renderer;
})(globalThis, function () {
  const maskSize = 96;
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const textures = new Map();

  function validColor(value) {
    return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
  }

  function getPalette(entry, override) {
    return {
      icon: validColor(override?.icon) ? override.icon : entry?.icon ?? '#FFFFFF',
      background: validColor(override?.background) ? override.background : entry?.background ?? '#46566D',
    };
  }

  function base64(bytes) {
    let result = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const a = bytes[i], b = bytes[i + 1] ?? 0, c = bytes[i + 2] ?? 0;
      result += alphabet[a >> 2] + alphabet[(a & 3) << 4 | b >> 4]
        + (i + 1 < bytes.length ? alphabet[(b & 15) << 2 | c >> 6] : '=')
        + (i + 2 < bytes.length ? alphabet[c & 63] : '=');
    }
    return result;
  }

  function decodeMask(encoded) {
    const coverage = new Uint8Array(maskSize * maskSize);
    let buffer = 0;
    let bits = 0;
    let offset = 0;
    for (const char of encoded) {
      if (char === '=') break;
      buffer = (buffer << 6) | alphabet.indexOf(char);
      bits += 6;
      if (bits < 8) continue;
      bits -= 8;
      const run = buffer >> bits & 255;
      const end = offset + (run & 15) + 1;
      coverage.fill((run >> 4) * 17, offset, end);
      offset = end;
    }
    return coverage;
  }

  function scaleIconMask(mask, percent) {
    if (percent === 100 || !Number.isFinite(percent)) return mask;
    const scale = Math.min(130, Math.max(60, percent)) / 100;
    const source = decodeMask(mask);
    const runs = [];
    let previous = -1;
    let count = 0;
    const center = (maskSize - 1) / 2;
    for (let y = 0; y < maskSize; y++) {
      const sy = (y - center) / scale + center;
      const iy = Math.floor(sy);
      const fy = sy - iy;
      for (let x = 0; x < maskSize; x++) {
        const sx = (x - center) / scale + center;
        const ix = Math.floor(sx);
        const fx = sx - ix;
        let level = 0;
        if (ix >= 0 && ix < maskSize - 1 && iy >= 0 && iy < maskSize - 1) {
          const i = iy * maskSize + ix;
          const top = source[i] * (1 - fx) + source[i + 1] * fx;
          const bottom = source[i + maskSize] * (1 - fx) + source[i + maskSize + 1] * fx;
          level = Math.round((top * (1 - fy) + bottom * fy) / 17);
        }
        if (level !== previous || count === 16) {
          if (count) runs.push((previous << 4) | (count - 1));
          previous = level;
          count = 0;
        }
        count++;
      }
    }
    runs.push((previous << 4) | (count - 1));
    return base64(runs);
  }

  function color(hex) {
    const number = parseInt(hex.slice(1), 16);
    return [number >> 16, number >> 8 & 255, number & 255];
  }

  function tone(channel, light) {
    return light < 1 ? channel * Math.max(0, light)
      : channel + (255 - channel) * Math.min(0.85, (light - 1) * 1.25);
  }

  function randomSequence() {
    let seed = 0x6d2b79f5;
    return () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0) / 0x100000000;
    };
  }

  function noiseField(random) {
    const grid = Float32Array.from({ length: 100 * 100 }, random);
    return (x, y, scale) => {
      const u = x / scale, v = y / scale;
      const i = Math.floor(u), j = Math.floor(v);
      const tx = u - i, ty = v - j;
      const a = tx * tx * (3 - 2 * tx), b = ty * ty * (3 - 2 * ty);
      const row = j * 100 + i;
      return (grid[row] * (1 - a) + grid[row + 1] * a) * (1 - b)
        + (grid[row + 100] * (1 - a) + grid[row + 101] * a) * b;
    };
  }

  function tileDistance(x, y, half, radius) {
    const dx = Math.abs(x) - half + radius;
    const dy = Math.abs(y) - half + radius;
    return radius - Math.hypot(Math.max(0, dx), Math.max(0, dy)) - Math.min(0, Math.max(dx, dy));
  }

  function makeTexture(size, shape) {
    const random = randomSequence();
    const noise = noiseField(random);
    const scale = size / 384;
    const half = size * (shape === 'widget' ? 0.52 : 0.466);
    const radius = shape === 'widget' ? 0 : size * (shape === 'square' ? 0.115 : 0.22);
    const base = new Float32Array(size * size);
    const alpha = new Float32Array(size * size);
    const cloth = new Float32Array(size * size);
    const edge = (x, y) => tileDistance(x - size * 0.5, y - size * 0.5, half, radius);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const d = edge(x, y);
        if (d > -1) {
          const shoulder = Math.exp(-Math.max(0, d) / (24 * scale));
          const edgeLight = (edge(x + 1, y + 1) - edge(x - 1, y - 1)) * 0.18;
          const grain = noise(x / scale, y / scale, 15) * 0.17;
          base[i] = 0.69 + (1 - (x * 0.35 + y * 0.65) / size) * 0.25 + grain
            + shoulder * (edgeLight - 0.28);
          alpha[i] = Math.min(1, 1 + d);
        }
        cloth[i] = 0.75 + (noise(x / scale, y / scale, 9) - 0.5) * 0.18
          + random() * 0.09;
      }
    }

    function stamp(field, opacity, x, y, light, strength) {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      if (ix < 0 || iy < 0 || ix >= size - 1 || iy >= size - 1) return;
      const fx = x - ix, fy = y - iy;
      const i = iy * size + ix;
      blend(i, (1 - fx) * (1 - fy));
      blend(i + 1, fx * (1 - fy));
      blend(i + size, (1 - fx) * fy);
      blend(i + size + 1, fx * fy);

      function blend(index, weight) {
        const a = strength * weight;
        if (a <= 0) return;
        if (opacity) {
          const old = opacity[index] * (1 - a);
          opacity[index] = old + a;
          field[index] = (field[index] * old + light * a) / opacity[index];
        } else {
          field[index] += (light - field[index]) * a;
        }
      }
    }

    function fibers(isCloth, fine) {
      const step = Math.max(0.7, scale * (isCloth ? 1.25 : fine ? 1.45 : 2.15));
      for (let row = size - 3; row >= 2; row -= step) {
        for (let column = 2; column < size - 2; column += step) {
          const x = column + random() * step;
          const y = row + random() * step;
          const d = edge(x, y);
          if (!isCloth && d < 0) continue;

          const tufts = noise(x / scale, y / scale, 11);
          const grain = noise(x / scale, y / scale, 31);
          const curl = noise(x / scale, y / scale, 5);
          const seed = random();
          const flow = (x / size - 0.5) * 1.05 + (grain - 0.5) * 1.85 + (tufts - 0.5) * 1.6;
          const rim = Math.max(0, 1 - d / (30 * scale));
          const edgeWeight = isCloth ? 0 : rim * 0.9;
          const dx = Math.sin(flow) + (edge(x - 1, y) - edge(x + 1, y)) * edgeWeight;
          const dy = Math.cos(flow) + (edge(x, y - 1) - edge(x, y + 1)) * edgeWeight * 1.25;
          const norm = Math.max(0.05, Math.hypot(dx, dy));
          const taper = 0.42 + Math.min(0.58, d / (22 * scale));
          const length = scale * (isCloth ? 2 + seed * 5 : ((fine ? 2 : 6) + seed * 11 + tufts * 8) * taper);
          const bend = (curl - 0.45 + (random() - 0.5) * 0.37) * length * 0.7;
          const pileLight = (-dx * 0.25 + dy * 0.10) / norm;
          const light = isCloth ? 0.70 + seed * 0.38 + pileLight
            : 0.48 + (1 - y / size) * 0.31 + tufts * 0.28 + (seed - 0.5) * 0.58
              + pileLight + rim * (0.20 - 0.36 * y / size);
          const stamps = Math.max(2, Math.ceil(length * 1.3));
          for (let k = 0; k <= stamps; k++) {
            const t = k / stamps;
            const sx = x + dx / norm * length * t - dy / norm * bend * t * t;
            const sy = y + dy / norm * length * t + dx / norm * bend * t * t;
            const strength = (1 - t * 0.48) * (fine ? 0.48 : 0.60);
            if (!fine && !isCloth) {
              stamp(base, alpha, sx + scale * 1.1, sy + scale * 1.7, light * 0.58, strength * 0.55);
            }
            const strandLight = light * (0.67 + 0.45 * t) + Math.sin(Math.PI * t) * 0.12;
            stamp(isCloth ? cloth : base, isCloth ? null : alpha, sx, sy, strandLight, strength);
          }
        }
      }
    }

    fibers(false, false);
    fibers(false, true);
    fibers(true, true);
    return { base, alpha, cloth };
  }

  function logoCoverage(encoded, size, zoom = 0.8) {
    const mask = decodeMask(encoded);
    const coverage = new Uint8Array(size * size);
    for (let y = 0; y < size; y++) {
      const v = (y + 0.5 - size / 2) * maskSize / (size * zoom) + (maskSize - 1) / 2;
      if (v < 0 || v > maskSize - 1) continue;
      const iy = Math.min(maskSize - 2, Math.floor(v)), fy = Math.min(1, v - iy);
      for (let x = 0; x < size; x++) {
        const u = (x + 0.5 - size / 2) * maskSize / (size * zoom) + (maskSize - 1) / 2;
        if (u < 0 || u > maskSize - 1) continue;
        const ix = Math.min(maskSize - 2, Math.floor(u)), fx = Math.min(1, u - ix);
        const i = iy * maskSize + ix;
        const top = mask[i] * (1 - fx) + mask[i + 1] * fx;
        const bottom = mask[i + maskSize] * (1 - fx) + mask[i + maskSize + 1] * fx;
        coverage[y * size + x] = Math.round(top * (1 - fy) + bottom * fy);
      }
    }
    return coverage;
  }

  function distanceTo(coverage, size, inside) {
    const distances = Float32Array.from(coverage, value => (value > 127) === inside ? 0 : size);
    const diagonal = Math.SQRT2;
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const i = y * size + x;
        distances[i] = Math.min(distances[i], distances[i - 1] + 1, distances[i - size] + 1,
          distances[i - size - 1] + diagonal, distances[i - size + 1] + diagonal);
      }
    }
    for (let y = size - 2; y >= 1; y--) {
      for (let x = size - 2; x >= 1; x--) {
        const i = y * size + x;
        distances[i] = Math.min(distances[i], distances[i + 1] + 1, distances[i + size] + 1,
          distances[i + size - 1] + diagonal, distances[i + size + 1] + diagonal);
      }
    }
    return distances;
  }

  function getTexture(size, shape) {
    const key = size + '-' + shape;
    if (!textures.has(key)) textures.set(key, makeTexture(size, shape));
    return textures.get(key);
  }

  function pileLighting(inner, outer, index, x, y, size, scale) {
    const left = index - Number(x > 0), right = index + Number(x < size - 1);
    const above = Math.max(0, index - size), below = Math.min(inner.length - 1, index + size);
    const dx = inner[right] - outer[right] - inner[left] + outer[left];
    const dy = inner[below] - outer[below] - inner[above] + outer[above];
    const light = Math.max(-1, Math.min(1, dx * 0.28 + dy * 0.42));
    const shoulder = Math.exp(-inner[index] / (9 * scale));
    return (1 - (x * 0.35 + y * 0.65) / size) * 0.22 + shoulder * (light * 0.34 - 0.19);
  }

  function looseFibers(distance, scale, random) {
    if (distance >= 3.6 * scale) return 0;
    const reach = 1 - distance / (3.6 * scale);
    return reach * reach * random() * 0.72;
  }

  function render(entry, palette, size, shape = 'round', layers = { icon: true, background: true }) {
    // The browser also previews individual layers.
    if (layers === 'icon' && entry) return renderLogo(entry, palette.icon, size, 'fur');
    if (layers === 'both') layers = { icon: true, background: true };
    if (layers === 'background' || layers === 'icon') {
      const { base, alpha, cloth } = getTexture(size, shape);
      const isBackground = layers === 'background';
      const tint = color(isBackground ? palette.background : palette.icon);
      const pixels = new Uint8ClampedArray(size * size * 4);
      for (let i = 0; i < alpha.length; i++) {
        const p = i * 4;
        const light = isBackground ? base[i] : cloth[i] + 0.08;
        for (let channel = 0; channel < 3; channel++) pixels[p + channel] = tone(tint[channel], light);
        pixels[p + 3] = isBackground ? alpha[i] * 255 : 255;
      }
      return pixels;
    }
    const { base, alpha, cloth } = getTexture(size, shape);
    const coverage = logoCoverage(entry.mask, size);
    const inner = layers.icon ? distanceTo(coverage, size, false) : null;
    const outer = layers.icon ? distanceTo(coverage, size, true) : null;
    const tile = color(palette.background), logo = color(palette.icon);
    const pixels = new Uint8ClampedArray(size * size * 4);
    const scale = size / 384;
    const half = size * (shape === 'widget' ? 0.52 : 0.466);
    const radius = shape === 'widget' ? 0 : size * (shape === 'square' ? 0.115 : 0.22);
    const shadowX = Math.max(1, Math.round(4 * scale));
    const shadowY = Math.max(1, Math.round(7 * scale));
    const random = randomSequence();

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const opacity = layers.background ? alpha[i] : Math.max(0, Math.min(1,
          1 + tileDistance(x - size * 0.5, y - size * 0.5, half, radius)));
        if (!opacity) continue;
        const p = i * 4;
        let tileLight = layers.background ? base[i] : 1;
        let logoLight = 1;
        let mark = coverage[i] / 255;
        if (inner && outer) {
          const cast = outer[Math.max(0, y - shadowY) * size + Math.max(0, x - shadowX)];
          const contact = Math.exp(-outer[i] / (2.5 * scale)) * 0.25;
          const shadow = Math.exp(-cast / (6.5 * scale)) * 0.30;
          tileLight *= (1 - contact) * (1 - shadow);
          mark = Math.max(mark, looseFibers(outer[i], scale, random));
          logoLight = cloth[i] + pileLighting(inner, outer, i, x, y, size, scale);
        }

        for (let channel = 0; channel < 3; channel++) {
          pixels[p + channel] = tone(tile[channel], tileLight) * (1 - mark)
            + tone(logo[channel], logoLight) * mark;
        }
        pixels[p + 3] = opacity * 255;
      }
    }
    return pixels;
  }

  function publishedLogoPaths(mask) {
    const alpha = decodeMask(mask);
    const paths = Array(16).fill('');
    for (let y = 0; y < maskSize; y++) {
      for (let x = 0; x < maskSize;) {
        const level = alpha[y * maskSize + x] / 17;
        let end = x + 1;
        while (end < maskSize && alpha[y * maskSize + end] / 17 === level) end++;
        if (level) paths[level] += `M${x} ${y}h${end - x}v1H${x}z`;
        x = end;
      }
    }
    return paths;
  }

  function renderLogo(entry, hex, size, style) {
    const coverage = logoCoverage(entry.mask, size, style === 'fur' ? 0.8 : 0.9);
    if (style === 'plain') {
      const pixels = new Uint8ClampedArray(size * size * 4);
      const rgb = color(hex);
      for (let i = 0; i < coverage.length; i++) {
        const offset = i * 4;
        pixels.set(rgb, offset);
        pixels[offset + 3] = coverage[i];
      }
      return pixels;
    }
    const outer = distanceTo(coverage, size, true);
    const scale = size / 384;
    const pixels = new Uint8ClampedArray(size * size * 4);
    const rgb = color(hex);
    const neon = style === 'neon';
    const glass = style === 'glass';
    const cloth = neon || glass ? null : getTexture(size, 'round').cloth;
    const inner = neon ? null : distanceTo(coverage, size, false);
    const random = randomSequence();

    for (let i = 0; i < coverage.length; i++) {
      const mask = coverage[i] / 255;
      let opacity;
      let light = 1;
      if (neon) {
        const distance = outer[i] / scale;
        const ring = Math.max(0, Math.min(1, (5 - distance) * scale));
        const glow = 0.58 * Math.exp(-((Math.max(0, distance - 3) / 8) ** 2));
        opacity = Math.max(ring, glow) * (1 - mask);
      } else if (glass) {
        const height = Math.floor(i / size) / size;
        const rim = Math.exp(-inner[i] / (4 * scale));
        const topEdge = Math.max(0, 1 - inner[Math.max(0, i - size)] / (3 * scale));
        opacity = mask * (0.16 + 0.24 * (1 - height) + rim * (0.12 + 0.24 * topEdge));
      } else {
        light = cloth[i] + pileLighting(inner, outer, i, i % size, Math.floor(i / size), size, scale);
        opacity = Math.max(mask, looseFibers(outer[i], scale, random));
      }
      if (opacity <= 0) continue;
      const offset = i * 4;
      for (let channel = 0; channel < 3; channel++) {
        pixels[offset + channel] = tone(rgb[channel], light);
      }
      pixels[offset + 3] = opacity * 255;
    }
    return pixels;
  }

  function clayLight(distance, bevel, dx, dy) {
    // A quarter-round profile turns the flat face down into the sidewall.
    const t = 1 - Math.max(0, Math.min(1, distance / bevel));
    const face = Math.sqrt(1 - 0.86 * t * t);
    const diffusion = Math.max(0, 0.86 * face + t * (dx * 0.17 + dy * 0.33));
    return 0.60 + diffusion * 0.47;
  }

  function leatherLight(x, y, size, cells) {
    const u = x / size * cells, v = y / size * (cells + 1);
    // Uneven columns and gently meandering rows keep the rectangular belly scales organic.
    const warpedY = v + 0.13 * Math.sin(u * 0.86 + v * 0.62)
      + 0.11 * Math.sin(u * 1.58 - v * 0.41) + 0.17 * Math.sin(v * 1.26);
    const warpedX = u + 0.22 * Math.sin(u * 1.24 + v * 0.53)
      + 0.19 * Math.sin(v * 1.17) + 0.085 * Math.sin(v * 2.87 + u * 0.61);
    const column = Math.floor(warpedX), row = Math.floor(warpedY);
    const fx = warpedX - column - 0.5, fy = warpedY - row - 0.5;
    const rounding = 0.095 + 0.026 * Math.sin(column * 1.74 + row * 2.17);
    const inset = tileDistance(fx, fy, 0.483, rounding);
    const footprint = Math.max(0.016, (cells + 1) / size * 0.42);
    const face = Math.max(0, Math.min(1, (inset + footprint * 0.3) / footprint));
    const pigment = 0.95 + 0.046 * Math.sin(column * 4.36 + row * 2.51);
    const ridge = Math.exp(-(((inset - 0.030) / (0.028 + footprint * 0.36)) ** 2));
    const facing = Math.max(0, 0.33 - fx * 0.87 - fy * 1.0);
    const reflection = Math.exp(-(((fx + 0.16) / 0.39) ** 4 + ((fy + 0.19) / 0.24) ** 4));
    return 0.49 + face * (pigment - 0.49 + ridge * facing * 0.37
      + reflection * (0.025 + studioLight(x, y, size) * 0.37));
  }

  function studioLight(x, y, size) {
    const u = x / size, v = y / size;
    const panel = Math.exp(-(((u - 0.26) / 0.50) ** 4 + ((v - 0.105 - 0.10 * u) / 0.12) ** 2));
    const fill = Math.exp(-(((u - 0.14) / 0.085) ** 2 + ((v - 0.39) / 0.42) ** 4));
    return 0.82 * panel + 0.24 * fill;
  }

  function leatherBinding(distance, scale) {
    const depth = distance / scale;
    const groove = Math.exp(-(((depth - 13) / 2.1) ** 2));
    const piping = Math.exp(-(((depth - 7) / 2.2) ** 2));
    return piping * 0.23 - groove * 0.14;
  }

  function paperFacets(size, divisions, seed) {
    const random = randomSequence();
    for (let i = 0; i < seed; i++) random();
    const stride = divisions + 4;
    const height = Float32Array.from({ length: stride * stride }, () => random() - 0.5);
    const folds = Float32Array.from({ length: stride * stride }, random);
    return (x, y) => {
      const u = x / size * divisions + 1;
      const v = y / size * divisions + 1;
      const warpedX = u + 0.26 * Math.sin(v * 1.75 + u * 0.6);
      const warpedY = v + 0.22 * Math.sin(u * 1.51 - v * 0.63);
      const column = Math.floor(warpedX), row = Math.floor(warpedY);
      const fx = warpedX - column, fy = warpedY - row;
      const i = row * stride + column;
      const a = height[i], b = height[i + 1], c = height[i + stride], d = height[i + stride + 1];
      const forward = folds[i] > 0.5;
      const upper = forward ? fx >= fy : fx + fy <= 1;
      const dx = upper ? b - a : d - c;
      const dy = forward ? (upper ? d - b : c - a) : (upper ? c - a : d - b);
      const crease = (upper ? folds[i + 1] : folds[i + stride]) - 0.5;
      return 0.94 + dx * 0.32 + dy * 0.39 + crease * 0.14;
    };
  }

  function renderPaperOverlay(size, layer) {
    const icon = layer === 'icon';
    const facets = paperFacets(size, 5, icon ? 41 : 12);
    const pixels = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const light = facets(x, y) - 1;
        const offset = (y * size + x) * 4;
        const shade = light > 0 ? 255 : 0;
        pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = shade;
        pixels[offset + 3] = Math.min(0.53, Math.abs(light) * 1.15) * 255;
      }
    }
    return pixels;
  }

  function renderClay(entry, palette, size, shape = 'round', layers = { icon: true, background: true }, leather, part, origami) {
    const coverage = part === 'background' ? null : logoCoverage(entry.mask, size, 0.88);
    const inner = layers.icon && coverage ? distanceTo(coverage, size, false) : null;
    const outer = layers.icon && coverage ? distanceTo(coverage, size, true) : null;
    const pixels = new Uint8ClampedArray(size * size * 4);
    const tile = color(palette.background), logo = color(palette.icon);
    const scale = size / 384;
    const fullBleed = shape === 'widget';
    const half = size * (fullBleed ? 0.53 : 0.458);
    const radius = fullBleed ? 0 : size * (origami?.background ? 0.10 : shape === 'square' ? 0.11 : 0.24);
    const liftX = Math.max(1, Math.round(2 * scale));
    const liftY = Math.max(1, Math.round(5 * scale));
    const normalStep = Math.max(1, Math.round(3 * scale));
    const stitchedTile = leather?.background && !fullBleed;
    const tileFacets = origami?.background ? paperFacets(size, 5, 12) : null;
    const logoFacets = origami?.icon ? paperFacets(size, 9, 41) : null;
    const finishNoise = leather ? noiseField(randomSequence()) : null;
    const signed = inner && outer ? inner.map((distance, i) => distance - outer[i]) : null;
    const edge = (x, y) => tileDistance(x + 0.5 - size / 2, y + 0.5 - size / 2, half, radius);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const roundedEdge = edge(x, y);
        const corner = (half * 1.70 - Math.abs((x + 0.5) / size - 0.5) * size
          - Math.abs((y + 0.5) / size - 0.5) * size) * Math.SQRT1_2;
        const distance = tileFacets && !fullBleed ? Math.min(roundedEdge, corner) : roundedEdge;
        const opacity = part === 'icon' ? 1 : Math.max(0, Math.min(1, distance + 0.5));
        if (!opacity) continue;

        const i = y * size + x;
        const mark = coverage ? coverage[i] / 255 : 0;
        const wash = 0.075 - (x * 0.055 + y * 0.14) / size;
        let tileLight = layers.background
          ? clayLight(distance, 35 * scale,
            (edge(x + 1, y) - edge(x - 1, y)) / 2,
            (edge(x, y + 1) - edge(x, y - 1)) / 2) + wash
          : 1;
        if (tileFacets) tileLight *= tileFacets(x, y);
        const grain = finishNoise ? (finishNoise(x / scale, y / scale, 4.4) - 0.5) * 0.032 : 0;
        if (leather?.background) {
          const binding = stitchedTile ? leatherBinding(distance, scale) : 0;
          const stitch = stitchedTile ? Math.exp(-(((distance / scale - 16.4) / 1.12) ** 2))
            * Math.max(0, Math.sin((x + y) / (1.48 * scale))) : 0;
          const panel = studioLight(x, y, size);
          const scales = leatherLight(x, y, size, 8.0);
          const border = stitchedTile ? Math.min(1, Math.max(0, (distance / scale - 9) / 7)) : 1;
          tileLight = tileLight * (1 + (scales - 1) * border)
            + panel * 0.15 + binding * (0.72 + panel * 0.52) + stitch * 0.21 + grain;
        }
        let logoLight = 1;
        let side = 0;
        if (signed && outer) {
          const foot = Math.max(0, y - liftY) * size + Math.max(0, x - liftX);
          const cast = Math.max(0, y - liftY * 2) * size + Math.max(0, x - liftX * 2);
          const contact = 0.30 * Math.exp(-outer[foot] / (5.2 * scale));
          const shadow = 0.20 * Math.exp(-outer[cast] / (11 * scale));
          tileLight *= (1 - contact) * (1 - shadow);
          side = (coverage[foot] / 255) * 0.52;
          if (mark) {
            const left = y * size + Math.max(0, x - normalStep);
            const right = y * size + Math.min(size - 1, x + normalStep);
            const above = Math.max(0, y - normalStep) * size + x;
            const below = Math.min(size - 1, y + normalStep) * size + x;
            const dx = (signed[right] - signed[left]) / (2 * normalStep);
            const dy = (signed[below] - signed[above]) / (2 * normalStep);
            logoLight = clayLight(Math.max(0, signed[i] - 0.5), 14 * scale, dx, dy) + wash;
            if (logoFacets) logoLight *= logoFacets(x, y);
            if (leather?.icon) {
              const depth = signed[i] / scale;
              const binding = Math.exp(-(((depth - 2.5) / 1.5) ** 2));
              const stitch = Math.exp(-(((depth - 5.2) / 1.3) ** 2))
                * Math.max(0, Math.sin((x + y) / (1.34 * scale)));
              const face = Math.min(1, Math.max(0, (depth - 6) / 5));
              const scales = leatherLight(x + size * 0.19, y, size, 9.4);
              logoLight = logoLight * (1 + (scales - 1) * face)
                + binding * (0.13 + Math.max(0, dx + dy) * 0.16)
                + stitch * 0.19 + studioLight(x, y, size) * 0.13 + grain;
            }
          }
        }
        const offset = i * 4;
        if (part === 'icon') {
          const alpha = mark + side * (1 - mark);
          if (!alpha) continue;
          for (let channel = 0; channel < 3; channel++) {
            pixels[offset + channel] = (tone(logo[channel], logoLight) * mark
              + tone(logo[channel], 0.71) * side * (1 - mark)) / alpha;
          }
          pixels[offset + 3] = alpha * 255;
          continue;
        }
        for (let channel = 0; channel < 3; channel++) {
          const base = tone(tile[channel], tileLight) * (1 - side) + tone(logo[channel], 0.71) * side;
          pixels[offset + channel] = base * (1 - mark) + tone(logo[channel], logoLight) * mark;
        }
        pixels[offset + 3] = opacity * 255;
      }
    }
    return pixels;
  }

  function keycapDistance(x, y, half, radius, shape) {
    if (shape === 'circle') return half - Math.hypot(x, y);
    if (shape === 'roundedDiamond') {
      const diagonal = Math.SQRT1_2;
      return tileDistance((x + y) * diagonal, (y - x) * diagonal, half * 0.80, radius * 1.19);
    }
    return tileDistance(x, y, half, radius);
  }

  function renderKeyboard(entry, size, shape = 'square', palette) {
    const legend = logoCoverage(entry.mask, size, shape === 'square' ? 0.72 : 0.65);
    const pixels = new Uint8ClampedArray(size * size * 4);
    const keyColor = validColor(palette?.background) ? color(palette.background) : null;
    const ink = validColor(palette?.icon) ? color(palette.icon) : [25, 24, 21];
    const shadowColor = [23, 21, 19];
    const ivoryOffsets = [0, 1, 4];
    const baseEdge = (x, y) => keycapDistance(x, y - 0.014, 0.445, 0.105, shape);
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++) {
        const x = (column + 0.5) / size - 0.5;
        const y = (row + 0.5) / size - 0.5;
        const body = baseEdge(x, y);
        const cap = Math.max(0, Math.min(1, 0.5 + body * size));
        const cast = Math.min(0, baseEdge(x + 0.015, y - 0.030));
        const shadow = 0.26 * Math.exp(-((cast / 0.051) ** 2)) * (1 - cap);
        const alpha = cap + shadow;
        if (alpha < 1 / 255) continue;

        const face = keycapDistance(x + 0.012, y + 0.030, 0.357, 0.077, shape);
        const top = Math.max(0, Math.min(1, 0.5 + face * size));
        const highlight = Math.exp(-((Math.max(0, face) / 0.019) ** 2));
        const wallFacing = (baseEdge(x + 0.003, y + 0.006) - baseEdge(x - 0.003, y - 0.006)) / 0.013;
        const wall = Math.min(238, 164 + wallFacing * 43 - y * 28);
        const surface = 237 - x * 9 - y * 11 + highlight * 14;
        const legendRow = Math.min(size - 1, row + Math.round(size * 0.030));
        const mark = (legend[legendRow * size + column] / 255) * top;
        const light = wall * (1 - top) + surface * top;
        const offset = (row * size + column) * 4;
        for (let channel = 0; channel < 3; channel++) {
          const plastic = keyColor ? tone(keyColor[channel], light / 237) : light - ivoryOffsets[channel];
          const faceColor = plastic * (1 - mark) + ink[channel] * mark;
          pixels[offset + channel] = (faceColor * cap + shadowColor[channel] * shadow) / alpha;
        }
        pixels[offset + 3] = alpha * 255;
      }
    }
    return pixels;
  }

  const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
    for (let n = 0; n < 8; n++) i = i >>> 1 ^ (i & 1 ? 0xedb88320 : 0);
    return i >>> 0;
  });

  // Mobile uses the same RGBA output as the browser. Encode directly for the native shortcut API.
  function pngBase64(pixels, size) {
    const rowLength = size * 4 + 1;
    const raw = new Uint8Array(rowLength * size);
    for (let row = 0; row < size; row++) {
      raw.set(pixels.subarray(row * size * 4, (row + 1) * size * 4), row * rowLength + 1);
    }
    const blockSize = 65535;
    const compressed = new Uint8Array(6 + raw.length + Math.ceil(raw.length / blockSize) * 5);
    compressed.set([0x78, 0x01]);
    let offset = 2, a = 1, b = 0;
    for (let start = 0; start < raw.length; start += blockSize) {
      const length = Math.min(blockSize, raw.length - start);
      const last = start + length === raw.length;
      compressed.set([last ? 1 : 0, length & 255, length >> 8, ~length & 255, ~length >> 8 & 255], offset);
      compressed.set(raw.subarray(start, start + length), offset + 5);
      offset += length + 5;
      for (let i = start; i < start + length; i++) {
        a = (a + raw[i]) % 65521;
        b = (b + a) % 65521;
      }
    }
    new DataView(compressed.buffer).setUint32(offset, (b << 16) | a);

    const png = new Uint8Array(57 + compressed.length);
    const view = new DataView(png.buffer);
    png.set([137, 80, 78, 71, 13, 10, 26, 10]);
    const header = new Uint8Array(13);
    const headerView = new DataView(header.buffer);
    headerView.setUint32(0, size);
    headerView.setUint32(4, size);
    header.set([8, 6], 8);
    let cursor = 8;
    for (const [type, data] of [['IHDR', header], ['IDAT', compressed], ['IEND', []]]) {
      view.setUint32(cursor, data.length);
      for (let i = 0; i < 4; i++) png[cursor + i + 4] = type.charCodeAt(i);
      png.set(data, cursor + 8);
      let crc = 0xffffffff;
      for (let i = cursor + 4; i < cursor + 8 + data.length; i++) {
        crc = crcTable[(crc ^ png[i]) & 255] ^ (crc >>> 8);
      }
      view.setUint32(cursor + 8 + data.length, crc ^ 0xffffffff);
      cursor += data.length + 12;
    }

    return base64(png);
  }

  return { getPalette, validColor, render, renderLogo, renderClay, renderKeyboard, renderPaperOverlay, pngBase64, scaleIconMask, publishedLogoPaths };
});
