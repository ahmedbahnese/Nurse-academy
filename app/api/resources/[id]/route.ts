import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user.roles.includes("student")) return new NextResponse("Forbidden", { status: 403 });
  const { id } = await params;
  const supabase = await createClient();
  const { data: resource } = await supabase.from("lesson_resources").select("id,storage_path,lesson_id").eq("id", id).maybeSingle();
  if (!resource?.storage_path) return new NextResponse("Not found", { status: 404 });
  const { data: lesson } = await supabase.from("course_lessons").select("id,section_id,status").eq("id", resource.lesson_id).eq("status", "published").maybeSingle();
  if (!lesson) return new NextResponse("Not found", { status: 404 });
  const { data: section } = await supabase.from("course_sections").select("id,course_id").eq("id", lesson.section_id).maybeSingle();
  if (!section) return new NextResponse("Not found", { status: 404 });
  const { data: course } = await supabase.from("courses").select("id,status").eq("id", section.course_id).eq("status", "published").maybeSingle();
  if (!course) return new NextResponse("Not found", { status: 404 });
  const { data: enrollment } = await supabase.from("course_enrollments").select("id").eq("course_id", course.id).eq("student_id", user.id).in("status", ["active", "completed"]).limit(1).maybeSingle();
  if (!enrollment) return new NextResponse("Forbidden", { status: 403 });
  const { data: signed, error } = await supabase.storage.from("course-resources").createSignedUrl(resource.storage_path, 300);
  if (error || !signed?.signedUrl) return new NextResponse("Resource unavailable", { status: 404 });
  return NextResponse.redirect(signed.signedUrl, 302);
}
