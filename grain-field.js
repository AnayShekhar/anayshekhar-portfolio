const vertexSource = `
attribute vec4 aGrain;
uniform vec2 uViewport;
uniform float uPixelRatio;
uniform float uTime;
uniform float uSurface;
uniform vec3 uPointer;
uniform vec3 uBurst;
uniform vec4 uWake[5];
uniform vec4 uText[3];
varying float vInk;

void main() {
  float layer = aGrain.z;
  float seed = aGrain.w;
  float crossSection = aGrain.y * 2.0 - 1.0;
  // Grains travel along the sheet. The wrap occurs outside the viewport.
  float along = uSurface > 0.5 ? aGrain.x : fract(aGrain.x + uTime * (0.033 + layer * 0.013));
  float x = along * 1.44 - 0.22;
  float phase = x * 5.6 - uTime * 0.33 + layer * 1.66;
  float swell = sin(phase + 0.58 * sin(x * 3.0 + uTime * 0.27));
  float curl = cos(x * 8.4 + uTime * 0.36 - layer * 2.3);
  float width = (0.142 + 0.08 * layer) * (0.84 + 0.30 * sin(phase * 0.71));
  float fold = crossSection * 0.91
    + 0.23 * (sin(crossSection * 1.65 + curl * 1.2) - sin(curl * 1.2))
    + 0.14 * crossSection * crossSection * swell;
  float center = 0.39 + layer * 0.33 + (x - 0.5) * 0.15
    + swell * (0.055 + layer * 0.045) + curl * 0.037;
  float strands = sin(aGrain.y * 101.0 + 2.4 * swell + layer * 2.0);
  float edge = 1.0 - smoothstep(0.57, 1.0, abs(crossSection));
  float wander = mix(0.0016, 0.014, 1.0 - edge) * (1.0 - uSurface);
  vec2 point = vec2(x, center + width * fold);
  point.x += 0.028 * crossSection * swell + wander * cos(seed * 76.0);
  point.y += wander * sin(seed * 133.0 + phase) + strands * 0.0012 * (1.0 - uSurface);

  vec2 aspect = vec2(uViewport.x / uViewport.y, 1.0);
  vec2 fromPointer = (point - uPointer.xy) * aspect;
  float nearPointer = max(0.0, 1.0 - length(fromPointer) / 0.19);
  float stir = nearPointer * nearPointer * uPointer.z;
  vec2 drift = vec2(cos(seed * 59.0 + phase), sin(seed * 72.0 - phase)) * (1.0 - uSurface);
  vec2 offset = (normalize(fromPointer + vec2(0.0001)) * 0.076 + drift * 0.045) * stir;
  float trail = 0.0;

  // Recent points along the gesture continue disturbing the sheet as the grains settle.
  for (int i = 0; i < 5; i++) {
    vec4 wake = uWake[i];
    if (wake.z > 0.01) {
      vec2 delta = (point - wake.xy) * aspect;
      float reach = 0.14 + min(wake.w, 0.8) * 0.07;
      float weight = 1.0 - smoothstep(0.0, reach, length(delta));
      float force = weight * weight * wake.z;
      vec2 direction = normalize(delta + vec2(0.0001));
      vec2 curlDirection = vec2(-direction.y, direction.x);
      offset += (direction * 0.072 + curlDirection * 0.022 + drift * 0.058) * force;
      trail += force;
    }
  }
  point += offset * mix(1.0, 0.22, uSurface) / (aspect * (1.0 + trail * 0.55));
  stir = min(stir + trail * 0.68, 1.0);

  vec2 fromBurst = (point - uBurst.xy) * aspect;
  float burstAge = max(0.0, uTime - uBurst.z);
  float burst = 0.0;
  if (burstAge < 1.8) {
    float nearBurst = 1.0 - smoothstep(0.0, 0.24, length(fromBurst));
    burst = nearBurst * exp(-burstAge * 2.9) * smoothstep(0.0, 0.11, burstAge);
    point += (normalize(fromBurst + vec2(0.0001)) * 0.20 + drift * 0.073)
      * burst * mix(1.0, 0.24, uSurface) / aspect;
  }

  float clear = 1.0;
  for (int i = 0; i < 3; i++) {
    if (uText[i].z < 0.0) continue;
    vec2 textSize = (uText[i].zw - uText[i].xy) * uViewport;
    float corner = min(26.0, 0.5 * min(textSize.x, textSize.y));
    vec2 inset = vec2(corner) / uViewport;
    vec2 outside = (point - clamp(point, uText[i].xy + inset, uText[i].zw - inset)) * uViewport;
    float distanceToText = max(0.0, length(outside) - corner);
    clear *= smoothstep(10.0, 59.0, distanceToText);
    point += outside / max(1.0, length(outside))
      * (1.0 - smoothstep(14.0, 75.0, distanceToText)) * 10.0 / uViewport;
  }

  float ridge = sin(phase * 0.76 + crossSection * 2.38 + curl * 0.56);
  float tonalDepth = smoothstep(-0.73, 0.78, ridge);
  float light = 0.29 + tonalDepth * 0.46
    + 0.19 * cos(x * 3.7 - layer * 2.4 + crossSection * 1.9 + uTime * 0.20);
  float particleInk = (0.37 + light * 0.49) * (0.43 + seed * 0.57) * (0.90 + strands * 0.10);
  float sheetInk = (0.12 + light * 0.60) * mix(0.85, 1.0, layer);
  float scatter = min(stir * 0.89 + burst * 0.98, 0.86);
  float composition = smoothstep(0.20, 0.31, point.y) * (1.0 - smoothstep(0.91, 1.035, point.y));
  vInk = edge * composition * clear * mix(particleInk, sheetInk, uSurface)
    * (1.0 - scatter * mix(0.25, 1.0, uSurface));
  gl_Position = vec4(point.x * 2.0 - 1.0, 1.0 - point.y * 2.0, 0.0, 1.0);
  gl_PointSize = (0.82 + seed * 0.76 + layer * 0.16) * uPixelRatio;
}
`;

const fragmentSource = `
precision highp float;
uniform float uSurface;
uniform float uTime;
varying float vInk;

float grain(vec2 point) {
  vec2 mixed = fract(point * vec2(0.1031, 0.11369));
  mixed += dot(mixed, mixed.yx + 19.19);
  return fract(mixed.x * mixed.y * 41.73);
}

void main() {
  if (uSurface > 0.5) {
    vec2 point = gl_FragCoord.xy + vec2(-uTime * 3.3, uTime * 0.71);
    vec2 pixel = floor(point);
    vec2 blend = fract(point);
    float top = mix(grain(pixel), grain(pixel + vec2(1.0, 0.0)), blend.x);
    float bottom = mix(grain(pixel + vec2(0.0, 1.0)), grain(pixel + vec2(1.0)), blend.x);
    float speckle = mix(top, bottom, blend.y);
    gl_FragColor = vec4(vec3(0.045), vInk * (0.31 + speckle * 1.30));
  } else {
    float radius = length(gl_PointCoord * 2.0 - 1.0);
    float coverage = 1.0 - smoothstep(0.25, 1.0, radius);
    gl_FragColor = vec4(vec3(0.045), vInk * coverage);
  }
}
`;

function sheetVertices(sheets) {
  const columns = 66;
  const rows = 22;
  const vertices = [];
  for (let layer = 0; layer < sheets; layer++) {
    const depth = layer / (sheets - 1);
    const vertex = (column, row) => vertices.push(column / columns, row / rows, depth, .5);
    for (let column = 0; column < columns; column++) {
      for (let row = 0; row < rows; row++) {
        vertex(column, row);
        vertex(column + 1, row);
        vertex(column, row + 1);
        vertex(column, row + 1);
        vertex(column + 1, row);
        vertex(column + 1, row + 1);
      }
    }
  }
  return new Float32Array(vertices);
}

function createProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn('Grain shader could not compile', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      gl.deleteProgram(program);
      return null;
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Grain shader could not link', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

export class GrainField {
  constructor(canvas, motion) {
    this.canvas = canvas;
    this.motion = motion;
    this.frame = 0;
    this.opacity = 0;
    this.time = 0;
    this.bounds = [];
    this.pointer = null;
    this.pointerX = .5;
    this.pointerY = .5;
    this.pointerStrength = 0;
    this.wake = [];
    this.wakeUniform = new Float32Array(20);
    this.textUniform = new Float32Array(12);
    this.textUniform.fill(-2);
    this.burst = [0, 0, -20];
    this.render = this.render.bind(this);
    this.gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false });
    if (!this.gl) return;

    this.initialize();
    new ResizeObserver(() => this.resize()).observe(canvas);
    document.addEventListener('visibilitychange', () => this.schedule());
    motion.addEventListener('change', () => this.schedule());
    navigator.connection?.addEventListener('change', () => this.schedule());
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      this.program = null;
      canvas.style.opacity = '0';
      canvas.dispatchEvent(new Event('grainavailability'));
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.initialize();
      this.resize();
      canvas.dispatchEvent(new Event('grainavailability'));
    });
  }

  get available() {
    return Boolean(this.program);
  }

  initialize() {
    const { gl } = this;
    this.program = createProgram(gl);
    if (!this.program) return;

    this.count = 0;
    gl.useProgram(this.program);
    const uniforms = ['Viewport', 'PixelRatio', 'Time', 'Surface', 'Pointer', 'Burst', 'Wake[0]', 'Text[0]'];
    this.uniforms = Object.fromEntries(uniforms.map(name => [name, gl.getUniformLocation(this.program, 'u' + name)]));
    this.buffer = gl.createBuffer();
    this.sheetBuffer = gl.createBuffer();
    this.attribute = gl.getAttribLocation(this.program, 'aGrain');
    gl.enableVertexAttribArray(this.attribute);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  resize() {
    if (!this.available) return;
    const { canvas, gl } = this;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.65);
    if (!width || !height) return;
    if (this.width === width && this.height === height && this.ratio === ratio && this.count) return;
    this.width = width;
    this.height = height;
    this.ratio = ratio;
    canvas.width = Math.round(this.width * this.ratio);
    canvas.height = Math.round(this.height * this.ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);

    const count = Math.round(Math.min(265000, Math.max(52000, width * height * .235)));
    const seeds = new Float32Array(count * 4);
    let seed = 47;
    for (let index = 0; index < seeds.length; index++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      seeds[index] = seed / 4294967296;
    }
    const sheets = 4;
    // The sheets share the same flow but have different height, width and phase.
    for (let index = 2; index < seeds.length; index += 4) {
      seeds[index] = Math.floor(seeds[index] * sheets) / (sheets - 1);
    }
    this.count = count;
    this.drawCount = count;
    this.frameTime = 1000 / 60;
    this.budgetUpdatedAt = performance.now();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
    const vertices = sheetVertices(sheets);
    this.sheetCount = vertices.length / 4;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sheetBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    this.setTextBounds(this.bounds);
    this.schedule();
  }

  setOpacity(value) {
    if (this.opacity === value) return;
    const reveal = this.opacity === 0 && value > 0;
    this.opacity = value;
    if (value === 0) {
      this.pointer = null;
      this.lastWake = null;
      this.wake.length = 0;
      this.pointerStrength = 0;
      this.burst = [0, 0, -20];
      this.lastFrame = undefined;
      this.nextFrame = undefined;
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
    if (reveal && this.available && this.count && !document.hidden) {
      cancelAnimationFrame(this.frame);
      this.render(performance.now(), true);
    }
    this.canvas.style.opacity = this.available ? value : '0';
    this.schedule();
  }

  setTextBounds(bounds) {
    this.bounds = bounds;
    if (!this.width || !this.height) return;
    this.textUniform.fill(-2);
    bounds.forEach((rect, index) => {
      if (rect.bottom < -75 || rect.top > this.height + 75) return;
      this.textUniform.set([(rect.left - 8) / this.width, (rect.top - 8) / this.height,
        (rect.right + 8) / this.width, (rect.bottom + 8) / this.height], index * 4);
    });
    this.schedule();
  }

  setPointer(x, y) {
    if (x === undefined) {
      this.pointer = null;
      this.lastWake = null;
      return;
    }
    if (!this.opacity || !this.width) return;
    const point = [x / this.width, y / this.height];
    if (!this.pointer) {
      [this.pointerX, this.pointerY] = point;
      this.lastWake = { x, y, time: this.time };
    }
    this.pointer = point;
    const previous = this.lastWake;
    const distance = Math.hypot(x - previous.x, y - previous.y);
    if (distance < 17 || this.time - previous.time < .026) return;

    const samples = Math.min(3, Math.ceil(distance / 72));
    for (let i = 1; i <= samples; i++) {
      const t = i / samples;
      this.wake.unshift({
        x: (previous.x + (x - previous.x) * t) / this.width,
        y: (previous.y + (y - previous.y) * t) / this.height,
        time: this.time,
        strength: Math.min(.9, .40 + distance / 235)
      });
    }
    this.wake.length = Math.min(this.wake.length, 5);
    this.lastWake = { x, y, time: this.time };
  }

  scatter(x, y) {
    if (!this.opacity || !this.width) return;
    this.burst = [x / this.width, y / this.height, this.time];
    this.schedule();
  }

  schedule() {
    if (!this.frame && this.available && this.opacity > 0 && this.count && !document.hidden) {
      this.frame = requestAnimationFrame(this.render);
    }
  }

  adjustParticleBudget(now, delta) {
    this.frameTime += (Math.min(delta, 55) - this.frameTime) * .09;
    if (now - this.budgetUpdatedAt < 900) return;
    if (this.frameTime > 23) this.drawCount = Math.max(Math.round(this.count * .52), Math.round(this.drawCount * .82));
    else if (this.frameTime < 18.2) this.drawCount = Math.min(this.count, this.drawCount + Math.round(this.count * .07));
    this.budgetUpdatedAt = now;
  }

  render(now, force = false) {
    this.frame = 0;
    if (!this.available || this.opacity <= 0 || document.hidden) return;
    const connection = navigator.connection;
    const animated = !this.motion.matches && !connection?.saveData && !connection?.effectiveType?.endsWith('2g');
    const interval = 1000 / 60;
    if (!force && animated && now + 1.1 < (this.nextFrame ?? now)) {
      this.schedule();
      return;
    }
    const delta = Math.max(0, now - (this.lastFrame ?? now - interval));
    const elapsed = Math.min(56, delta);
    if (animated && !force && this.lastFrame !== undefined) this.adjustParticleBudget(now, delta);
    this.lastFrame = now;
    this.nextFrame = Math.max(now + 1, (this.nextFrame ?? now) + interval);
    if (animated) {
      this.time += elapsed / 1000;
      const follow = 1 - Math.exp(-elapsed / 46);
      if (this.pointer) {
        this.pointerX += (this.pointer[0] - this.pointerX) * follow;
        this.pointerY += (this.pointer[1] - this.pointerY) * follow;
      }
      this.pointerStrength += ((this.pointer ? 1 : 0) - this.pointerStrength) * follow;
    }

    this.wakeUniform.fill(0);
    if (animated) {
      this.wake.forEach((wake, index) => {
        const age = this.time - wake.time;
        const strength = wake.strength * Math.exp(-age * 2.7) * Math.min(1, .48 + age * 15);
        this.wakeUniform.set([wake.x, wake.y, strength, age], index * 4);
      });
    }

    const { gl, width, height, uniforms } = this;
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uniforms.Viewport, width, height);
    gl.uniform1f(uniforms.PixelRatio, this.ratio);
    gl.uniform1f(uniforms.Time, animated ? this.time : 1.8);
    gl.uniform3f(uniforms.Pointer, this.pointerX, this.pointerY, animated ? this.pointerStrength : 0);
    gl.uniform3fv(uniforms.Burst, animated ? this.burst : [0, 0, -20]);
    gl.uniform4fv(uniforms['Wake[0]'], this.wakeUniform);
    gl.uniform4fv(uniforms['Text[0]'], this.textUniform);
    gl.uniform1f(uniforms.Surface, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sheetBuffer);
    gl.vertexAttribPointer(this.attribute, 4, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, this.sheetCount);
    gl.uniform1f(uniforms.Surface, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.vertexAttribPointer(this.attribute, 4, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.POINTS, 0, this.drawCount);
    if (animated) this.schedule();
  }
}
