import { clamp, coarsePointer, InteractiveCard, reducedMotion, Spring } from './card.js';

const mix = (from, to, amount) => from + (to - from) * amount;
const easeInOut = t => t * t * (3 - 2 * t);
const stackX = [0, 8, -6, 13, -11];
const stackY = [0, -3.3, -4.2, -6.2, -7.4];
const stackAngle = [0, 7, -5, 12, -10];

export class CardDeck {
  constructor(section) {
    this.section = section;
    this.stage = section.querySelector('.deck-stage');
    this.anchor = section.querySelector('.collection-anchor');
    this.stack = section.querySelector('.card-stack');
    this.slots = [...this.stack.children];
    this.cards = this.slots.map(slot => new InteractiveCard(slot.querySelector('.card-link')));
    this.last = this.cards.length - 1;
    this.position = new Spring(0, 22, .92);
    this.active = -1;
    this.frame = 0;
    this.drag = null;
    this.stackOpacity = -1;
    this.pinDistance = Infinity;
    this.section.style.setProperty('--card-total', this.cards.length);
    this.stage.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight');

    this.status = this.stage.querySelector('.deck-status');

    window.addEventListener('scroll', this.readScroll, { passive: true });
    const layoutObserver = new ResizeObserver(this.refreshLayout);
    layoutObserver.observe(section);
    layoutObserver.observe(this.stage);
    reducedMotion.addEventListener('change', () => {
      this.cards.forEach(card => card.reset(true));
      this.readScroll();
    });
    document.addEventListener('keydown', this.onKeyDown);
    this.setupSwipe();
  }

  refreshLayout = () => {
    this.top = this.section.getBoundingClientRect().top + window.scrollY;
    this.step = this.anchor.offsetTop;
    if (!this.step) return;
    this.pinDistance = this.section.offsetHeight - this.stage.offsetHeight;
    if (this.pendingIndex !== undefined) {
      const index = this.pendingIndex;
      delete this.pendingIndex;
      requestAnimationFrame(() => this.go(index, true));
    }
    this.readScroll();
  };

  go(index, immediate = reducedMotion.matches) {
    // A mobile viewport can start at zero until the first resize observation.
    if (!this.step) {
      this.pendingIndex = index;
      return;
    }
    window.scrollTo({ top: this.top + this.step * index, behavior: immediate ? 'instant' : 'smooth' });
    if (immediate) {
      this.position.snap(index);
      this.render();
    }
  }

  move(direction) {
    const current = clamp(Math.round(this.position.target), 0, this.last);
    this.go(clamp(current + direction, 0, this.last));
  }

  syncScroll() {
    this.readScroll();
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.position.snap();
    this.render();
  }

  readScroll = () => {
    if (!this.step || this.drag?.active) return;
    const offset = window.scrollY - this.top;
    const releaseOffset = Math.max(0, offset - this.pinDistance);
    if (releaseOffset !== this.releaseOffset) {
      this.releaseOffset = releaseOffset;
      this.stage.style.setProperty('--deck-release-offset', `${releaseOffset}px`);
    }
    this.position.target = clamp(offset / this.step, 0, this.last);
    if (reducedMotion.matches) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.position.snap(this.position.target);
      this.render();
    } else if (this.position.value !== this.position.target) {
      this.scheduleFrame();
    }
  };

  scheduleFrame() {
    if (this.frame) return;
    this.lastFrame = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  tick = time => {
    if (this.drag?.active && !reducedMotion.matches) this.position.snap(this.drag.preview);
    const moving = this.position.update(clamp((time - this.lastFrame) / 1000, 0, .042));
    this.lastFrame = time;
    this.render();
    this.frame = moving ? requestAnimationFrame(this.tick) : 0;
  };

  render() {
    const position = clamp(this.position.value, 0, this.last);
    const active = Math.round(position);
    const from = Math.min(this.last - 1, Math.floor(position));
    const progress = position - from;
    const phase = easeInOut(progress);
    const swing = Math.sin(Math.PI * progress);
    const sweepDistance = coarsePointer.matches ? 62 : 45;
    const spread = reducedMotion.matches
      ? Number(active !== 0)
      : easeInOut(clamp(position * 1.8, 0, 1));
    const total = this.cards.length;

    // Stay opaque once the stack starts to fan out, so cards never show through each other.
    const opacity = spread > 0 ? 1 : 0;
    if (opacity !== this.stackOpacity) {
      this.stackOpacity = opacity;
      this.slots.slice(1).forEach(slot => { slot.style.opacity = String(opacity); });
    }

    const front = progress < .5 ? from : from + 1;
    if (front !== this.front) {
      this.front = front;
      this.slots.forEach((slot, index) => { slot.style.zIndex = String(total - (index - front + total) % total); });
    }

    this.slots.forEach((slot, index) => {
      const previousRank = (index - from + total) % total;
      const nextRank = (index - from - 1 + total) % total;
      const leaving = previousRank === 0;
      const sweep = leaving ? swing * sweepDistance : 0;
      const x = mix(stackX[previousRank], stackX[nextRank], phase) * spread - sweep;
      const y = mix(stackY[previousRank], stackY[nextRank], phase) * spread - sweep * .11;
      const angle = mix(stackAngle[previousRank], stackAngle[nextRank], phase) * spread
        - (leaving ? swing * 17 : 0);
      const depth = mix(previousRank, nextRank, phase);
      const rank = progress < .5 ? previousRank : nextRank;
      if (reducedMotion.matches) {
        slot.style.transform = `translate(${stackX[rank] * spread}%, ${stackY[rank] * spread}%) rotate(${stackAngle[rank] * spread}deg) scale(${1 - rank * .038})`;
      } else {
        slot.style.transform = `translate3d(${x}%, ${y}%, 0) rotate(${angle}deg) scale(${1 - depth * .038})`;
      }
    });

    if (!this.drag?.active && active !== this.active) this.setActive(active);
  }

  setActive(active) {
    const previous = this.cards[this.active];
    const next = this.cards[active];
    const name = next.element.dataset.name;
    const focusCard = previous?.element === document.activeElement;
    previous?.reset(true);
    this.active = active;
    this.stage.dataset.active = active;
    this.slots.forEach((slot, index) => {
      const current = index === active;
      slot.toggleAttribute('data-current', current);
      slot.inert = !current;
    });
    this.status.textContent = active ? `${name}, project ${active} of ${this.last}` : '';
    if (focusCard) {
      next.element.focus({ preventScroll: true });
    }
  }

  onKeyDown = event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || document.querySelector('dialog[open]')) return;
    const target = event.target;
    if (target !== document.body && !this.stage.contains(target)) return;
    if (Math.abs(this.stage.getBoundingClientRect().top) > 1) return;
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    const index = Math.round(this.position.target) + direction;
    if (index < 0 || index > this.last) return;
    event.preventDefault();
    this.move(direction);
  };

  setupSwipe() {
    let suppressClick = false;
    this.stack.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'touch' || !event.isPrimary || window.scrollY - this.top > this.pinDistance) return;
      suppressClick = false;
      const position = clamp(this.position.value, 0, this.last);
      this.drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        width: this.stack.clientWidth,
        position,
        index: Math.round(position),
        active: false
      };
    }, { passive: true });

    this.stack.addEventListener('pointermove', event => {
      const drag = this.drag;
      if (drag?.id !== event.pointerId) return;
      const x = event.clientX - drag.x;
      const y = event.clientY - drag.y;
      if (!drag.active) {
        if (Math.abs(x) < 9 || Math.abs(x) < Math.abs(y) * 1.25) return;
        drag.active = true;
        this.stack.setPointerCapture(event.pointerId);
      }
      drag.preview = clamp(drag.position - x / drag.width, Math.max(0, drag.index - 1), Math.min(this.last, drag.index + 1));
      if (!reducedMotion.matches) this.scheduleFrame();
    }, { passive: true });

    this.stack.addEventListener('pointerup', event => {
      const drag = this.drag;
      if (drag?.id !== event.pointerId) return;
      this.drag = null;
      if (!drag.active) return;
      suppressClick = true;
      const distance = event.clientX - drag.x;
      const threshold = Math.max(36, drag.width * .15);
      if (Math.abs(distance) >= threshold) {
        const index = clamp(drag.index - Math.sign(distance), 0, this.last);
        if (reducedMotion.matches) {
          this.go(index, true);
          return;
        }
        // The stage stays pinned while the spring settles from the drag.
        window.scrollTo({ top: this.top + this.step * index, behavior: 'instant' });
        this.position.target = index;
      } else {
        this.readScroll();
      }
      if (!reducedMotion.matches) this.scheduleFrame();
    }, { passive: true });

    const cancelDrag = event => {
      if (this.drag?.id !== event.pointerId) return;
      const active = this.drag.active;
      this.drag = null;
      if (active) this.readScroll();
    };
    this.stack.addEventListener('pointercancel', cancelDrag, { passive: true });
    this.stack.addEventListener('lostpointercapture', event => {
      if (event.target === this.stack) cancelDrag(event);
    }, { passive: true });

    this.stack.addEventListener('click', event => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
    }, true);
  }
}
