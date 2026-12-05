import { Suspense } from "react";
import { Feed } from "@/components/feed/feed";
import { secret } from "@/lib/server/settings";

export const metadata = { title: "Feed" };
export default function FeedPage() {
  return (
    <Suspense>
      <Feed hasKey={!!secret("tikhub") || !!secret("youtube")} />
    </Suspense>
  );
}
