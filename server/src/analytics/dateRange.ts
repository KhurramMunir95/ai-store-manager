/**
 * Date range utilities for analytics periods (today, 7d, 30d, 90d).
 */
export const ANALYTICS_PERIODS = ["today", "7d", "30d", "90d"] as const;

export type AnalyticsPeriod = (typeof ANALYTICS_PERIODS)[number];

export interface DateRange {
  start: Date;
  end: Date;
}

const PERIOD_DAYS: Record<Exclude<AnalyticsPeriod, "today">, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

export function resolvePeriodRange(
  period: AnalyticsPeriod,
  now: Date = new Date()
): DateRange {
  const end = new Date(now);
  if (period === "today") {
    const start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      0,
      0,
      0,
      0
    );
    return { start, end };
  }

  const days = PERIOD_DAYS[period];
  const start = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  return { start, end };
}
