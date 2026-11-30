/**
 * Enrollment error mapping (lib/error-mapping.ts, used by
 * app/courses/actions.ts).
 *
 * The mapping converts a Postgres error code from the course_enrollments
 * insert into the `?enroll=` status the course page renders: a concurrent
 * enrollee is "already enrolled" (not an error), an RLS denial is an
 * honest "permission not active yet" message (never silently weakened),
 * anything else is a generic error.
 */
import { describe, expect, it } from "vitest";
import { mapEnrollmentInsertError } from "../lib/error-mapping";

describe("mapEnrollmentInsertError", () => {
  it("maps 23505 (unique violation) to already", () => {
    expect(mapEnrollmentInsertError({ code: "23505" })).toBe("already");
  });

  it("maps 42501 (RLS / permission denial) to blocked", () => {
    expect(mapEnrollmentInsertError({ code: "42501" })).toBe("blocked");
  });

  it("maps any other Postgres code to error", () => {
    expect(mapEnrollmentInsertError({ code: "23503" })).toBe("error");
    expect(mapEnrollmentInsertError({ code: "PGRST116" })).toBe("error");
    expect(mapEnrollmentInsertError({ code: "XX000" })).toBe("error");
  });

  it("maps a missing/empty error to error (never already/blocked)", () => {
    expect(mapEnrollmentInsertError(undefined)).toBe("error");
    expect(mapEnrollmentInsertError(null)).toBe("error");
    expect(mapEnrollmentInsertError({})).toBe("error");
  });

  it("does not confuse similar codes", () => {
    expect(mapEnrollmentInsertError({ code: "235050" })).toBe("error");
    expect(mapEnrollmentInsertError({ code: "4250" })).toBe("error");
  });
});
