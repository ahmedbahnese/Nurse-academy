"use client";

// Course builder ordering (Batch 26): real drag-and-drop for sections and
// lessons (within and across sections) that works with mouse AND touch
// (pointer events via components/drag-reorder.tsx — the old HTML5
// draggable version never fired on a phone), plus ↑/↓ buttons on every
// row as the keyboard/tap alternative.
//
// Persistence is automatic on drop / button press: optimistic UI first,
// then the save server action (lessons: position+section_id writes;
// sections: the atomic reorder_course_sections RPC). On failure the UI
// rolls back to the last saved order and says so — the old two manual
// "Save" buttons (easy to forget, order lost on reload) are gone. The
// legacy form actions remain on the server for compatibility; the
// `action`/`sectionAction` props are kept so the builder page is
// untouched, but auto-save calls the return-value variants directly.

import { useEffect, useMemo, useRef, useState } from "react";
import {
  saveCourseLessonOrderAction,
  saveCourseSectionOrderAction,
} from "@/app/dashboard/instructor/actions";
import { DragHandle, UpDownButtons, usePointerDrag } from "@/components/drag-reorder";
import { moveLessonBy, moveLessonTo, moveSectionBy, moveSectionTo } from "@/lib/reorder";
import styles from "./course-ordering.module.css";

type Section = { id: string; title_ar: string; title_en: string; position: number };
type Lesson = { id: string; section_id: string; title_ar: string; title_en: string; position: number };
type Group = Section & { lessonIds: string[] };
type Props = {
  courseId: string;
  sections: Section[];
  lessons: Lesson[];
  action: (formData: FormData) => void;
  sectionAction: (formData: FormData) => void;
  isEnglish: boolean;
};

function sameOrder(a: Group[], b: Group[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (group, i) =>
        group.id === b[i].id &&
        group.lessonIds.length === b[i].lessonIds.length &&
        group.lessonIds.every((id, j) => id === b[i].lessonIds[j])
    )
  );
}

export default function CourseOrdering({ courseId, sections, lessons, isEnglish }: Props) {
  const initial = useMemo<Group[]>(
    () =>
      [...sections]
        .sort((a, b) => a.position - b.position)
        .map((section) => ({
          ...section,
          lessonIds: lessons
            .filter((lesson) => lesson.section_id === section.id)
            .sort((a, b) => a.position - b.position)
            .map((lesson) => lesson.id),
        })),
    [sections, lessons]
  );
  const [groups, setGroups] = useState<Group[]>(initial);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const savedRef = useRef<Group[]>(initial);
  // Latest order, updated synchronously in drag handlers (not an effect)
  // so drag-end commit never reads a stale pre-move order.
  const groupsRef = useRef(groups);
  const applyGroups = (next: Group[]) => { groupsRef.current = next; setGroups(next); };
  const { draggingId, startDrag } = usePointerDrag();
  const byId = useMemo(() => new Map(lessons.map((lesson) => [lesson.id, lesson])), [lessons]);

  // Re-sync when the server sends a new order (e.g. after adding a
  // section/lesson elsewhere on the page) — but never clobber an
  // in-flight optimistic order.
  useEffect(() => {
    if (!saving && !draggingId && !sameOrder(initial, savedRef.current)) {
      savedRef.current = initial;
      groupsRef.current = initial;
      setGroups(initial);
    }
  }, [initial, saving, draggingId]);

  const commit = async (next: Group[], kind: "lessons" | "sections") => {
    if (sameOrder(next, savedRef.current)) {
      applyGroups(savedRef.current);
      return;
    }
    applyGroups(next);
    setSaving(true);
    setNotice(isEnglish ? "Saving order…" : "جارٍ حفظ الترتيب…");
    try {
      const result =
        kind === "lessons"
          ? await saveCourseLessonOrderAction(
              courseId,
              next.map((group) => ({ sectionId: group.id, lessonIds: group.lessonIds }))
            )
          : await saveCourseSectionOrderAction(courseId, next.map((group) => group.id));
      if (result.ok) {
        savedRef.current = next;
        setNotice(isEnglish ? "✓ Order saved." : "✓ تم حفظ الترتيب.");
      } else {
        applyGroups(savedRef.current);
        setNotice(
          isEnglish
            ? "Could not save the order — restored the previous order. Try again."
            : "تعذّر حفظ الترتيب — رجعنا للترتيب السابق. حاول مرة أخرى."
        );
      }
    } catch {
      applyGroups(savedRef.current);
      setNotice(
        isEnglish
          ? "Could not save the order — restored the previous order. Try again."
          : "تعذّر حفظ الترتيب — رجعنا للترتيب السابق. حاول مرة أخرى."
      );
    } finally {
      setSaving(false);
    }
  };

  const lessonDrag = (lessonId: string) => (event: React.PointerEvent) => {
    if (saving) return;
    startDrag(
      event,
      lessonId,
      "lesson",
      (dragId, target) => {
        if (!target.containerId) return;
        applyGroups(moveLessonTo(groupsRef.current, dragId, target.containerId as string, target.targetId, target.before));
      },
      (_dragId, cancelled) => {
        if (cancelled) applyGroups(savedRef.current);
        else void commit(groupsRef.current, "lessons");
      }
    );
  };

  const sectionDrag = (sectionId: string) => (event: React.PointerEvent) => {
    if (saving) return;
    startDrag(
      event,
      sectionId,
      "section",
      (dragId, target) => {
        if (!target.targetId) return;
        applyGroups(moveSectionTo(groupsRef.current, dragId, target.targetId as string, target.before));
      },
      (_dragId, cancelled) => {
        if (cancelled) applyGroups(savedRef.current);
        else void commit(groupsRef.current, "sections");
      }
    );
  };

  const busy = saving || draggingId !== null;

  return (
    <div className="course-ordering">
      <div className="course-ordering-header">
        <div>
          <h3>{isEnglish ? "Drag and drop order" : "ترتيب المحتوى بالسحب والإفلات"}</h3>
          <p>
            {isEnglish
              ? "Drag a lesson by its ☷ handle within or between sections, or a section by its handle — with mouse or finger. The order saves automatically when you drop it. ↑/↓ buttons work too."
              : "اسحب الدرس من مقبض ☷ داخل القسم أو بين الأقسام، أو اسحب القسم من مقبضه — بالماوس أو بالإصبع. يُحفظ الترتيب تلقائيًا عند الإفلات. وأزرار ↑/↓ تعمل أيضًا."}
          </p>
          {notice && (
            <p role="status" aria-live="polite" style={{ margin: "4px 0 0" }}>
              {notice}
            </p>
          )}
        </div>
      </div>
      <div className="course-ordering-grid">
        {groups.map((group, groupIndex) => (
          <section
            key={group.id}
            className={`course-ordering-section ${draggingId === group.id ? styles.sectionDragging : ""}`}
            data-dnd-section={group.id}
            data-dnd-lesson-container={group.id}
          >
            <div className={styles.sectionHeader}>
              <DragHandle
                label={isEnglish ? "Drag section to reorder" : "اسحب القسم لإعادة ترتيبه"}
                disabled={busy}
                onPointerDown={sectionDrag(group.id)}
              />
              <h4>{isEnglish ? group.title_en : group.title_ar}</h4>
              <UpDownButtons
                onUp={() => void commit(moveSectionBy(groups, group.id, -1), "sections")}
                onDown={() => void commit(moveSectionBy(groups, group.id, 1), "sections")}
                disableUp={busy || groupIndex === 0}
                disableDown={busy || groupIndex === groups.length - 1}
                upLabel={isEnglish ? "Move section up" : "انقل القسم لأعلى"}
                downLabel={isEnglish ? "Move section down" : "انقل القسم لأسفل"}
              />
            </div>
            {group.lessonIds.length === 0 ? (
              <p className="platform-muted">{isEnglish ? "Drop lessons here" : "أسقط الدرس هنا"}</p>
            ) : (
              group.lessonIds.map((lessonId, lessonIndex) => {
                const lesson = byId.get(lessonId);
                if (!lesson) return null;
                const isFirst = groupIndex === 0 && lessonIndex === 0;
                const isLast =
                  groupIndex === groups.length - 1 && lessonIndex === group.lessonIds.length - 1;
                return (
                  <div
                    key={lessonId}
                    className="course-ordering-lesson"
                    data-dnd-lesson={lessonId}
                    style={draggingId === lessonId ? { opacity: 0.55 } : undefined}
                  >
                    <DragHandle
                      label={isEnglish ? "Drag lesson to reorder" : "اسحب الدرس لإعادة ترتيبه"}
                      disabled={busy}
                      onPointerDown={lessonDrag(lessonId)}
                    />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      {isEnglish ? lesson.title_en : lesson.title_ar}
                    </span>
                    <UpDownButtons
                      onUp={() => void commit(moveLessonBy(groups, lessonId, -1), "lessons")}
                      onDown={() => void commit(moveLessonBy(groups, lessonId, 1), "lessons")}
                      disableUp={busy || isFirst}
                      disableDown={busy || isLast}
                      upLabel={isEnglish ? "Move lesson up" : "انقل الدرس لأعلى"}
                      downLabel={isEnglish ? "Move lesson down" : "انقل الدرس لأسفل"}
                    />
                  </div>
                );
              })
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
