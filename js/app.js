/* =========================================================
   ValQ Studio — Photo to PDF
   app.js — wires up all UI events and coordinates the
   image manager, settings and PDF generator modules.
   ========================================================= */

(function () {

  let isGenerating = false;
  let lastResultBlob = null;

  document.addEventListener('DOMContentLoaded', () => {
    ValQUI.init();
    ValQSettings.bindDynamicVisibility();
    ValQUI.attachGridDragEvents();
    bindUploadEvents();
    bindGridActionEvents();
    bindPreviewToolbarEvents();
    bindSettingsEvents();
    bindGenerateEvents();
    bindResultEvents();

    ValQUI.refreshSectionsVisibility();
    ValQUI.updateCounter();
  });

  /* ---------------------- Upload (select / drag & drop) ---------------------- */

  function bindUploadEvents() {
    const fileInput = document.getElementById('fileInput');
    const selectBtn = document.getElementById('selectImagesBtn');
    const dropzone = document.getElementById('dropzone');
    const addMoreBtn = document.getElementById('addMoreBtn');

    selectBtn.addEventListener('click', () => fileInput.click());
    addMoreBtn.addEventListener('click', () => fileInput.click());

    fileInput.addEventListener('change', (e) => {
      handleIncomingFiles(e.target.files);
      fileInput.value = ''; // allow re-selecting the same file(s) later
    });

    ['dragenter', 'dragover'].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.add('dragover');
      });
    });

    ['dragleave', 'dragend'].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
      });
    });

    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.remove('dragover');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        handleIncomingFiles(e.dataTransfer.files);
      }
    });

    // Also allow dropping anywhere on the preview grid to add more images.
    const imageGrid = document.getElementById('imageGrid');
    imageGrid.addEventListener('dragover', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
        e.preventDefault();
      }
    });
    imageGrid.addEventListener('drop', (e) => {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length && !dragSourceIsInternal(e)) {
        e.preventDefault();
        handleIncomingFiles(e.dataTransfer.files);
      }
    });
  }

  function dragSourceIsInternal(e) {
    // Internal thumbnail reordering drags don't carry Files; external OS drops do.
    return !(e.dataTransfer && e.dataTransfer.types && Array.from(e.dataTransfer.types).includes('Files'));
  }

  function handleIncomingFiles(fileList) {
    ValQUtils.clearError();

    const currentCount = ValQImageManager.getCount();
    if (currentCount >= ValQUtils.MAX_IMAGES) {
      ValQUtils.showError(`You already have ${ValQUtils.MAX_IMAGES} images selected — the maximum allowed. Remove some before adding more.`);
      return;
    }

    const result = ValQImageManager.addFiles(fileList);

    if (result.added > 0) {
      ValQUI.renderImageGrid();
      ValQUtils.showToast(`${result.added} image${result.added === 1 ? '' : 's'} added.`, 'success');
    }

    if (result.cappedAt1000) {
      ValQUtils.showError(`Only the first ${ValQUtils.MAX_IMAGES} images were kept — the maximum allowed is ${ValQUtils.MAX_IMAGES}.`);
    } else if (result.rejected > 0) {
      const preview = result.rejectedReasons.slice(0, 4).join('; ');
      const extra = result.rejected > 4 ? ` and ${result.rejected - 4} more` : '';
      ValQUtils.showError(`${result.rejected} file${result.rejected === 1 ? '' : 's'} could not be added: ${preview}${extra}.`);
    }

    if (result.added === 0 && result.rejected === 0 && !result.cappedAt1000) {
      ValQUtils.showError('No valid images were found in your selection.');
    }
  }

  /* ---------------------- Per-thumbnail actions (delegated) ---------------------- */

  function bindGridActionEvents() {
    const grid = document.getElementById('imageGrid');
    grid.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const card = e.target.closest('.thumb-card');
      const id = card && card.dataset.id;
      if (!id) return;

      const action = btn.dataset.action;
      if (action === 'delete') {
        ValQImageManager.removeImage(id);
        ValQUI.renderImageGrid();
      } else if (action === 'rotate') {
        ValQImageManager.rotateImage(id);
        ValQUI.updateThumbRotation(id);
      } else if (action === 'up') {
        ValQImageManager.moveUp(id);
        ValQUI.renderImageGrid();
      } else if (action === 'down') {
        ValQImageManager.moveDown(id);
        ValQUI.renderImageGrid();
      }
    });
  }

  /* ---------------------- Preview section toolbar (Clear All) ---------------------- */

  function bindPreviewToolbarEvents() {
    const clearAllBtn = document.getElementById('clearAllBtn');
    clearAllBtn.addEventListener('click', async () => {
      if (ValQImageManager.getCount() === 0) return;
      const confirmed = await ValQUtils.confirmDialog(
        'Clear all images?',
        `This will remove all ${ValQImageManager.getCount()} selected images. This cannot be undone.`,
        'Clear All',
        'Cancel'
      );
      if (!confirmed) return;
      ValQImageManager.clearAll();
      ValQUI.renderImageGrid();
      ValQUI.resetResult();
      ValQUtils.showToast('All images cleared.', 'info');
    });
  }

  /* ---------------------- Settings panel ---------------------- */

  function bindSettingsEvents() {
    document.getElementById('resetSettingsBtn').addEventListener('click', () => {
      ValQSettings.resetToDefaults();
      ValQUtils.showToast('Settings reset to defaults.', 'info');
    });
  }

  /* ---------------------- Generate PDF ---------------------- */

  function bindGenerateEvents() {
    const generateBtn = document.getElementById('generateBtn');
    generateBtn.addEventListener('click', async () => {
      if (isGenerating) return;

      const count = ValQImageManager.getCount();
      if (count === 0) {
        ValQUtils.showToast('Please select at least one image first.', 'warning');
        return;
      }

      let settings;
      try {
        settings = ValQSettings.getSettings();
      } catch (err) {
        ValQUtils.showToast('Invalid PDF settings — please check your inputs.', 'error');
        return;
      }

      isGenerating = true;
      generateBtn.disabled = true;
      ValQUI.showProgress();

      try {
        const images = ValQImageManager.getAll();
        const result = await ValQPdfGenerator.generate(images, settings, {
          onStage: (text) => ValQUI.setProgressStage(text),
          onProgress: (current, total) => ValQUI.setProgressValue(current, total),
        });

        lastResultBlob = result.blob;
        const blobUrl = URL.createObjectURL(result.blob);

        ValQUI.showResult({
          fileName: settings.fileName,
          imageCount: count,
          pageCount: result.pageCount,
          fileSize: result.blob.size,
          blobUrl,
        });

        if (result.failedCount > 0) {
          ValQUtils.showToast(`PDF completed, but ${result.failedCount} image(s) could not be processed and were skipped.`, 'warning', 5000);
        } else {
          ValQUtils.showToast('PDF generated successfully!', 'success');
        }
      } catch (err) {
        console.error('PDF generation failed:', err);
        ValQUI.hideProgress();
        ValQUtils.showToast(
          err && err.message ? `PDF generation failed: ${err.message}` : 'PDF generation failed. Please try again with different settings.',
          'error',
          5000
        );
      } finally {
        isGenerating = false;
        generateBtn.disabled = false;
      }
    });
  }

  /* ---------------------- Result panel actions ---------------------- */

  function bindResultEvents() {
    document.getElementById('downloadBtn').addEventListener('click', () => {
      if (!lastResultBlob) {
        ValQUtils.showToast('No PDF available to download yet.', 'warning');
        return;
      }
      const fileName = document.getElementById('resultFilename').textContent || 'ValQ_Studio_Photo_PDF.pdf';
      const url = URL.createObjectURL(lastResultBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    document.getElementById('createAnotherBtn').addEventListener('click', () => {
      ValQUI.resetResult();
      document.getElementById('settingsSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

})();
