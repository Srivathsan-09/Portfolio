export const IMAGE_CACHE_NAME = 'portfolio-cache-v11';

// Retains decoded HTMLImageElements in RAM so switching categories / reopening lightbox is instantaneous
const memoryImageCache = new Map();
const storageWarmSet = new Set();

export const normalizeImageUrl = (src) => {
  if (!src) return '';
  try {
    return encodeURI(decodeURI(src));
  } catch {
    return encodeURI(src);
  }
};

export const isImageCachedInMemory = (src) => {
  const url = normalizeImageUrl(src);
  const img = memoryImageCache.get(url);
  return Boolean(img && img.complete && img.naturalWidth > 0);
};

/**
 * Persists a fetched image response in the browser Cache Storage API so
 * repeat visits, category switches, and lightbox views load instantly.
 */
export const cacheImageInStorage = (src) => {
  if (typeof window === 'undefined' || !('caches' in window) || !src) return;
  const url = normalizeImageUrl(src);
  if (storageWarmSet.has(url)) return;
  storageWarmSet.add(url);

  window.caches
    .open(IMAGE_CACHE_NAME)
    .then(async (cache) => {
      const existing = await cache.match(url);
      if (existing) return;
      const response = await fetch(url, { mode: 'same-origin', credentials: 'same-origin' });
      if (response && response.ok) {
        await cache.put(url, response.clone());
      }
    })
    .catch(() => {
      storageWarmSet.delete(url);
    });
};

/**
 * Preloads an image into both browser RAM (decoded bitmap) and persistent Cache Storage.
 */
export const preloadImage = (src, { highPriority = false } = {}) => {
  if (typeof window === 'undefined' || !src) return Promise.resolve();
  const url = normalizeImageUrl(src);

  const existing = memoryImageCache.get(url);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    cacheImageInStorage(url);
    return Promise.resolve(existing);
  }

  if (existing) {
    return new Promise((resolve) => {
      existing.addEventListener('load', () => resolve(existing), { once: true });
      existing.addEventListener('error', () => resolve(null), { once: true });
    });
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    if (highPriority) {
      img.fetchPriority = 'high';
    }
    img.onload = () => {
      cacheImageInStorage(url);
      resolve(img);
    };
    img.onerror = () => {
      memoryImageCache.delete(url);
      resolve(null);
    };
    memoryImageCache.set(url, img);
    img.src = url;
  });
};

/**
 * Gently warms a batch of gallery images with bounded concurrency so active UI never stalls.
 */
export const preloadImageBatch = (sources = [], concurrency = 4) => {
  if (typeof window === 'undefined' || !sources.length) return;
  const queue = [...new Set(sources.filter(Boolean))];
  let cursor = 0;

  const worker = async () => {
    while (cursor < queue.length) {
      const next = queue[cursor++];
      await preloadImage(next);
    }
  };

  const count = Math.min(concurrency, queue.length);
  for (let i = 0; i < count; i++) {
    worker();
  }
};
