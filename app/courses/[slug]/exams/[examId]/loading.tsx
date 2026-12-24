// Instant skeleton while an exam page loads (Batch 26). The course
// segment's loading.tsx already covered this route, but with a
// lesson-video shape; an exam-shaped skeleton reads as "the test is
// opening" the instant the student taps start.
export default function ExamLoading() {
  return (
    <div className="student-lesson-page" dir="rtl" aria-hidden="true">
      <div className="student-lesson-shell">
        <div className="lesson-skeleton-line lesson-skeleton-title" />
        <div className="lesson-skeleton-line" style={{ width: "55%" }} />
        <div className="lesson-skeleton-line" />
        <div className="lesson-skeleton-line" style={{ width: "85%" }} />
        <div className="lesson-skeleton-line" style={{ width: "70%" }} />
        <div className="lesson-skeleton-line" />
        <div className="lesson-skeleton-line" style={{ width: "80%" }} />
        <div className="lesson-skeleton-line" style={{ width: "60%" }} />
      </div>
    </div>
  );
}
