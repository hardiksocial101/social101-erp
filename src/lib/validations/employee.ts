import { z } from "zod";

export const EmploymentType = ["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"] as const;
export const EmployeeStatus = ["ACTIVE", "ON_LEAVE", "EXITED"] as const;
export const UserRole = ["ADMIN", "HR", "MANAGER", "EMPLOYEE", "ACCOUNTANT", "BD_EXECUTIVE"] as const;

export const EmployeeFormSchema = z.object({
  email: z.string().trim().email({ message: "Enter a valid email." }).max(150, { message: "That email is too long." }),
  password: z
    .string()
    .min(10, { message: "Password must be at least 10 characters." })
    .optional()
    .or(z.literal("")),
  role: z.enum(UserRole),
  employeeCode: z.string().trim().min(1, { message: "Employee code is required." }).max(30, { message: "Keep the employee code under 30 characters." }),
  firstName: z.string().trim().min(1, { message: "First name is required." }).max(80, { message: "Keep the first name under 80 characters." }),
  lastName: z.string().trim().min(1, { message: "Last name is required." }).max(80, { message: "Keep the last name under 80 characters." }),
  jobRole: z.string().trim().optional().or(z.literal("")),
  designation: z.string().trim().min(1, { message: "Designation is required." }).max(120, { message: "Keep the designation under 120 characters." }),
  departmentId: z.string().trim().min(1, { message: "Select a department." }),
  managerId: z.string().trim().optional().or(z.literal("")),
  employmentType: z.enum(EmploymentType),
  status: z.enum(EmployeeStatus),
  dateOfJoining: z.string().trim().min(1, { message: "Date of joining is required." }),
  phone: z.string().trim().max(30, { message: "Keep the phone number under 30 characters." }).optional().or(z.literal("")),
  dateOfBirth: z.union([z.literal(""), z.string().regex(/^(19|20)\d{2}-\d{2}-\d{2}$/, "Enter a valid birthday.")]).optional(),
});

export type EmployeeFormValues = z.infer<typeof EmployeeFormSchema>;
