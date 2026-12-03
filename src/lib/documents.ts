// HR documents: letters, SOPs, policies, onboarding material and videos.
export const DocumentCategory = ["LETTER", "SOP", "POLICY", "ONBOARDING", "VIDEO", "OTHER"] as const;
export type DocumentCategory = (typeof DocumentCategory)[number];

export const CATEGORY_LABEL: Record<DocumentCategory, string> = {
  LETTER: "Letter",
  SOP: "SOP",
  POLICY: "Policy",
  ONBOARDING: "Onboarding",
  VIDEO: "Video",
  OTHER: "Other",
};

export const MAX_FILE_BYTES = 4 * 1024 * 1024;

/** Placeholders HR can put in a letter. Each is filled in per person when the letter is issued. */
export const LETTER_FIELDS = [
  "name",
  "firstName",
  "employeeCode",
  "designation",
  "department",
  "manager",
  "joiningDate",
  "monthlySalary",
  "annualSalary",
  "today",
  "company",
  "signatory",
  "signatoryTitle",
] as const;

export type LetterValues = Record<(typeof LETTER_FIELDS)[number], string>;

/** Unknown or empty fields become a visible blank, so a gap is never silently dropped. */
export function fillTemplate(body: string, values: LetterValues) {
  return body.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => values[key as keyof LetterValues] || "__________");
}

export function missingFields(body: string, values: LetterValues) {
  const used = [...body.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]);
  return [...new Set(used.filter((key) => !values[key as keyof LetterValues]))];
}

const OFFICE_TYPES: Record<string, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

/** The file type judged from its first bytes. Anything that a browser could run as a page is refused. */
export function sniffDocumentType(bytes: Uint8Array, fileName: string) {
  const starts = (sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts([0x25, 0x50, 0x44, 0x46])) return "application/pdf";
  if (starts([0x89, 0x50, 0x4e, 0x47])) return "image/png";
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts([0x50, 0x4b, 0x03, 0x04])) return OFFICE_TYPES[fileName.split(".").pop()?.toLowerCase() ?? ""] ?? null;
  return null;
}

export function youtubeEmbed(url: string | null) {
  const id = url?.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/)?.[1];
  return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
}

export const JOINING_LETTER = `{{today}}

Dear {{firstName}},

Subject: Appointment as {{designation}}

We are pleased to appoint you as {{designation}} in the {{department}} team at {{company}}, with effect from {{joiningDate}}. Your employee code is {{employeeCode}} and you will report to {{manager}}.

Your gross salary will be {{monthlySalary}} per month ({{annualSalary}} per year), subject to deductions required by law.

Please read the company's policies and standard operating procedures shared with you. Keep all client information confidential, both during your employment and afterwards.

Kindly acknowledge this letter to confirm your acceptance.

We look forward to working with you.

For {{company}}

{{signatory}}
{{signatoryTitle}}`;
