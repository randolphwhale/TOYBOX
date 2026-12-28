// The fans whose air also lifts gliders, balloons and other flying rides: the legacy one and the remade one.
const FANS = new Set(['fan', 'updraft_fan']);
export const isFan = (e) => FANS.has(e.part?.type);
