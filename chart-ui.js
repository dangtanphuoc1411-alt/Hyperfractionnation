const ChartUI = (() => {
  const root = document.documentElement;
  const themeKey = 'bed-xatri-theme';
  const isLight = () => root.dataset.theme === 'light';

  try {
    const saved = localStorage.getItem(themeKey);
    if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
  } catch {}

  const dark = {
    grid: 'rgba(166, 191, 204, 0.14)',
    axis: 'rgba(166, 191, 204, 0.42)',
    tick: '#a9bec5',
    label: '#d3e4e9',
    muted: '#c5d6dc',
    subText: '#a7bcc3',
    ink: '#f4f3eb',
    amber: '#f6ad63',
    amberSoft: 'rgba(246, 173, 99, 0.48)',
    amberGuide: 'rgba(246, 173, 99, 0.5)',
    amberGuideSoft: 'rgba(246, 173, 99, 0.35)',
    amberGuideStrong: 'rgba(246, 173, 99, 0.65)',
    teal: '#83dad0',
    tealArea: 'rgba(131, 218, 208, 0.09)',
    tealSoft: 'rgba(131, 218, 208, 0.48)',
    tealGuide: 'rgba(131, 218, 208, 0.45)',
    warn: '#ff7b6b',
    warnArea: 'rgba(255, 123, 107, 0.16)',
    warnFill: 'rgba(255, 123, 107, 0.78)',
    warnStroke: '#ff9c8f',
    baseBar: '#3c5d6e',
    doneBar: '#4f7082',
    doseLine: '#9eb5c0',
    reference: 'rgba(244, 243, 235, 0.45)',
    referenceSoft: 'rgba(244, 243, 235, 0.32)',
    outline: '#071119',
    onBar: '#0a1218',
    tagBg: 'rgba(7, 17, 25, 0.90)'
  };

  const light = {
    grid: 'rgba(8, 21, 38, 0.17)',
    axis: 'rgba(8, 21, 38, 0.68)',
    tick: '#1a2f44',
    label: '#0e243d',
    muted: '#24394e',
    subText: '#24394e',
    ink: '#081526',
    amber: '#b84300',
    amberSoft: 'rgba(184, 67, 0, 0.48)',
    amberGuide: 'rgba(184, 67, 0, 0.65)',
    amberGuideSoft: 'rgba(184, 67, 0, 0.48)',
    amberGuideStrong: 'rgba(184, 67, 0, 0.85)',
    teal: '#00635d',
    tealArea: 'rgba(0, 99, 93, 0.13)',
    tealSoft: 'rgba(0, 99, 93, 0.48)',
    tealGuide: 'rgba(0, 99, 93, 0.48)',
    warn: '#b41c18',
    warnArea: 'rgba(180, 28, 24, 0.17)',
    warnFill: 'rgba(180, 28, 24, 0.84)',
    warnStroke: '#8f110e',
    baseBar: '#536b82',
    doneBar: '#4c657d',
    doseLine: '#3d566e',
    reference: 'rgba(8, 21, 38, 0.50)',
    referenceSoft: 'rgba(8, 21, 38, 0.50)',
    outline: '#ffffff',
    onBar: '#ffffff',
    tagBg: '#ffffff'
  };

  function chartPalette() {
    return isLight() ? light : dark;
  }

  function init(redraw) {
    const button = document.getElementById('mod-theme-toggle');
    const icon = document.getElementById('mod-theme-icon');
    const label = document.getElementById('mod-theme-label');
    const meta = document.querySelector('meta[name="theme-color"]');
    const grid = document.querySelector('.mod-charts-grid');
    const { text } = SiteLanguage;

    function sync(mode, persist = false) {
      root.dataset.theme = mode;
      const lightMode = isLight();
      button.setAttribute('aria-pressed', String(lightMode));
      icon.textContent = lightMode ? '☾' : '☀';
      label.textContent = lightMode ? text('Chế độ tối', 'Dark mode') : text('Chế độ sáng', 'Light mode');
      meta.setAttribute('content', lightMode ? '#eaedf2' : '#0a1218');
      if (persist) {
        try { localStorage.setItem(themeKey, mode); } catch {}
      }
      const colors = chartPalette();
      grid.querySelectorAll('[data-chart-color]').forEach(swatch => {
        swatch.style.backgroundColor = colors[swatch.dataset.chartColor];
      });
      redraw();
    }

    const currentMode = () => isLight() ? 'light' : 'dark';
    const toggle = () => sync(isLight() ? 'dark' : 'light', true);
    button.addEventListener('click', toggle);
    document.addEventListener('keydown', event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (event.key.toLowerCase() === 't' && !event.target.closest?.('input, textarea, select')) {
        event.preventDefault();
        toggle();
      }
    });
    window.addEventListener('storage', event => {
      if (event.key === themeKey && (event.newValue === 'light' || event.newValue === 'dark')) {
        sync(event.newValue);
      }
    });
    document.addEventListener('site-language-change', () => sync(currentMode()));
    if (window.ResizeObserver) new ResizeObserver(redraw).observe(grid);
    window.addEventListener('resize', redraw);
    document.fonts?.ready.then(redraw);
    sync(currentMode());
  }

  function setupCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function drawAxes(ctx, pad, w, h, xTicks, yTicks, xLabel, yLabel) {
    const colors = chartPalette();
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;

    ctx.strokeStyle = colors.grid;
    ctx.lineWidth = 1;
    yTicks.forEach(tk => {
      ctx.beginPath();
      ctx.moveTo(pad.l, tk.py);
      ctx.lineTo(w - pad.r, tk.py);
      ctx.stroke();
    });
    xTicks.forEach(tk => {
      ctx.beginPath();
      ctx.moveTo(tk.px, pad.t);
      ctx.lineTo(tk.px, h - pad.b);
      ctx.stroke();
    });

    ctx.strokeStyle = colors.axis;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t);
    ctx.lineTo(pad.l, h - pad.b);
    ctx.lineTo(w - pad.r, h - pad.b);
    ctx.stroke();

    ctx.fillStyle = colors.tick;
    ctx.font = (isLight() ? '700 ' : '') + '11px SFMono-Regular, Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    yTicks.forEach(tk => ctx.fillText(tk.label, pad.l - 8, tk.py));

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    xTicks.forEach(tk => ctx.fillText(tk.label, tk.px, h - pad.b + 7));

    ctx.fillStyle = colors.label;
    ctx.font = '600 11px Manrope, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(xLabel, pad.l + pw / 2, h - 4, pw);

    ctx.save();
    ctx.translate(14, pad.t + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(yLabel, 0, 0, ph);
    ctx.restore();
  }

  function drawTag(ctx, x, y, text, color, align = 'left') {
    const colors = chartPalette();
    ctx.font = '700 11px SFMono-Regular, Consolas, monospace';
    const tw = ctx.measureText(text).width;
    const bw = tw + 12, bh = 20;
    const cw = ctx.canvas.clientWidth || 400;
    const ch = ctx.canvas.clientHeight || 280;
    let bx = align === 'right' ? x - bw - 8 : align === 'center' ? x - bw / 2 : x + 8;
    bx = Math.max(6, Math.min(cw - bw - 6, bx));
    const by = Math.max(6, Math.min(ch - bh - 6, y - bh / 2));
    ctx.fillStyle = colors.tagBg;
    ctx.strokeStyle = color;
    ctx.lineWidth = isLight() ? 1.6 : 1;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 4);
    else ctx.rect(bx, by, bw, bh);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + bw / 2, by + bh / 2 + 0.5);
  }

  function drawDot(ctx, x, y, color) {
    const colors = chartPalette();
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = colors.outline;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  function niceMax(val) {
    if (val <= 0) return 10;
    const mag = Math.pow(10, Math.floor(Math.log10(val)));
    const norm = val / mag;
    const step = norm <= 1.2 ? 1.2 : norm <= 1.5 ? 1.5 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 3 ? 3 : norm <= 4 ? 4 : norm <= 5 ? 5 : norm <= 6 ? 6 : norm <= 8 ? 8 : 10;
    return step * mag;
  }

  return { setupCanvas, drawAxes, drawTag, drawDot, niceMax, chartPalette, init };
})();
