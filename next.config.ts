import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [new URL("https://resources.premierleague.com/premierleague25/photos/**")],
  },
  // A page nobody has opened for an hour is rendered fresh, not served stale while it updates.
  expireTime: 3600,
  // Reading searchParams would make a page render on every visit, so each ?query variant is served
  // from its own cached path instead. The URL in the browser doesn't change.
  rewrites: async () => ({
    beforeFiles: [
      ...["fixtures", "matchups"].map((page) => ({ source: `/${page}`, has: [{ type: "query" as const, key: "gw", value: "(?<gw>\\d{1,2})" }], destination: `/${page}/gw/:gw` })),
      { source: "/availability", has: [{ type: "query", key: "status", value: "(?<status>doubtful|injured|suspended)" }], destination: "/availability/status/:status" },
      { source: "/players", has: [{ type: "query", key: "view", value: "(?<view>captain|differentials|budget)" }], destination: "/players/view/:view" },
    ],
    afterFiles: [],
    fallback: [],
  }),
  // Pages read data/snapshot.json when they render; make sure it ships with every serverless function.
  outputFileTracingIncludes: {
    "/*": ["./data/snapshot.json"],
  },
};

export default nextConfig;
