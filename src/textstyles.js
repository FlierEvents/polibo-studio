// textstyles.js - ready-made looks for words, and the fonts they need.
//
// ADD A STYLE by adding a line. The button, its little picture and the rest come for free.
//   font     a name from FACES below, or any font the browser has
//   weight   100 thin ... 900 black
//   size     letter height before squashing, in page units (the page is 480 tall)
//   tall     1 leaves the letters alone, .5 squashes them to half their height
//   spacing  extra room between letters, as a share of the size; below 0 pulls them together
//   leading  distance between lines, as a share of the size
export const TEXT_STYLES = {
  squashed: { label: 'Squashed', sample: 'Aa', font: 'Archivo', weight: 800, size: 200, tall: .5, spacing: -.04, leading: .86, bold: true, italic: false, underline: false, align: 'center', outline: 0, shadow: 0 }
};

// A FONT THAT TRAVELS WITH THE PAGE. It is built into the program, so it also works offline
// and on a computer that does not have it. Archivo is free to use and share under the SIL
// Open Font License; see fonts/archivo-OFL.txt. So are the other four, each with its own file.
import archivo from './fonts/archivo.woff2?inline';
import bagel from './fonts/bagel.woff2?inline';
import pixelify from './fonts/pixelify.woff2?inline';
import abril from './fonts/abril.woff2?inline';
import knewave from './fonts/knewave.woff2?inline';
const FACES = [['Archivo', archivo, { weight: '100 900' }], ['Bagel Fat One', bagel, {}], ['Pixelify Sans', pixelify, { weight: '700' }], ['Abril Fatface', abril, {}], ['Knewave', knewave, {}]];
export const fontsReady = Promise.all(FACES.map(async ([name, url, how]) => {
  const bytes = Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0)), face = new FontFace(name, bytes, how); document.fonts.add(await face.load());
})).catch(() => { /* the browser's plain font stands in */ });
