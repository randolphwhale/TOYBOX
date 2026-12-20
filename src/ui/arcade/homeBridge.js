// Register with the Meadow cabinet parts. Keep the engine and title screen
// independent of the cabinet UI and graphics until the parts are loaded.
let open=null;
export const installHomeCabinet=fn=>{open=fn};
export const openHomeCabinet=(ctx,options)=>open?.(ctx,options)||null;
