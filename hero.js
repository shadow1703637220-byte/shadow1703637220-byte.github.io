// One reversible timeline: the artwork recedes into the introduction.
export function initHero() {
  const hero = document.querySelector('.hero');
  const scene = hero.querySelector('.hero-fallback');
  const scene2 = hero.querySelector('.hero-scene2');
  const stage = hero.querySelector('.hero-stage');
  const intro = hero.querySelector('.hero-introduction');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const animations = [];
  let frame = 0, timeline;
  const ns = 'http://www.w3.org/2000/svg';
  const galaxy = document.createElementNS(ns, 'svg');
  galaxy.classList.add('hero-galaxy');
  galaxy.setAttribute('viewBox', '0 0 1000 600');
  galaxy.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 12; i++) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', `M 530 ${290 + i * 2} C 690 ${340 + i * 3}, 650 ${150 + i * 2}, 830 ${190 + i * 2} S 1000 ${160 + i * 2}, 1050 100`);
    path.setAttribute('stroke', i % 3 === 0 ? '#ddd6a6' : '#a8c8e5');
    path.setAttribute('stroke-width', i % 3 === 0 ? '1' : '.6');
    galaxy.append(path);
  }
  scene2.insertBefore(galaxy, intro);

  function track(element, start, end, from, to) {
    if (!element) return;
    const animation = element.animate([
      { ...from, offset: 0 }, { ...from, offset: start, easing: 'cubic-bezier(.32,0,.22,1)' },
      { ...to, offset: end }, { ...to, offset: 1 },
    ], timeline ? { timeline, rangeStart: 'contain 0%', rangeEnd: 'contain 100%', fill: 'both' }
      : { duration: 1000, fill: 'both' });
    if (!timeline) { animation.pause(); animation.currentTime = 0; }
    animations.push(animation);
  }
  function update() {
    frame = 0;
    if (reduced.matches) return;
    const p = Math.max(0, Math.min(1, -hero.getBoundingClientRect().top / Math.max(1, hero.offsetHeight - stage.offsetHeight)));
    if (intro.inert !== (p < .68)) intro.inert = p < .68;
    if (!timeline) animations.forEach(a => { a.currentTime = p * 1000; });
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(update); }
  function setup() {
    animations.splice(0).forEach(a => a.cancel());
    hero.classList.toggle('is-painted', !reduced.matches);
    intro.inert = true;
    if (reduced.matches) return;
    timeline = typeof ViewTimeline === 'function' && CSS.supports('animation-range: contain 0% contain 100%')
      ? new ViewTimeline({subject: hero, axis: 'block', inset: '0px'}) : null;
    track(hero.querySelector('.scroll-cue'), 0, .18, {opacity: 1}, {opacity: 0});
    track(scene, .02, .65, {transform: 'translateY(0%) scale(1)', opacity: 1},
      {transform: 'translateY(-4%) scale(1.09)', opacity: 0});
    track(scene2, .12, .66, {opacity: 0}, {opacity: 1});
    track(intro, .29, .76, {translate: '0 32px', opacity: 0}, {translate: '0 0', opacity: 1});
    update();
  }
  ['scroll','resize','page-transition-end'].forEach(name => addEventListener(name, schedule, {passive:true}));
  reduced.addEventListener('change', setup);
  setup();
}
