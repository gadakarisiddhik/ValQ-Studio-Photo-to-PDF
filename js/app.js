/**
 * ValQ Studio Photo to PDF - Main Application Controller
 * Handles UI interactions, events, PDF creation pipeline, and result management
 */

document.addEventListener('DOMContentLoaded', () => {
  // 1. Initialize Subsystems
  const pdfEngine = new PDFEngine();
  let generatedPdfResult = null;

  const imageManager = new ImageManager({
    container: document.getElementById('galleryGrid'),
    emptyState: document.getElementById('dropzoneEmpty'),
    onStateChange: handleStateChange
  });

  // UI Element References
  const fileInput = document.getElementById('fileInput');
  const addFilesBtn = document.getElementById('addFilesBtn');
  const emptyBrowseBtn = document.getElementById('emptyBrowseBtn');
  const dropzoneEmpty = document.getElementById('dropzoneEmpty');
  const gallerySection = document.getElementById('gallerySection');
  
  // Toolbar Buttons
  const selectAllBtn = document.getElementById('selectAllBtn');
  const deselectAllBtn = document.getElementById('deselectAllBtn');
  const deleteSelectedBtn = document.getElementById('deleteSelectedBtn');
  const clearAllBtn = document.getElementById('clearAllBtn');
  const rotateAllCwBtn = document.getElementById('rotateAllCwBtn');
  const rotateAllCcwBtn = document.getElementById('rotateAllCcwBtn');
  const reverseOrderBtn = document.getElementById('reverseOrderBtn');
  const sortSelect = document.getElementById('sortSelect');
  const gridDensityBtn = document.getElementById('gridDensityBtn');

  // Stats Elements
  const imageCountPill = document.getElementById('imageCountPill');
  const totalSizeInfo = document.getElementById('totalSizeInfo');
  const footerImageCount = document.getElementById('footerImageCount');
  const footerTotalSize = document.getElementById('footerTotalSize');
  const footerPageFormat = document.getElementById('footerPageFormat');

  // Settings Elements
  const pageSizeSelect = document.getElementById('pageSizeSelect');
  const orientationSegments = document.querySelectorAll('#orientationGroup .segment-btn');
  const fitSegments = document.querySelectorAll('#fitGroup .segment-btn');
  const marginSegments = document.querySelectorAll('#marginGroup .segment-btn');
  const customMarginsWrap = document.getElementById('customMarginsWrap');
  const marginCustomTop = document.getElementById('marginCustomTop');
  const marginCustomRight = document.getElementById('marginCustomRight');
  const marginCustomBottom = document.getElementById('marginCustomBottom');
  const marginCustomLeft = document.getElementById('marginCustomLeft');
  const layoutSegments = document.querySelectorAll('#layoutGroup .segment-btn');
  const qualitySelect = document.getElementById('qualitySelect');
  const maxResSelect = document.getElementById('maxResSelect');
  const pageNumbersToggle = document.getElementById('pageNumbersToggle');
  const pageNumberFormatSelect = document.getElementById('pageNumberFormatSelect');
  const pageNumberPosSelect = document.getElementById('pageNumberPosSelect');
  const pageNumberSettingsRow = document.getElementById('pageNumberSettingsRow');
  const headerTextInput = document.getElementById('headerTextInput');
  const watermarkTextInput = document.getElementById('watermarkTextInput');
  const filenameInput = document.getElementById('filenameInput');
  const appendTimestampBtn = document.getElementById('appendTimestampBtn');
  const generatePdfBtn = document.getElementById('generatePdfBtn');

  // Progress Modal Elements
  const progressModal = document.getElementById('progressModal');
  const progressPercentText = document.getElementById('progressPercentText');
  const progressStageText = document.getElementById('progressStageText');
  const progressBarFill = document.getElementById('progressBarFill');
  const progressCurrentPage = document.getElementById('progressCurrentPage');
  const progressElapsed = document.getElementById('progressElapsed');
  const progressEta = document.getElementById('progressEta');
  const cancelProgressBtn = document.getElementById('cancelProgressBtn');

  // Result Modal Elements
  const resultModal = document.getElementById('resultModal');
  const resultPreviewFrame = document.getElementById('resultPreviewFrame');
  const resultPageCount = document.getElementById('resultPageCount');
  const resultFileSize = document.getElementById('resultFileSize');
  const resultImageCount = document.getElementById('resultImageCount');
  const resultDuration = document.getElementById('resultDuration');
  const downloadPdfBtn = document.getElementById('downloadPdfBtn');
  const openNewTabBtn = document.getElementById('openNewTabBtn');
  const createAnotherBtn = document.getElementById('createAnotherBtn');
  const resultModalCloseBtn = document.getElementById('resultModalCloseBtn');

  // 2. Settings State Manager
  const currentSettings = {
    pageSize: 'a4',
    orientation: 'portrait',
    imageFit: 'fit',
    marginPreset: 'standard',
    customMargins: { top: 10, right: 10, bottom: 10, left: 10 },
    imagesPerPage: 1,
    quality: 0.85,
    maxResolution: 1920,
    showPageNumbers: true,
    pageNumberFormat: 'page_of_total',
    pageNumberPosition: 'bottom_center',
    headerText: '',
    watermarkText: '',
    filename: 'ValQ_Studio_Document'
  };

  // 3. Image Selection & Drag-and-Drop Handlers
  const handleFiles = (files) => {
    if (!files || files.length === 0) return;
    imageManager.addFiles(files);
  };

  addFilesBtn?.addEventListener('click', () => fileInput.click());
  emptyBrowseBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput.click();
  });
  dropzoneEmpty?.addEventListener('click', () => fileInput.click());

  fileInput?.addEventListener('change', (e) => {
    handleFiles(e.target.files);
    fileInput.value = ''; // Reset input to allow re-selecting same files
  });

  // Global Drag & Drop Handling over workspace
  ['dragenter', 'dragover'].forEach((eventName) => {
    gallerySection?.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzoneEmpty?.classList.add('dragover');
    });
  });

  ['dragleave', 'drop'].forEach((eventName) => {
    gallerySection?.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzoneEmpty?.classList.remove('dragover');
    });
  });

  gallerySection?.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  });

  // Clipboard Paste Support
  window.addEventListener('paste', (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    const imageFiles = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) imageFiles.push(file);
      }
    }

    if (imageFiles.length > 0) {
      handleFiles(imageFiles);
      Utils.showToast('Pasted Image', `Added ${imageFiles.length} image(s) from clipboard.`, 'info');
    }
  });

  // 4. Toolbar Action Bindings
  selectAllBtn?.addEventListener('click', () => imageManager.selectAll());
  deselectAllBtn?.addEventListener('click', () => imageManager.deselectAll());
  deleteSelectedBtn?.addEventListener('click', () => imageManager.deleteSelected());
  clearAllBtn?.addEventListener('click', () => imageManager.clearAll());
  rotateAllCwBtn?.addEventListener('click', () => imageManager.rotateAll(90));
  rotateAllCcwBtn?.addEventListener('click', () => imageManager.rotateAll(-90));
  reverseOrderBtn?.addEventListener('click', () => imageManager.reverseOrder());
  
  sortSelect?.addEventListener('change', (e) => {
    if (e.target.value) {
      imageManager.sortImages(e.target.value);
      e.target.value = ''; // Reset select
    }
  });

  // Grid Density Toggle (Dense / Normal / Spacious)
  let densityState = 0; // 0 = normal, 1 = dense, 2 = spacious
  gridDensityBtn?.addEventListener('click', () => {
    const grid = document.getElementById('galleryGrid');
    if (!grid) return;
    densityState = (densityState + 1) % 3;
    grid.classList.remove('grid-dense', 'grid-spacious');
    if (densityState === 1) {
      grid.classList.add('grid-dense');
      Utils.showToast('Grid Density', 'Dense view enabled', 'info', 1500);
    } else if (densityState === 2) {
      grid.classList.add('grid-spacious');
      Utils.showToast('Grid Density', 'Spacious view enabled', 'info', 1500);
    } else {
      Utils.showToast('Grid Density', 'Normal view enabled', 'info', 1500);
    }
  });

  // 5. Settings Control Bindings
  pageSizeSelect?.addEventListener('change', (e) => {
    currentSettings.pageSize = e.target.value;
    updateFooterSpecs();
  });

  // Segmented Control Helper
  const setupSegmentedGroup = (segments, onSelect) => {
    segments.forEach((btn) => {
      btn.addEventListener('click', () => {
        segments.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        onSelect(btn.dataset.value);
      });
    });
  };

  setupSegmentedGroup(orientationSegments, (val) => {
    currentSettings.orientation = val;
    updateFooterSpecs();
  });

  setupSegmentedGroup(fitSegments, (val) => {
    currentSettings.imageFit = val;
  });

  setupSegmentedGroup(marginSegments, (val) => {
    currentSettings.marginPreset = val;
    if (val === 'custom') {
      customMarginsWrap.style.display = 'grid';
    } else {
      customMarginsWrap.style.display = 'none';
    }
  });

  [marginCustomTop, marginCustomRight, marginCustomBottom, marginCustomLeft].forEach((input) => {
    input?.addEventListener('input', () => {
      currentSettings.customMargins = {
        top: Math.max(0, parseFloat(marginCustomTop.value) || 0),
        right: Math.max(0, parseFloat(marginCustomRight.value) || 0),
        bottom: Math.max(0, parseFloat(marginCustomBottom.value) || 0),
        left: Math.max(0, parseFloat(marginCustomLeft.value) || 0)
      };
    });
  });

  setupSegmentedGroup(layoutSegments, (val) => {
    currentSettings.imagesPerPage = parseInt(val, 10) || 1;
    updateEstimatedPages();
  });

  qualitySelect?.addEventListener('change', (e) => {
    currentSettings.quality = parseFloat(e.target.value) || 0.85;
  });

  maxResSelect?.addEventListener('change', (e) => {
    currentSettings.maxResolution = parseInt(e.target.value, 10);
  });

  pageNumbersToggle?.addEventListener('change', (e) => {
    currentSettings.showPageNumbers = e.target.checked;
    if (pageNumberSettingsRow) {
      pageNumberSettingsRow.style.display = e.target.checked ? 'flex' : 'none';
    }
  });

  pageNumberFormatSelect?.addEventListener('change', (e) => {
    currentSettings.pageNumberFormat = e.target.value;
  });

  pageNumberPosSelect?.addEventListener('change', (e) => {
    currentSettings.pageNumberPosition = e.target.value;
  });

  headerTextInput?.addEventListener('input', (e) => {
    currentSettings.headerText = e.target.value;
  });

  watermarkTextInput?.addEventListener('input', (e) => {
    currentSettings.watermarkText = e.target.value;
  });

  filenameInput?.addEventListener('input', (e) => {
    currentSettings.filename = e.target.value;
  });

  appendTimestampBtn?.addEventListener('click', () => {
    const now = new Date();
    const dStr = now.toISOString().slice(0, 10);
    const tStr = now.toTimeString().slice(0, 8).replace(/:/g, '-');
    filenameInput.value = `ValQ_Studio_Document_${dStr}_${tStr}`;
    currentSettings.filename = filenameInput.value;
    Utils.showToast('Timestamp Added', 'Updated document filename.', 'info', 1500);
  });

  // 6. State Change & Live Specs Updates
  function handleStateChange({ count, selectedCount, totalSize, images }) {
    if (imageCountPill) imageCountPill.textContent = count;
    if (totalSizeInfo) totalSizeInfo.textContent = `(${Utils.formatBytes(totalSize)})`;
    if (footerImageCount) footerImageCount.textContent = count;
    if (footerTotalSize) footerTotalSize.textContent = Utils.formatBytes(totalSize);

    // Update delete selected button state
    if (deleteSelectedBtn) {
      deleteSelectedBtn.disabled = selectedCount === 0;
      deleteSelectedBtn.style.opacity = selectedCount === 0 ? '0.5' : '1';
    }

    // Enable/Disable main generate button
    if (generatePdfBtn) {
      generatePdfBtn.disabled = count === 0;
    }

    updateEstimatedPages();
  }

  function updateEstimatedPages() {
    const count = imageManager.images.length;
    const ipp = currentSettings.imagesPerPage;
    const estimatedPages = Math.ceil(count / ipp);
    const badge = document.getElementById('generatePageCountBadge');
    if (badge) {
      badge.textContent = count > 0 ? `${estimatedPages} Page${estimatedPages > 1 ? 's' : ''}` : '';
    }
  }

  function updateFooterSpecs() {
    if (footerPageFormat) {
      const pName = PDFEngine.PAGE_SIZES[currentSettings.pageSize]?.name || 'A4';
      footerPageFormat.textContent = `${pName} • ${currentSettings.orientation.toUpperCase()}`;
    }
  }

  // 7. PDF Generation Execution
  generatePdfBtn?.addEventListener('click', async () => {
    if (imageManager.images.length === 0) {
      Utils.showToast('No Images', 'Please add at least one image to generate a PDF.', 'warning');
      return;
    }

    // Show Progress Modal
    progressModal.classList.add('active');
    progressBarFill.style.width = '0%';
    progressPercentText.textContent = '0%';
    progressStageText.textContent = 'Preparing images...';

    try {
      generatedPdfResult = await pdfEngine.generate(
        imageManager.images,
        currentSettings,
        (progress) => {
          progressBarFill.style.width = `${progress.percent}%`;
          progressPercentText.textContent = `${progress.percent}%`;
          progressStageText.textContent = progress.stage;
          if (progressCurrentPage) progressCurrentPage.textContent = `${progress.current} / ${progress.total}`;
          if (progressElapsed) progressElapsed.textContent = Utils.formatDuration(progress.elapsedMs);
          if (progressEta) progressEta.textContent = progress.etaMs > 0 ? Utils.formatDuration(progress.etaMs) : '--';
        }
      );

      // Hide Progress Modal
      progressModal.classList.remove('active');

      // Populate Result Modal
      resultPageCount.textContent = generatedPdfResult.totalPages;
      resultFileSize.textContent = Utils.formatBytes(generatedPdfResult.size);
      resultImageCount.textContent = generatedPdfResult.totalImages;
      resultDuration.textContent = Utils.formatDuration(generatedPdfResult.durationMs);

      // Load preview into iframe
      resultPreviewFrame.src = generatedPdfResult.url;

      // Show Result Modal
      resultModal.classList.add('active');
      Utils.showToast('PDF Ready!', 'Document generated successfully.', 'success');

    } catch (err) {
      progressModal.classList.remove('active');
      if (err.message.includes('cancelled')) {
        Utils.showToast('Cancelled', 'PDF creation was stopped.', 'info');
      } else {
        console.error('PDF Generation Error:', err);
        Utils.showToast('Generation Failed', err.message || 'An error occurred while generating PDF.', 'error');
      }
    }
  });

  // Cancel Progress
  cancelProgressBtn?.addEventListener('click', () => {
    pdfEngine.cancel();
  });

  // 8. Result Modal Actions
  const triggerDownload = () => {
    if (!generatedPdfResult?.blob) return;
    const cleanName = Utils.sanitizeFilename(filenameInput.value || currentSettings.filename);
    const link = document.createElement('a');
    link.href = generatedPdfResult.url;
    link.download = cleanName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    Utils.showToast('Downloaded', `Saved ${cleanName}`, 'success');
  };

  downloadPdfBtn?.addEventListener('click', triggerDownload);

  openNewTabBtn?.addEventListener('click', () => {
    if (generatedPdfResult?.url) {
      window.open(generatedPdfResult.url, '_blank');
    }
  });

  createAnotherBtn?.addEventListener('click', async () => {
    resultModal.classList.remove('active');
    const shouldClear = await Utils.confirm(
      'New PDF Document',
      'Would you like to clear the current images to start a new document, or keep them?',
      'Clear Images'
    );
    if (shouldClear) {
      imageManager.clearAll();
    }
  });

  resultModalCloseBtn?.addEventListener('click', () => {
    resultModal.classList.remove('active');
  });

  // 9. Keyboard Shortcuts
  window.addEventListener('keydown', (e) => {
    // Escape to close active modals
    if (e.key === 'Escape') {
      const activeModal = document.querySelector('.modal-backdrop.active');
      if (activeModal && activeModal !== progressModal) {
        activeModal.classList.remove('active');
      }
    }

    // Ctrl+O or Cmd+O to open file picker
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
      e.preventDefault();
      fileInput.click();
    }

    // Ctrl+G or Cmd+G to generate PDF
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
      e.preventDefault();
      if (!generatePdfBtn.disabled) {
        generatePdfBtn.click();
      }
    }

    // Delete key to delete selected images
    if (e.key === 'Delete' && !['input', 'textarea'].includes(document.activeElement.tagName.toLowerCase())) {
      if (imageManager.selectedIds.size > 0) {
        imageManager.deleteSelected();
      }
    }
  });

  // 10. Help / Shortcuts Modal
  const shortcutsBtn = document.getElementById('shortcutsBtn');
  const shortcutsModal = document.getElementById('shortcutsModal');
  const shortcutsModalCloseBtn = document.getElementById('shortcutsModalCloseBtn');

  shortcutsBtn?.addEventListener('click', () => shortcutsModal.classList.add('active'));
  shortcutsModalCloseBtn?.addEventListener('click', () => shortcutsModal.classList.remove('active'));
  shortcutsModal?.addEventListener('click', (e) => {
    if (e.target === shortcutsModal) shortcutsModal.classList.remove('active');
  });

  // 11. Theme Toggle
  const themeToggleBtn = document.getElementById('themeToggleBtn');
  let currentTheme = 'dark';
  themeToggleBtn?.addEventListener('click', () => {
    currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', currentTheme);
    themeToggleBtn.innerHTML = currentTheme === 'dark' ? Utils.icons.sun : Utils.icons.moon;
  });

  // Initial State Render
  updateFooterSpecs();
  imageManager.render();
});
