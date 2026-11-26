import { z } from "zod";

const logLevelSchema = z.enum(["info", "success", "warn", "error"]);
export type LogLevel = z.infer<typeof logLevelSchema>;

export const repositoryLogSchema = z.object({
  step: z.string(),
  detail: z.unknown().optional(),
  level: logLevelSchema,
});
export type RepositoryLog = Readonly<z.infer<typeof repositoryLogSchema>>;
