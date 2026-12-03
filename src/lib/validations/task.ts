import { z } from "zod";

export const TaskStatus = ["TODO", "IN_PROGRESS", "REVIEW", "DONE"] as const;
export const TaskPriority = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;

export const TaskFormSchema = z.object({
  title: z.string().trim().min(1, { message: "Task title is required." }),
  description: z.string().trim().optional().or(z.literal("")),
  priority: z.enum(TaskPriority),
  dueDate: z.string().trim().optional().or(z.literal("")),
});

export const TaskCommentSchema = z.object({
  body: z.string().trim().min(1, { message: "Write a comment first." }),
});

export type TaskStatusValue = (typeof TaskStatus)[number];
