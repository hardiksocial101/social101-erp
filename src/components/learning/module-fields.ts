import type { FieldSpec } from "@/components/agency/action-form";
import { JOB_LABEL, JobRole } from "@/lib/agency";

export const roleOptions: [string, string][] = [["", "Everyone"], ...JobRole.map((r) => [r, JOB_LABEL[r]] as [string, string])];

export function moduleFields(m?: { title: string; summary: string | null; category: string; jobRole: string | null; required: boolean }): FieldSpec[] {
  return [
    { name: "title", label: "Title", required: true, defaultValue: m?.title },
    { name: "category", label: "Type", type: "select", options: [["ONBOARDING", "Onboarding"], ["SOP", "SOP"], ["TRAINING", "Training"]], defaultValue: m?.category ?? "TRAINING" },
    { name: "jobRole", label: "Who it's for", type: "select", options: roleOptions, defaultValue: m?.jobRole ?? "" },
    { name: "required", label: "Required?", type: "select", options: [["no", "Optional"], ["yes", "Required"]], defaultValue: m?.required ? "yes" : "no" },
    { name: "summary", label: "What it covers", type: "textarea", defaultValue: m?.summary ?? "" },
  ];
}

export function lessonFields(l?: { title: string; body: string | null; videoUrl: string | null; linkUrl: string | null; fileName: string | null }): FieldSpec[] {
  return [
    { name: "title", label: "Lesson title", required: true, defaultValue: l?.title, wide: true },
    { name: "videoUrl", label: "Training video link (YouTube, Drive or Loom)", defaultValue: l?.videoUrl ?? "" },
    { name: "linkUrl", label: "Another link", defaultValue: l?.linkUrl ?? "" },
    { name: "body", label: "Steps or notes", type: "textarea", defaultValue: l?.body ?? "" },
    { name: "file", label: l?.fileName ? `Replace the file (${l.fileName})` : "File: PDF, image, short video or Office file, up to 4 MB", type: "file", accept: ".pdf,.png,.jpg,.jpeg,.gif,.webp,.mp4,.webm,.mov,.docx,.xlsx,.pptx", wide: true },
  ];
}
