import { env } from "../../config/env";
import type { NotificationTier } from "./notification.service";

const COMPANY_NAME = "Ong Teng Chong Building Contractor PTE LTD";
const APP_URL = env.APP_URL;

const INK = "#2B2420";
const STEEL = "#4A5A63";
const MUTED = "#7C7267";
const LINE = "#E8DFD5";
const PAPER = "#FBF7F2";
const BRAND = "#F57E2A";
const CAUTION = "#FFAD0B";
const ALERT = "#B81E1E";

const FONT = "Barlow,'Helvetica Neue',Helvetica,Arial,sans-serif";

function formatDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

interface TierPresentation {
  accent: string;
  bigLabel: string;
  bigSize: number;
  smallLabel: string;
  expiryRowLabel: string;
  bodyVerb: string;
  urgencyNote: string;
}

function presentationFor(tier: NotificationTier): TierPresentation {
  switch (tier) {
    case "30_day":
      return {
        accent: BRAND,
        bigLabel: "30",
        bigSize: 48,
        smallLabel: "DAYS UNTIL EXPIRY",
        expiryRowLabel: "EXPIRES ON",
        bodyVerb: "expires on",
        urgencyNote: "before then",
      };
    case "14_day":
      return {
        accent: BRAND,
        bigLabel: "14",
        bigSize: 48,
        smallLabel: "DAYS UNTIL EXPIRY",
        expiryRowLabel: "EXPIRES ON",
        bodyVerb: "expires on",
        urgencyNote: "before then",
      };
    case "7_day":
      return {
        accent: CAUTION,
        bigLabel: "7",
        bigSize: 48,
        smallLabel: "DAYS UNTIL EXPIRY — URGENT",
        expiryRowLabel: "EXPIRES ON",
        bodyVerb: "expires on",
        urgencyNote: "before then",
      };
    case "expired":
      return {
        accent: ALERT,
        bigLabel: "EXPIRED",
        bigSize: 32,
        smallLabel: "IMMEDIATE ACTION REQUIRED",
        expiryRowLabel: "EXPIRED ON",
        bodyVerb: "expired on",
        urgencyNote: "as soon as possible",
      };
  }
}

// holderName is the employee's name, or null for a company-wide certificate
// (a business license, insurance policy, etc. that belongs to no one person).
function subjectPrefix(holderName: string | null): string {
  return holderName ? `${holderName}'s` : "The company's";
}

export function subjectFor(
  tier: NotificationTier,
  certName: string,
  holderName: string | null
): string {
  const who = subjectPrefix(holderName);
  switch (tier) {
    case "expired":
      return `Action required: ${who} ${certName} certification has expired`;
    case "7_day":
      return `Urgent: ${who} ${certName} expires in 7 days`;
    default:
      return `${who} ${certName} expires in ${tier.replace("_day", "")} days`;
  }
}

export function textFor(
  tier: NotificationTier,
  certName: string,
  expiryDate: string,
  holderName: string | null
): string {
  const p = presentationFor(tier);
  const who = subjectPrefix(holderName);
  return `${who} ${certName} certification ${p.bodyVerb} ${formatDate(
    expiryDate
  )}. Please follow up on renewal ${p.urgencyNote}.\n\nView in OTCBC Certification Tracker: ${APP_URL}`;
}

export function htmlFor(
  tier: NotificationTier,
  certName: string,
  expiryDate: string,
  holderName: string | null
): string {
  const p = presentationFor(tier);
  const dateFormatted = formatDate(expiryDate);
  const who = subjectPrefix(holderName);
  const holderRow = holderName
    ? `<tr>
         <td style="padding:14px 16px; border-bottom:1px solid ${LINE}; width:38%; font-family:${FONT}; font-size:11px; font-weight:700; letter-spacing:0.08em; color:${STEEL};">EMPLOYEE</td>
         <td style="padding:14px 16px; border-bottom:1px solid ${LINE}; font-family:${FONT}; font-size:14px; font-weight:600; color:${INK};">${holderName}</td>
       </tr>`
    : "";

  return `<!doctype html>
<html>
<body style="margin:0; padding:0; background:${PAPER};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px; width:100%; background:#FFFFFF; border:1px solid ${LINE}; border-radius:4px; overflow:hidden;">

          <tr>
            <td style="background:${p.accent}; padding:28px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="font-family:${FONT}; font-size:15px; font-weight:700; color:#FFFFFF; letter-spacing:0.02em;">
                    OTCBC CERTIFICATION TRACKER
                  </td>
                  <td align="right" style="font-family:${FONT}; font-size:10px; font-weight:600; color:rgba(255,255,255,0.85); letter-spacing:0.06em;">
                    ${COMPANY_NAME.toUpperCase()}
                  </td>
                </tr>
              </table>
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:22px;">
                <tr>
                  <td style="font-family:${FONT}; font-size:${p.bigSize}px; font-weight:800; line-height:1; color:#FFFFFF;">
                    ${p.bigLabel}
                  </td>
                </tr>
                <tr>
                  <td style="font-family:${FONT}; font-size:12px; font-weight:700; letter-spacing:0.1em; color:rgba(255,255,255,0.9); padding-top:8px;">
                    ${p.smallLabel}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:32px;">
              <p style="font-family:${FONT}; font-size:16px; line-height:1.6; color:${INK}; margin:0 0 24px;">
                <strong>${who}</strong> ${certName} certification ${p.bodyVerb} <strong>${dateFormatted}</strong>. Please follow up on renewal ${p.urgencyNote}.
              </p>

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE}; border-radius:4px;">
                ${holderRow}
                <tr>
                  <td style="padding:14px 16px; border-bottom:1px solid ${LINE}; font-family:${FONT}; font-size:11px; font-weight:700; letter-spacing:0.08em; color:${STEEL};">CERTIFICATION</td>
                  <td style="padding:14px 16px; border-bottom:1px solid ${LINE}; font-family:${FONT}; font-size:14px; font-weight:600; color:${INK};">${certName}</td>
                </tr>
                <tr>
                  <td style="padding:14px 16px; font-family:${FONT}; font-size:11px; font-weight:700; letter-spacing:0.08em; color:${STEEL};">${p.expiryRowLabel}</td>
                  <td style="padding:14px 16px; font-family:${FONT}; font-size:14px; font-weight:700; color:${p.accent};">${dateFormatted}</td>
                </tr>
              </table>

              <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:28px;">
                <tr>
                  <td style="border-radius:3px; background:${p.accent};">
                    <a href="${APP_URL}" style="display:inline-block; padding:13px 28px; font-family:${FONT}; font-size:14px; font-weight:700; color:#FFFFFF; text-decoration:none; letter-spacing:0.02em;">
                      View in OTCBC Certification Tracker →
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 32px; border-top:1px solid ${LINE}; background:${PAPER};">
              <p style="font-family:${FONT}; font-size:12px; line-height:1.6; color:${MUTED}; margin:0;">
                Automated reminder from OTCBC Certification Tracker on behalf of ${COMPANY_NAME}. Sign in to review or renew this record.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
