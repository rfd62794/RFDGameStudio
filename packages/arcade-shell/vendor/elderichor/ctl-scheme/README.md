# ctl-scheme

A player's control scheme as pure data: gesture-to-action bindings, sensitivity clamping, validation, storage persistence, cross-game profiles, and pure `tap` / `twoFingerTap` edge-timing detectors. Extracted from `agents/lib/ctl-scheme.js` (kept intact for existing classic-script consumers).

```js
import { defaults, bind, sense, save, load, touches, holder } from "./src/index.mjs";

const spec = {
  gestures: ["tap", "doubleTap", "twoFingerTap", "hold", "swipe"],
  actions: ["boost", "dash", "pause"],
  defaults: {
    bindings: { tap: "none", doubleTap: "boost", twoFingerTap: "pause", hold: "dash", swipe: "none" },
    sensitivity: { turn: 1, pitch: 1, aim: 1 },
  },
};

const h = holder(spec, "my-game.controls.v1", localStorage);
h.bind("tap", "dash");
h.sense("turn", 1.5);
h.save();
```

No imports, no DOM, no clock, no random. Format: `ctl-scheme/1`.

Files: `src/index.mjs`, `src/index.d.mts`, `test/ctl-scheme.test.mjs` (`npm test`).
