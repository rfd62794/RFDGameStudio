export type Gesture = "tap" | "doubleTap" | "twoFingerTap" | "hold" | "swipe";
export type SensitivityKey = "turn" | "pitch" | "aim";
export type GuideKey = "idleDelay" | "strength";
export type Sensitivity = Record<SensitivityKey, number>;
export type GuideSettings = { on?: boolean; idleDelay?: number; strength?: number };
export type Scheme = {
  format: "ctl-scheme/1";
  bindings: Record<string, string>;
  sensitivity: Sensitivity;
  guide?: GuideSettings;
};
export type Spec = {
  gestures: Gesture[];
  actions: string[];
  bindable?: boolean;
  defaults: {
    bindings: Record<string, string>;
    sensitivity: Sensitivity;
  };
};
export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};
export type LoadResult = {
  scheme: Scheme;
  saved: boolean;
  fromProfile?: boolean;
  problems: string[];
};
export type TapConfig = {
  tapMs: number;
  tapMovePx: number;
  twoGapMs: number;
};
export type TouchDetector = {
  down(id: number | string, t: number, x: number, y: number): void;
  move(id: number | string, t: number, x: number, y: number): void;
  up(id: number | string, t: number): "tap" | "twoFingerTap" | null;
  reset(): void;
};
export type SchemeHolder = {
  current: Scheme;
  problems: string[];
  readonly sensitivity: Sensitivity;
  readonly guide: GuideSettings | null;
  readonly isDefault: boolean;
  set(next: Scheme): string[];
  bind(gesture: string, action: string): string[];
  sense(key: SensitivityKey, value: number): string[];
  setGuide(key: "on" | GuideKey, value: boolean | number): string[];
  reset(): void;
  save(): boolean;
  saveProfile(profileKey?: string): boolean;
  action(gesture: string): string;
};

export const FORMAT: "ctl-scheme/1";
export const GESTURES: readonly Gesture[];
export const NONE: "none";
export const RANGE: Readonly<Record<SensitivityKey, readonly [number, number]>>;
export const GUIDE_RANGE: Readonly<Record<GuideKey, readonly [number, number]>>;
export const PROFILE_KEY: string;

export function checkSpec(spec: unknown): string[];
export function validate(scheme: unknown, spec: Spec): string[];
export function defaults(spec: Spec): Scheme;
export function bind(scheme: Scheme, spec: Spec, gesture: string, action: string): Scheme;
export function sense(scheme: Scheme, spec: Spec, key: SensitivityKey, value: number): Scheme;
export function guide(scheme: Scheme, spec: Spec, key: "on" | GuideKey, value: boolean | number): Scheme;
export function saveProfile(storage: StorageLike | null, scheme: Scheme | null, profileKey?: string): boolean;
export function loadProfile(storage: StorageLike | null, profileKey?: string): { sensitivity?: Partial<Sensitivity>; guide?: GuideSettings } | null;
export function loadWithProfile(storage: StorageLike, key: string, spec: Spec, profileKey?: string): LoadResult;
export function actionFor(scheme: Scheme | null | undefined, gesture: string): string;
export function same(a: unknown, b: unknown): boolean;
export function save(storage: StorageLike, key: string, scheme: Scheme, spec: Spec): boolean;
export function load(storage: StorageLike, key: string, spec: Spec): LoadResult;
export function checkTaps(T: TapConfig): string[];
export function touches(T: TapConfig): TouchDetector;
export function holder(spec: Spec, key: string, storage: StorageLike | null): SchemeHolder;
