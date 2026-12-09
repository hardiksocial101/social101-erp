import { z } from "zod";
import { JobRole } from "@/lib/agency";
import { TaskNature } from "@/lib/work-tags";

export const TaskStatus = ["TODO", "IN_PROGRESS", "REVIEW", "DONE"] as const;
export const TaskPriority = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;

export const TaskFormSchema = z.object({
  title: z.string().trim().min(1, { message: "Task title is required." }),
  description: z.string().trim().optional().or(z.literal("")),
  priority: z.enum(TaskPriority),
  dueDate: z.string().trim().optional().or(z.literal("")),
  nature: z.union([z.literal(""), z.enum(TaskNature)]).optional(),
  jobRole: z.union([z.literal(""), z.enum(JobRole)]).optional(),
  tags: z.string().max(300).optional(),
  estimateHours: z.union([z.literal(""), z.string().regex(/^\d{1,3}(\.\d)?$/, { message: "Estimate is a number of hours, such as 2 or 1.5." })]).optional(),
});

export const TaskCommentSchema = z.object({
  body: z.string().trim().min(1, { message: "Write a comment first." }),
});

export type TaskStatusValue = (typeof TaskStatus)[number];
