// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { detectFromWindow } from '../../../mobile';
import type { ControlType } from '../types';

/** Touch Follow on a phone or tablet (the shared mobile kit's auto-on rule, ?touch=1/0 overrides), Mouse Follow otherwise. */
export function defaultControlType(): ControlType {
  if (typeof window === 'undefined') return 'mouse';
  try {
    return detectFromWindow(window).scheme === 'touch' ? 'touch' : 'mouse';
  } catch {
    return 'mouse';
  }
}
