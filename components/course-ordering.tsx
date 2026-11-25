"use client";

import { useMemo, useState } from "react";

type Section = { id: string; title_ar: string; title_en: string; position: number };
type Lesson = { id: string; section_id: string; title_ar: string; title_en: string; position: number };
type Props = { courseId: string; sections: Section[]; lessons: Lesson[]; action: (formData: FormData) => void; isEnglish: boolean };

export default function CourseOrdering({ courseId, sections, lessons, action, isEnglish }: Props) {
  const initial = useMemo(() => sections.map((section) => ({ ...section, lessonIds: lessons.filter((lesson) => lesson.section_id === section.id).sort((a, b) => a.position - b.position).map((lesson) => lesson.id) })), [sections, lessons]);
  const [groups, setGroups] = useState(initial);
  const [dragged, setDragged] = useState<{ lessonId: string; sectionId: string } | null>(null);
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
  return <div className="course-ordering"><div className="course-ordering-header"><div><h3>{isEnglish ? "Drag and drop order" : "ترتيب المحتوى بالسحب والإفلات"}</h3><p>{isEnglish ? "Drag lessons within or between sections, then save the complete order to Supabase." : "اسحب الدروس داخل القسم أو بين الأقسام، ثم احفظ الترتيب كاملًا في Supabase."}</p></div><form action={action}><input type="hidden" name="course_id" value={courseId} /><input type="hidden" name="ordering" value={JSON.stringify(groups.map((group) => ({ sectionId: group.id, lessonIds: group.lessonIds })))} /><button type="submit" className="button button-primary">{isEnglish ? "Save order" : "حفظ الترتيب"}</button></form></div><div className="course-ordering-grid">{groups.map((group) => <section key={group.id} className="course-ordering-section" onDragOver={(event) => event.preventDefault()} onDrop={() => move(group.id)}><h4>{isEnglish ? group.title_en : group.title_ar}</h4>{group.lessonIds.length === 0 ? <p className="platform-muted">{isEnglish ? "Drop lessons here" : "أسقط الدرس هنا"}</p> : group.lessonIds.map((lessonId) => { const lesson = byId.get(lessonId); if (!lesson) return null; return <div key={lessonId} className="course-ordering-lesson" draggable onDragStart={() => setDragged({ lessonId, sectionId: group.id })} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.stopPropagation(); move(group.id, lessonId); }}><span aria-hidden="true">☷</span><span>{isEnglish ? lesson.title_en : lesson.title_ar}</span></div>; })}</section>)}</div></div>;
}
