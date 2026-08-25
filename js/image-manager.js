/**
 * ValQ Studio Photo to PDF - Image Manager
 * Handles image ingestion, metadata, rotation, reordering, and optimized rendering
 */

class ImageManager {
  constructor(options = {}) {
    this.images = []; // Array of ImageItem objects
    this.selectedIds = new Set();
    this.container = options.container || document.getElementById('galleryGrid');
    this.emptyState = options.emptyState || document.getElementById('dropzoneEmpty');
    this.onStateChange = options.onStateChange || (() => {});
    
    this.draggedIndex = null;
    this.targetIndex = null;

    this.initEventListeners();
  }

  initEventListeners() {
    if (!this.container) return;

    // Event delegation for card controls & actions
    this.container.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;

      const card = btn.closest('.image-card');
      if (!card) return;

      const id = card.dataset.id;
      const index = this.findIndexById(id);
      if (index === -1) return;

      const action = btn.dataset.action;

      switch (action) {
        case 'rotate-cw':
          this.rotateImage(id, 90);
          break;
        case 'rotate-ccw':
          this.rotateImage(id, -90);
          break;
        case 'move-up':
          this.moveUp(index);
          break;
        case 'move-down':
          this.moveDown(index);
          break;
        case 'delete':
          this.removeImage(id);
          break;
        case 'preview-zoom':
          this.previewZoom(id);
          break;
      }
    });

    // Checkbox selection listener
    this.container.addEventListener('change', (e) => {
      if (e.target.classList.contains('card-select-checkbox')) {
        const card = e.target.closest('.image-card');
        if (card) {
          this.toggleSelect(card.dataset.id, e.target.checked);
        }
      }
    });

    // Drag & Drop reordering delegation
    this.container.addEventListener('dragstart', (e) => {
      const card = e.target.closest('.image-card');
      if (!card) return;
      this.draggedIndex = this.findIndexById(card.dataset.id);
      card.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', card.dataset.id);
    });

    this.container.addEventListener('dragend', (e) => {
      const card = e.target.closest('.image-card');
      if (card) card.classList.remove('dragging');
      this.clearDropIndicators();
      this.draggedIndex = null;
      this.targetIndex = null;
    });

    this.container.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const card = e.target.closest('.image-card');
      if (!card) return;

      const overIndex = this.findIndexById(card.dataset.id);
      if (overIndex === -1 || overIndex === this.draggedIndex) {
        this.clearDropIndicators();
        return;
      }

      const rect = card.getBoundingClientRect();
      const midX = rect.left + rect.width / 2;
      const isAfter = e.clientX > midX;

      this.clearDropIndicators();
      if (isAfter) {
        card.classList.add('drag-target-after');
        this.targetIndex = overIndex + 1;
      } else {
        card.classList.add('drag-target-before');
        this.targetIndex = overIndex;
      }
    });

    this.container.addEventListener('drop', (e) => {
      e.preventDefault();
      this.clearDropIndicators();

      if (this.draggedIndex !== null && this.targetIndex !== null) {
        let dest = this.targetIndex;
        if (this.draggedIndex < dest) {
          dest -= 1;
        }
        if (this.draggedIndex !== dest) {
          this.moveImage(this.draggedIndex, dest);
        }
      }
      this.draggedIndex = null;
      this.targetIndex = null;
    });
  }

  clearDropIndicators() {
    const cards = this.container.querySelectorAll('.image-card');
    cards.forEach((c) => {
      c.classList.remove('drag-target-before', 'drag-target-after');
    });
  }

  findIndexById(id) {
    return this.images.findIndex((img) => img.id === id);
  }

  /**
   * Ingest new files with validation and async thumbnail generation
   */
  async addFiles(fileList) {
    if (!fileList || fileList.length === 0) return 0;

    const files = Array.from(fileList);
    let addedCount = 0;
    let corruptedCount = 0;

    // Filter valid MIME types or file extensions
    const validExtensions = /\.(jpe?g|png|webp|bmp|gif|svg)$/i;

    const validFiles = files.filter((f) => {
      const isMimeImage = f.type.startsWith('image/');
      const hasExt = validExtensions.test(f.name);
      return isMimeImage || hasExt;
    });

    if (validFiles.length === 0 && files.length > 0) {
      Utils.showToast('Invalid Files', 'No valid image files found (supported: JPG, PNG, WEBP, BMP, GIF, SVG)', 'warning');
      return 0;
    }

    // Process files in batches for responsive UI
    for (let i = 0; i < validFiles.length; i++) {
      const file = validFiles[i];
      const id = 'img_' + Math.random().toString(36).substr(2, 9) + '_' + Date.now();

      try {
        const thumbData = await Utils.createThumbnail(file);
        const item = {
          id,
          file,
          name: file.name,
          size: file.size,
          type: file.type || 'image/jpeg',
          width: thumbData.width,
          height: thumbData.height,
          orientation: thumbData.orientation,
          rotation: 0,
          thumbUrl: thumbData.thumbUrl,
          lastModified: file.lastModified || Date.now()
        };

        this.images.push(item);
        addedCount++;
      } catch (err) {
        console.warn(`Failed to parse image ${file.name}:`, err);
        corruptedCount++;
      }
    }

    if (addedCount > 0) {
      this.render();
      this.notifyStateChange();
      Utils.showToast('Images Added', `Successfully imported ${addedCount} image${addedCount > 1 ? 's' : ''}.`, 'success');
    }

    if (corruptedCount > 0) {
      Utils.showToast('Corrupted Files Skipped', `${corruptedCount} file${corruptedCount > 1 ? 's were' : ' was'} unreadable or corrupted.`, 'warning');
    }

    return addedCount;
  }

  /**
   * Remove single image
   */
  removeImage(id) {
    const idx = this.findIndexById(id);
    if (idx === -1) return;

    const item = this.images[idx];
    this.images.splice(idx, 1);
    this.selectedIds.delete(id);

    this.render();
    this.notifyStateChange();
    Utils.showToast('Image Removed', `${item.name} was removed from queue.`, 'info', 2000);
  }

  /**
   * Clear all images
   */
  async clearAll() {
    if (this.images.length === 0) return;
    const confirmed = await Utils.confirm(
      'Clear All Images',
      `Are you sure you want to remove all ${this.images.length} images from the workspace?`,
      'Clear All',
      true
    );

    if (confirmed) {
      this.images = [];
      this.selectedIds.clear();
      this.render();
      this.notifyStateChange();
      Utils.showToast('Cleared', 'All images removed.', 'info', 2000);
    }
  }

  /**
   * Rotate single image
   */
  rotateImage(id, degrees) {
    const item = this.images.find((img) => img.id === id);
    if (!item) return;

    item.rotation = (item.rotation + degrees) % 360;
    if (item.rotation < 0) item.rotation += 360;

    // Recalculate apparent orientation after rotation
    const is90or270 = Math.abs(item.rotation) === 90 || Math.abs(item.rotation) === 270;
    const apparentWidth = is90or270 ? item.height : item.width;
    const apparentHeight = is90or270 ? item.width : item.height;
    item.orientation = apparentWidth >= apparentHeight ? 'landscape' : 'portrait';

    // Update DOM element directly for 60fps responsiveness
    const card = this.container.querySelector(`.image-card[data-id="${id}"]`);
    if (card) {
      const img = card.querySelector('.card-thumb-img');
      if (img) img.style.transform = `rotate(${item.rotation}deg)`;
      const orientTag = card.querySelector('.card-orientation-tag');
      if (orientTag) orientTag.textContent = item.orientation;
      const specsTag = card.querySelector('.card-dims');
      if (specsTag) specsTag.textContent = `${apparentWidth} × ${apparentHeight}`;
    }

    this.notifyStateChange();
  }

  /**
   * Bulk rotate all images
   */
  rotateAll(degrees) {
    if (this.images.length === 0) return;
    this.images.forEach((img) => {
      this.rotateImage(img.id, degrees);
    });
    Utils.showToast('Rotated All', `Rotated all images ${degrees > 0 ? '+90° CW' : '-90° CCW'}.`, 'info', 2000);
  }

  /**
   * Move image in array
   */
  moveImage(fromIndex, toIndex) {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= this.images.length || toIndex >= this.images.length) {
      return;
    }
    const [item] = this.images.splice(fromIndex, 1);
    this.images.splice(toIndex, 0, item);
    this.render();
    this.notifyStateChange();
  }

  moveUp(index) {
    if (index > 0) {
      this.moveImage(index, index - 1);
    }
  }

  moveDown(index) {
    if (index < this.images.length - 1) {
      this.moveImage(index, index + 1);
    }
  }

  moveToTop(index) {
    if (index > 0) {
      this.moveImage(index, 0);
    }
  }

  moveToBottom(index) {
    if (index < this.images.length - 1) {
      this.moveImage(index, this.images.length - 1);
    }
  }

  reverseOrder() {
    if (this.images.length < 2) return;
    this.images.reverse();
    this.render();
    this.notifyStateChange();
    Utils.showToast('Reversed', 'Image order reversed.', 'info', 2000);
  }

  /**
   * Sort images by various criteria
   */
  sortImages(criteria) {
    if (this.images.length < 2) return;

    switch (criteria) {
      case 'name-asc':
        this.images.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
        break;
      case 'name-desc':
        this.images.sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true, sensitivity: 'base' }));
        break;
      case 'size-asc':
        this.images.sort((a, b) => a.size - b.size);
        break;
      case 'size-desc':
        this.images.sort((a, b) => b.size - a.size);
        break;
      case 'date-asc':
        this.images.sort((a, b) => a.lastModified - b.lastModified);
        break;
      case 'date-desc':
        this.images.sort((a, b) => b.lastModified - a.lastModified);
        break;
      default:
        return;
    }

    this.render();
    this.notifyStateChange();
    Utils.showToast('Sorted', `Images sorted by ${criteria.replace('-', ' ').toUpperCase()}.`, 'info', 2000);
  }

  /**
   * Selection helpers
   */
  toggleSelect(id, isSelected) {
    if (isSelected) {
      this.selectedIds.add(id);
    } else {
      this.selectedIds.delete(id);
    }

    const card = this.container.querySelector(`.image-card[data-id="${id}"]`);
    if (card) {
      card.classList.toggle('selected', isSelected);
      const cb = card.querySelector('.card-select-checkbox');
      if (cb) cb.checked = isSelected;
    }
    this.notifyStateChange();
  }

  selectAll() {
    this.images.forEach((img) => this.selectedIds.add(img.id));
    this.render();
    this.notifyStateChange();
  }

  deselectAll() {
    this.selectedIds.clear();
    this.render();
    this.notifyStateChange();
  }

  deleteSelected() {
    if (this.selectedIds.size === 0) return;
    const count = this.selectedIds.size;
    this.images = this.images.filter((img) => !this.selectedIds.has(img.id));
    this.selectedIds.clear();
    this.render();
    this.notifyStateChange();
    Utils.showToast('Deleted', `Removed ${count} selected item${count > 1 ? 's' : ''}.`, 'info', 2000);
  }

  /**
   * Zoom / Lightbox Preview Modal
   */
  previewZoom(id) {
    const item = this.images.find((img) => img.id === id);
    if (!item) return;

    const modal = document.getElementById('lightboxModal');
    const titleEl = document.getElementById('lightboxTitle');
    const imgEl = document.getElementById('lightboxImg');
    const specsEl = document.getElementById('lightboxSpecs');

    if (!modal || !imgEl) return;

    titleEl.textContent = item.name;
    specsEl.textContent = `${item.width} × ${item.height} px • ${Utils.formatBytes(item.size)} • ${item.type.split('/')[1]?.toUpperCase() || 'IMG'}`;
    
    // Use full image object URL
    const fullUrl = URL.createObjectURL(item.file);
    imgEl.src = fullUrl;
    imgEl.style.transform = `rotate(${item.rotation}deg)`;

    const closeBtn = document.getElementById('lightboxCloseBtn');
    const cleanup = () => {
      modal.classList.remove('active');
      URL.revokeObjectURL(fullUrl);
      closeBtn?.removeEventListener('click', cleanup);
      modal.removeEventListener('click', onBackdropClick);
    };

    const onBackdropClick = (e) => {
      if (e.target === modal) cleanup();
    };

    closeBtn?.addEventListener('click', cleanup);
    modal.addEventListener('click', onBackdropClick);
    modal.classList.add('active');
  }

  /**
   * Render the gallery grid cleanly
   */
  render() {
    if (!this.container || !this.emptyState) return;

    const total = this.images.length;

    if (total === 0) {
      this.container.innerHTML = '';
      this.container.style.display = 'none';
      this.emptyState.style.display = 'flex';
      return;
    }

    this.emptyState.style.display = 'none';
    this.container.style.display = 'grid';

    // Build fragment
    const fragment = document.createDocumentFragment();

    this.images.forEach((img, idx) => {
      const isSelected = this.selectedIds.has(img.id);
      const is90or270 = Math.abs(img.rotation) === 90 || Math.abs(img.rotation) === 270;
      const apparentW = is90or270 ? img.height : img.width;
      const apparentH = is90or270 ? img.width : img.height;

      const card = document.createElement('div');
      card.className = `image-card ${isSelected ? 'selected' : ''}`;
      card.dataset.id = img.id;
      card.draggable = true;

      card.innerHTML = `
        <div class="card-header-bar">
          <span class="page-index-badge">#${idx + 1}</span>
          <div class="card-quick-actions">
            <button type="button" class="card-btn-mini" data-action="preview-zoom" title="Zoom Preview">
              ${Utils.icons.zoom}
            </button>
            <button type="button" class="card-btn-mini btn-danger" data-action="delete" title="Delete">
              ${Utils.icons.trash}
            </button>
          </div>
        </div>

        <div class="card-thumb-wrap" data-action="preview-zoom">
          <img class="card-thumb-img" src="${img.thumbUrl}" alt="${Utils.escapeHtml(img.name)}" style="transform: rotate(${img.rotation}deg);" loading="lazy" />
          <input type="checkbox" class="card-select-checkbox" ${isSelected ? 'checked' : ''} title="Select" />
        </div>

        <div class="card-details">
          <div class="card-filename" title="${Utils.escapeHtml(img.name)}">${Utils.escapeHtml(img.name)}</div>
          <div class="card-specs">
            <span class="card-dims">${apparentW} × ${apparentH}</span>
            <span>${Utils.formatBytes(img.size)}</span>
            <span class="card-orientation-tag">${img.orientation}</span>
          </div>
        </div>

        <div class="card-controls">
          <div class="btn-icon-pair">
            <button type="button" data-action="move-up" title="Move Up (Earlier page)" ${idx === 0 ? 'disabled style="opacity:0.3;pointer-events:none;"' : ''}>
              ${Utils.icons.moveUp}
            </button>
            <button type="button" data-action="move-down" title="Move Down (Later page)" ${idx === total - 1 ? 'disabled style="opacity:0.3;pointer-events:none;"' : ''}>
              ${Utils.icons.moveDown}
            </button>
          </div>
          <div class="btn-icon-pair">
            <button type="button" data-action="rotate-ccw" title="Rotate Counter-Clockwise (-90°)">
              ${Utils.icons.rotateCcw}
            </button>
            <button type="button" data-action="rotate-cw" title="Rotate Clockwise (+90°)">
              ${Utils.icons.rotateCw}
            </button>
          </div>
        </div>
      `;

      fragment.appendChild(card);
    });

    this.container.innerHTML = '';
    this.container.appendChild(fragment);
  }

  notifyStateChange() {
    const totalSize = this.images.reduce((sum, img) => sum + img.size, 0);
    this.onStateChange({
      count: this.images.length,
      selectedCount: this.selectedIds.size,
      totalSize,
      images: this.images
    });
  }
}

window.ImageManager = ImageManager;
