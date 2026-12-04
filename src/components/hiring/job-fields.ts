import type { FieldSpec } from "@/components/agency/action-form";
import { EmploymentType } from "@/lib/validations/employee";
import { humanize } from "@/lib/utils";

export function jobFields(job?: { title: string; team: string | null; location: string | null; type: string; description: string }): FieldSpec[] {
  return [
    { name: "title", label: "Role", required: true, defaultValue: job?.title },
    { name: "team", label: "Team", defaultValue: job?.team ?? "" },
    { name: "location", label: "Location", defaultValue: job?.location ?? "Surat" },
    { name: "type", label: "Employment type", type: "select", options: EmploymentType.map((t) => [t, humanize(t)]), defaultValue: job?.type ?? "FULL_TIME" },
    { name: "description", label: "Description, requirements and how to stand out", type: "textarea", required: true, defaultValue: job?.description },
  ];
}
