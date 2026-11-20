import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { JoinOptions } from "@/components/join-options";

export const metadata: Metadata = {
  title: "انضم إلى السوق",
  description: "معاينة واجهات الانضمام للمدرسين والأكاديميات في Nurse Academy."
};

export default function JoinPage() {
  return (
    <>
      <PageHero
        title={{ ar: "للمدرسين والأكاديميات", en: "For instructors and academies" }}
        description={{
          ar: "استكشف شكل خطوات الانضمام المقترحة. هذه النماذج لا تنشئ حسابات أو عضويات فعلية.",
          en: "Preview the proposed joining experience. These forms do not create real accounts or memberships."
        }}
      />
      <JoinOptions />
    </>
  );
}
