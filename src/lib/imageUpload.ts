/**
 * Compresses an uploaded raster image (PNG/JPEG/WebP) to a crisp square <= 256px
 * data URL suitable for team logo storage on the server without bloating payloads.
 */
export async function compressLogoFile(file: File): Promise<string> {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Поддерживаются только PNG, JPEG или WebP изображения.');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Файл слишком большой (максимум 8 МБ).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('Файл не является корректным изображением'));
    element.src = dataUrl;
  });

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Не удалось обработать изображение');
  }

  // Center-crop to square so team crests stay sharp in header badges
  const minSide = Math.min(img.width, img.height);
  const sx = (img.width - minSide) / 2;
  const sy = (img.height - minSide) / 2;
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

  const webp = canvas.toDataURL('image/webp', 0.86);
  if (webp.length < 280_000) return webp;
  return canvas.toDataURL('image/jpeg', 0.8);
}

/**
 * Compresses a wide landscape image (PNG/JPEG/WebP) suitable for team banners
 * or subtle workspace backgrounds while staying well below API payload limits.
 */
export async function compressBannerFile(
  file: File,
  maxWidth = 1280,
  maxHeight = 720
): Promise<string> {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Поддерживаются только PNG, JPEG или WebP изображения.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Файл слишком большой (максимум 10 МБ).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('Файл не является корректным изображением'));
    element.src = dataUrl;
  });

  const ratio = Math.min(1, maxWidth / img.width, maxHeight / img.height);
  const w = Math.max(1, Math.round(img.width * ratio));
  const h = Math.max(1, Math.round(img.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Не удалось обработать изображение');
  }
  ctx.drawImage(img, 0, 0, w, h);

  const tryEncode = (quality: number, mime: 'image/webp' | 'image/jpeg') =>
    canvas.toDataURL(mime, quality);

  for (const q of [0.8, 0.68, 0.56]) {
    const webp = tryEncode(q, 'image/webp');
    if (webp.length <= 620_000) return webp;
  }
  const jpg = tryEncode(0.62, 'image/jpeg');
  if (jpg.length <= 680_000) return jpg;
  throw new Error('Изображение слишком детализировано — выберите файл меньшего размера.');
}

