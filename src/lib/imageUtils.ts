import { PinPhoto } from '../types/zihinex';

/**
 * Compresses an image File or Blob so its longest edge is at most 1600px
 * and encodes it as JPEG with quality 0.8.
 * Returns a PinPhoto object suitable for storing in IndexedDB (zihinex_db).
 */
export async function compressImageFileToPinPhoto(
  file: File
): Promise<PinPhoto> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Görsel dosyası okunamadı.'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => reject(new Error('Görsel yüklenemedi.'));
      img.onload = () => {
        const MAX_EDGE = 1600;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (width > MAX_EDGE || height > MAX_EDGE) {
          if (width >= height) {
            height = Math.round((height * MAX_EDGE) / width);
            width = MAX_EDGE;
          } else {
            width = Math.round((width * MAX_EDGE) / height);
            height = MAX_EDGE;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas bağlamı oluşturulamadı.'));
          return;
        }

        // Fill white background for transparent PNGs converted to JPEG
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.8);
        resolve({
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          veri_url: compressedDataUrl,
          olusturma: new Date().toISOString(),
          genislik: width,
          yukseklik: height,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
