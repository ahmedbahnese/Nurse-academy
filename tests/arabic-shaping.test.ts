/**
 * Arabic shaping for certificate PDFs (lib/certificate-pdf.ts).
 *
 * pdf-lib does no Arabic shaping or bidi reordering, so toVisualArabic
 * converts logical-order Arabic to visual order: each Arabic word is
 * reshaped to contextual presentation forms and reversed character-wise,
 * and the word order is reversed. Latin words and standalone digits keep
 * their own internal order inside their (reversed) word slot.
 *
 * Expected strings below are the exact presentation-form outputs verified
 * against arabic-persian-reshaper (2026-11-30 probe) — they are NOT
 * re-derived from the implementation inside the test.
 */
import { describe, expect, it } from "vitest";
import { hasArabic, stripToAscii, toVisualArabic } from "../lib/certificate-pdf";

describe("toVisualArabic", () => {
  it("reshapes a known Arabic phrase to presentation forms in visual order", () => {
    // Logical "أحمد علي" (Ahmed Ali) → visual: shaped "علي" first, then shaped "أحمد".
    expect(toVisualArabic("أحمد علي")).toBe("ﻲﻠﻋ ﺪﻤﺣﺃ");
    expect(toVisualArabic("شهادة إتمام")).toBe("ﻡﺎﻤﺗﺇ ﺓﺩﺎﻬﺷ");
  });

  it("leaves no unshaped Arabic letters in a pure Arabic phrase", () => {
    const visual = toVisualArabic("أحمد علي");
    // Unshaped Arabic letters live in U+0600–U+06FF; presentation forms
    // in U+FB50–U+FEFF. After shaping, only presentation forms + spaces remain.
    expect(visual).toMatch(/^[\uFB50-\uFEFF ]+$/);
    expect(visual).not.toMatch(/[\u0600-\u06FF]/);
  });

  it("keeps standalone digits at the left end (RTL visual order)", () => {
    // Logical "دورة التمريض 101" → visual "101" first, then the shaped words.
    expect(toVisualArabic("دورة التمريض 101")).toBe(
      "101 ﺾﻳﺮﻤﺘﻟﺍ ﺓﺭﻭﺩ",
    );
    expect(toVisualArabic("دورة التمريض 101").startsWith("101")).toBe(true);
  });

  it("keeps Latin words in their own order inside their word slot", () => {
    // Word order reverses, but "Academy" and "Nurse" are NOT reversed
    // character-wise and keep their relative order.
    expect(toVisualArabic("Nurse Academy دورة")).toBe(
      "ﺓﺭﻭﺩ Academy Nurse",
    );
    expect(toVisualArabic("Nurse Academy دورة")).toContain("Academy Nurse");
    expect(toVisualArabic("Nurse Academy دورة")).not.toContain(
      "Nurse Academy",
    );
  });

  it("reverses digits glued inside an Arabic word (documented limitation)", () => {
    // The implementation notes this: keep numbers as separate words.
    expect(toVisualArabic("التمريض101")).toBe("101ﺾﻳﺮﻤﺘﻟﺍ");
  });

  it("leaves empty input empty", () => {
    expect(toVisualArabic("")).toBe("");
  });

  it("leaves pure Latin / digit text untouched", () => {
    expect(toVisualArabic("Nurse Academy 101")).toBe("101 Academy Nurse");
    expect(toVisualArabic("101")).toBe("101");
  });
});

describe("hasArabic / stripToAscii", () => {
  it("detects Arabic text", () => {
    expect(hasArabic("أحمد")).toBe(true);
    expect(hasArabic("شهادة إتمام")).toBe(true);
    expect(hasArabic("Nurse Academy")).toBe(false);
    expect(hasArabic("101")).toBe(false);
    expect(hasArabic("")).toBe(false);
  });

  it("strips non-ASCII for the Latin-only PDF fallback", () => {
    expect(stripToAscii("أحمد علي")).toBe("");
    expect(stripToAscii("Nurse 101")).toBe("Nurse 101");
    expect(stripToAscii("Nurse أحمد 101")).toBe("Nurse  101");
  });
});
