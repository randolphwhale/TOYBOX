// G0.5: namespaces of the loaded pack files (fileKey -> module namespace), filled by src/packs/index.js. A leaf module, so heads
// (src/packs/heads/*.js) can look a body up without importing the pack loader.
export const NS = new Map();
export const packNS = (fileKey) => NS.get(fileKey) || null;
