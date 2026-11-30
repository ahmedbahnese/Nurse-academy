"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { mapEnrollmentInsertError } from "@/lib/error-mapping";
import { notifyUser } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function validSlug(value: string) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

export async function enrollCourseAction(formData: FormData): Promise<never> {
  const slug = text(formData, "course_slug");
  function back(status: string): never {
    redirect(`/courses/${slug}?enroll=${status}`);
  }
  if (!validSlug(slug)) redirect("/catalog");

  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/courses/${slug}`)}`);
  if (!user.roles.includes("student")) back("student-only");

  const supabase = await createClient();
  const { data: course } = await supabase
    .from("courses")
    .select("id,title_ar,title_en")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (!course) back("not-published");

  const { data: existing } = await supabase
    .from("course_enrollments")
    .select("id")
    .eq("course_id", course.id)
    .eq("student_id", user.id)
    .in("status", ["active", "completed"])
    .limit(1)
    .maybeSingle();
  if (existing) back("already");

  const { error } = await supabase
    .from("course_enrollments")
    .insert({ course_id: course.id, student_id: user.id, status: "active" });
  if (error) {
    // Unique violation (23505): a concurrent request enrolled the student
    // first. RLS / permission denial (42501): the self-enroll policy is
    // not in effect yet — surface an honest Arabic error; never weaken
    // anything client-side. Mapping lives in lib/error-mapping.ts.
    back(mapEnrollmentInsertError(error));
  }

  // Enrollment confirmed: notify the student (themselves — notify_user()
  // always allows caller == target). Best-effort only: notifyUser() never
  // throws, so a missing notify_user RPC live can never fail enrollment.
  await notifyUser(supabase, {
    userId: user.id,
    titleAr: "تم تأكيد تسجيلك في الدورة",
    titleEn: "Your course enrollment is confirmed",
    bodyAr: `تم تسجيلك في دورة «${course.title_ar}». يمكنك بدء التعلم من لوحة حسابك.`,
    bodyEn: `You are now enrolled in "${course.title_en}". You can start learning from your dashboard.`
  });

  revalidatePath("/dashboard");
  revalidatePath(`/courses/${slug}`);
  back("done");
}
