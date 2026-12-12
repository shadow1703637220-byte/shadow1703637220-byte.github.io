// A short, reversible rise. Native view timelines need no JS scroll loop.
export function initScrollScenes() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const native = typeof ViewTimeline === 'function' && CSS.supports('animation-range: cover 0px cover 160px');
  const selector = '.intro-main, .intro-aside, .desk-window, .project-folder, .earth-stage, .footprints-detail, .journal-grid > a, .archive-copy, .photo-box';
  const items = [...document.querySelectorAll(selector)].map(element => {
    element.classList.remove('reveal', 'effect-reveal');
    return {element, animation:null, last:-1};
  });
  let frame = 0;
  function update() {
    frame = 0;
    if (native || reduced.matches || document.body.classList.contains('project-view')) return;
    const positions = items.map(({element}) => element.getBoundingClientRect().top);
    items.forEach((item,i) => {
      if (!item.animation) return;
      const progress = Math.max(0, Math.min(1, (innerHeight - positions[i]) / (innerHeight * .35)));
      if (progress !== item.last) item.animation.currentTime = progress * 1000;
      item.last = progress;
    });
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(update); }
  function setup() {
    items.forEach(item => {
      item.animation?.cancel(); item.animation = null; item.last = -1;
      const el = item.element;
      if (reduced.matches || el.matches(':focus-within')) return;
      const options = native ? {
        timeline: new ViewTimeline({subject: el, axis: 'block'}),
        rangeStart: 'cover 0px', rangeEnd: `cover ${Math.round(innerHeight * .35)}px`,
      } : {duration: 1000};
      const animation = el.animate([
        {opacity: 0, translate: native ? '0 24px' : 'none'},
        {opacity: 1, translate: native ? '0 0' : 'none'},
      ], {...options, fill:'both', easing:'cubic-bezier(.22,.61,.36,1)'});
      if (!native) animation.pause();
      item.animation = animation;
    });
    update();
  }
  if (!native) {
    ['scroll','page-transition-end'].forEach(type => addEventListener(type, schedule, {passive:true}));
    new ResizeObserver(schedule).observe(document.querySelector('main'));
  }
  addEventListener('resize', setup, {passive:true});
  document.addEventListener('focusin', e => {
    for (const item of items) if (item.animation && item.element.contains(e.target)) {
      item.animation.cancel(); item.animation = null;
    }
  });
  reduced.addEventListener('change', setup);
  setup();
}
