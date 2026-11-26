import { z } from "zod";

export const reportBlocks = ["count", "byKind", "postingTotals", "accountTotals"] as const;
export const reportBlockSchema = z.enum(reportBlocks);
export type ReportBlock = z.infer<typeof reportBlockSchema>;

export const customDateRangeSchema = z.object({
  unit: z.literal("custom"),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
}).refine(({ from, to }) => !from || !to || from <= to, "Start date must be on or before the end date.");
