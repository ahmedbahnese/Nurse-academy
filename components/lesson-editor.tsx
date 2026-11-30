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

type Props = { courseId: string; lessonId: string; titleArabic: string; titleEnglish: string; slug: string; status: string; summaryArabic: string; summaryEnglish: string; initialArabic: string; initialEnglish: string; action: (formData: FormData) => void };

export default function LessonEditor({ courseId, lessonId, titleArabic, titleEnglish, slug, status, summaryArabic, summaryEnglish, initialArabic, initialEnglish, action }: Props) {
  const [language, setLanguage] = useState<"ar" | "en">("ar");
  const [contentArabic, setContentArabic] = useState(initialArabic);
  const [contentEnglish, setContentEnglish] = useState(initialEnglish);
  const [dirty, setDirty] = useState(false);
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
    </div>
    <EditorContent editor={editor} className="lesson-editor-content" />
    <form action={action} onSubmit={() => setDirty(false)} className="editor-save-form"><input type="hidden" name="course_id" value={courseId} /><input type="hidden" name="lesson_id" value={lessonId} /><input type="hidden" name="title_ar" value={titleArabic} /><input type="hidden" name="title_en" value={titleEnglish} /><input type="hidden" name="slug" value={slug} /><input type="hidden" name="status" value={status} /><input type="hidden" name="summary_ar" value={summaryArabic} /><input type="hidden" name="summary_en" value={summaryEnglish} /><input type="hidden" name="content_ar" value={contentArabic} /><input type="hidden" name="content_en" value={contentEnglish} /><button type="submit" className="button button-primary">حفظ المحتوى بعد التعقيم</button>{dirty && <span className="editor-unsaved">لديك تغييرات غير محفوظة</span>}</form>
  </div>;
}
