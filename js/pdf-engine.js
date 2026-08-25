/**
 * ValQ Studio Photo to PDF - High Performance PDF Generator Engine
 * 100% Offline, Async Chunked Generation, High Precision Layouts
 */

class PDFEngine {
  constructor() {
    this.isCancelled = false;
  }

  static PAGE_SIZES = {
    a4: { name: 'A4', width: 210, height: 297 }, // mm
    a3: { name: 'A3', width: 297, height: 420 },
    a5: { name: 'A5', width: 148, height: 210 },
    letter: { name: 'Letter', width: 215.9, height: 279.4 },
    legal: { name: 'Legal', width: 215.9, height: 355.6 },
    tabloid: { name: 'Tabloid', width: 279.4, height: 431.8 },
    fit: { name: 'Fit to Image', width: 0, height: 0 }
  };

  /**
   * Cancel currently running generation
   */
  cancel() {
    this.isCancelled = true;
  }

  /**
   * Main generate method
   * @param {Array} images - Array of ImageItem objects
   * @param {Object} settings - PDF configuration settings
   * @param {Function} onProgress - Progress callback ({ current, total, percent, stage, elapsedMs, etaMs })
   */
  async generate(images, settings, onProgress = () => {}) {
    this.isCancelled = false;
    const startTime = performance.now();

    if (!images || images.length === 0) {
      throw new Error('No images provided for PDF generation');
    }

    // Access local jsPDF bundle
    const { jsPDF } = window.jspdf || {};
    if (!jsPDF) {
      throw new Error('jsPDF library not loaded. Please ensure js/libs/jspdf.umd.min.js is present.');
    }

    const {
      pageSize = 'a4',
      orientation = 'portrait', // 'portrait' | 'landscape' | 'auto'
      imageFit = 'fit',        // 'fit' | 'fill' | 'cover' | 'original'
      marginPreset = 'standard',// 'none' | 'small' | 'standard' | 'large' | 'custom'
      customMargins = { top: 10, right: 10, bottom: 10, left: 10 },
      imagesPerPage = 1,       // 1 | 2 | 4 | 6 | 9
      quality = 0.85,          // 0.5 to 1.0
      maxResolution = 1920,    // max dimension limit for performance (0 for no limit)
      showPageNumbers = true,
      pageNumberFormat = 'page_of_total', // 'page_of_total' | 'simple' | 'page_only'
      pageNumberPosition = 'bottom_center', // 'bottom_center' | 'bottom_right' | 'top_right'
      headerText = '',
      watermarkText = ''
    } = settings;

    // Calculate margins in mm
    let margins = { top: 0, right: 0, bottom: 0, left: 0 };
    if (marginPreset === 'small') margins = { top: 5, right: 5, bottom: 5, left: 5 };
    else if (marginPreset === 'standard') margins = { top: 10, right: 10, bottom: 10, left: 10 };
    else if (marginPreset === 'large') margins = { top: 20, right: 20, bottom: 20, left: 20 };
    else if (marginPreset === 'custom') margins = { ...customMargins };

    // Group images into pages based on imagesPerPage
    const pages = [];
    for (let i = 0; i < images.length; i += imagesPerPage) {
      pages.push(images.slice(i, i + imagesPerPage));
    }
    const totalPages = pages.length;

    // Initialize first page doc
    let doc = null;

    for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
      if (this.isCancelled) {
        throw new Error('PDF generation was cancelled by user.');
      }

      const pageImages = pages[pageIdx];
      const elapsedMs = performance.now() - startTime;
      const progressRatio = pageIdx / totalPages;
      const etaMs = progressRatio > 0 ? (elapsedMs / progressRatio) - elapsedMs : 0;

      onProgress({
        current: pageIdx + 1,
        total: totalPages,
        percent: Math.round((pageIdx / totalPages) * 100),
        stage: `Rendering page ${pageIdx + 1} of ${totalPages}...`,
        elapsedMs,
        etaMs
      });

      // Determine page dimensions & orientation
      let pageW_mm = 210;
      let pageH_mm = 297;
      let pageOrient = 'p';

      if (pageSize === 'fit' && pageImages.length === 1) {
        // Fit single image exactly
        const imgItem = pageImages[0];
        const rot = imgItem.rotation || 0;
        const is90or270 = Math.abs(rot) === 90 || Math.abs(rot) === 270;
        const naturalW = is90or270 ? imgItem.height : imgItem.width;
        const naturalH = is90or270 ? imgItem.width : imgItem.height;

        // Convert pixels to mm at standard 72 DPI (or custom fit)
        const pxToMm = 0.264583;
        pageW_mm = Math.max(20, (naturalW * pxToMm) + margins.left + margins.right);
        pageH_mm = Math.max(20, (naturalH * pxToMm) + margins.top + margins.bottom);
        pageOrient = pageW_mm >= pageH_mm ? 'l' : 'p';
      } else {
        const standardDef = PDFEngine.PAGE_SIZES[pageSize] || PDFEngine.PAGE_SIZES.a4;
        let baseW = standardDef.width || 210;
        let baseH = standardDef.height || 297;

        if (orientation === 'landscape') {
          pageOrient = 'l';
          pageW_mm = Math.max(baseW, baseH);
          pageH_mm = Math.min(baseW, baseH);
        } else if (orientation === 'portrait') {
          pageOrient = 'p';
          pageW_mm = Math.min(baseW, baseH);
          pageH_mm = Math.max(baseW, baseH);
        } else {
          // Auto orientation: based on first image on page
          const firstImg = pageImages[0];
          const rot = firstImg.rotation || 0;
          const is90 = Math.abs(rot) === 90 || Math.abs(rot) === 270;
          const apparentW = is90 ? firstImg.height : firstImg.width;
          const apparentH = is90 ? firstImg.width : firstImg.height;

          if (apparentW > apparentH) {
            pageOrient = 'l';
            pageW_mm = Math.max(baseW, baseH);
            pageH_mm = Math.min(baseW, baseH);
          } else {
            pageOrient = 'p';
            pageW_mm = Math.min(baseW, baseH);
            pageH_mm = Math.max(baseW, baseH);
          }
        }
      }

      // Create doc on first page, or add new page
      if (pageIdx === 0) {
        doc = new jsPDF({
          orientation: pageOrient,
          unit: 'mm',
          format: [pageW_mm, pageH_mm],
          compress: true
        });
      } else {
        doc.addPage([pageW_mm, pageH_mm], pageOrient);
      }

      // Printable area
      const printableW = pageW_mm - margins.left - margins.right;
      const printableH = pageH_mm - margins.top - margins.bottom;

      // Draw grid layout of images on this page
      await this.drawPageContent({
        doc,
        pageImages,
        imagesPerPage,
        imageFit,
        quality,
        maxResolution,
        pageW_mm,
        pageH_mm,
        printableW,
        printableH,
        margins
      });

      // Draw Header, Footer, Watermark, and Page Numbers
      this.drawDecorations({
        doc,
        pageIdx: pageIdx + 1,
        totalPages,
        pageW_mm,
        pageH_mm,
        margins,
        showPageNumbers,
        pageNumberFormat,
        pageNumberPosition,
        headerText,
        watermarkText
      });

      // Yield execution to event loop to keep UI 60fps responsive
      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    onProgress({
      current: totalPages,
      total: totalPages,
      percent: 100,
      stage: 'Finalizing PDF document...',
      elapsedMs: performance.now() - startTime,
      etaMs: 0
    });

    // Output PDF blob
    const pdfBlob = doc.output('blob');
    const pdfUrl = URL.createObjectURL(pdfBlob);

    return {
      blob: pdfBlob,
      url: pdfUrl,
      size: pdfBlob.size,
      totalPages,
      totalImages: images.length,
      durationMs: performance.now() - startTime
    };
  }

  /**
   * Draw content grid on a single page
   */
  async drawPageContent(params) {
    const {
      doc,
      pageImages,
      imagesPerPage,
      imageFit,
      quality,
      maxResolution,
      printableW,
      printableH,
      margins
    } = params;

    // Grid layout definitions [cols, rows]
    let cols = 1;
    let rows = 1;
    if (imagesPerPage === 2) {
      cols = printableW > printableH ? 2 : 1;
      rows = printableW > printableH ? 1 : 2;
    } else if (imagesPerPage === 4) {
      cols = 2;
      rows = 2;
    } else if (imagesPerPage === 6) {
      cols = printableW > printableH ? 3 : 2;
      rows = printableW > printableH ? 2 : 3;
    } else if (imagesPerPage === 9) {
      cols = 3;
      rows = 3;
    }

    const gap = 3; // mm gap between grid cells
    const cellW = (printableW - (cols - 1) * gap) / cols;
    const cellH = (printableH - (rows - 1) * gap) / rows;

    for (let i = 0; i < pageImages.length; i++) {
      const imgItem = pageImages[i];
      const colIdx = i % cols;
      const rowIdx = Math.floor(i / cols);

      const cellX = margins.left + colIdx * (cellW + gap);
      const cellY = margins.top + rowIdx * (cellH + gap);

      // Process and rasterize rotated/fitted image to data URL
      const processed = await this.processImageBitmap(imgItem, quality, maxResolution);

      // Compute image bounding box inside cell
      const imgAspect = processed.width / processed.height;
      const cellAspect = cellW / cellH;

      let drawX = cellX;
      let drawY = cellY;
      let drawW = cellW;
      let drawH = cellH;

      if (imageFit === 'fit') {
        if (imgAspect > cellAspect) {
          drawW = cellW;
          drawH = cellW / imgAspect;
          drawY = cellY + (cellH - drawH) / 2;
        } else {
          drawH = cellH;
          drawW = cellH * imgAspect;
          drawX = cellX + (cellW - drawW) / 2;
        }
      } else if (imageFit === 'fill') {
        // Stretch directly to cell
        drawW = cellW;
        drawH = cellH;
      } else if (imageFit === 'cover') {
        // Crop handling via canvas rendering
        drawW = cellW;
        drawH = cellH;
      }

      // Add to jsPDF page
      doc.addImage(
        processed.dataUrl,
        'JPEG',
        drawX,
        drawY,
        drawW,
        drawH,
        undefined,
        'FAST'
      );
    }
  }

  /**
   * Draw header, watermark, footer, and pagination
   */
  drawDecorations(params) {
    const {
      doc,
      pageIdx,
      totalPages,
      pageW_mm,
      pageH_mm,
      margins,
      showPageNumbers,
      pageNumberFormat,
      pageNumberPosition,
      headerText,
      watermarkText
    } = params;

    // 1. Watermark
    if (watermarkText && watermarkText.trim()) {
      doc.saveGraphicsState();
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(40);
      doc.setTextColor(200, 200, 200);
      doc.setGState(new doc.GState({ opacity: 0.15 }));
      doc.text(
        watermarkText.trim(),
        pageW_mm / 2,
        pageH_mm / 2,
        { align: 'center', angle: 45 }
      );
      doc.restoreGraphicsState();
    }

    // 2. Header
    if (headerText && headerText.trim()) {
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(120, 120, 120);
      const headerY = Math.max(5, margins.top / 2);
      doc.text(headerText.trim(), pageW_mm / 2, headerY, { align: 'center' });
    }

    // 3. Page Numbering
    if (showPageNumbers) {
      let pageStr = '';
      if (pageNumberFormat === 'page_of_total') {
        pageStr = `Page ${pageIdx} of ${totalPages}`;
      } else if (pageNumberFormat === 'simple') {
        pageStr = `${pageIdx} / ${totalPages}`;
      } else {
        pageStr = `${pageIdx}`;
      }

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(130, 130, 130);

      const footerY = pageH_mm - Math.max(5, margins.bottom / 2);

      if (pageNumberPosition === 'bottom_center') {
        doc.text(pageStr, pageW_mm / 2, footerY, { align: 'center' });
      } else if (pageNumberPosition === 'bottom_right') {
        doc.text(pageStr, pageW_mm - margins.right, footerY, { align: 'right' });
      } else if (pageNumberPosition === 'top_right') {
        const topY = Math.max(5, margins.top / 2);
        doc.text(pageStr, pageW_mm - margins.right, topY, { align: 'right' });
      }
    }
  }

  /**
   * Process image: apply rotation, downscale if needed for huge batches, and convert to clean JPEG data URL
   */
  async processImageBitmap(imgItem, quality = 0.85, maxResolution = 1920) {
    const rawImg = await Utils.loadImageElement(imgItem.file);
    const rotation = imgItem.rotation || 0;

    const naturalW = rawImg.naturalWidth || rawImg.width;
    const naturalH = rawImg.naturalHeight || rawImg.height;

    // Calculate scale limit
    let scale = 1;
    if (maxResolution > 0) {
      const maxDim = Math.max(naturalW, naturalH);
      if (maxDim > maxResolution) {
        scale = maxResolution / maxDim;
      }
    }

    const scaledW = Math.round(naturalW * scale);
    const scaledH = Math.round(naturalH * scale);

    const is90or270 = Math.abs(rotation) === 90 || Math.abs(rotation) === 270;
    const canvasW = is90or270 ? scaledH : scaledW;
    const canvasH = is90or270 ? scaledW : scaledH;

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d', { alpha: false });

    // White background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasW, canvasH);

    // Apply rotation transformation
    ctx.save();
    ctx.translate(canvasW / 2, canvasH / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(rawImg, -scaledW / 2, -scaledH / 2, scaledW, scaledH);
    ctx.restore();

    const dataUrl = canvas.toDataURL('image/jpeg', quality);

    return {
      dataUrl,
      width: canvasW,
      height: canvasH
    };
  }
}

window.PDFEngine = PDFEngine;
