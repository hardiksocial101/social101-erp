import { z } from "zod";

export const MIN_PASSWORD = 10;

export const NewPasswordSchema = z
  .object({
    password: z.string().min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters.`).max(200),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, "The two passwords don't match.");
