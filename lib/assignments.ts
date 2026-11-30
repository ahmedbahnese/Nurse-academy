/**
 * Shared assignment constants (NOT a "use server" module — server actions
 * may not export non-function values, so the limit lives here and is
 * imported by both the submit action and the client form).
 */

/** Maximum answer length enforced by the live submit_assignment RPC. */
export const MAX_ANSWER_CHARS = 20000;
