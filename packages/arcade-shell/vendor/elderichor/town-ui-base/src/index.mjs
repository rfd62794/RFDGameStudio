// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Town UI base: the shared shell for the town UIs, started from the Micro Town HUD (owner, 2026-12-24: "start with a MicroTown Shared Base").
// Step 2 of the Town UI base plan (PR 675). See README.md.
import features from "./features.json" with { type: "json" };
import { createRegister, STATUSES, DEFAULT_KEY } from "./register.mjs";
import { createTownUiShell, CORE_SLOTS } from "./shell.mjs";

export { features, createRegister, createTownUiShell, STATUSES, DEFAULT_KEY, CORE_SLOTS };

/** The register loaded with the step 1 inventory. */
export function createTownUiRegister(options = {}) {
  return createRegister({ features, ...options });
}

/** The shell with a register on the step 1 inventory, unless one is passed in. */
export function createTownUiBase({ register, storage, owner, ...shellOptions } = {}) {
  const reg = register || createTownUiRegister({ storage, owner });
  const shell = createTownUiShell({ register: reg, owner, ...shellOptions });
  return { register: reg, shell, destroy: () => shell.destroy() };
}
