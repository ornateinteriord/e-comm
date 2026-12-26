/**
 * Compresses large camera/gallery images client-side so uploads always stay well
 * under the API Gateway / serverless request body limits (~4.5 MB) and DB inline fallback limit.
 */
export async function compressImageForUpload(
  file: File,
  options: { maxDimension?: number; maxBytes?: number; quality?: number } = {}
): Promise<File> {
  const maxDimension = options.maxDimension ?? 1600;
  const maxBytes = options.maxBytes ?? 900 * 1024;
  const initialQuality = options.quality ?? 0.82;

  if (!file.type.startsWith('image/') || file.size <= maxBytes) {
    return file;
  }

  return new Promise<File>((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        const tryEncode = (quality: number) => {
          canvas.toBlob(
            (blob) => {
              if (!blob) {
                URL.revokeObjectURL(objectUrl);
                resolve(file);
                return;
              }
              if (blob.size > maxBytes && quality > 0.45) {
                tryEncode(Math.max(0.45, quality - 0.15));
                return;
              }
              URL.revokeObjectURL(objectUrl);
              const safeName = file.name.replace(/\.[^.]+$/, '') || 'kyc-document';
              resolve(new File([blob], `${safeName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() }));
            },
            'image/jpeg',
            quality
          );
        };

        tryEncode(initialQuality);
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}
