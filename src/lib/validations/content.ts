import { z } from "zod";
import { Platform, PostFormat } from "@/lib/content";

const webAddress = z
  .string()
  .trim()
  .max(2000, "That link is too long.")
  .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "Links must start with https://");

export const PostFormSchema = z.object({
  title: z.string().trim().min(1, "Give the post a title.").max(200, "Keep the title under 200 characters."),
  caption: z.string().max(5000, "Keep the caption under 5,000 characters."),
  platforms: z.array(z.enum(Platform)).min(1, "Pick at least one platform."),
  format: z.enum(PostFormat),
  scheduledFor: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
  scheduledTime: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid time.")]),
  assetUrl: webAddress,
  assigneeId: z.string().max(40),
});

export const PublishedUrlSchema = webAddress;

export const NoteSchema = z.string().trim().max(2000, "Keep it under 2,000 characters.");

export const ClientNameSchema = z.string().trim().min(2, "Please enter your name.").max(80);

export const ApprovalRulesSchema = z.object({
  maxRevisionRounds: z.coerce.number().int().min(0).max(10, "Use 10 rounds or fewer."),
  reviewWindowHours: z.coerce.number().int().min(1, "Use at least 1 hour.").max(720, "Use 720 hours or fewer."),
});
