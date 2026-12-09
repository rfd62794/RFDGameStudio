// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
export const PALETTE: Record<string, string> = {
  flash: '#ffffff',
  spark: '#ffd24a',
  ember: '#ff7a2a',
  smoke: '#8a8a94',
  steel: '#a9bccf',
  oil: '#26262c',
  dust: '#b59a72',
  danger: '#ff4040',
  heal: '#5cf08a',
  shield: '#4aa8ff',
  status: '#b46cff',
  gold: '#ffc83d',
  confetti_a: '#ff5c8a',
  confetti_b: '#5cd6ff',
};

export function resolveColour(name: string): string {
  if (/^#[0-9a-fA-F]{6}$/.test(name)) return name.toLowerCase();
  const c = PALETTE[name];
  if (!c) throw new Error(`fx: unknown colour "${name}"`);
  return c;
}
