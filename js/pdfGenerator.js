/* =========================================================
   ValQ Studio — Photo to PDF
   pdfGenerator.js — builds the final PDF from the ordered
   image list using jsPDF (loaded locally, no CDN).

   Note on performance: PDF assembly runs on the main thread
   in small async chunks (with periodic yields back to the
   browser) rather than in a Web Worker. jsPDF's image pipeline
   depends on Canvas APIs that are awkward to fully offload to
   a worker while keeping the project 100% dependency-free and
   offline-safe, so this chunked approach is used instead — it
   keeps the UI responsive (progress updates, no long freezes)
   while remaining simple and reliable up to 1000 images.
   ========================================================= */

const ValQPdfGenerator = (function () {

  const NATURAL_MM_PER_PX = 25.4 / 96; // "actual size" reference for the "original ratio" fit mode
  const MAX_RENDER_PX = 3500; // fallback safety cap per image cell to bound memory/time

  // Max pixel dimension rendered per image, by quality tier. High keeps
  // (near) full original photo resolution; Medium/Low trade some resolution
  // for smaller, faster PDFs. This — not jpegQuality alone — is what
  // determines how sharp the output looks.
  const QUALITY_MAXPX_MAP = {
    high: 4000,
    medium: 2400,
    low: 1400,
  };

  /**
   * @param {Array} orderedImages - image entries from ValQImageManager, in final order
   * @param {Object} settings - from ValQSettings.getSettings()
   * @param {Object} callbacks - { onStage(text), onProgress(current, total), onYield }
   * @returns {Promise<{blob: Blob, pageCount: number, fileName: string}>}
   */
  async function generate(orderedImages, settings, callbacks = {}) {
    const { onStage = () => {}, onProgress = () => {} } = callbacks;
    const total = orderedImages.length;

    if (total === 0) {
      throw new Error('No images to include in the PDF.');
    }

    onStage('Preparing images…');
    await nextFrame();

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({
      unit: 'mm',
      format: [settings.pageWidth, settings.pageHeight],
      orientation: settings.orientation === 'landscape' ? 'l' : 'p',
      compress: true,
    });

    const perPage = settings.imagesPerPage;
    const cols = settings.cols;
    const rows = settings.rows;
    const margin = settings.margin;
    const spacing = settings.spacing;

    const contentW = settings.pageWidth - margin * 2;
    const contentH = settings.pageHeight - margin * 2;
    const cellW = (contentW - (cols - 1) * spacing) / cols;
    const cellH = (contentH - (rows - 1) * spacing) / rows;

    if (cellW <= 2 || cellH <= 2) {
      throw new Error('The selected page size, margins and grid leave no room for images. Please adjust the settings.');
    }

    onStage('Generating PDF…');

    let failedCount = 0;

    for (let i = 0; i < total; i++) {
      const entry = orderedImages[i];
      const posInPage = i % perPage;

      if (posInPage === 0 && i > 0) {
        doc.addPage([settings.pageWidth, settings.pageHeight], settings.orientation === 'landscape' ? 'l' : 'p');
      }

      paintPageBackground(doc, settings, posInPage === 0);

      const row = Math.floor(posInPage / cols);
      const col = posInPage % cols;
      const cellX = margin + col * (cellW + spacing);
      const cellY = margin + row * (cellH + spacing);

      try {
        await drawImageIntoCell(doc, entry, settings, cellX, cellY, cellW, cellH);
      } catch (err) {
        console.warn('Skipping image due to error:', entry.name, err);
        failedCount++;
        drawPlaceholder(doc, cellX, cellY, cellW, cellH, entry.name);
      }

      onProgress(i + 1, total);

      // Yield to the browser regularly so the UI (progress bar, etc.) stays responsive.
      if (i % 3 === 0) {
        await nextFrame();
      }
    }

    onStage('Finalizing PDF…');
    await nextFrame();

    const blob = doc.output('blob');
    const pageCount = doc.internal.getNumberOfPages();

    return { blob, pageCount, fileName: settings.fileName, failedCount };
  }

  /** Fills the current page (or the whole page only on its first cell) with the chosen background color. */
  function paintPageBackground(doc, settings, isFirstCellOfPage) {
    if (!isFirstCellOfPage) return;
    if (settings.backgroundColor.toLowerCase() === '#ffffff') return; // default white — nothing to paint
    const { r, g, b } = hexToRgb(settings.backgroundColor);
    doc.setFillColor(r, g, b);
    doc.rect(0, 0, settings.pageWidth, settings.pageHeight, 'F');
  }

  function drawPlaceholder(doc, x, y, w, h, label) {
    doc.setDrawColor(200, 200, 200);
    doc.setFillColor(245, 245, 245);
    doc.rect(x, y, w, h, 'FD');
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    const text = `Could not load: ${label || 'image'}`;
    doc.text(text, x + w / 2, y + h / 2, { align: 'center', maxWidth: w - 4 });
  }

  /**
   * Loads, rotates, crops/fits and rasterizes a single image, then places it
   * into the PDF at the given cell. All intermediate canvases/bitmaps are
   * released immediately after use to keep memory bounded across 1000 images.
   */
  async function drawImageIntoCell(doc, entry, settings, cellX, cellY, cellW, cellH) {
    let bitmap = await decodeImage(entry.file);

    let sourceEl = bitmap;
    let srcW = bitmap.width;
    let srcH = bitmap.height;
    let rotationCanvas = null;

    if (entry.rotation && entry.rotation !== 0) {
      const rotated = rotateToCanvas(bitmap, entry.rotation);
      rotationCanvas = rotated.canvas;
      sourceEl = rotated.canvas;
      srcW = rotated.width;
      srcH = rotated.height;
      bitmap.close();
      bitmap = null;
    }

    const { dx, dy, dw, dh, sx, sy, sw, sh } = computeLayout(srcW, srcH, cellW, cellH, settings.imageFit);

    // Render at the SOURCE image's own pixel resolution (the sw/sh crop region,
    // or the full source for non-cropped fit modes) instead of a fixed DPI —
    // this is what keeps output quality equal to the original photo instead of
    // being softened by an artificial resample. Only a generous safety cap
    // (MAX_RENDER_PX, tied to the quality tier) limits extremely large sources.
    const capForTier = QUALITY_MAXPX_MAP[settings.pdfQuality] || MAX_RENDER_PX;
    let targetPxW = Math.max(1, Math.round(sw));
    let targetPxH = Math.max(1, Math.round(sh));
    if (targetPxW > capForTier || targetPxH > capForTier) {
      const capScale = capForTier / Math.max(targetPxW, targetPxH);
      targetPxW = Math.max(1, Math.round(targetPxW * capScale));
      targetPxH = Math.max(1, Math.round(targetPxH * capScale));
    }

    const renderCanvas = document.createElement('canvas');
    renderCanvas.width = targetPxW;
    renderCanvas.height = targetPxH;
    const ctx = renderCanvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Fill white behind the image in case of transparent PNG/WEBP source (JPEG output has no alpha).
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetPxW, targetPxH);

    ctx.drawImage(sourceEl, sx, sy, sw, sh, 0, 0, targetPxW, targetPxH);

    const dataUrl = renderCanvas.toDataURL('image/jpeg', settings.jpegQuality);

    // Release canvas memory immediately.
    renderCanvas.width = 0;
    renderCanvas.height = 0;
    if (rotationCanvas) { rotationCanvas.width = 0; rotationCanvas.height = 0; }
    if (bitmap) bitmap.close();

    doc.addImage(dataUrl, 'JPEG', cellX + dx, cellY + dy, dw, dh, undefined, 'MEDIUM');
  }

  async function decodeImage(file) {
    if ('createImageBitmap' in window) {
      try {
        return await createImageBitmap(file, { imageOrientation: 'from-image' });
      } catch (e) {
        return await createImageBitmap(file);
      }
    }
    // Fallback for very old browsers without createImageBitmap support.
    const url = URL.createObjectURL(file);
    try {
      const imgEl = await ValQImageManager.loadImageElement(url);
      const canvas = document.createElement('canvas');
      canvas.width = imgEl.naturalWidth;
      canvas.height = imgEl.naturalHeight;
      canvas.getContext('2d').drawImage(imgEl, 0, 0);
      return { width: canvas.width, height: canvas.height, close: () => { canvas.width = 0; canvas.height = 0; }, __canvas: canvas };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** Rotates a bitmap/canvas source by 90/180/270 degrees onto a new canvas. */
  function rotateToCanvas(source, degrees) {
    const canvas = document.createElement('canvas');
    const swap = degrees === 90 || degrees === 270;
    const w = source.width;
    const h = source.height;
    canvas.width = swap ? h : w;
    canvas.height = swap ? w : h;
    const ctx = canvas.getContext('2d');
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((degrees * Math.PI) / 180);
    ctx.drawImage(source, -w / 2, -h / 2);
    return { canvas, width: canvas.width, height: canvas.height };
  }

  /**
   * Computes destination placement (within the cell, in mm) and, for 'fill' mode,
   * the source crop rectangle (in source pixels) needed to cover the cell.
   */
  function computeLayout(srcW, srcH, cellW, cellH, fitMode) {
    if (fitMode === 'fill') {
      const scale = Math.max(cellW / srcW, cellH / srcH);
      const sw = cellW / scale;
      const sh = cellH / scale;
      const sx = (srcW - sw) / 2;
      const sy = (srcH - sh) / 2;
      return { dx: 0, dy: 0, dw: cellW, dh: cellH, sx, sy, sw, sh };
    }

    // 'fit' (contain, may upscale to fill the cell as much as possible) and
    // 'original' (contain, never upscale beyond the image's natural size).
    let scale = Math.min(cellW / srcW, cellH / srcH);
    if (fitMode === 'original') {
      scale = Math.min(scale, NATURAL_MM_PER_PX);
    }
    const dw = srcW * scale;
    const dh = srcH * scale;
    const dx = (cellW - dw) / 2;
    const dy = (cellH - dh) / 2;
    return { dx, dy, dw, dh, sx: 0, sy: 0, sw: srcW, sh: srcH };
  }

  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    const bigint = parseInt(clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean, 16);
    return { r: (bigint >> 16) & 255, g: (bigint >> 8) & 255, b: bigint & 255 };
  }

  function nextFrame() {
    return new Promise((resolve) => {
      if ('requestAnimationFrame' in window) {
        requestAnimationFrame(() => setTimeout(resolve, 0));
      } else {
        setTimeout(resolve, 0);
      }
    });
  }

  return { generate };
})();
