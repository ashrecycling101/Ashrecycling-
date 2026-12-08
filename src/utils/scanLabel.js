// src/utils/scanLabel.js

/**
 * Resizes and enhances contrast on a sticker photo before sending to OCR.
 */
export function prepareStickerImage(file, maxDimension = 1600) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);

      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');

      // Boost contrast slightly to make small white-on-dark sticker text legible
      ctx.filter = 'contrast(1.25) brightness(1.05)';
      ctx.drawImage(img, 0, 0, width, height);

      // Export clean JPEG (strips EXIF orientation issues & keeps payload small)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      resolve(dataUrl);
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image file.'));
    };

    img.src = url;
  });
}

/**
 * Sends prepared sticker image to your serverless OCR endpoint.
 */
export async function scanStickerLabel(file) {
  const imageDataUrl = await prepareStickerImage(file);

  const response = await fetch('/api/scan-label', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: imageDataUrl }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || `Scan failed (${response.status})`);
  }

  return data; // { brand, model, serial, confidence, warning }
}
