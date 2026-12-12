/** The Chimera Scrapyard brand parts: a full six for each of the first three brands. */
import { ICEVAULT_PARTS } from './brand-icevault';
import { QUICKSILVER_PARTS } from './brand-quicksilver';
import { TRUEFLAME_PARTS } from './brand-trueflame';
import type { Part } from './parts';

export const BRAND_PARTS: Record<string, Part> = {
  ...TRUEFLAME_PARTS,
  ...ICEVAULT_PARTS,
  ...QUICKSILVER_PARTS,
};
