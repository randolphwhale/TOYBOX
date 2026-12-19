# Brief shared by every implementation stream

Project: /home/user/toybox (Vite + three@0.170, plain JS ES modules). Read /home/user/toybox/PLAN.md fully, then read the seed files it lists in src/ (they define the frozen APIs you code against). Several engineers work IN PARALLEL in this same folder right now, each owning different files.

Rules:
- Edit ONLY the files your stream owns (listed in your task). You may create new files only inside your owned folder or with your owned prefix. Never edit core/*, registry.js, App.js, main.js, package.json or another stream's files. If a contract is missing or wrong, work around it locally and list the gap in your final report.
- Other streams' files are currently stubs that will be replaced by real implementations with the same API. Code against the documented API in PLAN.md, not against the stub behaviour.
- Build check: `cd /home/user/toybox && npx vite build --outDir /tmp/build-$STREAM --emptyOutDir` must pass (use your own outDir so parallel builds don't clash). Never run `npm install`.
- Visual/runtime check (optional but encouraged): you may create a harness under /home/user/toybox/dev/$STREAM/ (an index.html + js that imports from ../../src/...), build it with `npx vite build dev/$STREAM --outDir /tmp/h-$STREAM --emptyOutDir --base ./`, and screenshot it headlessly with `node /home/user/tools/shot.mjs /tmp/h-$STREAM /tmp/$STREAM.png "<js to eval>" <waitMs>`; it prints console errors. View the PNG with the Read tool. (WebGL is software-rendered there, so keep scenes small.)
- Style: ORIGINAL characters and look only (no Nintendo/Disney names or look-alikes). Bright, chunky, toy-like, readable silhouettes, toon materials from kit.mat(). Things should feel alive: idle bobbing, squash on hit, little anticipation before actions, particles + sounds via ctx.particles / ctx.audio.
- Quality bar: this should feel like a polished game. Be generous with features and parts, but everything you ship must run without throwing. Guard against missing props (`props.x ?? default`). Clean up anything you add to the scene in dispose().
- Final message: a concise report (under 400 words): what you built (list ids/features), any contract gaps or assumptions other streams must know, and known issues.
