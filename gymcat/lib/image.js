// Shrinks a picture in the browser before it is sent. Redrawing it also drops hidden details such as location.
export async function shrink(file, max = 1080, type = 'image/jpeg', quality = .8) {
  const img = await createImageBitmap(file).catch(() => { throw new Error('That file is not a picture we can use. Try a JPG or PNG.'); }), k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL(type, quality);
}
