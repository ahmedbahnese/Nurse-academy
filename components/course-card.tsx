import Link from "next/link";
import type { Course } from "@/lib/demo-data";
import { CourseCardLabels } from "@/components/course-card-labels";

export function CourseCard({ course }: { course: Course }) {
  return (
    <article className="course-card">
      <Link href={`/courses/${course.slug}`} className={`course-cover cover-${course.accent}`} aria-label={course.title.ar}>
        <span className="cover-icon" aria-hidden="true">N</span>
        <span className="course-category"><CourseCardLabels category={course.category} /></span>
      </Link>
      <div className="course-body">
        <div className="course-meta"><span className="sample-course-badge">Demo / تجريبي</span><CourseCardLabels level={course.level} /></div>
        <h3 className="course-title"><Link href={`/courses/${course.slug}`}><CourseCardLabels title={course.title} /></Link></h3>
        <p className="course-description"><CourseCardLabels description={course.description} /></p>
        <div className="course-bottom">
          <div className="course-links">
            <Link className="course-instructor" href={`/instructors/${course.instructorSlug}`}>
              <CourseCardLabels instructor={course.instructor} />
            </Link>
            <Link className="course-academy" href={`/academies/${course.academySlug}`}>
              <CourseCardLabels academy={course.academy} />
            </Link>
          </div>
          <Link className="course-open" href={`/courses/${course.slug}`}><CourseCardLabels action /></Link>
        </div>
      </div>
    </article>
  );
}
