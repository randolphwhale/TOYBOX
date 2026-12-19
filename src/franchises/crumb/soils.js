// crumb terrain looks, registered once with the shared kit (meshkit registerSoil): every universal shape (makeShapeDefs) and every
// crumb land block can use them. sponge = soft sponge-cake sides under pink icing; biscuit = stamped shortbread; tile = mint kitchen
// tiles with porcelain grout; board = chopping-board wood; choc = chocolate slab.
import { kit } from '../../gfx/meshkit.js';

export const CRUMB_SOILS = ['crumb_sponge', 'crumb_biscuit', 'crumb_tile', 'crumb_board', 'crumb_choc'];
let done = false;
export function registerCrumbSoils() {
  if (done) return; done = true;
  try {
    kit.registerSoil('crumb_sponge', { label: 'Sponge cake', top: ['checker', 0xffc4dc], lip: 0xff9ec4, body: 0xf2cf8a });
    kit.registerSoil('crumb_biscuit', { label: 'Shortbread', top: ['dots', 0xe9b872], side: ['strata', 0xd9a05b], sideTile: 2, vTile: 2 });
    kit.registerSoil('crumb_tile', { label: 'Kitchen tile', top: ['tiles', 0xbff0dc], side: ['tiles', 0xf7f4ee] });
    kit.registerSoil('crumb_board', { label: 'Chopping board', top: ['planks', 0xd8a466], side: ['planks', 0xb07a3a] });
    kit.registerSoil('crumb_choc', { label: 'Chocolate', top: ['grid', 0x6a3a22], side: ['strata', 0x5a3420], vTile: 2, sideTile: 2 });
  } catch (e) { /* headless kit without registerSoil: shapes fall back to their default look */ }
}
registerCrumbSoils();
