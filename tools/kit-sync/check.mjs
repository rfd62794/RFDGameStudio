#!/usr/bin/env node
// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { checkVendor } from "./sync.mjs";

const problems = checkVendor();
if (problems.length) {
  for (const p of problems) console.error(p);
  process.exit(1);
}
console.log("kit-sync check ok");
