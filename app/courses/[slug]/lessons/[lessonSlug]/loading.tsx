// Instant skeleton while a lesson loads (Batch 8): navigation between
// lessons shows this immediately instead of a blank wait.
export default function LessonLoading() {
  return (
    <div className="student-lesson-page" dir="rtl">
      <div className="student-lesson-layout">
        <aside className="course-navigator" aria-hidden="true">
          <div className="course-navigator-list">
            <div className="lesson-skeleton-line" style={{ width: "60%" }} />
            <div className="lesson-skeleton-line" />
            <div className="lesson-skeleton-line" />
            <div className="lesson-skeleton-line" style={{ width: "75%" }} />
          </div>
        </aside>
        <div className="student-lesson-shell">
          <div className="lesson-skeleton-line lesson-skeleton-title" />
          <div className="lesson-skeleton-line" style={{ width: "80%" }} />
          <div className="lesson-skeleton-video" />
          <div className="lesson-skeleton-line" />
          <div className="lesson-skeleton-line" />
          <div className="lesson-skeleton-line" style={{ width: "65%" }} />
        </div>
      </div>
    </div>
  );
}
