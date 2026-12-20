const motion = matchMedia('(prefers-reduced-motion: reduce)');
const staticLayout = matchMedia('(max-width: 720px), (pointer: coarse)');
const scenes = ['about', 'projects', 'contact'].map(id => document.getElementById(id));
const copies = scenes.map(scene => scene.querySelector('.scene-copy'));
const header = document.querySelector('.site-header');
const index = document.getElementById('project-index');
const projectLinks = Array.from(index.querySelectorAll('.project-row'));
const details = projectLinks.map(link => document.querySelector(link.hash));
const homeCanvas = document.getElementById('home-grain');
let grain;
let field;
let loadingArtwork;

let active = -1;
let open = null;
let preview = null;
let historyFrame = 0;
let frame = 0;
let lastScroll = -Infinity;

document.documentElement.classList.add('enhanced');
history.scrollRestoration = 'manual';

const clamp = (value) => Math.min(1, Math.max(0, value));
const route = () => location.hash.slice(1) || 'about';

function boundaryProgress(top, center, range) {
  const progress = clamp(.5 + (center - top) / (2 * range));
  return progress * progress * (3 - 2 * progress);
}

function update() {
  cancelAnimationFrame(frame);
  frame = 0;
  if (staticLayout.matches || !field) return;
  const top = header.offsetHeight;
  const height = Math.max(1, innerHeight - top);
  const center = top + height / 2;
  const range = Math.min(height * .31, 210);
  const intoProjects = boundaryProgress(scenes[1].getBoundingClientRect().top, center, range);
  const intoContact = boundaryProgress(scenes[2].getBoundingClientRect().top, center, range);
  active = intoContact >= .5 ? 2 : (intoProjects >= .5 ? 1 : 0);

  const projectShape = Number(open?.dataset.field || preview?.dataset.field || 1);
  const grainAvailable = grain.available;
  const homeOpacity = grainAvailable ? 1 - intoProjects : 0;
  const textBounds = copies.map(copy => copy.getBoundingClientRect());
  field.setTextBounds(textBounds);
  grain.setTextBounds(textBounds);

  // The Canvas home scene is only used when WebGL is unavailable.
  if (grainAvailable || intoProjects === 1) {
    field.setComposition(projectShape, 2, intoContact);
  } else {
    field.setComposition(0, projectShape, intoProjects);
  }
  grain.setOpacity(homeOpacity);
  field.setOpacity(1 - homeOpacity);
}

function scheduleUpdate() {
  if (!frame && field && !staticLayout.matches) frame = requestAnimationFrame(update);
}

function configureArtwork() {
  if (staticLayout.matches) {
    cancelAnimationFrame(frame);
    frame = 0;
    preview = null;
    grain?.setOpacity(0);
    field?.setOpacity(0);
    for (const animation of scenes[1].getAnimations({ subtree: true })) animation.cancel();
    return;
  }
  if (field) {
    scheduleUpdate();
    return;
  }

  loadingArtwork ??= Promise.all([import('./grain-field.js'), import('./pixel-field.js')])
    .then(([{ GrainField }, { PixelField }]) => {
      if (staticLayout.matches) return;
      grain = new GrainField(homeCanvas, motion);
      field = new PixelField(document.getElementById('project-grain'), motion);
      const layoutObserver = new ResizeObserver(scheduleUpdate);
      layoutObserver.observe(document.querySelector('main'));
      copies.forEach(copy => layoutObserver.observe(copy));
      update();
    })
    .catch(error => console.warn('Artwork could not initialize', error))
    .finally(() => { loadingArtwork = undefined; });
}

function setDetail(detail) {
  const hasDetail = Boolean(detail);
  index.hidden = hasDetail;
  details.forEach(article => { article.hidden = article !== detail; });
  scenes[1].setAttribute('aria-labelledby', detail ? detail.querySelector('h3').id : 'projects-title');
  open = detail;
  preview = null;
}

function titleTransition(source, target, body) {
  if (motion.matches || !source || !target || !target.animate) return;
  const end = target.getBoundingClientRect();
  const scale = source.height / end.height;
  if (!Number.isFinite(scale) || !scale) return;
  target.animate([
    { transform: `translate(${source.left - end.left}px, ${source.top - end.top}px) scale(${scale})` },
    { transform: 'translate(0, 0) scale(1)' }
  ], { duration: 570, easing: 'cubic-bezier(.22, 1, .36, 1)' });
  target.style.transformOrigin = 'top left';
  body?.animate([{ opacity: .35, transform: 'translateY(9px)' }, { opacity: 1, transform: 'translateY(0)' }], {
    duration: 450, easing: 'cubic-bezier(.22, 1, .36, 1)'
  });
}

function navigate(id, options = {}) {
  const { push = false, focus = false, smooth = false } = options;
  const animate = options.animate && !staticLayout.matches && !motion.matches;
  const targetDetail = details.find(detail => detail.id === id) || null;
  const oldDetail = open;
  const entering = targetDetail && targetDetail !== oldDetail;
  const exiting = oldDetail && !targetDetail && id === 'projects';
  const linkFor = detail => projectLinks[details.indexOf(detail)];
  let source;
  if (animate && entering && !oldDetail && active === 1) {
    source = linkFor(targetDetail).querySelector('strong').getBoundingClientRect();
  }
  if (animate && exiting) source = oldDetail.querySelector('h3').getBoundingClientRect();

  const aliases = { home: 'about', awards: 'projects' };
  const scrollTarget = targetDetail ? scenes[1] : document.getElementById(aliases[id] || id);
  if (!scrollTarget) return;
  if (scrollTarget instanceof HTMLDetailsElement) scrollTarget.open = true;

  if (push && id !== route()) {
    if (exiting) history.replaceState(null, '', '#' + id);
    else history.pushState({ fromProjectIndex: Boolean(entering && route() === 'projects') }, '', '#' + id);
  }
  if (entering || exiting) {
    for (const animated of scenes[1].getAnimations({ subtree: true })) animated.cancel();
  }
  if (targetDetail !== oldDetail) setDetail(targetDetail);
  const noMotion = staticLayout.matches || motion.matches || entering || exiting;
  if (staticLayout.matches && scrollTarget === scenes[0]) {
    window.scrollTo({ top: 0, behavior: 'instant' });
  } else {
    scrollTarget.scrollIntoView({ behavior: smooth && !noMotion ? 'smooth' : 'instant' });
  }
  const focusTarget = targetDetail?.querySelector('h3') || (exiting ? linkFor(oldDetail) : scrollTarget.querySelector('h1, h2'));
  if (focus) focusTarget?.focus({ preventScroll: true });

  if (source) {
    titleTransition(source, entering ? focusTarget : linkFor(oldDetail).querySelector('strong'),
      entering ? targetDetail.querySelector('.intro') : null);
  }
  update();
}

function closeProject() {
  if (history.state?.fromProjectIndex) {
    history.back();
  } else {
    navigate('projects', { push: true, focus: true, animate: true });
  }
}

function initialRoute() {
  setDetail(null);
  if (location.hash) navigate(route());
  else update();
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  const id = link.hash.slice(1);
  if (!id || id === 'main') return;
  event.preventDefault();
  if (open && id === 'projects') closeProject();
  else navigate(id, { push: true, focus: true, smooth: true, animate: true });
});

function restoreRoute() {
  if (historyFrame || route() === 'main') return;
  historyFrame = requestAnimationFrame(() => {
    historyFrame = 0;
    navigate(route(), { focus: true, animate: true });
  });
}
window.addEventListener('popstate', restoreRoute);
window.addEventListener('hashchange', restoreRoute);
window.addEventListener('scroll', () => {
  if (staticLayout.matches || !field) return;
  lastScroll = performance.now();
  preview = null;
  leaveField();
  scheduleUpdate();
}, { passive: true });
window.addEventListener('resize', scheduleUpdate);
motion.addEventListener('change', scheduleUpdate);
staticLayout.addEventListener('change', configureArtwork);
homeCanvas.addEventListener('grainavailability', scheduleUpdate);

document.addEventListener('keydown', event => {
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.defaultPrevented) return;
  if (event.key === 'Escape' && open) {
    event.preventDefault();
    closeProject();
  }
});

projectLinks.forEach((link, i) => {
  function previewProject(event) {
    if (staticLayout.matches || !field || event.pointerType === 'touch'
      || performance.now() - lastScroll < 130 || preview === details[i]) return;
    preview = details[i];
    scheduleUpdate();
  }
  link.addEventListener('pointerenter', previewProject);
  link.addEventListener('pointermove', previewProject);
  link.addEventListener('pointerleave', () => {
    if (preview !== details[i]) return;
    preview = null;
    scheduleUpdate();
  });
});

function moveField(event) {
  if (staticLayout.matches || !field || motion.matches || !event.isPrimary || event.pointerType === 'touch') return;
  if (event.type === 'pointermove' && performance.now() - lastScroll < 130) return;
  field.setPointer(event.clientX, event.clientY);
  grain.setPointer(event.clientX, event.clientY);
  if (event.type === 'pointerdown' && event.button === 0) grain.scatter(event.clientX, event.clientY);
}

function leaveField() {
  field?.setPointer();
  grain?.setPointer();
}

window.addEventListener('pointermove', moveField, { passive: true });
window.addEventListener('pointerdown', moveField, { passive: true });
window.addEventListener('pointercancel', leaveField, { passive: true });
document.documentElement.addEventListener('pointerleave', leaveField);

initialRoute();
configureArtwork();
