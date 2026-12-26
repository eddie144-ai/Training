// Reads the words in a picture on this phone, each with its position. The reader is downloaded the first time
// (about 15 MB) and kept by sw.js. The picture itself never leaves the phone.
const CDN = 'https://cdn.jsdelivr.net/npm/', TESS = `${CDN}tesseract.js@5.1.1/dist/`;
let script = null, worker = null;
function load() {
  return (script ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = `${TESS}tesseract.min.js`; s.onload = ok; s.onerror = () => { script = null; s.remove(); no(new Error('offline')); };
    document.head.append(s);
  }));
}
const start = () => (worker ||= window.Tesseract.createWorker('eng', 1, { workerPath: `${TESS}worker.min.js`, corePath: `${CDN}tesseract.js-core@5.1.1`, langPath: `${CDN}@tesseract.js-data/eng@1.0.0/4.0.0` })
  .then(async (w) => { await w.setParameters({ tessedit_pageseg_mode: '11' }); return w; }).catch((e) => { worker = null; throw e; })); // 11: scattered text, as on an app screen
// Black on white reads best, so dark screens are turned round.
async function plain(file) {
  const bmp = await createImageBitmap(file), k = Math.min(2, Math.max(0.2, 1200 / bmp.width), 7000 / bmp.height), c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const img = x.getImageData(0, 0, c.width, c.height), p = img.data;
  let sum = 0;
  for (let i = 0; i < p.length; i += 4) { p[i] = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11; sum += p[i]; }
  const dark = sum / (p.length / 4) < 110;
  for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = dark ? 255 - p[i] : p[i];
  x.putImageData(img, 0, 0);
  return c;
}
export async function wordsIn(file) {
  const pic = await plain(file);
  await load();
  const { data } = await (await start()).recognize(pic);
  return (data.words || []).map((w) => ({ t: w.text, ...w.bbox }));
}
