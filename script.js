import { coarsePointer, InteractiveCard, reducedMotion } from './card.js';
import { CardDeck } from './deck.js';

const root = document.documentElement;
const dialog = document.querySelector('.inspection');
const section = document.querySelector('.deck');
const footer = document.getElementById('footer');
const footerSignature = footer.querySelector('.footer-signature');
const projects = new Map([...document.querySelectorAll('.entry')].map(entry => [entry.id, entry]));
const hash = () => location.hash.slice(1);
const aliases = { home: 'about', awards: 'projects', future: 'profile', contact: 'footer' };

function transformBetween(from, to) {
  return `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
}

class Inspection {
  constructor(element, onClose) {
    this.element = element;
    this.art = element.querySelector('.inspection-art');
    this.copy = element.querySelector('.inspection-copy');
    this.cardTemplate = document.getElementById('inspection-card');
    this.closeButton = element.querySelector('.inspection-close');
    this.closeButton.addEventListener('click', onClose);
    let backdropPress = false;
    const isBackdrop = target => target.matches('.inspection-shell, .inspection-content');
    element.addEventListener('pointerdown', event => { backdropPress = isBackdrop(event.target); });
    element.addEventListener('click', event => {
      if (backdropPress && isBackdrop(event.target)) onClose();
      backdropPress = false;
    });
    element.addEventListener('cancel', event => {
      event.preventDefault();
      onClose();
    });
  }

  open(entry, source, trigger, animate = true) {
    if (this.entry === entry && !this.closing) return;
    if (this.entry) this.finish(false);

    this.entry = entry;
    this.source = source;
    this.trigger = trigger;
    this.originHash = history.state?.inspectionFrom;
    // Keep the original fragment target outside the dialog so deep links open at the card.
    const info = entry.cloneNode(true);
    info.removeAttribute('id');
    info.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
    info.querySelector('h2').id = 'inspection-title';
    info.setAttribute('aria-labelledby', 'inspection-title');
    this.copy.append(info);
    this.element.setAttribute('aria-labelledby', 'inspection-title');
    this.element.toggleAttribute('data-text-only', !source);

    const start = animate ? source?.face.getBoundingClientRect() : null;
    if (source) this.mountCard(source);

    root.classList.add('inspecting');
    this.element.showModal();
    this.element.scrollTop = 0;
    this.closeButton.focus({ preventScroll: true });
    this.art.style.transformOrigin = 'top left';
    const destination = this.art.getBoundingClientRect();
    if (source) {
      source.element.classList.add('is-inspected');
      source.reset(true);
    }
    if (start?.width && destination.width && !reducedMotion.matches) {
      this.flight = this.art.animate([
        { transform: transformBetween(start, destination) },
        { transform: 'none' }
      ], {
        duration: coarsePointer.matches ? 440 : 570,
        easing: coarsePointer.matches
          ? 'cubic-bezier(.2, .75, .25, 1)'
          : getComputedStyle(root).getPropertyValue('--spring').trim()
      });
    }
    this.element.getBoundingClientRect();
    this.element.classList.add('is-visible');
  }

  mountCard(source) {
    const card = this.cardTemplate.content.firstElementChild.cloneNode(true);
    card.dataset.foil = source.element.dataset.foil;
    card.setAttribute('aria-label', `Show back of ${source.element.dataset.name} card`);

    const front = source.face.querySelector('img').cloneNode();
    front.alt = '';
    front.loading = 'eager';
    front.sizes = '(max-width: 535px) 86vw, (max-width: 960px) 460px, 560px';
    card.querySelector('.card-front').append(front);

    const back = card.querySelector('.card-back img');
    let requestedBack = false;
    card.addEventListener('click', async event => {
      if (event.defaultPrevented || this.closing || this.turn) return;
      requestedBack = !requestedBack;
      if (requestedBack && !back.complete) await back.decode().catch(() => {});
      const showBack = requestedBack && back.naturalWidth > 0;
      const showingBack = card.getAttribute('aria-pressed') === 'true';
      if (!this.closing && !this.turn && card.isConnected && showBack !== showingBack) {
        this.turnCard(card, showBack, coarsePointer.matches ? 360 : 460);
      }
    });

    this.art.append(card);
    this.card = new InteractiveCard(card);
  }

  async turnCard(card, showBack, duration) {
    if (reducedMotion.matches) {
      card.setAttribute('aria-pressed', String(showBack));
      return;
    }

    const flipper = card.querySelector('.card-flipper');
    const start = this.turn ? getComputedStyle(flipper).transform : 'none';
    this.turn?.cancel();
    const angle = showBack ? 89.5 : -89.5;
    const pose = degrees => `perspective(1100px) rotateY(${degrees}deg)`;
    const fold = flipper.animate([
      { transform: start },
      { transform: pose(angle) }
    ], { duration: duration / 2, easing: 'cubic-bezier(.42, 0, .85, .57)', fill: 'forwards' });
    this.turn = fold;
    await fold.finished.catch(() => {});
    if (this.turn !== fold || !card.isConnected) return;

    // Exchange the two flat faces at the edge of the turn.
    card.setAttribute('aria-pressed', String(showBack));
    const unfold = flipper.animate([
      { transform: pose(-angle) },
      { transform: 'none' }
    ], { duration: duration / 2, easing: 'cubic-bezier(.15, .43, .32, 1)' });
    this.turn = unfold;
    fold.cancel();
    await unfold.finished.catch(() => {});
    if (this.turn === unfold) this.turn = null;
  }

  close() {
    if (!this.entry || this.closing) return;
    this.closing = true;
    this.element.classList.remove('is-visible');
    if (reducedMotion.matches) {
      this.finish(true);
      return;
    }
    const start = this.art.getBoundingClientRect();
    this.flight?.cancel();
    this.card?.reset(true);
    const card = this.card?.element;
    if (card?.getAttribute('aria-pressed') === 'true') {
      this.turnCard(card, false, 220);
    } else {
      this.turn?.cancel();
      this.turn = null;
    }
    const resting = this.art.getBoundingClientRect();
    const destination = this.source?.element.getBoundingClientRect();
    const duration = coarsePointer.matches ? 330 : 405;
    if (destination?.width && start.bottom > 0 && start.top < innerHeight) {
      this.flight = this.art.animate([
        { transform: transformBetween(start, resting) },
        { transform: transformBetween(destination, resting) }
      ], { duration, easing: 'cubic-bezier(.35, .07, .24, 1)', fill: 'forwards' });
    } else {
      this.flight = this.art.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration,
        easing: 'ease',
        fill: 'forwards'
      });
    }
    this.closeTimer = window.setTimeout(() => this.finish(true), duration + 25);
  }

  finish(restoreFocus) {
    window.clearTimeout(this.closeTimer);
    this.turn?.cancel();
    this.turn = null;
    this.flight?.cancel();
    this.flight = null;
    this.card?.destroy();
    this.card = null;
    this.source?.element.classList.remove('is-inspected');
    this.element.classList.remove('is-visible');
    this.element.close();
    if (!restoreFocus && this.trigger) this.trigger.blur();
    root.classList.remove('inspecting');
    this.copy.replaceChildren();
    this.art.replaceChildren();
    if (restoreFocus) {
      const target = this.trigger || this.source?.element || footerSignature;
      target.focus({ preventScroll: true });
    }
    this.entry = null;
    this.source = null;
    this.trigger = null;
    this.closing = false;
  }
}

if (typeof dialog.showModal === 'function') {
  const deck = new CardDeck(section);
  const inspector = new Inspection(dialog, closeInspection);
  const navigation = [...document.querySelectorAll('.site-header [data-section]')];
  const routes = new Map(deck.cards.map(card => [card.element.hash.slice(1), card]));
  const navigationType = performance.getEntriesByType('navigation')[0]?.type;
  let routeTimer = 0;
  let closingViaHistory = false;
  let currentSection;

  function showSection(id, immediate = reducedMotion.matches) {
    if (id === 'about' || id === 'projects') deck.go(Number(id === 'projects'), immediate);
    if (id === 'footer') footer.scrollIntoView({ behavior: immediate ? 'instant' : 'smooth' });
  }

  function readRoute(initial = false) {
    routeTimer = 0;
    closingViaHistory = false;
    const id = aliases[hash()] || hash() || 'about';
    const entry = projects.get(id);
    if (entry) {
      if (inspector.entry === entry && !inspector.closing) return;
      if (inspector.entry) inspector.finish(false);
      const card = routes.get(id);
      if (card) deck.go(deck.cards.indexOf(card), true);
      else showSection('footer', true);
      inspector.open(entry, card, undefined, !initial);
    } else if (inspector.entry) {
      const returning = hash() === inspector.originHash;
      if (!returning) {
        inspector.finish(false);
        showSection(id, true);
      } else {
        inspector.close();
      }
    } else {
      showSection(id, true);
    }
  }

  function closeInspection() {
    if (closingViaHistory || inspector.closing) return;
    if (history.state?.inspectionFrom !== undefined) {
      closingViaHistory = true;
      history.back();
    } else {
      const id = inspector.entry.id;
      const sectionId = id === 'profile' ? 'about' : id === 'pokepy' ? 'footer' : 'projects';
      history.replaceState(null, '', `#${sectionId}`);
      inspector.close();
    }
  }

  function updateNavigation() {
    const id = deck.active > 0 ? 'projects' : 'about';
    if (id === currentSection) return;
    currentSection = id;
    navigation.forEach(link => {
      if (link.hash === `#${id}`) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-section], a.card-link');
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const id = link.hash.slice(1);
    event.preventDefault();
    const entry = projects.get(id);
    if (entry) {
      history.pushState({ inspectionFrom: hash() }, '', link.hash);
      inspector.open(entry, routes.get(id), link);
    } else {
      if (link.hash !== location.hash) history.pushState(null, '', link.hash);
      showSection(id);
    }
  });

  function queueRoute() {
    if (!routeTimer) routeTimer = window.setTimeout(readRoute, 0);
  }

  root.classList.add('enhanced');
  if (navigationType === 'navigate' && (!location.hash || hash() === 'about' || hash() === 'home')) {
    section.dataset.enter = '';
    const first = deck.cards[0].element;
    first.addEventListener('animationend', () => { delete section.dataset.enter; }, { once: true });
  }
  deck.refreshLayout();
  readRoute(true);
  deck.syncScroll();
  updateNavigation();
  const activeObserver = new MutationObserver(updateNavigation);
  activeObserver.observe(deck.stage, { attributes: true, attributeFilter: ['data-active'] });
  window.addEventListener('popstate', queueRoute);
  window.addEventListener('hashchange', queueRoute);
}

const footerYear = footer.querySelector('[data-footer-year]');
footerYear.textContent = Math.max(Number(footerYear.textContent), new Date().getFullYear());
footerSignature.dataset.write = '';
const signatureObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) {
      delete footerSignature.dataset.written;
    } else if (entry.intersectionRatio >= .65) {
      footerSignature.dataset.written = '';
    }
  }
}, { threshold: [0, .65] });
signatureObserver.observe(footerSignature);
