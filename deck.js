import { clamp, InteractiveCard, reducedMotion, Spring } from './card.js';

const mix = (from, to, amount) => from + (to - from) * amount;
const easeInOut = t => t * t * (3 - 2 * t);
const stackX = [0, 8, -6, 13];
const stackY = [0, -3.3, -4.2, -6.2];
const stackAngle = [0, 7, -5, 12];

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
    this.exitStart = Infinity;
    this.exitDistance = 1;
    this.section.style.setProperty('--card-total', this.cards.length);
    this.stage.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight');

    this.contactCue = this.stage.querySelector('.contact-cue');
    this.status = this.stage.querySelector('.deck-status');

    window.addEventListener('scroll', this.readScroll, { passive: true });
    new ResizeObserver(this.readScroll).observe(section);
    reducedMotion.addEventListener('change', () => {
      this.cards.forEach(card => card.reset(true));
      this.readScroll();
    });
    document.addEventListener('keydown', this.onKeyDown);
    this.setupSwipe();
  }

  measure() {
    const top = this.section.getBoundingClientRect().top + window.scrollY;
    const step = this.anchor.offsetTop;
    return { top, step };
  }

  go(index, immediate = reducedMotion.matches) {
    const { top, step } = this.measure();
    window.scrollTo({ top: top + step * index, behavior: immediate ? 'instant' : 'smooth' });
    if (immediate) {
      this.position.snap(index);
      this.render();
    }
  }

  move(direction) {
    const current = clamp(Math.round(this.position.target), 0, this.last);
    this.go(clamp(current + direction, 0, this.last));
  }

  readScroll = () => {
    const { top, step } = this.measure();
    if (!step) return;
    const stageHeight = this.stage.offsetHeight;
    this.exitStart = (this.section.offsetHeight - stageHeight) / step;
    this.exitDistance = stageHeight * .46 / step;
    this.position.target = clamp((window.scrollY - top) / step, 0, this.exitStart + this.exitDistance);
    if (reducedMotion.matches) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.position.snap(this.position.target);
      this.render();
    } else if (!this.frame && this.position.value !== this.position.target) {
      this.lastFrame = performance.now();
      this.frame = requestAnimationFrame(this.tick);
    }
  };

  tick = time => {
    const moving = this.position.update(clamp((time - this.lastFrame) / 1000, 0, .042));
    this.lastFrame = time;
    this.render();
    this.frame = moving ? requestAnimationFrame(this.tick) : 0;
  };

  render() {
    const position = clamp(this.position.value, 0, this.last);
    const exitProgress = clamp((this.position.value - this.exitStart) / this.exitDistance, 0, 1);
    const departure = reducedMotion.matches ? Number(exitProgress === 1) : easeInOut(exitProgress);
    const active = Math.round(position);
    const from = Math.min(this.last - 1, Math.floor(position));
    const progress = position - from;
    const phase = easeInOut(progress);
    const swing = Math.sin(Math.PI * progress);
    const spread = reducedMotion.matches
      ? Number(active !== 0)
      : easeInOut(clamp(position * 1.8, 0, 1)) * (1 - departure * .82);
    const total = this.cards.length;
    this.stage.style.setProperty('--departure', departure);
    this.stage.inert = departure === 1;

    this.slots.forEach((slot, index) => {
      const previousRank = (index - from + total) % total;
      const nextRank = (index - from - 1 + total) % total;
      const leaving = previousRank === 0;
      const sweep = leaving ? swing * 45 : 0;
      const x = mix(stackX[previousRank], stackX[nextRank], phase) * spread - sweep;
      const y = mix(stackY[previousRank], stackY[nextRank], phase) * spread - sweep * .11;
      const angle = mix(stackAngle[previousRank], stackAngle[nextRank], phase) * spread - sweep * .38;
      const depth = mix(previousRank, nextRank, phase);
      const rank = progress < .5 ? previousRank : nextRank;
      slot.style.zIndex = String(total - rank);
      slot.style.opacity = String(index === 0 ? 1 : clamp(spread * 1.55, 0, 1));
      if (reducedMotion.matches) {
        slot.style.transform = `translate(${stackX[rank] * spread}%, ${stackY[rank] * spread}%) rotate(${stackAngle[rank] * spread}deg) scale(${1 - rank * .038})`;
      } else {
        slot.style.transform = `translate3d(${x}%, ${y}%, 0) rotate(${angle}deg) scale(${1 - depth * .038})`;
      }
    });

    if (active !== this.active) this.setActive(active);
  }

  setActive(active) {
    const previous = this.cards[this.active];
    const next = this.cards[active];
    const name = next.element.dataset.name;
    const focusCard = previous?.element === document.activeElement;
    const focusContactCue = active !== this.last && this.contactCue === document.activeElement;
    previous?.reset(true);
    this.active = active;
    this.stage.dataset.active = active;
    this.slots.forEach((slot, index) => {
      const current = index === active;
      slot.toggleAttribute('data-current', current);
      slot.inert = !current;
    });
    this.contactCue.hidden = active !== this.last;
    this.status.textContent = active ? `${name}, project ${active} of ${this.last}` : '';
    if (focusCard || focusContactCue) {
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
    let touch;
    let suppressClick = false;
    this.stack.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'touch' || !event.isPrimary) return;
      suppressClick = false;
      touch = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }, { passive: true });
    this.stack.addEventListener('pointerup', event => {
      if (touch?.id !== event.pointerId) return;
      const x = event.clientX - touch.x;
      const y = event.clientY - touch.y;
      touch = null;
      if (Math.abs(x) < 38 || Math.abs(x) < Math.abs(y) * 1.25) return;
      suppressClick = true;
      this.move(x < 0 ? 1 : -1);
    }, { passive: true });
    this.stack.addEventListener('pointercancel', () => { touch = null; }, { passive: true });
    this.stack.addEventListener('click', event => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
    }, true);
  }
}
