import { z } from "zod";

export const ClientStatus = ["ACTIVE", "PAUSED", "CHURNED"] as const;

export const ClientFormSchema = z.object({
  name: z.string().trim().min(1, { message: "Client name is required." }),
  industry: z.string().trim().optional().or(z.literal("")),
  website: z.string().trim().optional().or(z.literal("")),
  status: z.enum(ClientStatus),
  accountManagerId: z.string().trim().optional().or(z.literal("")),
  startDate: z.string().trim().min(1, { message: "Start date is required." }),
  notes: z.string().trim().optional().or(z.literal("")),
});

export const ClientContactSchema = z.object({
  name: z.string().trim().min(1, { message: "Contact name is required." }),
  email: z.string().trim().email({ message: "Enter a valid email." }).optional().or(z.literal("")),
  phone: z.string().trim().optional().or(z.literal("")),
  role: z.string().trim().optional().or(z.literal("")),
});

export type ClientFormValues = z.infer<typeof ClientFormSchema>;
