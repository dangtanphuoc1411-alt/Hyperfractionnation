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
// ---------------------------------------------------------
// LƯU & QUẢN LÝ LỊCH SỬ SỐ LIỆU 4 MODULES (NÚT LƯU + TỰ LƯU KHI BẤM LINK)
// ---------------------------------------------------------
(() => {
  const HISTORY_KEY = 'bed-xatri-history-v1';
  const LIVE_STATE_KEY = 'bed-xatri-live-state-v1';

  function loadHistory() {
    try {
      return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function persistHistory(list) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
    } catch (e) {
      console.warn('Không thể lưu localStorage:', e);
    }
    updateHistoryBadges(list.length);
  }

  // Lưu toàn bộ trạng thái thanh trượt hiện tại để đồng bộ sang modules/module1..4.html
  function saveLiveState() {
    try {
      const state = {
        n: Number(m1N?.value ?? 30),
        d: Number(m1D?.value ?? 2.0),
        dt: Number(m2Dt?.value ?? 7),
        kTumor: Number(m2K?.value ?? 0.6),
        normalMode: m2NormalMode,
        ab: Number(m3Ab?.value ?? 10.0),
        d2: Number(m3D2?.value ?? 2.5),
        dErr: Number(m4Derr?.value ?? 3.0),
        nRem: Number(m4Rem?.value ?? 10),
        updatedAt: Date.now()
      };
      localStorage.setItem(LIVE_STATE_KEY, JSON.stringify(state));
    } catch {}
  }

  function captureModuleSnapshot(modCode, trigger = 'manual') {
    const n = Number(m1N?.value ?? 30);
    const d = Number(m1D?.value ?? 2);
    const D = n * d;
    const bed10 = bedFormula(n, d, 10);
    const bed3 = bedFormula(n, d, 3);

    if (modCode === 'M1') {
      return {
        id: Date.now(),
        time: new Date().toLocaleString('vi-VN'),
        module: 'M1',
        trigger,
        inputs: { n, d, D },
        outputs: { bed10, bed3 }
      };
    }

    if (modCode === 'M2') {
      const dt = Number(m2Dt?.value ?? 7);
      const kTumor = Number(m2K?.value ?? 0.6);
      const lossTumor = kTumor * dt;
      const bedTTumor = Math.max(0, bed10 - lossTumor);
      const bedPerFx10 = d * (1 + d / 10);
      const compFx = bedPerFx10 > 0 ? lossTumor / bedPerFx10 : 0;
      const isLate = m2NormalMode === 'late';
      const bedTNormal = isLate ? bed3 : Math.max(0, bed10 - 0.4 * dt);

      return {
        id: Date.now(),
        time: new Date().toLocaleString('vi-VN'),
        module: 'M2',
        trigger,
        inputs: { n, d, dt, kTumor, normalMode: m2NormalMode },
        outputs: { lossTumor, bedTTumor, bedTNormal, normalSub: isLate ? 3 : 10, compFx }
      };
    }

    if (modCode === 'M3') {
      const ab = Number(m3Ab?.value ?? 10);
      const d2 = Number(m3D2?.value ?? 2.0);
      const bedTarget = bedFormula(n, d, ab);
      const eqd2 = bedTarget / (1 + 2 / ab);
      const n2 = bedTarget / (d2 * (1 + d2 / ab));
      const newTotalD = n2 * d2;
      const newBed3 = bedFormula(n2, d2, 3);

      return {
        id: Date.now(),
        time: new Date().toLocaleString('vi-VN'),
        module: 'M3',
        trigger,
        inputs: { n, d, ab, d2 },
        outputs: { eqd2, n2, newTotalD, newBed3 }
      };
    }

    if (modCode === 'M4') {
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

      return {
        id: Date.now(),
        time: new Date().toLocaleString('vi-VN'),
        module: 'M4',
        trigger,
        inputs: { n, d, dErr, nRem },
        outputs: { deltaBed3, dNew, finalBed10 }
      };
    }
    return null;
  }

  // Lưu bản ghi (tự chống trùng nếu bộ thông số đầu vào giống hệt bản ghi liền trước)
  function saveModuleRecord(modCode, trigger = 'manual') {
    const snap = captureModuleSnapshot(modCode, trigger);
    if (!snap) return false;
    const list = loadHistory();
    const latest = list[0];
    const isDuplicate =
      latest &&
      latest.module === snap.module &&
      JSON.stringify(latest.inputs) === JSON.stringify(snap.inputs);

    if (isDuplicate) {
      latest.time = snap.time;
      latest.trigger = trigger;
    } else {
      list.unshift(snap);
    }
    persistHistory(list);
    return true;
  }

  function detectModuleFromHref(href) {
    if (!href) return null;
    const match = href.match(/modules\/module([1-4])\.html/i);
    return match ? `M${match[1]}` : null;
  }

  // Tự động lưu số liệu & đồng bộ trạng thái khi bấm vào bất kỳ liên kết module nào
  function handleModuleLinkNavigation(event) {
    const anchor = event.target.closest?.('a[href]');
    if (!anchor) return;
    const modCode = detectModuleFromHref(anchor.getAttribute('href'));
    if (!modCode) return;

    saveLiveState();
    saveModuleRecord(modCode, 'link');
  }

  document.addEventListener('click', handleModuleLinkNavigation, true);
  document.addEventListener('auxclick', event => {
    if (event.button === 1) handleModuleLinkNavigation(event);
  }, true);

  function formatRecordCells(rec) {
    const { module: mod, inputs: i, outputs: o } = rec;
    if (mod === 'M1') {
      return {
        badge: 'Module 01',
        inText: `${i.n} ${t('buổi', 'fx')} × ${fmt(i.d, 1)} Gy (D = ${fmt(i.D, 1)} Gy)`,
        outText: `BED₁₀ = ${fmt(o.bed10)} Gy₁₀ | BED₃ = ${fmt(o.bed3)} Gy₃`
      };
    }
    if (mod === 'M2') {
      return {
        badge: 'Module 02',
        inText: `${i.n}×${fmt(i.d, 1)} Gy | ΔT = ${i.dt} ${t('ng', 'd')} | k = ${fmt(i.kTumor, 1)}`,
        outText: `BED_T(${t('bướu', 'tumor')}) = ${fmt(o.bedTTumor)} Gy₁₀ | BED_T(${t('lành', 'normal')}) = ${fmt(o.bedTNormal)} Gy${o.normalSub}`
      };
    }
    if (mod === 'M3') {
      return {
        badge: 'Module 03',
        inText: `${i.n}×${fmt(i.d, 1)} Gy | α/β = ${fmt(i.ab, 1)} → d₂ = ${fmt(i.d2, 1)} Gy`,
        outText: `EQD2 = ${fmt(o.eqd2)} Gy | ${fmt(o.n2, 1)} × ${fmt(i.d2, 1)} Gy (BED₃ = ${fmt(o.newBed3)} Gy₃)`
      };
    }
    const sign = o.deltaBed3 >= 0 ? '+' : '−';
    return {
      badge: 'Module 04',
      inText: `${i.n}×${fmt(i.d, 1)} Gy | ${t('Sai', 'Err')} = ${fmt(i.dErr, 1)} Gy | ${t('Còn', 'Rem')} ${i.nRem}`,
      outText: `ΔBED₃ = ${sign}${fmt(Math.abs(o.deltaBed3))} Gy₃ | d_new = ${fmt(o.dNew, 2)} Gy | BED₁₀ = ${fmt(o.finalBed10)} Gy₁₀`
    };
  }

  const style = document.createElement('style');
  style.textContent = `
    .bed-save-row { display: flex; justify-content: flex-end; margin-top: 10px; }
    .bed-save-btn {
      padding: 6px 12px; border-radius: 8px; font-size: 0.8rem; font-weight: 600;
      cursor: pointer; border: 1px solid rgba(56, 189, 248, 0.45);
      background: rgba(56, 189, 248, 0.14); color: inherit; transition: 0.2s;
    }
    .bed-save-btn:hover { background: rgba(56, 189, 248, 0.28); }
    .bed-history-fab {
      position: fixed; left: 18px; bottom: 18px; z-index: 40;
      padding: 8px 14px; border-radius: 999px; font-size: 0.8rem; font-weight: 600;
      cursor: pointer; border: 1px solid rgba(148, 163, 184, 0.35);
      background: rgba(10, 18, 24, 0.85); color: #f8fafc; backdrop-filter: blur(10px);
    }
    html[data-theme="light"] .bed-history-fab {
      background: rgba(255, 255, 255, 0.9); color: #0f172a;
    }
    html.clean-3d .bed-history-fab { opacity: 0; pointer-events: none; }
    dialog#bed-history-dialog {
      width: min(940px, 94vw); max-height: 84vh; border-radius: 16px;
      border: 1px solid rgba(148, 163, 184, 0.3); padding: 20px;
      background: #0a1218; color: #f1f5f9; box-shadow: 0 24px 60px rgba(0,0,0,0.55);
    }
    html[data-theme="light"] dialog#bed-history-dialog {
      background: #ffffff; color: #0f172a;
    }
    dialog#bed-history-dialog::backdrop { background: rgba(2, 6, 23, 0.65); backdrop-filter: blur(4px); }
    .bh-head, .bh-toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 14px; }
    .bh-tabs, .bh-actions { display: flex; flex-wrap: wrap; gap: 6px; }
    .bh-btn {
      padding: 6px 11px; border-radius: 8px; font-size: 0.8rem; cursor: pointer;
      border: 1px solid rgba(148, 163, 184, 0.3); background: transparent; color: inherit;
    }
    .bh-btn.active { background: #0284c7; color: #fff; border-color: #0284c7; }
    .bh-btn.danger { border-color: rgba(244, 63, 94, 0.5); color: #fb7185; }
    .bh-table-wrap { overflow-x: auto; max-height: 54vh; }
    .bh-table { width: 100%; border-collapse: collapse; font-size: 0.83rem; text-align: left; }
    .bh-table th, .bh-table td { padding: 9px 10px; border-bottom: 1px solid rgba(148, 163, 184, 0.2); }
    .bh-tag { display: inline-block; padding: 2px 8px; border-radius: 6px; font-weight: 600; font-size: 0.76rem; background: rgba(56, 189, 248, 0.18); }
    .bh-src { display: inline-block; margin-left: 5px; font-size: 0.7rem; opacity: 0.72; }
  `;
  document.head.appendChild(style);

  const fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'bed-history-fab';
  document.body.appendChild(fab);

  let menuHistoryLabel = null;
  if (toolsPopover) {
    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'tools-item';
    menuBtn.setAttribute('role', 'menuitem');
    menuBtn.innerHTML = `<span id="menu-history-label"></span><span class="hud-key">L</span>`;
    menuHistoryLabel = menuBtn.querySelector('#menu-history-label');
    menuBtn.addEventListener('click', () => {
      setToolsMenuOpen(false);
      openHistoryModal();
    });
    toolsPopover.appendChild(menuBtn);
  }

  function updateHistoryBadges(count = loadHistory().length) {
    const label = t(`Lịch sử số liệu (${count})`, `Data history (${count})`);
    fab.textContent = label;
    if (menuHistoryLabel) menuHistoryLabel.textContent = label;
  }

  const dialog = document.createElement('dialog');
  dialog.id = 'bed-history-dialog';
  document.body.appendChild(dialog);

  let currentFilter = 'ALL';

  function openHistoryModal() {
    renderHistoryTable();
    dialog.showModal();
  }

  function renderHistoryTable() {
    const all = loadHistory();
    const filtered = currentFilter === 'ALL' ? all : all.filter(item => item.module === currentFilter);

    dialog.innerHTML = `
      <div class="bh-head">
        <strong style="font-size:1.05rem">${t('Lịch sử tính toán 4 Modules', '4-Module Calculation History')}</strong>
        <button type="button" class="bh-btn" id="bh-close">✕</button>
      </div>
      <div class="bh-toolbar">
        <div class="bh-tabs">
          <button type="button" class="bh-btn ${currentFilter === 'ALL' ? 'active' : ''}" data-filter="ALL">${t('Tất cả', 'All')}</button>
          <button type="button" class="bh-btn ${currentFilter === 'M1' ? 'active' : ''}" data-filter="M1">Module 01</button>
          <button type="button" class="bh-btn ${currentFilter === 'M2' ? 'active' : ''}" data-filter="M2">Module 02</button>
          <button type="button" class="bh-btn ${currentFilter === 'M3' ? 'active' : ''}" data-filter="M3">Module 03</button>
          <button type="button" class="bh-btn ${currentFilter === 'M4' ? 'active' : ''}" data-filter="M4">Module 04</button>
        </div>
        <div class="bh-actions">
          <button type="button" class="bh-btn" id="bh-export-csv">${t('Xuất CSV (Excel)', 'Export CSV')}</button>
          <button type="button" class="bh-btn" id="bh-export-json">${t('Sao lưu JSON', 'Backup JSON')}</button>
          <label class="bh-btn" style="display:inline-flex;align-items:center">
            ${t('Nạp JSON', 'Import JSON')} <input type="file" id="bh-import-json" accept=".json" hidden>
          </label>
          <button type="button" class="bh-btn danger" id="bh-clear-all">${t('Xóa tất cả', 'Clear all')}</button>
        </div>
      </div>
      <div class="bh-table-wrap">
        <table class="bh-table">
          <thead>
            <tr>
              <th>${t('Thời gian', 'Time')}</th>
              <th>Module</th>
              <th>${t('Thông số đầu vào', 'Inputs')}</th>
              <th>${t('Kết quả', 'Outputs')}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${filtered.length ? filtered.map(rec => {
              const cell = formatRecordCells(rec);
              const srcTag = rec.trigger === 'link' ? `<span class="bh-src">(${t('chuyển trang', 'link')})</span>` : '';
              return `
                <tr>
                  <td style="white-space:nowrap;opacity:0.8">${rec.time}</td>
                  <td><span class="bh-tag">${cell.badge}</span>${srcTag}</td>
                  <td>${cell.inText}</td>
                  <td><strong>${cell.outText}</strong></td>
                  <td><button type="button" class="bh-btn danger" data-del-id="${rec.id}">✕</button></td>
                </tr>
              `;
            }).join('') : `<tr><td colspan="5" style="text-align:center;opacity:0.7;padding:20px">${t('Chưa có dữ liệu nào được lưu.', 'No saved records yet.')}</td></tr>`}
          </tbody>
        </table>
      </div>
    `;

    dialog.querySelector('#bh-close')?.addEventListener('click', () => dialog.close());
    dialog.querySelectorAll('[data-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        currentFilter = btn.dataset.filter;
        renderHistoryTable();
      });
    });
    dialog.querySelectorAll('[data-del-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.delId);
        persistHistory(loadHistory().filter(item => item.id !== id));
        renderHistoryTable();
      });
    });
    dialog.querySelector('#bh-clear-all')?.addEventListener('click', () => {
      if (!confirm(t('Xóa toàn bộ lịch sử đã lưu?', 'Clear all saved history?'))) return;
      persistHistory([]);
      renderHistoryTable();
    });
    dialog.querySelector('#bh-export-csv')?.addEventListener('click', () => {
      const list = loadHistory();
      if (!list.length) return;
      const rows = [['Thoi_gian', 'Module', 'Nguon_luu', 'Dau_vao', 'Ket_qua']];
      list.forEach(rec => {
        const c = formatRecordCells(rec);
        const src = rec.trigger === 'link' ? 'Chuyen link' : 'Bam nut luu';
        rows.push([rec.time, c.badge, src, c.inText, c.outText].map(v => `"${String(v).replace(/"/g, '""')}"`));
      });
      const blob = new Blob(['\uFEFF' + rows.map(r => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `lich-su-bed-xatri-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
    });
    dialog.querySelector('#bh-export-json')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(loadHistory(), null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `backup-bed-xatri-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    });
    dialog.querySelector('#bh-import-json')?.addEventListener('change', async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const imported = JSON.parse(await file.text());
        if (Array.isArray(imported)) {
          const map = new Map([...imported, ...loadHistory()].map(item => [item.id, item]));
          persistHistory(Array.from(map.values()).sort((a, b) => b.id - a.id));
          renderHistoryTable();
        }
      } catch {
        alert(t('File JSON không hợp lệ.', 'Invalid JSON file.'));
      }
    });
  }

  const saveBtns = [];
  [
    { mod: 'M1', el: m1Delta3?.parentElement },
    { mod: 'M2', el: m2Comp?.parentElement },
    { mod: 'M3', el: m3Note },
    { mod: 'M4', el: m4Note }
  ].forEach(({ mod, el }) => {
    if (!el) return;
    const row = document.createElement('div');
    row.className = 'bed-save-row';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bed-save-btn';
    btn.textContent = t('+ Lưu số liệu', '+ Save result');
    btn.addEventListener('click', () => {
      if (!saveModuleRecord(mod, 'manual')) return;
      btn.textContent = t('✓ Đã lưu!', '✓ Saved!');
      setTimeout(() => { btn.textContent = t('+ Lưu số liệu', '+ Save result'); }, 1200);
    });
    saveBtns.push(btn);
    row.appendChild(btn);
    el.insertAdjacentElement('afterend', row);
  });

  fab.addEventListener('click', openHistoryModal);
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('dialog[open]') || root.classList.contains('editing-copy')) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    if (e.key === 'l' || e.key === 'L') {
      e.preventDefault();
      openHistoryModal();
    }
  });

  document.addEventListener('site-language-change', () => {
    updateHistoryBadges();
    saveBtns.forEach(btn => { btn.textContent = t('+ Lưu số liệu', '+ Save result'); });
    if (dialog.open) renderHistoryTable();
  });

  updateHistoryBadges();
})();