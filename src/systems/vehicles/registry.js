// W3-01 Vehicles (owns src/systems/vehicles/**). Dependency-free registry shared by the vehicle framework and the legacy factories.
// systems/mounts.js and systems/flight.js import ONLY this file (no cycle through systems/api.js): their constructors ask
// `migratedFor(rec.id)` at construction time and, for a migrated id, return `createVehicle(rec.id, part, ctx)` instead of a Mount / Craft.
//   VEHICLES: Map id -> normalised vehicle record (defineVehicle); MIGRATED: Map legacy id -> vehicle record id
//   setVehicleFactory(fn(rec, part, ctx) -> entity) is installed by vehicles/index.js when the framework loads.
export const VEHICLES = new Map();
export const MIGRATED = new Map();
const CLASSES = new Map();
let factory = null;

export function registerClass(mod) { if (mod?.id) CLASSES.set(mod.id, mod); return mod; }
export const getClass = (id) => CLASSES.get(id) || null;
export const allClasses = () => [...CLASSES.values()];
export function setVehicleFactory(fn) { factory = typeof fn === 'function' ? fn : null; }
export const getVehicle = (id) => VEHICLES.get(id) || VEHICLES.get(MIGRATED.get(id)) || null;
export const allVehicles = () => [...VEHICLES.values()];
// legacy id -> vehicle record (only once the framework has loaded and a factory exists)
export function migratedFor(id) { if (!factory || !id) return null; const v = MIGRATED.get(id); return v ? VEHICLES.get(v) || null : null; }
// build the class entity for a vehicle id (or a migrated legacy id) on an existing part; null when unknown
export function createVehicle(id, part, ctx, extra) {
  const rec = getVehicle(id); if (!rec || !factory) return null;
  return factory(rec, part, ctx, extra);
}
