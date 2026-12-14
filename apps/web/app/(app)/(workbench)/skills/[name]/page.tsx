import { Suspense } from "react";

import { SkillDetailView } from "@/components/skill-detail-view";

export default async function SkillDetailPage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  // The view reads ?file= from the URL, so it renders in the browser behind a Suspense boundary.
  return (
    <Suspense fallback={null}>
      <SkillDetailView rawName={name} />
    </Suspense>
  );
}
