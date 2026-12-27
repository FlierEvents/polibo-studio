// native.js - talking to the phone app. In an ordinary browser none of this does anything.
//
// TWO PROGRAMS, ONE WINDOW. In the phone app (the mobile folder) this page runs inside a
// native one. They share no memory; each can only post text to the other. So there is a
// short list of messages, and everything else stays private:
//
//      this page                                   the phone app
//      tell('ready')                  -->          hides the splash screen
//      tell('picture', { id, json })  -->          writes the picture to a file
//      tell('file', { name, data })   -->          opens the share sheet
//      tell('tap', { kind })          -->          a short buzz
//      tell('home')                   -->          shows the native gallery
//      tell('pro')                    -->          opens the page that sells Pro
//      polibo.start({ id, json })     <--          a new or saved picture
//      polibo.pro(true)               <--          Pro is on or off
//      polibo.sleep() .back() .leave()    <--      hidden, Android's back button, save now
const host = globalThis.ReactNativeWebView;
export const isNative = !!host;
export const tell = (type, data = {}) => host?.postMessage(JSON.stringify({ type, ...data }));

// Files are bytes and messages are text. Base64 writes every 3 bytes as 4 letters.
export const toBase64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
export async function shareFile(name, blob) { tell('file', { name, mime: blob.type, data: await toBase64(blob) }); }

// Which happenings are worth a buzz, and how strong. Painting itself is silent: a phone
// that never stops buzzing is a nuisance and an empty battery.
const BUZZ = { blast: 'heavy', freeze: 'medium', stamp: 'light', won: 'success' };
export const buzz = type => { if (host && BUZZ[type]) tell('tap', { kind: BUZZ[type] }); };
