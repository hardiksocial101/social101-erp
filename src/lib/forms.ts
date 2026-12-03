import { z } from "zod";
import { isWebAddress } from "@/lib/agency";

/** Shared field rules for server actions. */
export const field = {
  text: (max: number) => z.string().trim().max(max, `Keep it under ${max} characters.`),
  required: (max: number, message: string) => z.string().trim().min(1, message).max(max),
  link: z.string().trim().max(1000).refine(isWebAddress, "Links must start with https://"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
  optionalDate: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date.")]),
  money: z.coerce.number().min(0, "Amounts can't be negative.").max(1_000_000_000),
  count: z.coerce.number().int("Use whole numbers.").min(0).max(1_000_000_000),
};

export function readForm<T extends z.ZodRawShape>(shape: T, formData: FormData) {
  const raw = Object.fromEntries(Object.keys(shape).map((key) => [key, formData.get(key) ?? ""]));
  const result = z.object(shape).safeParse(raw);
  return result.success
    ? ({ ok: true, data: result.data } as const)
    : ({ ok: false, error: result.error.issues[0]?.message ?? "Invalid input." } as const);
}

export const toDate = (value: string) => (value ? new Date(value) : null);
