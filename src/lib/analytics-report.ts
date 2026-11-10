import "server-only";
import type { Collection, Document } from "mongodb";
import {
  estimateReach,
  funnelLabels,
  breakdownFields,
  type summarizeAnalytics,
} from "./analytics-schema";

const pageView = { $eq: ["$name", "page_view"] };
const visitor = { $ifNull: ["$visitorId", null] };
const hasVisitor = { $ne: [visitor, null] };
const engaged = {
  $and: [
    { $ne: [{ $ifNull: ["$sessionId", null] }, null] },
    {
      $not: [
        { $in: ["$name", ["page_view", "visible_time", "workspace_view"]] },
      ],
    },
  ],
};
const sumIf = (condition: Document) => ({ $sum: { $cond: [condition, 1, 0] } });

// Group by scalar keys, not arrays of IDs. Separate pipelines allow MongoDB to
// spill grouping work to disk; $facet/$addToSet would impose memory/doc limits.
export const analyticsPipelines: Record<string, Document[]> = {
  returning: [
    {
      $match: {
        visitorId: { $type: "string" },
        sessionId: { $type: "string" },
      },
    },
    { $group: { _id: { visitor: "$visitorId", session: "$sessionId" } } },
    { $group: { _id: "$_id.visitor", sessions: { $sum: 1 } } },
    { $match: { sessions: { $gt: 1 } } },
    { $count: "count" },
  ],
  funnel: [
    {
      $match: {
        visitorId: { $type: "string" },
        sessionId: { $type: "string" },
        funnelStep: { $gte: 1 },
      },
    },
    {
      $group: {
        _id: { visitor: "$visitorId", session: "$sessionId" },
        step: { $max: "$funnelStep" },
      },
    },
    { $group: { _id: "$step", count: { $sum: 1 } } },
  ],
  breakdowns: [
    {
      $match: {
        visitorId: { $type: "string" },
        sessionId: { $type: "string" },
      },
    },
    {
      $project: {
        name: 1,
        fields: breakdownFields.map((field) => ({ field, value: `$${field}` })),
      },
    },
    { $unwind: "$fields" },
    { $match: { "fields.value": { $type: "string" } } },
    {
      $group: {
        _id: {
          $concat: ["$name", " / ", "$fields.field", " / ", "$fields.value"],
        },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ],
  totals: [
    {
      $group: {
        _id: null,
        pageViews: sumIf(pageView),
        unlinkedViews: sumIf({ $and: [pageView, { $not: [hasVisitor] }] }),
        visibleSeconds: {
          $sum: {
            $cond: [
              { $eq: ["$name", "visible_time"] },
              { $ifNull: ["$seconds", 0] },
              0,
            ],
          },
        },
      },
    },
  ],
  visitors: [
    { $match: { visitorId: { $type: "string" } } },
    {
      $group: {
        _id: "$visitorId",
        views: sumIf(pageView),
        engaged: { $max: { $cond: [engaged, 1, 0] } },
      },
    },
    {
      $group: {
        _id: null,
        uniqueVisitors: { $sum: 1 },
        sampleVisitors: sumIf({ $gt: ["$views", 0] }),
        engagedVisitors: { $sum: "$engaged" },
      },
    },
  ],
  sessions: [
    {
      $match: {
        visitorId: { $type: "string" },
        sessionId: { $type: "string" },
      },
    },
    {
      $group: {
        _id: "$sessionId",
        engaged: { $max: { $cond: [engaged, 1, 0] } },
      },
    },
    {
      $group: {
        _id: null,
        sessions: { $sum: 1 },
        viewOnlySessions: sumIf({ $eq: ["$engaged", 0] }),
      },
    },
  ],
  pages: [
    { $match: { name: "page_view" } },
    { $group: { _id: "$page", count: { $sum: 1 } } },
  ],
  events: [
    {
      $group: {
        _id: {
          label: {
            $cond: [
              { $ifNull: ["$detail", false] },
              { $concat: ["$name", ": ", "$detail"] },
              "$name",
            ],
          },
          visitor,
        },
        count: { $sum: 1 },
      },
    },
    {
      $group: {
        _id: "$_id.label",
        count: { $sum: "$count" },
        visitors: sumIf({ $ne: ["$_id.visitor", null] }),
      },
    },
    { $sort: { _id: 1 } },
  ],
  days: [
    {
      $group: {
        _id: { day: { $substrBytes: ["$receivedAt", 0, 10] }, visitor },
        views: sumIf(pageView),
      },
    },
    {
      $group: {
        _id: "$_id.day",
        views: { $sum: "$views" },
        visitors: sumIf({ $ne: ["$_id.visitor", null] }),
      },
    },
    { $sort: { _id: 1 } },
  ],
};

export async function aggregateAnalytics(
  collection: Pick<Collection, "aggregate">,
  since: string,
): Promise<ReturnType<typeof summarizeAnalytics>> {
  const until = new Date().toISOString();
  const result = await Promise.all(
    Object.entries(analyticsPipelines).map(
      async ([name, stages]) =>
        [
          name,
          await collection
            .aggregate(
              [
                { $match: { receivedAt: { $gte: since, $lte: until } } },
                ...stages,
              ],
              { allowDiskUse: true, maxTimeMS: 30000 },
            )
            .toArray(),
        ] as const,
    ),
  );
  const rows = Object.fromEntries(result);
  const total = rows.totals[0] ?? {};
  const people = rows.visitors[0] ?? {};
  const sessions = rows.sessions[0] ?? {};
  const uniqueVisitors = people.uniqueVisitors ?? 0;
  const pageViews = total.pageViews ?? 0;
  const unlinkedViews = total.unlinkedViews ?? 0;
  const engagedVisitors = people.engagedVisitors ?? 0;
  return {
    returningVisitors: rows.returning[0]?.count ?? 0,
    funnel: funnelLabels.map((label, index) => ({
      label,
      sessions: rows.funnel
        .filter((row) => row._id > index)
        .reduce((sum, row) => sum + row.count, 0),
    })),
    breakdowns: rows.breakdowns
      .map((row) => ({ label: row._id, count: row.count }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    uniqueVisitors,
    pageViews,
    unlinkedViews,
    engagedVisitors,
    reachEstimate: estimateReach(
      uniqueVisitors,
      pageViews,
      unlinkedViews,
      people.sampleVisitors ?? 0,
    ),
    sessions: sessions.sessions ?? 0,
    viewOnlySessions: sessions.viewOnlySessions ?? 0,
    viewOnlyVisitors: uniqueVisitors - engagedVisitors,
    visibleSeconds: total.visibleSeconds ?? 0,
    pages: Object.fromEntries(rows.pages.map((row) => [row._id, row.count])),
    events: rows.events.map((row) => ({
      name: row._id,
      count: row.count,
      visitors: row.visitors,
    })),
    days: rows.days.map((row) => ({
      day: row._id,
      views: row.views,
      visitors: row.visitors,
    })),
  };
}
