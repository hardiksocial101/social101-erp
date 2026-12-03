import { z } from "zod";

export const ProjectStatus = ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED"] as const;

export const ProjectFormSchema = z.object({
  clientId: z.string().trim().min(1, { message: "Select a client." }),
  name: z.string().trim().min(1, { message: "Project name is required." }),
  description: z.string().trim().optional().or(z.literal("")),
  status: z.enum(ProjectStatus),
  startDate: z.string().trim().optional().or(z.literal("")),
  dueDate: z.string().trim().optional().or(z.literal("")),
  ownerId: z.string().trim().min(1, { message: "Select an owner." }),
});

export type ProjectFormValues = z.infer<typeof ProjectFormSchema>;
