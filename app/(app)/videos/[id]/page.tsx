import { VideoPage } from "@/components/videos/video-page";

// The page is the same shell for every video; its data comes from the API.
export function generateStaticParams() {
  return [];
}
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <VideoPage id={id} />;
}
