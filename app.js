import Lenis from './assets/lenis.js';

const { text: t, formatNumber: fmt } = SiteLanguage;
const root = document.documentElement;
const topBar = document.querySelector('#collapsible-bar');
const navHotzone = document.querySelector('#nav-hotzone');
const navHandle = document.querySelector('#nav-handle');
const navClose = document.querySelector('#nav-close');
const toolsMenuBtn = document.querySelector('#tools-menu-btn');
const toolsPopover = document.querySelector('#tools-popover');
const pinToggle = document.querySelector('#toggle-pin');
const pinLabel = document.querySelector('#pin-label');
const handleStation = document.querySelector('#handle-station');
const progressFill = document.querySelector('#hud-progress-fill');

const hero = document.querySelector('.hero');
const stage = document.querySelector('.stage');
const gallery = document.querySelector('.journey');
const canvas = document.querySelector('#journey-canvas');
const chapters = Array.from(document.querySelectorAll('.chapter'));
const slides = Array.from(document.querySelectorAll('.deck-slide'));
const navItems = Array.from(document.querySelectorAll('.hud-nav a[data-slide-index]'));
const moduleLinks = document.querySelector('.module-links');
const sceneName = document.querySelector('#scene-name');
const sceneType = document.querySelector('#scene-type');
const deckCounter = document.querySelector('#deck-counter');
const deckPrev = document.querySelector('#deck-prev');
const deckNext = document.querySelector('#deck-next');
const cleanToggle = document.querySelector('#toggle-clean');
const cleanLabel = document.querySelector('#clean-label');
const cleanRestore = document.querySelector('#clean-restore');
const fsToggle = document.querySelector('#toggle-fullscreen');
const fsLabel = document.querySelector('#fs-label');
const themeToggle = document.querySelector('#toggle-theme');
const themeLabel = document.querySelector('#theme-label');
const themeMeta = document.querySelector('meta[name="theme-color"]');
const THEME_KEY = 'bed-xatri-theme';
let currentTheme = root.dataset.theme === 'light' ? 'light' : 'dark';
const motionToggle = document.querySelector('#motion');
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');

const scenes = [
  ['MODULE 01 · BED KHÔNG TÁI SINH', 'MODULE 01 · BED WITHOUT REPOPULATION'],
  ['MODULE 02 · BED CÓ TÁI SINH', 'MODULE 02 · BED WITH REPOPULATION'],
  ['MODULE 03 · CHUYỂN ĐỔI PHÁC ĐỒ', 'MODULE 03 · SCHEDULE CONVERSION'],
  ['MODULE 04 · SỬA SAI PHÂN LIỀU', 'MODULE 04 · FRACTION CORRECTION']
];

let reduced = motionPreference.matches;
let motionOverridden = false;
let cleanMode = false;
let navOpen = false;
let navPinned = false;
let toolsMenuOpen = false;
let hideTimer = null;
let lenis;
let scene;
let activeChapter = -1;
let activeSlide = 0;
let displayedProgress = null;
let renderedProgress = null;
let lastTime = 0;
let frame = 0;
let contextLost = false;
let sceneFallback = false;
let sceneSized = false;

// ---------------------------------------------------------
// COLLAPSIBLE AUTO-HIDE BAR LOGIC
// ---------------------------------------------------------
function clearHideTimer() {
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
}

function setToolsMenuOpen(open) {
  toolsMenuOpen = Boolean(open);
  if (toolsPopover) toolsPopover.hidden = !toolsMenuOpen;
  toolsMenuBtn?.setAttribute('aria-expanded', String(toolsMenuOpen));
  if (toolsMenuOpen) clearHideTimer();
}

function setNavOpen(open) {
  clearHideTimer();
  navOpen = Boolean(open);
  if (!navOpen) setToolsMenuOpen(false);
  topBar?.classList.toggle('is-hidden', !navOpen);
  root.classList.toggle('nav-open', navOpen);
  navHandle?.setAttribute('aria-expanded', String(navOpen));
}

function setNavPinned(pinned) {
  navPinned = Boolean(pinned);
  pinToggle?.setAttribute('aria-pressed', String(navPinned));
  if (pinLabel) pinLabel.textContent = navPinned ? t('Đang ghim thanh', 'Navigation pinned') : t('Ghim thanh điều hướng', 'Pin navigation');
  if (navPinned) setNavOpen(true);
}

function scheduleAutoHide(delay = 360) {
  if (navPinned || toolsMenuOpen) return;
  clearHideTimer();
  hideTimer = setTimeout(() => {
    if (!navPinned && !toolsMenuOpen && !topBar?.matches(':hover') && !navHotzone?.matches(':hover')) {
      setNavOpen(false);
applyTheme(currentTheme, false);
    }
  }, delay);
}

// Hover top edge -> reveal smoothly; leave -> hide smoothly (unless pinned)
navHotzone?.addEventListener('pointerenter', () => setNavOpen(true));
topBar?.addEventListener('pointerenter', () => clearHideTimer());
topBar?.addEventListener('pointerleave', () => scheduleAutoHide(360));
navHotzone?.addEventListener('pointerleave', () => scheduleAutoHide(420));

// Click micro-handle -> open and pin for easy clicking/touching
navHandle?.addEventListener('click', () => {
  setNavPinned(true);
  setNavOpen(true);
});

pinToggle?.addEventListener('click', () => {
  setNavPinned(!navPinned);
  if (!navPinned) scheduleAutoHide(250);
});

navClose?.addEventListener('click', () => {
  setNavPinned(false);
  setNavOpen(false);
});

toolsMenuBtn?.addEventListener('click', event => {
  event.stopPropagation();
  setToolsMenuOpen(!toolsMenuOpen);
});

// Close popover / unpinned bar when clicking outside
document.addEventListener('pointerdown', event => {
  if (toolsMenuOpen && !event.target.closest?.('.tools-menu-wrap')) {
    setToolsMenuOpen(false);
  }
  if (!navOpen) return;
  if (event.target.closest?.('#collapsible-bar, #nav-handle')) return;
  if (!navPinned) setNavOpen(false);
});

// ---------------------------------------------------------
// 3D CAMERA & SCROLL ENGINE
// ---------------------------------------------------------
function requestFrame() {
  if (!frame) frame = requestAnimationFrame(update);
}

function wakeScroll() {
  if (lenis && lenis.isScrolling !== 'smooth') lenis.raf(performance.now());
  requestFrame();
}

function setMotion() {
  if (reduced) {
    lenis?.destroy();
    lenis = undefined;
  } else if (!lenis) {
    lenis = new Lenis({
      lerp: .145,
      syncTouch: false,
      stopInertiaOnNavigate: true,
      respectReducedMotion: false
    });
    lenis.on('virtual-scroll', wakeScroll);
  }
  root.classList.toggle('reduce-motion', reduced);
  motionToggle?.setAttribute('aria-pressed', String(reduced));
  renderedProgress = null;
  requestFrame();
}

function setCleanMode(next) {
  cleanMode = Boolean(next);
  root.classList.toggle('clean-3d', cleanMode);
  cleanToggle?.setAttribute('aria-pressed', String(cleanMode));
  if (cleanLabel) cleanLabel.textContent = cleanMode ? t('Hiện lại nội dung', 'Show content') : t('Ẩn chữ xem 3D', 'Hide text to view 3D');
  if (cleanRestore) cleanRestore.hidden = !cleanMode;
  if (cleanMode && !navPinned) setNavOpen(false);
}

function setActiveSlideUI(slideIndex, refresh = false) {
  if (!refresh && slideIndex === activeSlide && handleStation?.dataset.init) return;
  activeSlide = slideIndex;
  const el = slides[slideIndex];
  if (!el) return;
  if (handleStation) {
    handleStation.textContent = el.dataset.stationCode || t(`TRẠM 0${slideIndex}`, `STATION 0${slideIndex}`);
    handleStation.dataset.init = '1';
  }
  if (deckCounter) {
    const pad = n => String(n).padStart(2, '0');
    deckCounter.textContent = `${pad(slideIndex + 1)} / ${pad(slides.length)}`;
  }
  navItems.forEach(link => {
    const idx = Number(link.dataset.slideIndex);
    if (idx === slideIndex) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}

function jumpToSlide(index) {
  const clamped = Math.max(0, Math.min(slides.length - 1, index));
  const target = slides[clamped];
  if (!target) return;
  setActiveSlideUI(clamped);
  const targetY = clamped === 0
    ? 0
    : Math.max(0, target.getBoundingClientRect().top + window.scrollY);

  if (lenis && !reduced) {
    lenis.scrollTo(targetY, { duration: 0.9 });
    requestFrame();
  } else {
    window.scrollTo({ top: targetY, behavior: reduced ? 'auto' : 'smooth' });
  }
  // Sau khi chọn module xong, tự ẩn thanh nếu chưa ghim để màn hình 3D thoáng ngay
  if (!navPinned) scheduleAutoHide(220);
}

function updateChapter(index) {
  if (index === activeChapter) return;
  activeChapter = index;
  if (sceneName) sceneName.textContent = t(...scenes[index]);
  stage?.style.setProperty('--stage-image', index % 2 ? 'url("./assets/planning.webp")' : 'url("./assets/linac.webp")');
}

function update(time) {
  const smoothWheel = lenis?.isScrolling === 'smooth';
  if (smoothWheel) lenis.raf(time);
  frame = 0;
  if (lenis?.isScrolling === 'smooth') requestFrame();

  const viewportHeight = window.innerHeight;
  const heroBounds = hero.getBoundingClientRect();
  if (heroBounds.bottom > 0 || reduced) {
    const push = reduced ? 0 : Math.max(0, -heroBounds.top) / heroBounds.height;
    hero.style.setProperty('--hero-zoom', String(1 + push * .14));
    hero.style.setProperty('--hero-shift', `${push * 20}px`);
  }

  // Update overall page progress on the thin bar
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - viewportHeight);
  const scrollPct = Math.min(1, Math.max(0, window.scrollY / maxScroll));
  if (progressFill) progressFill.style.transform = `scaleX(${scrollPct.toFixed(4)})`;

  // Active slide detection
  const focusY = viewportHeight * .35;
  let currentSlideIdx = 0;
  for (let i = 0; i < slides.length; i++) {
    const rect = slides[i].getBoundingClientRect();
    if (rect.top <= focusY) currentSlideIdx = i;
  }
  setActiveSlideUI(currentSlideIdx);

  const journeyBounds = gallery.getBoundingClientRect();
  if (journeyBounds.top >= viewportHeight || journeyBounds.bottom <= 0) {
    lastTime = 0;
    displayedProgress = null;
    return;
  }

  const trackPoint = viewportHeight * .34;
  const frames = chapters.map(chapter => chapter.getBoundingClientRect());
  let index = frames.findIndex(bounds => bounds.bottom > trackPoint);
  if (index === -1) index = frames.length - 1;
  const bounds = frames[index];
  const fraction = Math.min(.999, Math.max(0, (trackPoint - bounds.top) / bounds.height));
  const target = index + fraction;
  updateChapter(index);
  if (!scene || contextLost || !sceneSized) return;

  const dt = lastTime ? Math.min(80, time - lastTime) : 16;
  lastTime = time;
  if (reduced) displayedProgress = index;
  else if (smoothWheel || displayedProgress === null || Math.abs(target - displayedProgress) > 1.75) displayedProgress = target;
  else displayedProgress += (target - displayedProgress) * (1 - Math.exp(-dt / 90));

  const settling = !reduced && Math.abs(target - displayedProgress) > .001;
  if (!settling && !reduced) displayedProgress = target;
  if (renderedProgress !== displayedProgress) {
    scene.draw(displayedProgress, reduced);
    renderedProgress = displayedProgress;
    root.classList.add('scene-ready');
  }
  if (settling) requestFrame();
}

// Smooth slide jump for anchor clicks
document.addEventListener('click', event => {
  const anchor = event.target.closest?.('a[href^="#"]');
  if (!anchor || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const id = anchor.getAttribute('href').slice(1);
  const targetIdx = slides.findIndex(s => s.id === id);
  if (targetIdx !== -1) {
    event.preventDefault();
    jumpToSlide(targetIdx);
  }
});

// Keyboard & Clicker shortcuts (Arrows, PageUp/Down, Space, 0, 1-4, M, H, F, Esc)
document.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (document.querySelector('dialog[open]') || root.classList.contains('editing-copy')) return;
  const interactive = event.target.closest?.('input, textarea, select, [contenteditable="true"]');
  if (interactive) return;

  const key = event.key;
  if (key === 'ArrowRight' || key === 'PageDown') {
    event.preventDefault();
    jumpToSlide(activeSlide + 1);
  } else if (key === 'ArrowLeft' || key === 'PageUp') {
    event.preventDefault();
    jumpToSlide(activeSlide - 1);
  } else if (key === ' ' && !event.target.closest?.('button, a, summary')) {
    event.preventDefault();
    jumpToSlide(event.shiftKey ? activeSlide - 1 : activeSlide + 1);
  } else if (key === '0') {
    event.preventDefault();
    jumpToSlide(0);
  } else if (key === '1' || key === '2' || key === '3' || key === '4') {
    event.preventDefault();
    jumpToSlide(Number(key) + 1);
  } else if (key === 'm' || key === 'M') {
    event.preventDefault();
    if (navOpen) {
      setNavPinned(false);
      setNavOpen(false);
    } else {
      setNavPinned(true);
      setNavOpen(true);
    }
  } else if (key === 'h' || key === 'H') {
    event.preventDefault();
    setCleanMode(!cleanMode);
  } else if (key === 'Escape') {
    if (toolsMenuOpen) { setToolsMenuOpen(false); return; }
    if (cleanMode) setCleanMode(false);
    if (navOpen) {
      setNavPinned(false);
      setNavOpen(false);
    }
  } else if (key === 'f' || key === 'F') {
    event.preventDefault();
    toggleFullscreen();
  } else if (key === 't' || key === 'T') {
    event.preventDefault();
    applyTheme(currentTheme === 'light' ? 'dark' : 'light');
  }
});

deckPrev?.addEventListener('click', () => jumpToSlide(activeSlide - 1));
deckNext?.addEventListener('click', () => jumpToSlide(activeSlide + 1));
cleanToggle?.addEventListener('click', () => setCleanMode(!cleanMode));
cleanRestore?.addEventListener('click', () => setCleanMode(false));

function applyTheme(mode, persist = true) {
  currentTheme = mode === 'light' ? 'light' : 'dark';
  root.dataset.theme = currentTheme;
  const isLight = currentTheme === 'light';
  themeToggle?.setAttribute('aria-pressed', String(isLight));
  if (themeLabel) {
    themeLabel.textContent = isLight ? t('Chế độ tối (3D)', 'Dark mode (3D)') : t('Chế độ sáng (Seminar)', 'Light mode (Seminar)');
  }
  if (themeMeta) {
    themeMeta.setAttribute('content', isLight ? '#eaedf2' : '#0a1218');
  }
  if (persist) {
    try { localStorage.setItem(THEME_KEY, currentTheme); } catch (e) {}
  }
  if (scene?.setTheme) {
    scene.setTheme(currentTheme);
    renderedProgress = null;
    requestFrame();
  }
}

themeToggle?.addEventListener('click', () => {
  applyTheme(currentTheme === 'light' ? 'dark' : 'light');
});

window.addEventListener('storage', event => {
  if (event.key === THEME_KEY && (event.newValue === 'light' || event.newValue === 'dark')) {
    applyTheme(event.newValue, false);
  }
});

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}
fsToggle?.addEventListener('click', toggleFullscreen);
function updateFullscreenLabel() {
  const active = Boolean(document.fullscreenElement);
  fsToggle?.setAttribute('aria-pressed', String(active));
  if (fsLabel) fsLabel.textContent = active ? t('Thoát toàn màn hình', 'Exit fullscreen') : t('Toàn màn hình', 'Fullscreen');
}
document.addEventListener('fullscreenchange', updateFullscreenLabel);

moduleLinks?.addEventListener('pointermove', event => {
  if (reduced || event.pointerType === 'touch') return;
  const card = event.target.closest('.module-links a');
  if (!card) return;
  const area = card.getBoundingClientRect();
  card.style.setProperty('--spotlight-x', `${event.clientX - area.left}px`);
  card.style.setProperty('--spotlight-y', `${event.clientY - area.top}px`);
});

function updateSceneType() {
  if (!sceneType) return;
  sceneType.textContent = sceneFallback || contextLost
    ? t('Hình ảnh tái dựng', 'Reconstructed image')
    : t('Mô phỏng 3D', '3D simulation');
}

function resizeScene() {
  if (scene && !contextLost && stage.clientWidth && stage.clientHeight) {
    scene.resize(stage.clientWidth, stage.clientHeight);
    sceneSized = true;
    renderedProgress = null;
  }
  requestFrame();
}

async function loadScene() {
  try {
    const {createJourney} = await import('./scene.js');
    scene = createJourney(canvas);
    scene.setTheme?.(currentTheme);
    sceneFallback = false;
    updateSceneType();
    resizeScene();
  } catch (error) {
    sceneFallback = true;
    updateSceneType();
    requestFrame();
    console.warn(t('Chế độ hình ảnh tĩnh đang được sử dụng.', 'The static image view is active.'), error);
  }
}

motionToggle?.addEventListener('click', () => {
  motionOverridden = true;
  reduced = !reduced;
  setMotion();
});
motionPreference.addEventListener('change', event => {
  if (!motionOverridden) {
    reduced = event.matches;
    setMotion();
  }
});
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  contextLost = true;
  root.classList.remove('scene-ready');
  updateSceneType();
});
canvas.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  updateSceneType();
  resizeScene();
});
window.addEventListener('scroll', requestFrame, {passive: true});
window.addEventListener('resize', resizeScene, {passive: true});
const layout = new ResizeObserver(requestFrame);
chapters.forEach(chapter => layout.observe(chapter));
const approach = new IntersectionObserver(entries => {
  if (entries.some(entry => entry.isIntersecting)) {
    approach.disconnect();
    loadScene();
  }
}, {rootMargin: '650px'});
approach.observe(gallery);
setMotion();
setActiveSlideUI(0);
setNavOpen(false);

// ---------------------------------------------------------
// LIVE CALCULATORS CHO 4 MODULES CHUẨN
// ---------------------------------------------------------

const m1N = document.querySelector('#m1-n');
const m1D = document.querySelector('#m1-d');
const m1NVal = document.querySelector('#m1-n-val');
const m1DVal = document.querySelector('#m1-d-val');
const m1Total = document.querySelector('#m1-total');
const m1Bed10 = document.querySelector('#m1-bed10');
const m1Bed3 = document.querySelector('#m1-bed3');
const m1Bar10 = document.querySelector('#m1-bar10');
const m1Bar3 = document.querySelector('#m1-bar3');
const m1Delta10 = document.querySelector('#m1-delta10');
const m1Delta3 = document.querySelector('#m1-delta3');
const m1Presets = Array.from(document.querySelectorAll('[data-preset-m1]'));

const m2Dt = document.querySelector('#m2-dt');
const m2K = document.querySelector('#m2-k');
const m2DtVal = document.querySelector('#m2-dt-val');
const m2KVal = document.querySelector('#m2-k-val');
const m2Loss = document.querySelector('#m2-loss');
const m2BedTTumor = document.querySelector('#m2-bedt-tumor');
const m2BedTNormal = document.querySelector('#m2-bedt-normal');
const m2NormalLabel = document.querySelector('#m2-normal-label');
const m2Bar = document.querySelector('#m2-bar');
const m2Comp = document.querySelector('#m2-comp');
const m2NormalBtns = Array.from(document.querySelectorAll('[data-normal-mode]'));
let m2NormalMode = 'late';

const m3Ab = document.querySelector('#m3-ab');
const m3D2 = document.querySelector('#m3-d2');
const m3AbVal = document.querySelector('#m3-ab-val');
const m3D2Val = document.querySelector('#m3-d2-val');
const m3Eqd2 = document.querySelector('#m3-eqd2');
const m3NewPlan = document.querySelector('#m3-new-plan');
const m3NewBed3 = document.querySelector('#m3-new-bed3');
const m3Note = document.querySelector('#m3-note');
const m3Presets = Array.from(document.querySelectorAll('[data-ab-preset]'));

const m4Derr = document.querySelector('#m4-derr');
const m4Rem = document.querySelector('#m4-rem');
const m4DerrVal = document.querySelector('#m4-derr-val');
const m4RemVal = document.querySelector('#m4-rem-val');
const m4Dbed3 = document.querySelector('#m4-dbed3');
const m4Dnew = document.querySelector('#m4-dnew');
const m4Bed10Final = document.querySelector('#m4-bed10-final');
const m4Note = document.querySelector('#m4-note');

function bedFormula(n, d, ab) {
  return n * d * (1 + d / ab);
}

function updateCalculators() {
  if (!m1N || !m1D) return;
  const n = Number(m1N.value);
  const d = Number(m1D.value);
  const D = n * d;

  // MODULE 01: BED cho mô lành & mô bướu không tính tái sinh
  const bed10 = bedFormula(n, d, 10);
  const bed3 = bedFormula(n, d, 3);
  const refBed10 = D * (1 + 2 / 10);
  const refBed3 = D * (1 + 2 / 3);
  const pct10 = ((bed10 - refBed10) / refBed10) * 100;
  const pct3 = ((bed3 - refBed3) / refBed3) * 100;

  m1NVal.textContent = t(`${n} buổi`, `${n} fractions`);
  m1DVal.textContent = `${fmt(d, 1)} Gy`;
  m1Total.textContent = `${fmt(D, 1)} Gy`;
  m1Bed10.innerHTML = `${fmt(bed10)} Gy<sub>10</sub>`;
  m1Bed3.innerHTML = `${fmt(bed3)} Gy<sub>3</sub>`;
  m1Bar10.style.width = `${Math.max(8, Math.min(100, (bed10 / Math.max(bed10, refBed10)) * 100))}%`;
  m1Bar3.style.width = `${Math.max(8, Math.min(100, (bed3 / Math.max(bed3, refBed3)) * 100))}%`;
  const sign = v => (v > 0.05 ? '+' : v < -0.05 ? '−' : '');
  m1Delta10.textContent = `${sign(pct10)}${fmt(Math.abs(pct10), 1)}%`;
  m1Delta3.textContent = `${sign(pct3)}${fmt(Math.abs(pct3), 1)}%`;

  m1Presets.forEach(btn => {
    const [pn, pd] = btn.dataset.presetM1.split(',').map(Number);
    btn.classList.toggle('active', pn === n && Math.abs(pd - d) < 0.01);
  });

  // MODULE 02: BED cho mô lành & mô bướu có tính tái sinh
  const dt = Number(m2Dt?.value ?? 7);
  const kTumor = Number(m2K?.value ?? 0.6);
  const lossTumor = kTumor * dt;
  const bedTTumor = Math.max(0, bed10 - lossTumor);
  const retain = bed10 > 0 ? (bedTTumor / bed10) * 100 : 0;
  const bedPerFx10 = d * (1 + d / 10);
  const compFx = bedPerFx10 > 0 ? lossTumor / bedPerFx10 : 0;

  let bedTNormal, normalSub, normalLabel;
  if (m2NormalMode === 'late') {
    bedTNormal = bed3;
    normalSub = '3';
    normalLabel = t('BED<sub>T</sub> Mô lành muộn (α/β=3)', 'Late-responding tissue BED<sub>T</sub> (α/β = 3)');
  } else {
    bedTNormal = Math.max(0, bed10 - 0.4 * dt);
    normalSub = '10';
    normalLabel = t('BED<sub>T</sub> Mô lành sớm (α/β=10)', 'Early-responding tissue BED<sub>T</sub> (α/β = 10)');
  }

  if (m2DtVal) m2DtVal.textContent = t(`${dt} ngày`, `${dt} days`);
  if (m2KVal) m2KVal.innerHTML = `${fmt(kTumor, 1)} Gy<sub>10</sub>/${t('ng', 'day')}`;
  if (m2Loss) m2Loss.innerHTML = dt > 0 ? `−${fmt(lossTumor)} Gy<sub>10</sub>` : `${fmt(0)} Gy<sub>10</sub>`;
  if (m2BedTTumor) m2BedTTumor.innerHTML = `${fmt(bedTTumor)} Gy<sub>10</sub>`;
  if (m2NormalLabel) m2NormalLabel.innerHTML = normalLabel;
  if (m2BedTNormal) m2BedTNormal.innerHTML = `${fmt(bedTNormal)} Gy<sub>${normalSub}</sub>`;
  if (m2Bar) m2Bar.style.width = `${Math.max(4, Math.min(100, retain))}%`;
  if (m2Comp) m2Comp.textContent = dt > 0 ? t(`Bù ≈ ${fmt(compFx, 1)} buổi`, `Compensation ≈ ${fmt(compFx, 1)} fractions`) : t('Không cần bù', 'No compensation needed');

  // MODULE 03: Chuyển đổi phác đồ điều trị (EQD2 + sang liều mới d2)
  const ab = Number(m3Ab?.value ?? 10);
  const d2 = Number(m3D2?.value ?? 2.0);
  const bedTarget = bedFormula(n, d, ab);
  const eqd2 = bedTarget / (1 + 2 / ab);
  const n2 = bedTarget / (d2 * (1 + d2 / ab));
  const newTotalD = n2 * d2;
  const newBed3 = bedFormula(n2, d2, 3);

  if (m3AbVal) m3AbVal.textContent = `${fmt(ab, 1)} Gy`;
  if (m3D2Val) m3D2Val.textContent = t(`${fmt(d2, 1)} Gy/buổi`, `${fmt(d2, 1)} Gy/fraction`);
  if (m3Eqd2) m3Eqd2.textContent = `${fmt(eqd2)} Gy`;
  if (m3NewPlan) m3NewPlan.textContent = `${fmt(n2, 1)} × ${fmt(d2, 1)} Gy`;
  if (m3NewBed3) m3NewBed3.innerHTML = `${fmt(newBed3)} Gy<sub>3</sub>`;
  if (m3Note) {
    m3Note.textContent = t(`Để giữ cùng BED mô đích (${fmt(bedTarget)} Gy ở α/β = ${fmt(ab, 1)} Gy), chuyển sang ${fmt(d2, 1)} Gy/buổi cần ~${fmt(n2, 1)} buổi (D = ${fmt(newTotalD, 1)} Gy; BED mô lành α/β=3 đạt ${fmt(newBed3)} Gy₃).`, `To preserve target-tissue BED (${fmt(bedTarget)} Gy at α/β = ${fmt(ab, 1)} Gy), ${fmt(d2, 1)} Gy per fraction requires about ${fmt(n2, 1)} fractions (D = ${fmt(newTotalD, 1)} Gy; normal-tissue BED at α/β = 3 is ${fmt(newBed3)} Gy₃).`);
  }
  m3Presets.forEach(btn => {
    btn.classList.toggle('active', Math.abs(Number(btn.dataset.abPreset) - ab) < 0.01);
  });

  // MODULE 04: Sửa sai phân liều
  const dErr = Number(m4Derr?.value ?? 1.8);
  const nRem = Number(m4Rem?.value ?? 10);
  const abLate = 3;
  const planFxBed3 = d * (1 + d / abLate);
  const errFxBed3 = dErr * (1 + dErr / abLate);
  const deltaBed3 = errFxBed3 - planFxBed3;
  const targetRemBed3 = Math.max(0, (nRem + 1) * planFxBed3 - errFxBed3);
  const perRemBed3 = targetRemBed3 / nRem;
  const dNew = perRemBed3 > 0 ? (-1 + Math.sqrt(1 + (4 / abLate) * perRemBed3)) / (2 / abLate) : 0;
  const nPast = Math.max(0, n - nRem - 1);
  const finalBed10 = nPast * d * (1 + d / 10) + dErr * (1 + dErr / 10) + nRem * dNew * (1 + dNew / 10);

  if (m4DerrVal) m4DerrVal.textContent = `${fmt(dErr, 1)} Gy`;
  if (m4RemVal) m4RemVal.textContent = t(`${nRem} buổi`, `${nRem} fractions`);
  if (m4Dbed3) {
    const s = deltaBed3 >= 0 ? '+' : '−';
    m4Dbed3.innerHTML = `${s}${fmt(Math.abs(deltaBed3))} Gy<sub>3</sub>`;
  }
  if (m4Dnew) m4Dnew.textContent = t(`${fmt(dNew, 2)} Gy/buổi`, `${fmt(dNew, 2)} Gy/fraction`);
  if (m4Bed10Final) m4Bed10Final.innerHTML = `${fmt(finalBed10)} Gy<sub>10</sub>`;
  if (m4Note) {
    m4Note.textContent = t(`Nếu 1 buổi chiếu ${fmt(dErr, 1)} Gy thay vì ${fmt(d, 1)} Gy, hiệu chỉnh ${nRem} buổi còn lại về ${fmt(dNew, 2)} Gy/buổi giúp bảo toàn BED mô lành không vượt kế hoạch.`, `If one fraction delivered ${fmt(dErr, 1)} Gy in place of ${fmt(d, 1)} Gy, adjusting the remaining ${nRem} fractions to ${fmt(dNew, 2)} Gy per fraction keeps normal-tissue BED within the plan.`);
  }
}

[m1N, m1D, m2Dt, m2K, m3Ab, m3D2, m4Derr, m4Rem].forEach(el => {
  el?.addEventListener('input', updateCalculators);
});

m1Presets.forEach(btn => {
  btn.addEventListener('click', () => {
    const [pn, pd] = btn.dataset.presetM1.split(',');
    if (m1N) m1N.value = pn;
    if (m1D) m1D.value = pd;
    updateCalculators();
  });
});

m2NormalBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    m2NormalMode = btn.dataset.normalMode;
    m2NormalBtns.forEach(b => b.classList.toggle('active', b === btn));
    updateCalculators();
  });
});

m3Presets.forEach(btn => {
  btn.addEventListener('click', () => {
    if (m3Ab) m3Ab.value = btn.dataset.abPreset;
    updateCalculators();
  });
});

document.addEventListener('site-language-change', () => {
  if (pinLabel) pinLabel.textContent = navPinned ? t('Đang ghim thanh', 'Navigation pinned') : t('Ghim thanh điều hướng', 'Pin navigation');
  if (cleanLabel) cleanLabel.textContent = cleanMode ? t('Hiện lại nội dung', 'Show content') : t('Ẩn chữ xem 3D', 'Hide text to view 3D');
  setActiveSlideUI(activeSlide, true);
  if (sceneName) sceneName.textContent = t(...scenes[Math.max(0, activeChapter)]);
  updateSceneType();
  updateFullscreenLabel();
  scene?.updateLanguage();
  applyTheme(currentTheme, false);
  updateCalculators();
});

updateCalculators();
