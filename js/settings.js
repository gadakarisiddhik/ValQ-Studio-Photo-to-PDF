/* =========================================================
   ValQ Studio — Photo to PDF
   settings.js — reads & validates the PDF settings panel,
   and exposes a normalized settings object for pdfGenerator.js
   ========================================================= */

const ValQSettings = (function () {

  // Base page sizes in mm, defined in PORTRAIT orientation.
  const PAGE_SIZES_MM = {
    a4: { w: 210, h: 297 },
    a5: { w: 148, h: 210 },
    letter: { w: 215.9, h: 279.4 },
    legal: { w: 215.9, h: 355.6 },
  };

  const MARGIN_PRESETS_MM = {
    small: 8,
    medium: 14,
    large: 24,
  };

  const QUALITY_JPEG_MAP = {
    high: 0.95,
    medium: 0.85,
    low: 0.6,
  };

  // Raster DPI used when drawing images into the PDF, per quality tier.
  const QUALITY_DPI_MAP = {
    high: 220,
    medium: 150,
    low: 96,
  };

  function el(id) {
    return document.getElementById(id);
  }

  function bindDynamicVisibility() {
    el('pageSize').addEventListener('change', () => {
      el('customSizeInputs').hidden = el('pageSize').value !== 'custom';
    });
    el('imagesPerPage').addEventListener('change', () => {
      el('customGridInputs').hidden = el('imagesPerPage').value !== 'custom';
    });
    el('margins').addEventListener('change', () => {
      el('customMarginInput').hidden = el('margins').value !== 'custom';
    });
    el('background').addEventListener('change', () => {
      el('customBgColor').hidden = el('background').value !== 'custom';
    });
    el('spacing').addEventListener('input', () => {
      el('spacingValue').textContent = `${el('spacing').value} mm`;
    });
    el('jpegQuality').addEventListener('input', () => {
      el('jpegQualityValue').textContent = `${el('jpegQuality').value}%`;
    });
  }

  function resetToDefaults() {
    el('pageSize').value = 'a4';
    el('orientation').value = 'portrait';
    el('imagesPerPage').value = '1';
    el('imageFit').value = 'fit';
    el('margins').value = 'medium';
    el('spacing').value = '4';
    el('spacingValue').textContent = '4 mm';
    el('background').value = 'white';
    el('customBgColor').value = '#ffffff';
    el('customBgColor').hidden = true;
    el('pdfQuality').value = 'high';
    el('jpegQuality').value = '95';
    el('jpegQualityValue').textContent = '95%';
    el('fileName').value = 'ValQ_Studio_Photo_PDF';
    el('customSizeInputs').hidden = true;
    el('customGridInputs').hidden = true;
    el('customMarginInput').hidden = true;
  }

  /** Reads the current DOM state into a plain, validated settings object. */
  function getSettings() {
    const pageSizeKey = el('pageSize').value;
    const orientation = el('orientation').value;

    let baseW, baseH;
    if (pageSizeKey === 'custom') {
      baseW = ValQUtils.clamp(parseFloat(el('customWidth').value) || 210, 10, 2000);
      baseH = ValQUtils.clamp(parseFloat(el('customHeight').value) || 297, 10, 2000);
    } else {
      const preset = PAGE_SIZES_MM[pageSizeKey] || PAGE_SIZES_MM.a4;
      baseW = preset.w;
      baseH = preset.h;
    }

    // Apply orientation: always store as (shorter, longer) then assign per orientation.
    const minDim = Math.min(baseW, baseH);
    const maxDim = Math.max(baseW, baseH);
    const pageWidth = orientation === 'landscape' ? maxDim : minDim;
    const pageHeight = orientation === 'landscape' ? minDim : maxDim;

    const perPageKey = el('imagesPerPage').value;
    let cols, rows;
    if (perPageKey === 'custom') {
      cols = ValQUtils.clamp(parseInt(el('customCols').value, 10) || 1, 1, 10);
      rows = ValQUtils.clamp(parseInt(el('customRows').value, 10) || 1, 1, 10);
    } else {
      const n = parseInt(perPageKey, 10);
      ({ cols, rows } = gridForCount(n));
    }

    const marginKey = el('margins').value;
    const margin = marginKey === 'custom'
      ? ValQUtils.clamp(parseFloat(el('customMargin').value) || 0, 0, 100)
      : MARGIN_PRESETS_MM[marginKey];

    const spacing = ValQUtils.clamp(parseFloat(el('spacing').value) || 0, 0, 50);

    const bgKey = el('background').value;
    const backgroundColor = bgKey === 'custom' ? el('customBgColor').value : '#ffffff';

    const qualityKey = el('pdfQuality').value;
    const jpegQuality = ValQUtils.clamp(parseInt(el('jpegQuality').value, 10) || 85, 10, 100) / 100;

    let fileName = (el('fileName').value || '').trim();
    fileName = fileName.replace(/[\\/:*?"<>|]/g, '_');
    if (!fileName) fileName = 'ValQ_Studio_Photo_PDF';
    if (!fileName.toLowerCase().endsWith('.pdf')) fileName += '.pdf';

    return {
      pageSizeKey,
      orientation,
      pageWidth,
      pageHeight,
      imagesPerPage: cols * rows,
      cols,
      rows,
      imageFit: el('imageFit').value, // 'fit' | 'fill' | 'original'
      margin,
      spacing,
      backgroundColor,
      pdfQuality: qualityKey,
      jpegQuality,
      renderDpi: QUALITY_DPI_MAP[qualityKey] || 150,
      fileName,
    };
  }

  /** Reasonable default grid layouts for the preset "images per page" values. */
  function gridForCount(n) {
    switch (n) {
      case 1: return { cols: 1, rows: 1 };
      case 2: return { cols: 1, rows: 2 };
      case 4: return { cols: 2, rows: 2 };
      case 6: return { cols: 2, rows: 3 };
      case 8: return { cols: 2, rows: 4 };
      default: return { cols: 1, rows: 1 };
    }
  }

  return {
    bindDynamicVisibility,
    resetToDefaults,
    getSettings,
    QUALITY_JPEG_MAP,
  };
})();
