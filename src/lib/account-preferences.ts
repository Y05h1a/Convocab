import "server-only";
import { Binary } from "mongodb";
import { database } from "./db";
import {
  defaultPreferences,
  preferencePatchSchema,
  periodStarts,
  periods,
  type Preferences,
  type Progress,
} from "./preferences";

export type PreferenceDoc = Partial<
  Omit<Preferences, "backdrop" | "configured">
> & {
  _id: string;
  backdrop?: {
    version: string;
    width: number;
    height: number;
    data?: Binary;
  } | null;
};
export async function preferenceCollection() {
  return (await database()).collection<PreferenceDoc>("preferences");
}
export function publicPreferences(doc: PreferenceDoc | null): Preferences {
  return {
    name: doc?.name ?? "",
    theme: doc?.theme ?? defaultPreferences.theme,
    goal: doc?.goal ?? null,
    timeZone: doc?.timeZone ?? "UTC",
    goalPromptDismissed: doc?.goalPromptDismissed ?? false,
    pauseOnLookup: doc?.pauseOnLookup ?? defaultPreferences.pauseOnLookup,
    chineseScript: doc?.chineseScript ?? defaultPreferences.chineseScript,
    backdrop: doc?.backdrop
      ? {
          url: `/api/backdrop?v=${encodeURIComponent(doc.backdrop.version)}`,
          width: doc.backdrop.width,
          height: doc.backdrop.height,
        }
      : null,
    configured: Boolean(doc),
  };
}
export async function readPreferences(userId: string) {
  return publicPreferences(
    await (
      await preferenceCollection()
    ).findOne({ _id: userId }, { projection: { "backdrop.data": 0 } }),
  );
}
export async function updatePreferences(userId: string, input: unknown) {
  const patch = preferencePatchSchema.parse(input);
  const doc = await (
    await preferenceCollection()
  ).findOneAndUpdate(
    { _id: userId },
    {
      $set: { ...patch, ...(patch.goal ? { goalPromptDismissed: true } : {}) },
    },
    {
      upsert: true,
      returnDocument: "after",
      projection: { "backdrop.data": 0 },
    },
  );
  return publicPreferences(doc);
}
export async function readProgress(
  userId: string,
  now = new Date(),
): Promise<Progress> {
  const { timeZone } = await readPreferences(userId);
  const starts = periodStarts(now, timeZone);
  // One indexed scan; never derive totals from the library's display limit.
  const rows = await (
    await database()
  )
    .collection("words")
    .aggregate<Progress>([
      {
        $match: {
          userId,
          createdAt: {
            $gte: new Date(now.getTime() - 40 * 86400_000).toISOString(),
            $lte: now.toISOString(),
          },
        },
      },
      {
        $project: {
          day: {
            $dateToString: {
              date: {
                $convert: {
                  input: "$createdAt",
                  to: "date",
                  onError: null,
                  onNull: null,
                },
              },
              format: "%Y-%m-%d",
              timezone: timeZone,
              onNull: "",
            },
          },
        },
      },
      {
        $group: {
          _id: null,
          ...Object.fromEntries(
            periods.map((period) => [
              period,
              {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $gte: ["$day", starts[period]] },
                        { $lte: ["$day", starts.day] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            ]),
          ),
        },
      },
      { $project: { _id: 0, day: 1, week: 1, month: 1 } },
    ])
    .toArray();
  return rows[0] ?? { day: 0, week: 0, month: 0 };
}

