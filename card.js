export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
export const coarsePointer = matchMedia('(pointer: coarse)');
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export class Spring {
  constructor(value, frequency, damping) {
    this.value = this.target = value;
    this.velocity = 0;
    this.stiffness = frequency ** 2;
    this.damping = 2 * frequency * damping;
  }

  snap(value = this.target) {
    this.value = this.target = value;
    this.velocity = 0;
  }

  update(seconds) {
    const steps = Math.max(1, Math.ceil(seconds * 120));
    const dt = seconds / steps;
    for (let step = 0; step < steps; step++) {
      this.velocity += ((this.target - this.value) * this.stiffness - this.velocity * this.damping) * dt;
      this.value += this.velocity * dt;
    }
    if (Math.abs(this.target - this.value) < .0008 && Math.abs(this.velocity) < .012) {
      this.snap();
      return false;
    }
    return true;
  }
}

export class InteractiveCard {
  constructor(element) {
    this.element = element;
    this.face = element.querySelector('.card-face');
    this.inInspection = element.classList.contains('inspection-card');
    this.x = new Spring(0, 29, .86);
    this.y = new Spring(0, 29, .86);
    this.light = new Spring(0, 24, .89);
    this.press = new Spring(1, 32, .78);
    this.springs = [this.x, this.y, this.light, this.press];
    this.frame = 0;
    this.lastFrame = 0;
    this.events = new AbortController();

    const on = (type, listener) => element.addEventListener(type, listener, {
      passive: true,
      signal: this.events.signal
    });

    const optics = document.createElement('span');
    optics.className = 'card-optics';
    optics.setAttribute('aria-hidden', 'true');
    for (const className of ['card-shade', 'card-diffraction', 'card-sparkles', 'card-rim', 'card-glare']) {
      const layer = document.createElement('span');
      layer.className = className;
      optics.append(layer);
    }
    const print = this.face.querySelector('.card-front') || this.face;
    print.append(optics);

    on('pointermove', event => {
      if (!event.isPrimary) return;
      if (event.pointerType !== 'touch') {
        this.follow(event);
      } else if (this.touch?.id === event.pointerId) {
        const x = Math.abs(event.clientX - this.touch.x);
        const y = Math.abs(event.clientY - this.touch.y);
        if (!this.touch.dragged && (x < 9 || x < y)) return;
        this.touch.dragged = true;
        this.follow(event);
      }
    });
    on('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      const touch = event.pointerType === 'touch';
      this.discardClick = false;
      if (touch && this.inInspection) {
        this.touch = { id: event.pointerId, x: event.clientX, y: event.clientY, dragged: false };
      }
      if (reducedMotion.matches) return;
      this.press.target = touch ? .985 : .975;
      if (touch) {
        this.light.target = .52;
        this.start();
      } else {
        this.follow(event);
      }
    });
    on('pointerup', event => {
      if (event.pointerType === 'touch') {
        this.discardClick = this.touch?.dragged;
        this.touch = null;
        this.reset();
      } else {
        this.press.target = 1;
        this.start();
      }
    });
    on('pointerleave', () => this.reset());
    on('pointercancel', () => {
      this.touch = null;
      this.reset();
    });
    on('lostpointercapture', event => {
      if (event.pointerType === 'touch') this.reset();
    });
    if (this.inInspection) {
      element.addEventListener('click', event => {
        if (this.discardClick && event.detail) event.preventDefault();
        this.discardClick = false;
      }, { capture: true, signal: this.events.signal });
    }
  }

  follow(event) {
    if (reducedMotion.matches) return;
    const bounds = this.element.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    this.x.target = clamp(2 * (event.clientX - bounds.left) / bounds.width - 1, -1, 1);
    this.y.target = clamp(2 * (event.clientY - bounds.top) / bounds.height - 1, -1, 1);
    this.light.target = .56 + .44 * Math.min(1, Math.hypot(this.x.target, this.y.target));
    this.start();
  }

  start() {
    if (this.frame || reducedMotion.matches) return;
    this.lastFrame = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  tick = time => {
    const elapsed = clamp((time - this.lastFrame) / 1000, 0, .042);
    this.lastFrame = time;
    let moving = false;
    for (const spring of this.springs) {
      if (spring.update(elapsed)) moving = true;
    }
    this.render();
    this.frame = moving ? requestAnimationFrame(this.tick) : 0;
  };

  render() {
    const x = this.x.value;
    const y = this.y.value;
    const style = this.face.style;
    if (x !== this.renderedX || y !== this.renderedY) {
      this.renderedX = x;
      this.renderedY = y;
      style.setProperty('--rx', `${-y * (this.inInspection ? 17 : 12)}deg`);
      style.setProperty('--ry', `${x * (this.inInspection ? 21 : 14)}deg`);
      style.setProperty('--light-x', `${50 + x * 45}%`);
      style.setProperty('--light-y', `${50 + y * 44}%`);
      style.setProperty('--foil-x', `${50 - x * 43}%`);
      style.setProperty('--foil-y', `${50 - y * 46}%`);
      style.setProperty('--foil-swing', `${21 * x - 12 * y}deg`);
      style.setProperty('--shadow-x', `${-x * 15}px`);
      style.setProperty('--shadow-y', `${13 - y * 8}px`);
    }
    style.setProperty('--reflection', this.light.value);
    style.setProperty('--press', this.press.value);
  }

  reset(immediate = reducedMotion.matches) {
    this.x.target = this.y.target = this.light.target = 0;
    this.press.target = 1;
    if (immediate) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.springs.forEach(spring => spring.snap());
      this.render();
    } else {
      this.start();
    }
  }

  destroy() {
    this.events.abort();
    this.reset(true);
  }
}
