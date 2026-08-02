import { z } from "zod";

export const LeaveRequestSchema = z
  .object({
    leaveTypeId: z.string().trim().min(1, { message: "Select a leave type." }),
    startDate: z.string().trim().min(1, { message: "Start date is required." }),
    endDate: z.string().trim().min(1, { message: "End date is required." }),
    reason: z.string().trim().min(3, { message: "Give a short reason." }),
  })
  .refine((data) => new Date(data.startDate) <= new Date(data.endDate), {
    message: "End date must be on or after the start date.",
    path: ["endDate"],
  });
