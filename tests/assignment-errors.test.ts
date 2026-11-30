/**
 * Assignment RPC error mapping (lib/error-mapping.ts).
 *
 * - mapSubmitAssignmentRpcError: the reasons raised by
 *   public.submit_assignment (student submit, app/assignments/actions.ts).
 * - mapAssignmentRpcError: the reasons raised by
 *   public.grade_assignment_submission and
 *   public.return_assignment_submission (teacher grade/return,
 *   app/dashboard/instructor/assignments/actions.ts). Both RPCs share one
 *   reason vocabulary, so one mapping serves both.
 *
 * The RPC-missing case is checked FIRST in both: until the staged
 * migrations are applied, PostgREST reports PGRST202 / "Could not find
 * the function" and the page must say the feature is not enabled yet —
 * never blame the student's answer or the teacher's grade.
 */
import { describe, expect, it } from "vitest";
import {
  mapAssignmentRpcError,
  mapSubmitAssignmentRpcError,
} from "../lib/error-mapping";

describe("mapSubmitAssignmentRpcError", () => {
  it("maps a missing submit_assignment RPC to rpc-missing", () => {
    expect(
      mapSubmitAssignmentRpcError({ code: "PGRST202", message: "x" }),
    ).toBe("rpc-missing");
    expect(
      mapSubmitAssignmentRpcError({
        message: "Could not find the function public.submit_assignment",
      }),
    ).toBe("rpc-missing");
    expect(
      mapSubmitAssignmentRpcError({
        message: "function submit_assignment does not exist",
      }),
    ).toBe("rpc-missing");
  });

  it.each([
    ["invalid_answer", "invalid-answer"],
    ["assignment_unavailable", "unavailable"],
    ["enrollment_required", "enrollment-required"],
    ["deadline_passed", "deadline-passed"],
    ["resubmission_not_allowed", "resubmission-not-allowed"],
  ] as const)("maps %s to %s", (reason, slug) => {
    expect(
      mapSubmitAssignmentRpcError({ message: `raise ${reason}` }),
    ).toBe(slug);
  });

  it("maps an unknown error to submit-error", () => {
    expect(mapSubmitAssignmentRpcError({ message: "boom" })).toBe(
      "submit-error",
    );
    expect(mapSubmitAssignmentRpcError({})).toBe("submit-error");
  });

  it("checks rpc-missing before the reason strings", () => {
    // A "function not found" message that also names a reason must still
    // report rpc-missing — the RPC never ran, so the reason is meaningless.
    expect(
      mapSubmitAssignmentRpcError({
        code: "PGRST202",
        message: "submit_assignment: invalid_answer",
      }),
    ).toBe("rpc-missing");
  });
});

describe("mapAssignmentRpcError (grade + return)", () => {
  it("maps a missing grade/return RPC to rpc-missing", () => {
    expect(
      mapAssignmentRpcError({ code: "PGRST202", message: "x" }),
    ).toBe("rpc-missing");
    expect(
      mapAssignmentRpcError({
        message:
          "Could not find the function public.grade_assignment_submission",
      }),
    ).toBe("rpc-missing");
    expect(
      mapAssignmentRpcError({
        message:
          "function return_assignment_submission does not exist",
      }),
    ).toBe("rpc-missing");
  });

  it.each([
    ["invalid_grade", "invalid-grade"],
    ["invalid_feedback", "invalid-feedback"],
    ["forbidden", "forbidden"],
    ["submission_not_found", "not-found"],
    ["assignment_not_found", "not-found"],
  ] as const)("maps %s to %s", (reason, slug) => {
    expect(mapAssignmentRpcError({ message: `raise ${reason}` })).toBe(
      slug,
    );
  });

  it("maps an unknown error to grade-error", () => {
    expect(mapAssignmentRpcError({ message: "boom" })).toBe("grade-error");
    expect(mapAssignmentRpcError({})).toBe("grade-error");
  });

  it("checks rpc-missing before the reason strings", () => {
    expect(
      mapAssignmentRpcError({
        code: "PGRST202",
        message: "grade_assignment_submission: invalid_grade",
      }),
    ).toBe("rpc-missing");
  });
});
