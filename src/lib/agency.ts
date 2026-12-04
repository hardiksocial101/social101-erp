// The agency's team structure and client services. Shared by pages and actions.
export const JobRole = [
  "BRAND_STRATEGIST",
  "GRAPHIC_DESIGNER",
  "VIDEO_EDITOR",
  "WEB_DEVELOPER",
  "SEO_ADS_MANAGER",
  "PRODUCTION_HEAD",
  "PHOTOGRAPHER",
  "CINEMATOGRAPHER",
  "ACCOUNTANT",
  "SALES",
] as const;
export type JobRole = (typeof JobRole)[number];

/** Roles that can be put on a client's team. */
export const CLIENT_ROLES = JobRole.filter((r) => r !== "ACCOUNTANT" && r !== "SALES");

export const JOB_LABEL: Record<JobRole, string> = {
  BRAND_STRATEGIST: "Brand Strategist",
  GRAPHIC_DESIGNER: "Graphic Designer",
  VIDEO_EDITOR: "Video Editor",
  WEB_DEVELOPER: "Website Developer",
  SEO_ADS_MANAGER: "SEO & Ads Manager",
  PRODUCTION_HEAD: "Production Head",
  PHOTOGRAPHER: "Photographer",
  CINEMATOGRAPHER: "Cinematographer",
  ACCOUNTANT: "Accountant",
  SALES: "Sales & business development",
};

export const Service = ["SOCIAL_MEDIA", "ADS", "SEO", "WEBSITE", "PRODUCTION", "BRANDING"] as const;
export type Service = (typeof Service)[number];

export const SERVICE_LABEL: Record<Service, string> = {
  SOCIAL_MEDIA: "Social media",
  ADS: "Paid ads",
  SEO: "SEO",
  WEBSITE: "Website",
  PRODUCTION: "Production",
  BRANDING: "Branding",
};

export const DeliverableKind = ["POST", "REEL", "STORY", "VIDEO", "SHOOT", "MANUAL"] as const;
export type DeliverableKind = (typeof DeliverableKind)[number];

export const KIND_LABEL: Record<DeliverableKind, string> = {
  POST: "Static posts and carousels (counted from content)",
  REEL: "Reels (counted from content)",
  STORY: "Stories (counted from content)",
  VIDEO: "Videos (counted from content)",
  SHOOT: "Shoots (counted from the shoot planner)",
  MANUAL: "Something else (counted by hand)",
};

export const RequestType = ["DESIGN", "VIDEO", "AD_CREATIVE", "COPY", "WEB"] as const;
export type RequestType = (typeof RequestType)[number];

export const REQUEST_LABEL: Record<RequestType, string> = {
  DESIGN: "Design",
  VIDEO: "Video edit",
  AD_CREATIVE: "Ad creative",
  COPY: "Copy",
  WEB: "Website",
};

export const REQUEST_STATUS: Record<string, string> = {
  REQUESTED: "Requested",
  IN_PROGRESS: "In progress",
  SUBMITTED: "Waiting for review",
  CHANGES: "Changes needed",
  APPROVED: "Approved",
};

export const SHOOT_STATUS: Record<string, string> = {
  REQUESTED: "Awaiting a date",
  SCHEDULED: "Scheduled",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const ReportArea = ["SOCIAL", "ADS", "SEO", "WEBSITE"] as const;
export const AREA_LABEL: Record<string, string> = { SOCIAL: "Social media", ADS: "Ads", SEO: "SEO", WEBSITE: "Website" };

/** Calendars for a month are due to the client before this day of the month before. */
export const CALENDAR_DUE_DAY = 16;
/** Monthly reports are due by this day of the following month. */
export const MONTHLY_REPORT_DUE_DAY = 5;

export const isWebAddress = (v: string) => v === "" || /^https?:\/\/\S+$/i.test(v);
