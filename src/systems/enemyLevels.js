// How a level changes an enemy. On its own, with no imports, so the core game can use it without the RPG kit (systems/toughness.js).
// HP x (1 + 0.22 (L-1)), damage x (1 + 0.15 (L-1))
export const enemyHpMul = (L) => 1 + 0.22 * (Math.max(1, L) - 1);
export const enemyDmgMul = (L) => 1 + 0.15 * (Math.max(1, L) - 1);
