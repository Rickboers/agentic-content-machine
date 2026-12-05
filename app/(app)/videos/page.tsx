import { Suspense } from "react";
import { Board } from "@/components/videos/board";

export const metadata = { title: "Videos" };
export default function VideosPage() {
  return (
    <Suspense>
      <Board />
    </Suspense>
  );
}
