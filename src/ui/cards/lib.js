// W3-06 Cards UI: late-bound access to the cards kit. The screens in src/ui/cards/ are bundled into app.js (vite manualChunks puts only
// src/kits/<kit>/ in the kit chunk), so a static import of src/kits/cards/** from here would make app.js import the kit chunk at
// boot (a load-order cycle and no lazy loading). Instead src/kits/cards/index.js hands its tables and functions over with
// bindCardsLib() when the chunk loads, and every screen reads them through K (K.getCard(id), K.SET[set], ...). Screens only ever
// open through the kit, so K is always bound by then.
let L = null;
export function bindCardsLib(lib) { L = lib; }
export const cardsLibBound = () => !!L;
export const K = new Proxy({}, { get: (_, k) => { if (!L) throw new Error('[cards ui] kit not bound'); return L[k]; } });
