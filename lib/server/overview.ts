// Everything Home needs in one read.
import { get } from "./db";
import { feedPosts } from "./feed";
import { growthSummary } from "./growth";
import { pushDeviceCount } from "./notify";
import { postingStatus } from "./posting";
import { getSettings, internal } from "./settings";
import { dataReady } from "./providers";
import { agentTokenInfo } from "./auth";
import { listVideos, pipeline } from "./videos";

const count = (sql: string) => get<{ n: number }>(sql)?.n ?? 0;

export function setupSteps() {
  return {
    goal: !!get("SELECT key FROM settings WHERE key = 'app'"),
    data: dataReady(),
    accounts: count("SELECT COUNT(*) AS n FROM accounts") > 0,
    creators: count("SELECT COUNT(*) AS n FROM creators") > 0,
    notifications: pushDeviceCount() > 0,
    ai: !!agentTokenInfo(),
    editing: !!internal.get("setup.editing"),
  };
}

export function overview() {
  const g = growthSummary(30);
  return {
    settings: getSettings(),
    setup: setupSteps(),
    posting: postingStatus(),
    pipeline: pipeline(),
    ideas: listVideos().filter((v) => v.stage === "idea").slice(0, 3),
    top: feedPosts({ days: 7, sort: "ratio", limit: 6 }).filter((p) => (p.ratio ?? 0) >= 1.2),
    growth: {
      followers: g.total.followers,
      week: g.total.week,
      series: g.total.series,
      engagement: g.period.engagement,
      previousEngagement: g.period.previousEngagement,
      views: g.period.views,
      previousViews: g.period.previousViews,
      accounts: g.accounts.map(// eslint-disable-next-line @typescript-eslint/no-unused-vars
      ({ series: _s, ...a }) => a),
      latest: g.posts.slice(0, 4),
    },
  };
}
