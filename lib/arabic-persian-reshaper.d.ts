// Ambient types for arabic-persian-reshaper (ships no .d.ts of its own).
// convertArabic maps each Arabic letter to its contextual presentation
// form (isolated / initial / medial / final); it does NOT reorder for
// RTL — callers reverse the result for visual order (see
// lib/certificate-pdf.ts toVisualArabic).
declare module "arabic-persian-reshaper" {
  export const ArabicShaper: { convertArabic(text: string): string };
  export const PersianShaper: { convertArabic(text: string): string };
}
