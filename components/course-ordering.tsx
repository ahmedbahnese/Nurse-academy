"use client";

import { useMemo, useState } from "react";
import styles from "./course-ordering.module.css";

type Section = { id: string; title_ar: string; title_en: string; position: number };
type Lesson = { id: string; section_id: string; title_ar: string; title_en: string; position: number };
type Props = { courseId: string; sections: Section[]; lessons: Lesson[]; action: (formData: FormData) => void; sectionAction: (formData: FormData) => void; isEnglish: boolean };

export default function CourseOrdering({ courseId, sections, lessons, action, sectionAction, isEnglish }: Props) {
  const initial = useMemo(() => sections.map((section) => ({ ...section, lessonIds: lessons.filter((lesson) => lesson.section_id === section.id).sort((a, b) => a.position - b.position).map((lesson) => lesson.id) })), [sections, lessons]);
  const [groups, setGroups] = useState(initial);
  const [dragged, setDragged] = useState<{ lessonId: string; sectionId: string } | null>(null);
  const [draggedSection, setDraggedSection] = useState<string | null>(null);
  const moveSection = (targetSectionId: string) => {
    if (!draggedSection || draggedSection === targetSectionId) { setDraggedSection(null); return; }
    const next = groups.map((group) => ({ ...group, lessonIds: [...group.lessonIds] }));
    const from = next.findIndex((group) => group.id === draggedSection);
    const to = next.findIndex((group) => group.id === targetSectionId);
    if (from < 0 || to < 0) { setDraggedSection(null); return; }
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setGroups(next);
    setDraggedSection(null);
  };
  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  const move = (targetSectionId: string, targetLessonId?: string) => {
    if (!dragged) return;
    const next = groups.map((group) => ({ ...group, lessonIds: [...group.lessonIds] }));
    const source = next.find((group) => group.id === dragged.sectionId);
    const target = next.find((group) => group.id === targetSectionId);
    if (!source || !target) return;
    source.lessonIds = source.lessonIds.filter((id) => id !== dragged.lessonId);
    const index = targetLessonId ? Math.max(0, target.lessonIds.indexOf(targetLessonId)) : target.lessonIds.length;
    target.lessonIds.splice(index, 0, dragged.lessonId);
    setGroups(next);
    setDragged(null);
  };
  return <div className="course-ordering"><div className="course-ordering-header"><div><h3>{isEnglish ? "Drag and drop order" : "ترتيب المحتوى بالسحب والإفلات"}</h3><p>{isEnglish ? "Drag lessons within or between sections, then save the complete order to Supabase. Drag a section by its ☷ handle to reorder sections, then save the section order separately." : "اسحب الدروس داخل القسم أو بين الأقسام، ثم احفظ الترتيب كاملًا في Supabase. واسحب القسم من مقبض ☷ لإعادة ترتيب الأقسام، ثم احفظ ترتيب الأقسام بشكل منفصل."}</p></div><div className={styles.orderSaveForms}><form action={action}><input type="hidden" name="course_id" value={courseId} /><input type="hidden" name="ordering" value={JSON.stringify(groups.map((group) => ({ sectionId: group.id, lessonIds: group.lessonIds })))} /><button type="submit" className="button button-primary">{isEnglish ? "Save order" : "حفظ الترتيب"}</button></form><form action={sectionAction}><input type="hidden" name="course_id" value={courseId} /><input type="hidden" name="section_order" value={JSON.stringify(groups.map((group) => group.id))} /><button type="submit" className="button button-secondary">{isEnglish ? "Save section order" : "حفظ ترتيب الأقسام"}</button></form></div></div><div className="course-ordering-grid">{groups.map((group) => <section key={group.id} className={`course-ordering-section ${draggedSection === group.id ? styles.sectionDragging : ""}`} onDragOver={(event) => event.preventDefault()} onDrop={() => { if (draggedSection) moveSection(group.id); else move(group.id); }}><div className={styles.sectionHeader} draggable onDragStart={(event) => { event.stopPropagation(); setDragged(null); setDraggedSection(group.id); }} onDragEnd={() => setDraggedSection(null)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { if (draggedSection) { event.stopPropagation(); moveSection(group.id); } }}><span aria-hidden="true" className={styles.sectionHandle}>☷</span><h4>{isEnglish ? group.title_en : group.title_ar}</h4><span className={styles.sectionHint}>{isEnglish ? "Drag to reorder" : "اسحب لإعادة الترتيب"}</span></div>{group.lessonIds.length === 0 ? <p className="platform-muted">{isEnglish ? "Drop lessons here" : "أسقط الدرس هنا"}</p> : group.lessonIds.map((lessonId) => { const lesson = byId.get(lessonId); if (!lesson) return null; return <div key={lessonId} className="course-ordering-lesson" draggable onDragStart={() => { setDraggedSection(null); setDragged({ lessonId, sectionId: group.id }); }} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.stopPropagation(); move(group.id, lessonId); }}><span aria-hidden="true">☷</span><span>{isEnglish ? lesson.title_en : lesson.title_ar}</span></div>; })}</section>)}</div></div>;
}
