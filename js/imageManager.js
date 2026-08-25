/* =========================================================
   ValQ Studio — Photo to PDF
   imageManager.js — owns the list of selected images:
   validation, ordering, rotation, thumbnail generation and
   memory cleanup (object URL / canvas / bitmap release).
   ========================================================= */

const ValQImageManager = (function () {

  /**
   * Each entry:
   * {
   *   id: string,
   *   file: File,
   *   name: string,
   *   size: number,
   *   rotation: 0 | 90 | 180 | 270,
   *   thumbUrl: string | null   // object URL for the small preview, created lazily
   * }
   */
  let images = [];

  const THUMB_MAX_DIM = 240; // px — keeps thumbnail memory usage low even at 1000 images

  function getAll() {
    return images;
  }

  function getCount() {
    return images.length;
  }

  function getById(id) {
    return images.find((img) => img.id === id) || null;
  }

  function getIndex(id) {
    return images.findIndex((img) => img.id === id);
  }

  /**
   * Validate and add a FileList / array of Files.
   * Returns { added, rejected, rejectedReasons, cappedAt1000 }
   */
  function addFiles(fileList) {
    const incoming = Array.from(fileList || []);
    const rejectedReasons = [];
    let added = 0;
    let cappedAt1000 = false;

    for (const file of incoming) {
      if (images.length >= ValQUtils.MAX_IMAGES) {
        cappedAt1000 = true;
        break;
      }
      if (!ValQUtils.isAcceptedImageFile(file)) {
        rejectedReasons.push(`${file.name || 'Unknown file'} — unsupported format`);
        continue;
      }
      if (file.size === 0) {
        rejectedReasons.push(`${file.name} — file appears to be empty or corrupted`);
        continue;
      }
      images.push({
        id: ValQUtils.generateId(),
        file,
        name: file.name,
        size: file.size,
        rotation: 0,
        thumbUrl: null,
      });
      added++;
    }

    return { added, rejected: rejectedReasons.length, rejectedReasons, cappedAt1000 };
  }

  /** Revoke a single image's thumbnail object URL, if any. */
  function releaseThumb(entry) {
    if (entry && entry.thumbUrl) {
      URL.revokeObjectURL(entry.thumbUrl);
      entry.thumbUrl = null;
    }
  }

  function removeImage(id) {
    const idx = getIndex(id);
    if (idx === -1) return;
    releaseThumb(images[idx]);
    images.splice(idx, 1);
  }

  function clearAll() {
    images.forEach(releaseThumb);
    images = [];
  }

  function rotateImage(id) {
    const entry = getById(id);
    if (!entry) return;
    entry.rotation = (entry.rotation + 90) % 360;
  }

  function moveUp(id) {
    const idx = getIndex(id);
    if (idx <= 0) return;
    [images[idx - 1], images[idx]] = [images[idx], images[idx - 1]];
  }

  function moveDown(id) {
    const idx = getIndex(id);
    if (idx === -1 || idx >= images.length - 1) return;
    [images[idx + 1], images[idx]] = [images[idx], images[idx + 1]];
  }

  /** Reorder by moving the item at fromIndex to toIndex (used by drag & drop). */
  function reorder(fromIndex, toIndex) {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 || toIndex < 0 ||
      fromIndex >= images.length || toIndex >= images.length
    ) return;
    const [moved] = images.splice(fromIndex, 1);
    images.splice(toIndex, 0, moved);
  }

  /**
   * Generate (or return cached) a downscaled thumbnail object URL for an image.
   * Uses createImageBitmap with resize options when available to avoid decoding
   * full-resolution bitmaps into memory just for a small preview.
   */
  async function getThumbnail(id) {
    const entry = getById(id);
    if (!entry) return null;
    if (entry.thumbUrl) return entry.thumbUrl;

    let bitmap = null;
    try {
      if ('createImageBitmap' in window) {
        try {
          bitmap = await createImageBitmap(entry.file, {
            resizeWidth: THUMB_MAX_DIM,
            resizeQuality: 'medium',
          });
        } catch (e) {
          // Fallback without resize options (older browsers / some WEBP edge cases)
          bitmap = await createImageBitmap(entry.file);
        }
      }

      const canvas = document.createElement('canvas');
      let w, h;
      if (bitmap) {
        const scale = Math.min(1, THUMB_MAX_DIM / Math.max(bitmap.width, bitmap.height));
        w = Math.max(1, Math.round(bitmap.width * scale));
        h = Math.max(1, Math.round(bitmap.height * scale));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 0, 0, w, h);
        bitmap.close();
      } else {
        // Very old browser fallback: draw via <img>
        const url = URL.createObjectURL(entry.file);
        const img = await loadImageElement(url);
        URL.revokeObjectURL(url);
        const scale = Math.min(1, THUMB_MAX_DIM / Math.max(img.naturalWidth, img.naturalHeight));
        w = Math.max(1, Math.round(img.naturalWidth * scale));
        h = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      }

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.72));
      // Release canvas pixel memory ASAP
      canvas.width = 0;
      canvas.height = 0;

      if (!blob) throw new Error('Thumbnail encoding failed');
      const thumbUrl = URL.createObjectURL(blob);
      entry.thumbUrl = thumbUrl;
      return thumbUrl;
    } catch (err) {
      console.warn('Thumbnail generation failed for', entry.name, err);
      return null;
    }
  }

  function loadImageElement(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = src;
    });
  }

  return {
    getAll,
    getCount,
    getById,
    getIndex,
    addFiles,
    removeImage,
    clearAll,
    rotateImage,
    moveUp,
    moveDown,
    reorder,
    getThumbnail,
    releaseThumb,
    loadImageElement,
  };
})();
