export type Backend = { name: string; get(key: string): string | null; set(key: string, text: string): void; remove(key: string): void; keys(prefix?: string): string[]; estimate(): { used: number; limit?: number } };
export type Status = "new" | "ok" | "migrated" | "recovered" | "reset" | "foreign" | "future" | "failed";
export type LoadResult<T = Record<string, unknown>> = { status: Status; data: T; notes: string[]; saved: boolean; paused: string | null };
export type SaveResult = { ok: boolean; reason?: "paused" | "invalid" | "too-big" | "quota" | "blocked" | "error"; detail?: string; saved: boolean; bytes?: number };
export type GameDef<T = any> = {
  id: string; version: number; validate(data: any): T | null; defaults(): T;
  migrations?: { from: number; to: number; up(data: any): any }[]; legacy?: { key: string; read(raw: string): any }[];
  known?: string[]; facts?: Record<string, "boolean" | "int">; maxBytes?: number;
};
export type Game = Readonly<{ id: string; version: number }>;
export function createRegistry(): { register(def: GameDef): Game; factsOf(id: string): Record<string, string> | null; declareFacts(id: string, facts: Record<string, "boolean" | "int">): void; isOwner(g: Game, id: string): boolean; ids(): string[] };
export function createStore(o: { backend: Backend; game: Game; kind?: string; slot?: string; now?: () => number }): { load(): LoadResult; save(data: any): SaveResult; erase(): { ok: boolean }; readonly current: any; status(): { status: Status; saved: boolean; paused: string | null; degraded: boolean; notes: string[]; backend: string }; keys: { main: string; prev: string; bad: string } };
export function createProfile(o: { backend: Backend; registry: ReturnType<typeof createRegistry>; now?: () => number }): { load(): LoadResult; fact(gameId: string, factId: string): boolean | number | undefined; factsOf(gameId: string): Record<string, boolean | number>; setFact(game: Game, factId: string, value: boolean | number): { ok: boolean; reason?: string }; erase(): { ok: boolean }; status(): unknown };
export function createAutosave(o: { store: ReturnType<typeof createStore>; getData(): any; createSaveGate?: Function; minSpacingMs?: number; costBudgetMs?: number; maxWidenFactor?: number; idle?: (fn: () => void) => void; now?: () => number; onResult?: (r: SaveResult, s: any) => void }): { markDirty(): void; flush(): void; stats(): any; attach(win?: any, doc?: any): () => void; gate: any };
export function createMemoryBackend(o?: { quotaBytes?: number; blocked?: boolean }): Backend & { inject(p: object): void; dump(): Record<string, string> };
export function createLocalBackend(getStorage?: () => Storage): Backend;
export function describe(s: any): string;
