import { z } from "zod";

export const uuidV7Schema = z.uuidv7().regex(/^[a-f0-9-]+$/);
export type UUIDv7 = z.infer<typeof uuidV7Schema>;
