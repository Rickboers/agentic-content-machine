import { Suspense } from "react";
import { VideoPage } from "@/components/videos/video-page";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <VideoPage id={id} />
    </Suspense>
  );
}
