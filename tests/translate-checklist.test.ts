import { describe, expect, it, vi } from "vitest";
import { parseChecklist, nextChecklistItemId, isChecklistComplete, MAX_CHECKLIST_ITEMS } from "../lib/checklist";

describe("parseChecklist", () => {
  it("parses a valid JSON array and keeps both languages", () => {
    const out = parseChecklist('[{"id":"c1","text_ar":"اقرأ الدرس","text_en":"Read the lesson"}]');
    expect(out).toEqual([{ id: "c1", text_ar: "اقرأ الدرس", text_en: "Read the lesson" }]);
  });

  it("accepts an already-parsed array and single-language items", () => {
    const out = parseChecklist([{ id: "c1", text_ar: "شاهد الفيديو", text_en: "" }]);
    expect(out).toHaveLength(1);
    expect(out[0].text_ar).toBe("شاهد الفيديو");
  });

  it("drops malformed rows, duplicates and bad ids instead of failing", () => {
    const out = parseChecklist([
      { id: "c1", text_ar: "ok", text_en: "" },
      { id: "c1", text_ar: "dup", text_en: "" },
      { id: "BAD ID!", text_ar: "x", text_en: "" },
      { id: "c2", text_ar: "", text_en: "" },
      "not an object",
      null,
    ]);
    expect(out).toEqual([{ id: "c1", text_ar: "ok", text_en: "" }]);
  });

  it("returns [] for invalid JSON, non-arrays and caps at 30 items", () => {
    expect(parseChecklist("not json")).toEqual([]);
    expect(parseChecklist({ id: "c1" })).toEqual([]);
    expect(parseChecklist(null)).toEqual([]);
    const many = Array.from({ length: 40 }, (_, i) => ({ id: `c${i + 1}`, text_ar: `item ${i + 1}`, text_en: "" }));
    expect(parseChecklist(many)).toHaveLength(MAX_CHECKLIST_ITEMS);
  });

  it("trims and caps text at 300 chars", () => {
    const out = parseChecklist([{ id: "c1", text_ar: `  ${"x".repeat(400)}  `, text_en: "" }]);
    expect(out[0].text_ar).toHaveLength(300);
  });
});

describe("nextChecklistItemId / isChecklistComplete", () => {
  it("returns the first free c-number", () => {
    expect(nextChecklistItemId([])).toBe("c1");
    expect(nextChecklistItemId([{ id: "c1", text_ar: "a", text_en: "" }, { id: "c2", text_ar: "b", text_en: "" }])).toBe("c3");
  });

  it("an empty checklist is complete; a partial one is not", () => {
    expect(isChecklistComplete([], new Set())).toBe(true);
    const list = [{ id: "c1", text_ar: "a", text_en: "" }, { id: "c2", text_ar: "b", text_en: "" }];
    expect(isChecklistComplete(list, new Set(["c1"]))).toBe(false);
    expect(isChecklistComplete(list, new Set(["c1", "c2"]))).toBe(true);
  });
});

describe("translate (mocked providers)", () => {
  // The real providers are free and keyless, but unit tests must never
  // hit the network: fetch is stubbed per test.
  const myMemoryOk = (translated: string) =>
    new Response(JSON.stringify({ responseData: { translatedText: translated }, responseStatus: 200 }), { status: 200, headers: { "Content-Type": "application/json" } });
  const googleOk = (translated: string) =>
    new Response(JSON.stringify([[[translated, "src", null, null, 1]]]), { status: 200, headers: { "Content-Type": "application/json" } });

  it("translates via MyMemory and never throws on provider failure", async () => {
    const { translateText, autoFillBilingual } = await import("../lib/translate");
    const fetchMock = vi.fn(async (url: string) => { void url; return myMemoryOk("Hello world"); });
    const fetchImpl = fetchMock as unknown as typeof fetch;
    await expect(translateText("مرحبا بالعالم", "en", fetchImpl)).resolves.toBe("Hello world");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect((fetchMock.mock.calls[0][0] as string)).toContain("api.mymemory.translated.net");
    expect((fetchMock.mock.calls[0][0] as string)).toContain("langpair=ar|en");

    const failing = vi.fn(async () => new Response("nope", { status: 500 })) as unknown as typeof fetch;
    const filled = await autoFillBilingual("مرحبا", "", failing);
    expect(filled.failed).toBe(true);
    expect(filled.en).toBe("");
    expect(filled.ar).toBe("مرحبا");
  });

  it("falls back to Google gtx when MyMemory refuses", async () => {
    const { translateText } = await import("../lib/translate");
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("mymemory")) return myMemoryOk("MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY");
      return googleOk("Hello");
    });
    const fetchImpl = fetchMock as unknown as typeof fetch;
    await expect(translateText("مرحبا", "en", fetchImpl)).resolves.toBe("Hello");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("autoFillBilingual leaves both-filled pairs untouched and copies nothing", async () => {
    const { autoFillBilingual } = await import("../lib/translate");
    const fetchImpl = vi.fn() as unknown as typeof fetch;
    const out = await autoFillBilingual("مرحبا", "Hello", fetchImpl);
    expect(out).toEqual({ ar: "مرحبا", en: "Hello", translated: null, failed: false });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("translateHtmlToParagraphs returns plain <p> blocks without tags", async () => {
    const { translateHtmlToParagraphs } = await import("../lib/translate");
    const fetchImpl = vi.fn(async () => myMemoryOk("Translated line")) as unknown as typeof fetch;
    const out = await translateHtmlToParagraphs("<h2>عنوان</h2><p>سطر أول <strong>مهم</strong></p>", "en", fetchImpl);
    expect(out).not.toContain("<h2>");
    expect(out).not.toContain("<strong>");
    expect(out).toContain("<p>Translated line</p>");
  });
});
