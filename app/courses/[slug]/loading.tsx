// Instant skeleton while a course page loads (Batch 16): navigation
// shows this immediately instead of a blank wait.
export default function CourseLoading() {
  return (
    <div className="student-lesson-page" dir="rtl" aria-hidden="true">
      <div className="student-lesson-shell">
        <div className="lesson-skeleton-line lesson-skeleton-title" />
        <div className="lesson-skeleton-line" style={{ width: "70%" }} />
        <div className="lesson-skeleton-video" />
        <div className="lesson-skeleton-line" />
        <div className="lesson-skeleton-line" style={{ width: "85%" }} />
        <div className="lesson-skeleton-line" style={{ width: "60%" }} />
        <div className="lesson-skeleton-line" />
        <div className="lesson-skeleton-line" style={{ width: "75%" }} />
      </div>
    </div>
  );
}
