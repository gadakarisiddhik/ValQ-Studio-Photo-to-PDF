/* =========================================================
   ValQ Studio — Photo to PDF
   ui.js — DOM rendering: image grid, drag & drop reordering,
   lazy thumbnail loading, progress bar, result panel, theme.
   ========================================================= */

const ValQUI = (function () {

  let dragSourceId = null;
  let thumbObserver = null;

  const els = {}; // cached element refs, populated in init()

  function init() {
    els.imageCounter = document.getElementById('imageCounter');
    els.imageGrid = document.getElementById('imageGrid');
    els.previewSection = document.getElementById('previewSection');
    els.settingsSection = document.getElementById('settingsSection');
    els.generateSection = document.getElementById('generateSection');
    els.progressSection = document.getElementById('progressSection');
    els.resultSection = document.getElementById('resultSection');
    els.progressTitle = document.getElementById('progressTitle');
    els.progressBarFill = document.getElementById('progressBarFill');
    els.progressStatus = document.getElementById('progressStatus');

    setupThumbObserver();
    setupThemeToggle();
  }

  /* ---------------------- Theme ---------------------- */

  function setupThemeToggle() {
    const toggle = document.getElementById('themeToggle');
    const saved = safeLocalStorageGet('valq_theme');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const initialDark = saved ? saved === 'dark' : prefersDark;

    applyTheme(initialDark);
    toggle.checked = initialDark;

    toggle.addEventListener('change', () => {
      applyTheme(toggle.checked);
      safeLocalStorageSet('valq_theme', toggle.checked ? 'dark' : 'light');
    });
  }

  function applyTheme(isDark) {
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  }

  function safeLocalStorageGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function safeLocalStorageSet(key, val) {
    try { window.localStorage.setItem(key, val); } catch (e) { /* ignore (private browsing, etc.) */ }
  }

  /* ---------------------- Lazy thumbnail loading ---------------------- */

  function setupThumbObserver() {
    thumbObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const card = entry.target;
        const id = card.dataset.id;
        loadThumbInto(card, id);
        thumbObserver.unobserve(card);
      });
    }, { root: null, rootMargin: '400px 0px', threshold: 0.01 });
  }

  async function loadThumbInto(card, id) {
    const imgEl = card.querySelector('img');
    if (!imgEl) return;
    const url = await ValQImageManager.getThumbnail(id);
    const entry = ValQImageManager.getById(id);
    if (!url || !entry) return;
    imgEl.src = url;
    imgEl.style.transform = entry.rotation ? `rotate(${entry.rotation}deg)` : '';
  }

  /* ---------------------- Section visibility ---------------------- */

  function refreshSectionsVisibility() {
    const count = ValQImageManager.getCount();
    const hasImages = count > 0;
    els.previewSection.hidden = !hasImages;
    els.settingsSection.hidden = !hasImages;
    els.generateSection.hidden = !hasImages;
    if (!hasImages) {
      els.progressSection.hidden = true;
      els.resultSection.hidden = true;
    }
  }

  function updateCounter() {
    const count = ValQImageManager.getCount();
    els.imageCounter.textContent = `${count} / ${ValQUtils.MAX_IMAGES}`;
    els.imageCounter.style.color = count >= ValQUtils.MAX_IMAGES ? 'var(--color-danger)' : '';
  }

  /* ---------------------- Image grid rendering ---------------------- */

  const ICONS = {
    rotate: '<svg viewBox="0 0 24 24" fill="none"><path d="M4 4v5h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.5 9A8 8 0 1 1 4 13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    delete: '<svg viewBox="0 0 24 24" fill="none"><path d="M5 7h14M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m2 0-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7h12Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none"><path d="M12 19V5M5 12l7-7 7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none"><path d="M12 5v14M19 12l-7 7-7-7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };

  /** Full re-render of the grid. Called after add/remove/reorder/clear. */
  function renderImageGrid() {
    const images = ValQImageManager.getAll();
    const frag = document.createDocumentFragment();

    images.forEach((entry, index) => {
      frag.appendChild(buildThumbCard(entry, index, images.length));
    });

    els.imageGrid.innerHTML = '';
    els.imageGrid.appendChild(frag);

    // Observe all cards for lazy thumbnail loading.
    els.imageGrid.querySelectorAll('.thumb-card').forEach((card) => thumbObserver.observe(card));

    updateCounter();
    refreshSectionsVisibility();
  }

  /** Lightweight update after rotate: just refresh one thumbnail's transform, no full re-render. */
  function updateThumbRotation(id) {
    const card = els.imageGrid.querySelector(`.thumb-card[data-id="${cssEscape(id)}"]`);
    if (!card) return;
    const entry = ValQImageManager.getById(id);
    const imgEl = card.querySelector('img');
    if (imgEl && entry) {
      imgEl.style.transform = entry.rotation ? `rotate(${entry.rotation}deg)` : '';
    }
  }

  function cssEscape(str) {
    return window.CSS && CSS.escape ? CSS.escape(str) : str.replace(/[^a-zA-Z0-9_-]/g, '\\$&');
  }

  function buildThumbCard(entry, index, total) {
    const card = document.createElement('div');
    card.className = 'thumb-card';
    card.dataset.id = entry.id;
    card.draggable = true;

    card.innerHTML = `
      <div class="thumb-image-wrap">
        <img alt="${escapeHtml(entry.name)}" loading="lazy">
      </div>
      <span class="thumb-number">${index + 1}</span>
      <div class="thumb-toolbar">
        <button class="btn-icon" data-action="rotate" title="Rotate 90°" type="button">${ICONS.rotate}</button>
        <button class="btn-icon danger" data-action="delete" title="Delete" type="button">${ICONS.delete}</button>
      </div>
      <div class="thumb-bottom-bar">
        <span class="thumb-name" title="${escapeHtml(entry.name)}">${escapeHtml(entry.name)}</span>
        <div class="thumb-move-btns">
          <button data-action="up" title="Move up" type="button" ${index === 0 ? 'disabled' : ''}>${ICONS.up}</button>
          <button data-action="down" title="Move down" type="button" ${index === total - 1 ? 'disabled' : ''}>${ICONS.down}</button>
        </div>
      </div>
    `;

    return card;
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  /* ---------------------- Drag & drop reordering ---------------------- */

  function attachGridDragEvents() {
    els.imageGrid.addEventListener('dragstart', (e) => {
      const card = e.target.closest('.thumb-card');
      if (!card) return;
      dragSourceId = card.dataset.id;
      card.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', dragSourceId); } catch (err) { /* Firefox needs this set */ }
    });

    els.imageGrid.addEventListener('dragend', (e) => {
      const card = e.target.closest('.thumb-card');
      if (card) card.classList.remove('dragging');
      els.imageGrid.querySelectorAll('.drag-over').forEach((c) => c.classList.remove('drag-over'));
      dragSourceId = null;
    });

    els.imageGrid.addEventListener('dragover', (e) => {
      const card = e.target.closest('.thumb-card');
      if (!card || !dragSourceId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (card.dataset.id !== dragSourceId) card.classList.add('drag-over');
    });

    els.imageGrid.addEventListener('dragleave', (e) => {
      const card = e.target.closest('.thumb-card');
      if (card) card.classList.remove('drag-over');
    });

    els.imageGrid.addEventListener('drop', (e) => {
      const targetCard = e.target.closest('.thumb-card');
      e.preventDefault();
      if (!targetCard || !dragSourceId) return;
      targetCard.classList.remove('drag-over');
      const targetId = targetCard.dataset.id;
      if (targetId === dragSourceId) return;

      const fromIndex = ValQImageManager.getIndex(dragSourceId);
      const toIndex = ValQImageManager.getIndex(targetId);
      ValQImageManager.reorder(fromIndex, toIndex);
      renderImageGrid();
    });
  }

  /* ---------------------- Progress ---------------------- */

  function showProgress() {
    els.progressSection.hidden = false;
    els.resultSection.hidden = true;
    setProgressStage('Preparing images…');
    setProgressValue(0, 0);
  }

  function setProgressStage(text) {
    els.progressTitle.textContent = text;
  }

  function setProgressValue(current, total) {
    const pct = total > 0 ? Math.round((current / total) * 100) : 0;
    els.progressBarFill.style.width = `${pct}%`;
    els.progressStatus.textContent = total > 0
      ? `Processing image ${current} / ${total}`
      : 'Processing image 0 / 0';
  }

  function hideProgress() {
    els.progressSection.hidden = true;
  }

  /* ---------------------- Result panel ---------------------- */

  let currentResultUrl = null;

  function showResult({ fileName, imageCount, pageCount, fileSize, blobUrl }) {
    els.progressSection.hidden = true;
    els.resultSection.hidden = false;

    document.getElementById('resultFilename').textContent = fileName;
    document.getElementById('resultImageCount').textContent = String(imageCount);
    document.getElementById('resultPageCount').textContent = String(pageCount);
    document.getElementById('resultFileSize').textContent = ValQUtils.formatBytes(fileSize);

    const frame = document.getElementById('pdfPreviewFrame');
    const iframe = document.getElementById('pdfPreviewIframe');

    if (currentResultUrl) {
      URL.revokeObjectURL(currentResultUrl);
      currentResultUrl = null;
    }
    currentResultUrl = blobUrl;

    // PDF preview via iframe is supported by most desktop browsers; hide gracefully if it fails.
    try {
      iframe.src = blobUrl;
      frame.hidden = false;
    } catch (e) {
      frame.hidden = true;
    }

    els.resultSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function resetResult() {
    els.resultSection.hidden = true;
    const iframe = document.getElementById('pdfPreviewIframe');
    iframe.src = 'about:blank';
    if (currentResultUrl) {
      URL.revokeObjectURL(currentResultUrl);
      currentResultUrl = null;
    }
  }

  return {
    init,
    renderImageGrid,
    updateThumbRotation,
    attachGridDragEvents,
    refreshSectionsVisibility,
    updateCounter,
    showProgress,
    setProgressStage,
    setProgressValue,
    hideProgress,
    showResult,
    resetResult,
  };
})();
