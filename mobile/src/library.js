// library.js - your pictures, as files on the device. No server and no account.
//
//   pictures/k3f9a.json                  the picture: layers, stickers, frozen explosion
//   pictures/k3f9a-1798200000000.jpg     a small image of it, and when it was saved
//
// The time is part of the name for two reasons. The list can be sorted without opening
// anything, and a changed picture has a new address, so no old image is shown from a cache.
//
// Expo's file classes are handed in, so the tests can hand in pretend ones.
export function library({ Directory, File, Paths }) {
  const dir = new Directory(Paths.document, 'pictures');
  const ready = () => { if (!dir.exists) dir.create({ intermediates: true, idempotent: true }); return dir; };
  const files = () => ready().list().filter(f => f instanceof File), images = id => files().filter(f => f.name.startsWith(id + '-') && f.name.endsWith('.jpg'));
  const drop = f => { if (f.exists) f.delete(); };
  // SAVE WITHOUT EVER LOSING THE OLD ONE. If the app is closed halfway through writing, the
  // file is cut off. So write beside it first and swap when it is whole.
  const swap = async (name, data, how) => { const fresh = new File(ready(), name + '.new'); drop(fresh); fresh.create(); await fresh.write(data, how); await fresh.move(new File(dir, name), { overwrite: true }); };
  // One save at a time. Two at once could swap in the wrong order.
  let line = Promise.resolve();
  const queue = job => { const done = line.then(job); line = done.catch(() => {}); return done; };
  let last = 0; const time = () => last = Math.max(Date.now(), last + 1);

  const self = {
    newId: () => 'p' + time().toString(36) + Math.floor(Math.random() * 1296).toString(36).padStart(2, '0'),
    list: () => { const seen = new Map(); for (const f of files()) { const m = /^(\w+)-(\d+)\.jpg$/.exec(f.name); if (m && !(seen.get(m[1])?.at > +m[2])) seen.set(m[1], { id: m[1], at: +m[2], thumb: f.uri }); } return [...seen.values()].sort((a, b) => b.at - a.at); },
    read: id => queue(() => new File(ready(), id + '.json').text()),
    // Tells whether this was the first save of a new picture.
    save: ({ id, json, thumb }) => queue(async () => { if (!/^\w+$/.test(id)) throw new Error('Not a picture name'); await swap(id + '.json', json); const old = images(id); await swap(`${id}-${time()}.jpg`, thumb, { encoding: 'base64' }); old.forEach(drop); return !old.length; }),
    remove: id => { drop(new File(ready(), id + '.json')); images(id).forEach(drop); },
    copy: id => queue(async () => { const now = self.newId(), image = images(id)[0]; await swap(now + '.json', await new File(ready(), id + '.json').text()); if (image) await image.copy(new File(dir, `${now}-${time()}.jpg`)); return now; }),
    // A few facts beside the pictures (see allowance.js). The dash in the name keeps it apart:
    // no picture is ever called that.
    notes: { read: () => queue(async () => { const f = new File(ready(), 'about-saves.json'); return f.exists ? JSON.parse(await f.text()) : null; }), write: facts => queue(() => swap('about-saves.json', JSON.stringify(facts))) },
    // A file made only to be shared. It lies in the cache, which the system empties by itself.
    lend: async (name, base64) => { const f = new File(Paths.cache, name.replace(/[^\w.-]/g, '_')); drop(f); f.create(); await f.write(base64, { encoding: 'base64' }); return f.uri; }
  };
  return self;
}
