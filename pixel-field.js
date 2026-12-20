const TAU = Math.PI * 2;
const clamp = (value) => Math.max(0, Math.min(1, value));

function noise(index) {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

const PARTICLES = Array.from({ length: 2048 }, (_, index) => ({
  x: noise(index * 5) - .5,
  y: noise(index * 5 + 1) - .5,
  size: noise(index * 5 + 2),
  opacity: noise(index * 5 + 3)
}));

function surface(rows, columns, sample) {
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= columns; col++) sample(col / columns, row / rows);
  }
}

function roundedRectangle(x, y, halfWidth, halfHeight, radius) {
  const dx = Math.abs(x) - halfWidth + radius;
  const dy = Math.abs(y) - halfHeight + radius;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius;
}

const shapes = [
  (plot) => surface(125, 200, (u, v) => {
    const x = 2.09 * (u - .5);
    const y = 1.58 * (v - .5);
    const backing = roundedRectangle(x, y - .025, .94, .555, .085);
    const tab = roundedRectangle(x + .52, y + .548, .342, .17, .07);
    const back = Math.min(backing, tab);
    if (back <= 0) plot(x, y, -.17, back > -.035 ? .88 : .53);

    const paper = roundedRectangle(x - .08, y + .191 + x * .12, .70, .382, .026);
    if (paper <= 0) {
      const line = Math.abs(Math.sin((y + x * .12 + .16) * 83)) < .17 && x > -.46 && x < .56;
      plot(x, y, .02, paper > -.025 ? .72 : (line ? .39 : .15));
    }

    const front = roundedRectangle(x / (1.05 - y * .12), y - .271 + x * .058, .932, .341, .065);
    if (front <= 0) {
      const lip = Math.abs(y - .271 + x * .058) > .289;
      plot(x, y, .29 + y * .14, front > -.031 || lip ? .95 : .55 + (x + y) * .16);
    }
  }),
  (plot) => surface(10, 340, (u, v) => {
    const phase = TAU * u * 1.5;
    const band = v * 10 - 5;
    const envelope = Math.sin(Math.PI * u) ** .72;
    const y = band * .125 + Math.sin(phase) * .22 * envelope;
    const z = Math.cos(phase + band * .21) * .43 * envelope;
    plot(2.35 * (u - .5), y, z, (.34 + envelope * .55) * (1 - Math.abs(band) * .065));
  }),
  (plot) => {
    surface(70, 230, (u, v) => {
      const a = TAU * u;
      const b = Math.PI * v;
      plot(.62 * Math.cos(a) * Math.sin(b), .62 * Math.sin(a) * Math.sin(b),
        .62 * Math.cos(b), .28 + .59 * Math.max(0, Math.cos(a - 2) * Math.sin(b)));
    });
    surface(8, 440, (u, v) => {
      const a = TAU * u;
      const radius = .87 + v * .26;
      plot(radius * Math.cos(a), .74 * radius * Math.sin(a), -.86 * Math.sin(a), .53 + v * .27);
    });
  },
  (plot) => {
    const corner = .16;
    surface(147, 96, (u, v) => {
      const x = u - .5;
      const y = 1.87 * (v - .5);
      const dx = Math.abs(x) - (.5 - corner);
      const dy = Math.abs(y) - (.935 - corner);
      const edge = corner - Math.hypot(Math.max(dx, 0), Math.max(dy, 0))
        - Math.min(Math.max(dx, dy), 0);
      if (edge < 0) return;

      if (edge < .05) {
        for (const depth of [-.115, -.065, -.015, .035]) {
          plot(x, y, depth, .43 + depth * 2);
        }
      }

      const speaker = Math.hypot(Math.max(0, Math.abs(x) - .071), y + .79);
      const reflection = Math.sin(y * 3.3 - x * 3.7);
      const face = .15 + .20 * Math.max(0, reflection) ** 3;
      const shade = edge < .037 ? .92 : edge < .075 ? .46 : face;
      plot(x, y, .065, speaker < .022 ? .94 : shade);
    });
  },
  (plot) => surface(92, 230, (u, v) => {
    const branch = 2 * v - 1;
    const taper = Math.sin(Math.PI * u) ** .86;
    const vein = Math.abs(Math.sin(29 * u + Math.abs(branch) * 5));
    plot(2.12 * (u - .5), branch * taper * .66,
      .34 * taper * Math.cos(branch * 1.52), vein > .92 || Math.abs(branch) < .06 ? .85 : .37 + taper * .16);
  }),
  (plot) => {
    const nodes = [[-.95, 0], [-.48, -.44], [-.48, .44], [.03, -.65], [.03, 0], [.03, .65], [.89, -.4], [.89, .4]];
    const edges = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 4], [2, 5], [3, 6], [4, 6], [4, 7], [5, 7]];
    for (const [start, end] of edges) {
      const [x, y] = nodes[start];
      const [toX, toY] = nodes[end];
      for (let step = 0; step <= 180; step++) {
        const t = step / 180;
        plot(x + (toX - x) * t, y + (toY - y) * t, .24 * Math.sin(Math.PI * t), .57);
      }
    }
    for (const [x, y] of nodes) {
      surface(12, 70, (u, v) => plot(x + (.085 + v * .06) * Math.cos(TAU * u),
        y + (.085 + v * .06) * Math.sin(TAU * u), .015, .95));
    }
  }
];

function fieldCenter(columns, rows) {
  return columns / rows > 1.05 ? [columns / 1.76, rows * .55] : [columns / 2, rows * .59];
}

function sampleSilk(columns, rows) {
  const values = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const x = col / columns;
      const y = row / rows;
      let ink = 0;
      for (const layer of [0, 1, 2, 3]) {
        const wave = Math.sin(x * 6.2 + layer * .58);
        const center = .37 + layer * .118 + wave * .085 + (x - .5) * .10;
        const width = .083 + wave * .026;
        const span = (y - center) / width;
        const edge = clamp(1 - Math.abs(span));
        ink += edge * (.18 + .36 * Math.exp(-span * span * 7));
      }
      values[row * columns + col] = clamp(ink);
    }
  }
  return values;
}

function trace(shape, columns, rows, scale) {
  const values = new Float32Array(columns * rows);
  const depth = new Float32Array(values.length).fill(-Infinity);
  const tilt = [-.43, -.36, -.42, -.37, -.51, -.25][shape];
  const rotation = [-.17, -.25, -.32, -.24, -.48, -.12][shape];
  const cosTilt = Math.cos(tilt);
  const sinTilt = Math.sin(tilt);
  const cosRotation = Math.cos(rotation);
  const sinRotation = Math.sin(rotation);
  const [centerX, centerY] = fieldCenter(columns, rows);

  shapes[shape]((x, y, z, shade) => {
    const tiltedY = y * cosTilt - z * sinTilt;
    const tiltedZ = y * sinTilt + z * cosTilt;
    const col = Math.round(centerX + scale * (x * cosRotation - tiltedY * sinRotation));
    const row = Math.round(centerY + scale * (x * sinRotation + tiltedY * cosRotation));
    if (col < 0 || col >= columns || row < 0 || row >= rows) return;
    const index = row * columns + col;
    if (tiltedZ >= depth[index] - .022) {
      depth[index] = Math.max(tiltedZ, depth[index]);
      values[index] = shade;
    }
  });

  return values;
}

export class PixelField {
  constructor(canvas, motion) {
    this.canvas = canvas;
    this.context = this.canvas.getContext('2d');
    this.motion = motion;
    this.visible = false;
    this.frame = 0;
    this.from = 0;
    this.to = 0;
    this.mix = 0;
    this.opacity = 1;
    this.shapes = new Map();
    this.pointer = null;
    this.pointerPosition = null;
    this.pointerStrength = 0;
    this.textBounds = [];
    this.levels = Array.from({ length: 21 }, () => []);
    this.paint = this.paint.bind(this);

    if (!this.context) return;
    new ResizeObserver(() => this.resize()).observe(this.canvas);
    new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.schedule();
    }).observe(this.canvas);
    document.addEventListener('visibilitychange', () => this.schedule());
    motion.addEventListener('change', () => this.schedule());
    navigator.connection?.addEventListener('change', () => this.schedule());
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    this.width = width;
    this.height = height;
    this.step = Math.max(6, Math.ceil(Math.sqrt(width * height / 14000)));
    this.columns = Math.max(1, Math.floor(width / this.step));
    this.rows = Math.max(1, Math.floor(height / this.step));
    this.scale = Math.min(this.columns / 2.47, this.rows / 2.53);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.grain = Float32Array.from({length: this.columns * this.rows}, (_, index) => noise(index));
    this.clearanceStorage = new Float32Array(this.grain.length * 3);
    this.shapes.clear();
    this.current = null;
    this.clearance = null;
    this.schedule();
  }

  setComposition(from, to, mix) {
    const retargeted = from !== this.from || to !== this.to;
    if (!retargeted && mix === this.mix) return;
    this.retargetedAt = retargeted && mix === this.mix ? performance.now() : undefined;
    this.from = from;
    this.to = to;
    this.mix = mix;
    this.changedAt = performance.now();
    this.schedule();
  }

  setOpacity(opacity) {
    if (this.opacity === opacity) return;
    const reveal = this.opacity === 0 && opacity > 0;
    this.opacity = opacity;
    if (opacity === 0) {
      this.current = null;
      this.pointer = null;
      this.pointerPosition = null;
      this.pointerStrength = 0;
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
    if (reveal && this.visible && this.grain && !document.hidden) {
      cancelAnimationFrame(this.frame);
      this.paint(performance.now(), true);
    }
    this.canvas.style.opacity = opacity;
    this.schedule();
  }

  setPointer(x, y) {
    const inside = this.opacity > 0 && x >= 0 && y >= 0 && x < this.width && y < this.height;
    if (!inside && !this.pointer) return;
    this.pointer = inside ? [x, y] : null;
    if (inside && !this.pointerPosition) {
      this.pointerPosition = [x, y];
      this.pointerStrength = .48;
    }
    this.changedAt = performance.now();
    this.schedule();
  }

  setTextBounds(bounds) {
    this.textBounds = bounds;
    this.clearance = null;
    this.schedule();
  }

  measureClearance(originX, originY) {
    const { columns, rows, step } = this;
    const range = 78;
    const padding = 14;
    const bounds = this.textBounds.filter(rect => rect.bottom + range > 0 && rect.top - range < this.height);
    const clearance = this.clearanceStorage;

    for (let row = 0; row < rows; row++) {
      const y = originY + row * step;
      for (let col = 0; col < columns; col++) {
        const x = originX + col * step;
        let opacity = 1;
        let offsetX = 0;
        let offsetY = 0;

        for (const rect of bounds) {
          const dx = x - Math.max(rect.left - padding, Math.min(rect.right + padding, x));
          const dy = y - Math.max(rect.top - padding, Math.min(rect.bottom + padding, y));
          if (Math.abs(dx) >= range || Math.abs(dy) >= range) continue;
          const distance = Math.hypot(dx, dy);
          opacity = Math.min(opacity, clamp(distance / 28));
          if (distance > 0) {
            const pressure = 28 * clamp(1 - distance / range) ** 2 / distance;
            offsetX += dx * pressure;
            offsetY += dy * pressure;
          }
        }

        const index = (row * columns + col) * 3;
        clearance[index] = opacity;
        clearance[index + 1] = offsetX;
        clearance[index + 2] = offsetY;
      }
    }
    return clearance;
  }

  schedule() {
    if (!this.frame && this.context && this.visible && this.opacity > 0 && !document.hidden && this.grain) {
      this.frame = requestAnimationFrame(this.paint);
    }
  }

  sample(shape) {
    if (!this.shapes.has(shape)) {
      const { columns, rows, scale } = this;
      const values = shape === 0
        ? sampleSilk(columns, rows)
        : trace(shape - 1, columns, rows, scale);
      this.shapes.set(shape, values);
    }
    return this.shapes.get(shape);
  }

  paint(time, force = false) {
    this.frame = 0;
    if (!this.visible || this.opacity <= 0 || document.hidden || !this.canvas.clientWidth) return;
    const connection = navigator.connection;
    const animated = !this.motion.matches && !connection?.saveData && !connection?.effectiveType?.endsWith('2g');
    const elapsed = Math.max(0, Math.min(52, time - (this.time ?? time - 34)));
    const settling = time - this.changedAt < 500;
    if (!force && animated && time - this.time < (settling ? 29 : 58)) {
      this.schedule();
      return;
    }
    this.time = time;

    const mix = animated ? this.mix : Math.round(this.mix);
    const first = this.sample(this.from);
    const second = this.sample(this.to);
    const retargeting = animated && this.current && time - this.retargetedAt < 440;
    this.current ??= new Float32Array(first.length);

    const { context, width, height, rows, columns, step, grain } = this;
    const originX = Math.round((width - (columns - 1) * step) / 2);
    const originY = Math.round((height - (rows - 1) * step) / 2);
    const clearance = this.clearance ??= this.measureClearance(originX, originY);
    const flow = animated ? time * .0007 : 0;
    const intensity = animated ? 1 - Math.exp(-elapsed / 115) : 1;
    const blendSpeed = retargeting ? intensity : 1;
    const pointer = animated && this.pointerPosition;
    if (pointer) {
      if (this.pointer) {
        const follow = 1 - Math.exp(-elapsed / 48);
        pointer[0] += (this.pointer[0] - pointer[0]) * follow;
        pointer[1] += (this.pointer[1] - pointer[1]) * follow;
      }
      this.pointerStrength += ((this.pointer ? 1 : 0) - this.pointerStrength) * intensity;
      if (!this.pointer && this.pointerStrength < .01) this.pointerPosition = null;
    }
    const density = this.current;
    for (let index = 0; index < density.length; index++) {
      const column = index % columns;
      const revealAt = .24 * column / columns + grain[index] * .76;
      const blend = clamp((mix - revealAt) * 5 + mix);
      density[index] += (first[index] + (second[index] - first[index]) * blend - density[index]) * blendSpeed;
    }

    const levels = this.levels;
    levels.forEach(level => { level.length = 0; });
    for (let row = 0; row < rows; row++) {
      const y = originY + row * step;
      const v = y / height;
      const edge = clamp((height - y) / 60) * clamp((y - 45) / 100);
      for (let col = 0; col < columns; col++) {
        const index = row * columns + col;
        const x = originX + col * step;
        const clear = clearance[index * 3];
        if (!clear) continue;

        const cell = density[index];
        const neighbors = (density[index - columns] || 0) + (density[index + columns] || 0)
          + (col ? density[index - 1] : 0) + (col + 1 < columns ? density[index + 1] : 0);
        const mass = cell * .79 + neighbors * .0525;
        if (mass < .012) continue;

        const u = x / width;
        const ridge = Math.sin(v * 15 + u * 3 + 1.9 * Math.sin(u * 5 - flow * .43) - flow);
        const fold = Math.sin(v * 22 - u * 8 + ridge * 1.6 + flow * .69);
        const light = clamp(.56 + ridge * .24 + fold * .19);
        const dx = pointer ? x - pointer[0] : 0;
        const dy = pointer ? y - pointer[1] : 0;
        const radius = pointer ? Math.hypot(dx, dy) : 0;
        const proximity = pointer ? clamp(1 - radius / 170) ** 2 * this.pointerStrength : 0;
        const drift = radius > 0 ? proximity * 21 * clear / radius : 0;
        const sway = animated ? 3.2 * clear : 0;
        const centerX = x + clearance[index * 3 + 1] + dx * drift + ridge * sway;
        const centerY = y + clearance[index * 3 + 2] + dy * drift + fold * sway;
        const spread = step * (1.03 + (1 - cell) * .55 + proximity * 1.6);
        const count = mass * (15 + light * 17);
        const ink = (.25 + light * .73) * clamp(mass * 2.4) * edge * clear * (1 - proximity * .36);

        for (let particle = 0; particle < count; particle++) {
          const sample = PARTICLES[(index * 67 + particle * 23) % PARTICLES.length];
          const amount = Math.min(1, count - particle);
          const level = Math.round(20 * ink * (.3 + sample.opacity * .7) * amount);
          if (!level) continue;
          const size = Math.max(.45, step * (.085 + sample.size * .105) * (1 + light * .3));
          levels[level].push(centerX + sample.x * spread, centerY + sample.y * spread, size);
        }
      }
    }

    context.clearRect(0, 0, width, height);
    context.fillStyle = '#111';
    for (let level = 1; level < levels.length; level++) {
      const points = levels[level];
      context.globalAlpha = level / 20;
      context.beginPath();
      for (let index = 0; index < points.length; index += 3) {
        context.rect(points[index], points[index + 1], points[index + 2], points[index + 2]);
      }
      context.fill();
    }
    context.globalAlpha = 1;
    if (animated && (settling || (!this.pointer && this.pointerStrength > .01))) this.schedule();
  }
}
