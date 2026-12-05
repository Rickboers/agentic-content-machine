import { api } from "@/lib/server/api";
import { postingStatus } from "@/lib/server/posting";
import { listNotifications } from "@/lib/server/notify";

// The small things on every screen: the posting pill and the bell's count.
export const GET = api(() => ({ posting: postingStatus(), unread: listNotifications(0).unread }));
