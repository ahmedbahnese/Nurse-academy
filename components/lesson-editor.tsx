"use client";

import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import TextAlign from "@tiptap/extension-text-align";
import Image from "@tiptap/extension-image";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import { nextChecklistItemId, type ChecklistItem } from "@/lib/checklist";
import { DragHandle, UpDownButtons, usePointerDrag } from "@/components/drag-reorder";
import { moveBy, reorderByTarget } from "@/lib/reorder";

type Props = {
  courseId: string;
  lessonId: string;
  titleArabic: string;
  titleEnglish: string;
  slug: string;
  status: string;
  summaryArabic: string;
  summaryEnglish: string;
  initialArabic: string;
  initialEnglish: string;
  videoUrl: string;
  videoAllowExternal: boolean;
  checklist: ChecklistItem[];
  action: (formData: FormData) => void;
};

function htmlToPlainText(html: string): string {
  return html
    .replace(/<(p|h[1-6]|li|blockquote|div|tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .split(/\n+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n\n");
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export default function LessonEditor({ courseId, lessonId, titleArabic, titleEnglish, slug, status, summaryArabic, summaryEnglish, initialArabic, initialEnglish, videoUrl, videoAllowExternal, checklist, action }: Props) {
  const [language, setLanguage] = useState<"ar" | "en">("ar");
  const [contentArabic, setContentArabic] = useState(initialArabic);
  const [contentEnglish, setContentEnglish] = useState(initialEnglish);
  const [video, setVideo] = useState(videoUrl);
  const [allowExternal, setAllowExternal] = useState(videoAllowExternal);
  const [items, setItems] = useState<ChecklistItem[]>(checklist);
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState("");
  const [dirty, setDirty] = useState(false);
  const { draggingId: draggingChecklistId, startDrag: startChecklistDrag } = usePointerDrag();
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit, Underline, Link.configure({ openOnClick: false, protocols: ["http", "https", "mailto"] }), TextAlign.configure({ types: ["heading", "paragraph"] }), Image.configure({ allowBase64: false }), Table.configure({ resizable: true }), TableRow, TableHeader, TableCell],
    content: initialArabic,
    onUpdate: ({ editor: next }) => { const html = next.getHTML(); if (language === "ar") { setContentArabic(html); } else { setContentEnglish(html); } setDirty(true); },
  });
  // Swap the editor content when the active language changes. The ref
  // guard keeps typing from re-seeding the editor (which would move the
  // caret): the effect only calls setContent on a real language switch,
  // even though it lists every value it reads as a dependency.
  const previousLanguageRef = useRef<"ar" | "en">(language);
  useEffect(() => { if (!editor) return; if (previousLanguageRef.current === language) return; previousLanguageRef.current = language; const next = language === "ar" ? contentArabic : contentEnglish; editor.commands.setContent(next, { emitUpdate: false }); }, [language, contentArabic, contentEnglish, editor]);
  useEffect(() => { const handler = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = ""; } }; window.addEventListener("beforeunload", handler); return () => window.removeEventListener("beforeunload", handler); }, [dirty]);
  if (!editor) return <div className="editor-loading">جارٍ تحميل محرر الدرس…</div>;
  const command = (run: () => boolean) => { run(); editor.commands.focus(); setDirty(true); };

  // Auto-translate the active language's content into the other language.
  // The result is plain paragraphs (formatting is simplified — the save
  // notice says so). A failed provider leaves the other side untouched
  // and shows an honest error instead of fake text.
  const translateContent = async () => {
    const source = language === "ar" ? contentArabic : contentEnglish;
    const plain = htmlToPlainText(source);
    if (!plain) { setTranslateError("اكتب المحتوى أولًا بلغة واحدة ثم اطلب الترجمة."); return; }
    setTranslating(true);
    setTranslateError("");
    try {
      const response = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: plain.slice(0, 5000), target: language === "ar" ? "en" : "ar" }),
      });
      if (!response.ok) throw new Error("translation failed");
      const data = (await response.json()) as { translated?: string };
      const translated = (data.translated ?? "").trim();
      if (!translated) throw new Error("empty translation");
      const html = translated.split(/\n+/).map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("\n");
      if (language === "ar") { setContentEnglish(html); } else { setContentArabic(html); }
      // Show the translated side so the creator can review it before
      // saving (the language-switch effect loads it into the editor).
      setLanguage(language === "ar" ? "en" : "ar");
      setDirty(true);
    } catch {
      setTranslateError("الترجمة التلقائية غير متاحة الآن — اكتب اللغة الأخرى يدويًا أو احفظ وستُعاد المحاولة عند الحفظ.");
    } finally {
      setTranslating(false);
    }
  };

  const updateItem = (id: string, key: "text_ar" | "text_en", value: string) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, [key]: value } : item)));
    setDirty(true);
  };
  const addItem = () => {
    setItems((current) => [...current, { id: nextChecklistItemId(current), text_ar: "", text_en: "" }]);
    setDirty(true);
  };
  const removeItem = (id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
    setDirty(true);
  };
  // Checklist order = array order in course_lessons.checklist (jsonb),
  // saved with the lesson on the existing save button. Drag works with
  // mouse + touch; ↑/↓ is the tap/keyboard alternative; Escape rolls
  // back to the pre-drag order.
  const moveItem = (index: number, delta: -1 | 1) => {
    setItems((current) => moveBy(current, index, delta));
    setDirty(true);
  };
  const checklistDrag = (item: ChecklistItem) => (event: React.PointerEvent) => {
    const snapshot = items;
    startChecklistDrag(event, item.id, "checklist", (dragId, target) => {
      if (!target.targetId) return;
      setItems((current) =>
        reorderByTarget(
          current,
          current.findIndex((entry) => entry.id === dragId),
          current.findIndex((entry) => entry.id === target.targetId),
          target.before
        )
      );
      setDirty(true);
    }, (_dragId, cancelled) => { if (cancelled) setItems(snapshot); });
  };

  return <div className="lesson-editor" dir={language === "ar" ? "rtl" : "ltr"}>
    <div className="editor-toolbar" role="toolbar" aria-label="أدوات تحرير المحتوى">
      <button type="button" onClick={() => command(() => editor.chain().focus().toggleBold().run())} className={editor.isActive("bold") ? "is-active" : ""}>B</button>
      <button type="button" onClick={() => command(() => editor.chain().focus().toggleItalic().run())} className={editor.isActive("italic") ? "is-active" : ""}>I</button>
      <button type="button" onClick={() => command(() => editor.chain().focus().toggleUnderline().run())} className={editor.isActive("underline") ? "is-active" : ""}>U</button>
      <button type="button" onClick={() => command(() => editor.chain().focus().toggleStrike().run())}>S</button>
      <button type="button" onClick={() => command(() => editor.chain().focus().toggleHeading({ level: 2 }).run())}>H2</button>
      <button type="button" onClick={() => command(() => editor.chain().focus().toggleBulletList().run())}>• List</button>
      <button type="button" onClick={() => command(() => editor.chain().focus().toggleOrderedList().run())}>1. List</button>
      <button type="button" onClick={() => command(() => editor.chain().focus().toggleBlockquote().run())}>Quote</button>
      <button type="button" onClick={() => command(() => editor.chain().focus().setTextAlign("right").run())}>RTL</button>
      <button type="button" onClick={() => command(() => editor.chain().focus().setTextAlign("left").run())}>LTR</button>
      <button type="button" onClick={() => command(() => editor.chain().focus().setHorizontalRule().run())}>—</button>
      <button type="button" onClick={() => command(() => editor.chain().focus().insertTable({ rows: 2, cols: 2, withHeaderRow: true }).run())}>Table</button>
      <button type="button" onClick={() => { const url = window.prompt("رابط آمن https:// أو http://"); if (url && /^https?:\/\//i.test(url)) command(() => editor.chain().focus().setLink({ href: url }).run()); }}>Link</button>
      <button type="button" onClick={() => setLanguage("ar")} className={language === "ar" ? "is-active" : ""}>العربية</button>
      <button type="button" onClick={() => setLanguage("en")} className={language === "en" ? "is-active" : ""}>English</button>
      <button type="button" onClick={() => void translateContent()} disabled={translating}>{translating ? "جارٍ الترجمة…" : "ترجمة تلقائية ⇄"}</button>
    </div>
    {translateError && <p className="editor-translate-error" role="status">{translateError}</p>}
    <p className="editor-translate-note">اكتب المحتوى بلغة واحدة — عند الحفظ تُترجم اللغة الأخرى تلقائيًا (مجانًا). زر «ترجمة تلقائية» يملأ اللغة الأخرى فورًا؛ تنسيق الترجمة المبسط يُراجَع قبل الحفظ.</p>
    <EditorContent editor={editor} className="lesson-editor-content" />
    <div className="editor-video-block">
      <label>رابط فيديو الدرس (YouTube أو Vimeo أو ملف mp4/webm مباشر)<input type="url" value={video} onChange={(event) => { setVideo(event.target.value); setDirty(true); }} placeholder="https://www.youtube.com/watch?v=…" maxLength={2000} /></label>
      <p>يُشغَّل الفيديو داخل صفحة الدرس نفسها — لا يُفتح في صفحة خارجية إلا إذا سمحت بذلك أدناه.</p>
      <label className="editor-checkbox"><input type="checkbox" checked={allowExternal} onChange={(event) => { setAllowExternal(event.target.checked); setDirty(true); }} /> السماح للطالب بفتح رابط مصدر الفيديو من الموقع</label>
    </div>
    <div className="editor-checklist-block">
      <h3>قائمة التحقق قبل الاختبار</h3>
      <p>خطوات يعملها الطالب ويعلّم عليها — لا يفتح الاختبار ولا يُكمل الدرس حتى يعلّم كل البنود. اكتب كل بند بلغة واحدة وستُترجم الأخرى تلقائيًا عند الحفظ.</p>
      {items.length === 0 && <p className="platform-muted">لا توجد بنود بعد — الدرس بلا قائمة تحقق والاختبار يفتح مباشرة.</p>}
      {items.map((item, index) => <div className="editor-checklist-row" key={item.id} data-dnd-checklist={item.id} style={draggingChecklistId === item.id ? { opacity: 0.55 } : undefined}>
        <DragHandle label="اسحب البند لإعادة ترتيبه" onPointerDown={checklistDrag(item)} />
        <span>{index + 1}.</span>
        <input type="text" value={item.text_ar} onChange={(event) => updateItem(item.id, "text_ar", event.target.value)} placeholder="البند بالعربية" maxLength={300} aria-label={`بند ${index + 1} بالعربية`} />
        <input type="text" value={item.text_en} onChange={(event) => updateItem(item.id, "text_en", event.target.value)} placeholder="Item in English" maxLength={300} aria-label={`Item ${index + 1} in English`} />
        <UpDownButtons onUp={() => moveItem(index, -1)} onDown={() => moveItem(index, 1)} disableUp={index === 0} disableDown={index === items.length - 1} upLabel="انقل البند لأعلى" downLabel="انقل البند لأسفل" />
        <button type="button" onClick={() => removeItem(item.id)} className="button button-danger button-small">حذف</button>
      </div>)}
      <button type="button" onClick={addItem} className="button button-secondary button-small" disabled={items.length >= 30}>+ بند جديد</button>
    </div>
    <form action={action} onSubmit={() => setDirty(false)} className="editor-save-form"><input type="hidden" name="course_id" value={courseId} /><input type="hidden" name="lesson_id" value={lessonId} /><input type="hidden" name="title_ar" value={titleArabic} /><input type="hidden" name="title_en" value={titleEnglish} /><input type="hidden" name="slug" value={slug} /><input type="hidden" name="status" value={status} /><input type="hidden" name="summary_ar" value={summaryArabic} /><input type="hidden" name="summary_en" value={summaryEnglish} /><input type="hidden" name="content_ar" value={contentArabic} /><input type="hidden" name="content_en" value={contentEnglish} /><input type="hidden" name="video_url" value={video} /><input type="hidden" name="video_allow_external" value={allowExternal ? "on" : "off"} /><input type="hidden" name="checklist" value={JSON.stringify(items)} /><button type="submit" className="button button-primary">حفظ المحتوى بعد التعقيم</button>{dirty && <span className="editor-unsaved">لديك تغييرات غير محفوظة</span>}</form>
  </div>;
}
