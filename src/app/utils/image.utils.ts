const AVATAR_SIDE = 320;
const AVATAR_JPEG_QUALITY = 0.82;

/** The center of the photo, as a small square JPEG (data URI). Throws if the browser cannot read it. */
export async function squareAvatar(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode(); // also applies the EXIF orientation

    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const size = Math.min(side, AVATAR_SIDE);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d')!;
    // JPEG has no transparency: without this, transparent areas turn black
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, size, size);
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', AVATAR_JPEG_QUALITY);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
