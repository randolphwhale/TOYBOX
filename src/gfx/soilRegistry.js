// W4K leaf module: the soil looks registered at runtime (meshkit kit.registerSoil, franchise soils such as meadow_hedge, fern / cloud /
// carni / dune soils), in registration order, so the universal shape Style select (src/terrain/shapes.js) can offer them without
// importing meshkit (no import cycle). registeredSoils() -> [{ name, label }]
const LIST = [];
export function noteSoil(name, label) { if (!name || LIST.some((s) => s.name === name)) return; LIST.push({ name: String(name), label: String(label || name) }); }
export const registeredSoils = () => LIST.slice();
