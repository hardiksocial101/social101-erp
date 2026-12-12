// Derives prisma/mysql/schema.prisma from prisma/schema.prisma so there is one source of truth.
// MySQL stores a plain String as VARCHAR(191), so free-text columns need a larger type.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const COLUMN_TYPES = {
  "CompanySettings.moduleAccess": "Text",
  "ClientReport.data": "MediumText",
  "MetaAsset.totals": "Text",
  "MetaAsset.syncError": "Text",
  "IgMedia.caption": "Text",
  "IgMedia.permalink": "Text",
  "Task.tags": "Text",
  "WfhRequest.reason": "Text",
  "WfhRequest.comments": "Text",
  "SalaryStructure.sealed": "Text",
  "Payslip.sealed": "Text",
  "CompanySettings.tallySyncNote": "Text",
  "CompanySettings.tallyLedgers": "MediumText",
  "RetainerRequest.note": "Text",
  "RetainerRequest.decisionNote": "Text",
  "Reimbursement.description": "Text",
  "Reimbursement.decisionNote": "Text",
  "Reminder.note": "Text",
  "Idea.body": "Text",
  "Ticket.body": "Text",
  "TicketMessage.body": "Text",
  "Festival.note": "Text",
  "Resource.url": "Text",
  "VendorRequest.purpose": "Text",
  "Lead.message": "Text",
  "Lead.pageUrl": "Text",
  "Lead.clickId": "Text",
  "Lead.lostReason": "Text",
  "LeadActivity.body": "Text",
  "VendorRequest.payDetails": "Text",
  "VendorRequest.decisionNote": "Text",
  "CashEntry.description": "Text",
  "CashEntry.voidReason": "Text",
  "Resource.description": "Text",
  "LearningModule.summary": "Text",
  "Lesson.body": "Text",
  "Lesson.videoUrl": "Text",
  "Lesson.linkUrl": "Text",
  "JobOpening.description": "Text",
  "Candidate.message": "Text",
  "Candidate.notes": "Text",
  "Candidate.portfolioUrl": "Text",
  "CalendarEvent.meetUrl": "Text",
  "CalendarEvent.agenda": "Text",
  "CalendarEvent.summary": "Text",
  "ChatPoll.options": "Text",
  "ClientRating.comment": "Text",
  "Kudos.reason": "Text",
  "Appraisal.scores": "Text",
  "Appraisal.comments": "Text",
  "CalendarEvent.transcript": "MediumText",
  "AssistantTurn.body": "MediumText",
  "BrandKit.colors": "Text",
  "BrandKit.fonts": "Text",
  "BrandKit.voice": "Text",
  "BrandKit.dos": "Text",
  "BrandKit.donts": "Text",
  "BrandKit.guidelines": "Text",
  "BrandKit.assetsUrl": "Text",
  "ClientWebsite.notes": "Text",
  "SeoKeyword.targetUrl": "Text",
  "SeoItem.url": "Text",
  "AdCampaign.objective": "Text",
  "ClientInvoice.note": "Text",
  "LedgerEntry.particulars": "Text",
  "Client.billingAddress": "Text",
  "Client.billingTerms": "Text",
  "Client.driveFolderUrl": "Text",
  "Client.brief": "Text",
  "Client.goals": "Text",
  "ClientService.goals": "Text",
  "ClientService.objectives": "Text",
  "ClientService.driveUrl": "Text",
  "ClientCredential.sealed": "Text",
  "ClientCredential.url": "Text",
  "WorkRequest.brief": "Text",
  "WorkRequest.referenceUrl": "Text",
  "WorkRequest.deliveryUrl": "Text",
  "WorkNote.body": "Text",
  "Shoot.brief": "Text",
  "Shoot.driveUrl": "Text",
  "ClientReport.summary": "Text",
  "ClientReport.url": "Text",
  "ClientReport.reviewNote": "Text",
  "ClientReport.feedback": "Text",
  "CompanySettings.address": "Text",
  "Document.title": "VarChar(300)",
  "Document.description": "Text",
  "Document.body": "Text",
  "Document.videoUrl": "Text",
  "DocumentIssue.title": "VarChar(300)",
  "DocumentIssue.renderedBody": "MediumText",
  "User.totpSecret": "VarChar(500)",
  "User.totpPendingSecret": "VarChar(500)",
  "User.backupCodes": "Text",
  "CompanySettings.logoUrl": "Text",
  "Employee.address": "Text",
  "Client.website": "VarChar(500)",
  "Client.notes": "Text",
  "Project.description": "Text",
  "Task.title": "VarChar(500)",
  "Task.description": "Text",
  "TaskComment.body": "Text",
  "AttendanceRecord.notes": "Text",
  "LeaveRequest.reason": "Text",
  "LeaveRequest.comments": "Text",
  "DailyTodoItem.description": "Text",
  "DailyWorkReport.summary": "Text",
  "DailyWorkReport.blockers": "Text",
  "WeeklyWorkReport.summary": "Text",
  // MySQL TEXT columns cannot have a default, so these stay VARCHAR.
  "SalaryStructure.allowances": "VarChar(2000)",
  "SalaryStructure.deductions": "VarChar(2000)",
  "Payslip.pdfUrl": "Text",
  "Payslip.breakdown": "Text",
  "SocialPost.title": "VarChar(300)",
  "SocialPost.caption": "Text",
  "SocialPost.assetUrl": "Text",
  "SocialPost.publishedUrl": "Text",
  "PostActivity.body": "Text",
  "Channel.topic": "VarChar(500)",
  "ChatMessage.body": "Text",
  "Notification.title": "VarChar(700)",
  "Notification.body": "Text",
};

const source = readFileSync("prisma/schema.prisma", "utf8");
const applied = new Set();
let model = null;

const lines = source.split("\n").map((line) => {
  const opening = line.match(/^model (\w+) \{/);
  if (opening) model = opening[1];
  if (line === "}") model = null;

  const field = model && line.match(/^\s+(\w+)\s+String/);
  const key = field && `${model}.${field[1]}`;
  if (!key || !COLUMN_TYPES[key]) return line;

  applied.add(key);
  const [code, ...comment] = line.split("//");
  const annotated = `${code.trimEnd()} @db.${COLUMN_TYPES[key]}`;
  return comment.length ? `${annotated} //${comment.join("//")}` : annotated;
});

const missing = Object.keys(COLUMN_TYPES).filter((key) => !applied.has(key));
if (missing.length) throw new Error(`Fields not found in schema.prisma: ${missing.join(", ")}`);

const output = lines
  .join("\n")
  .replace('provider = "sqlite"', 'provider = "mysql"')
  .replace('"../src/generated/prisma"', '"../../src/generated/prisma"');

mkdirSync("prisma/mysql", { recursive: true });
writeFileSync(
  "prisma/mysql/schema.prisma",
  `// GENERATED by scripts/make-mysql-schema.mjs — edit prisma/schema.prisma instead.\n${output}`
);
