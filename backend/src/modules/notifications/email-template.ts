import {
  APP_NAME,
  appLink,
  button,
  detailsTable,
  emailLayout,
  escapeHtml,
  paragraph,
  statusLabel,
  type Tone,
} from "./email-layout";
import type { NotificationTier } from "./notification.service";

// Expiry reminder emails (60, 30 and 7 days before, and on expiry)

// What the reminder is about
export interface ReminderItem {
  kind: "certification" | "inspection" | "work_pass" | "passport";
  // Certificate type, equipment name or pass type
  name: string;
  // Employee name, or null for company items
  holderName: string | null;
  expiryDate: string;
}

function formatDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

const DAYS: Record<Exclude<NotificationTier, "expired">, number> = {
  "60_day": 60,
  "30_day": 30,
  "7_day": 7,
};

const toneFor = (tier: NotificationTier): Tone =>
  tier === "expired" ? "danger" : tier === "7_day" ? "warning" : "info";

// e.g. "Alice Tan's OSHA 30 certification"
function phrase(item: ReminderItem): string {
  switch (item.kind) {
    case "certification":
      return `${item.holderName ? `${item.holderName}'s` : "The company's"} ${item.name} certification`;
    case "inspection":
      return `The ${item.name} inspection`;
    case "work_pass":
      return `${item.holderName}'s ${item.name}`;
    case "passport":
      return `${item.holderName}'s passport`;
  }
}

// Inspections are "due", everything else "expires"
function wording(item: ReminderItem, tier: NotificationTier) {
  const inspection = item.kind === "inspection";
  if (tier === "expired") {
    return inspection
      ? { label: "Overdue", status: "is overdue", body: "was due on", dateLabel: "Was due on" }
      : { label: "Expired", status: "has expired", body: "expired on", dateLabel: "Expired on" };
  }
  const days = DAYS[tier];
  return inspection
    ? { label: `Due in ${days} days`, status: "is due", body: "is due on", dateLabel: "Due on" }
    : {
        label: `Expires in ${days} days`,
        status: "expires",
        body: "expires on",
        dateLabel: "Expires on",
      };
}

const ITEM_LABEL: Record<ReminderItem["kind"], string> = {
  certification: "Certification",
  inspection: "Equipment / machine",
  work_pass: "Work pass",
  passport: "Passport",
};

// Where it's renewed: HR for people, Administrative for the company's own items
function renewalsPath(item: ReminderItem): string {
  const company = item.kind === "inspection" || (item.kind === "certification" && !item.holderName);
  return company ? "/administrative/renewals" : "/hr/renewals";
}

function nextStep(tier: NotificationTier, item: ReminderItem): string {
  const task = item.kind === "inspection" ? "inspection" : "renewal";
  return tier === "expired"
    ? `This needs attention now. Please arrange the ${task} as soon as possible, then update the record in the tracker.`
    : `Please arrange the ${task} before then, and update the record in the tracker once it's done.`;
}

const FOOTER_NOTE =
  "You receive these reminders for your team's records. They're sent 60, 30 and 7 days before a date, and on the day.";

export function subjectFor(tier: NotificationTier, item: ReminderItem): string {
  const what = phrase(item);
  const w = wording(item, tier);
  switch (tier) {
    case "expired":
      return `Action required: ${what} ${w.status}`;
    case "7_day":
      return `Urgent: ${what} ${w.status} in 7 days`;
    default:
      return `${what} ${w.status} in ${DAYS[tier]} days`;
  }
}

export function textFor(tier: NotificationTier, item: ReminderItem): string {
  const w = wording(item, tier);
  return [
    `${phrase(item)} ${w.body} ${formatDate(item.expiryDate)}.`,
    nextStep(tier, item),
    `Review it in Renewals: ${appLink(renewalsPath(item))}`,
    `— ${APP_NAME}`,
  ].join("\n\n");
}

export function htmlFor(tier: NotificationTier, item: ReminderItem): string {
  const w = wording(item, tier);
  const date = formatDate(item.expiryDate);
  const rows: [string, string][] = [
    ...(item.holderName ? [["Employee", item.holderName] as [string, string]] : []),
    [ITEM_LABEL[item.kind], item.name],
    [w.dateLabel, date],
  ];
  return emailLayout({
    preheader: `${phrase(item)} ${w.body} ${date}.`,
    heading: `${phrase(item)} ${w.body} ${date}`,
    body: [
      statusLabel(w.label, toneFor(tier)),
      detailsTable(rows, toneFor(tier)),
      paragraph(escapeHtml(nextStep(tier, item))),
      button(appLink(renewalsPath(item)), "Review in Renewals"),
    ].join(""),
    footerNote: FOOTER_NOTE,
  });
}
