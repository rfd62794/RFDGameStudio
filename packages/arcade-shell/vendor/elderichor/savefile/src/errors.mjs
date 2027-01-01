// Typed backend errors. A backend throws one of these (never a raw DOMException) so the store can decide what to do.
export class SaveError extends Error { constructor(msg, cause) { super(msg); this.name = this.constructor.name; if (cause !== undefined) this.cause = cause; } }
/** storage is full */
export class QuotaError extends SaveError {}
/** storage is absent or refuses access (private mode, sandboxed frame, disabled cookies) */
export class BlockedError extends SaveError {}
/** a read failed for another reason */
export class ReadError extends SaveError {}
