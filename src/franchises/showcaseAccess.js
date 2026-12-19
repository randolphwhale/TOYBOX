// The hub is also used by individual franchise packs. They must be importable
// before the main catalogue is assembled (notably while scanning lazy ids).
export let SPECIAL_SHOWCASE_KEYS=[];
export let getShowcases=()=>[];
export let getSpecialShowcases=()=>[];
export function attachShowcases(keys,regular,special){
  SPECIAL_SHOWCASE_KEYS=keys;
  getShowcases=regular;
  getSpecialShowcases=special;
}
