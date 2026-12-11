import { isPublicPageVisible } from "@/lib/persistence/discoverability";

// Pure visibility + shaping rules for the public /p/[id] page. The database query in
// lib/public-profile-query.ts applies the same rules in `where`; this is defense in depth
// and the unit-testable source of truth for what a visitor may see.

export type PublicProfileRow = {
  id: string;
  type: "PERSON" | "ORGANIZATION" | "PROJECT";
  status: "DRAFT" | "PUBLISHED" | "HIDDEN";
  deletedAt: Date | null;
  displayName: string;
  identityText: string | null;
  timezone: string | null;
  contactPreference: "DIRECT_CONTACT" | "INTRO_REQUESTS" | "BOTH" | "NOT_AVAILABLE" | null;
  consents: Array<{ type: string; revokedAt: Date | null }>;
  skills: Array<{ skill: { canonicalName: string }; originalText: string | null }>;
  interests: Array<{ interest: { canonicalName: string }; originalText: string | null }>;
  asks: Array<{ type: string; detail: string; urgency: string; status: string }>;
  contacts: Array<{ type: string; value: string; visibility: "PUBLIC" | "PRIVATE" }>;
  personProjectRelationships: Array<{ status: string; role: string | null; originalRoleText: string | null; projectProfile: { displayName: string; identityText: string | null; status: string; deletedAt: Date | null } }>;
};

export type PublicProfile = {
  id: string;
  displayName: string;
  identity: string;
  timezone: string | null;
  capabilities: string[];
  interests: string[];
  projects: Array<{ name: string; description: string; role: string | null }>;
  asks: Array<{ type: string; detail: string; urgency: string }>;
  contactPreference: PublicProfileRow["contactPreference"];
  contacts: Array<{ method: string; value: string }>;
};

const askLabels: Record<string, string> = { COLLABORATORS: "Collaborators", FEEDBACK: "Feedback", DEVELOPER: "Developer", DESIGNER: "Designer", FUNDING: "Funding", DISTRIBUTION: "Distribution", INTRODUCTION: "Introduction", OTHER: "Something else" };
const urgencyLabels: Record<string, string> = { EXPLORING: "Exploring", ACTIVELY_LOOKING: "Actively looking", NEEDED_NOW: "Needed now" };
const contactLabels: Record<string, string> = { TELEGRAM: "Telegram", X: "X", FARCASTER: "Farcaster", HIGHERIO: "Higherio", EMAIL: "Email", WEBSITE: "Website" };

export function canShowPublicContacts(preference: PublicProfileRow["contactPreference"]): boolean {
  return preference === "DIRECT_CONTACT" || preference === "BOTH";
}

export function toPublicProfile(row: PublicProfileRow): PublicProfile | null {
  if (row.type !== "PERSON") return null;
  const visible = isPublicPageVisible({
    status: row.status,
    deletedAt: row.deletedAt,
    identityText: row.identityText,
    capabilityCount: row.skills.length,
    hasActiveDirectoryConsent: row.consents.some((consent) => consent.type === "DIRECTORY_SEARCH" && !consent.revokedAt),
    hasActivePublicPageConsent: row.consents.some((consent) => consent.type === "PUBLIC_PROFILE_PAGE" && !consent.revokedAt),
  });
  if (!visible) return null;
  return {
    id: row.id,
    displayName: row.displayName,
    identity: row.identityText?.trim() || "",
    timezone: row.timezone,
    capabilities: row.skills.map(({ skill }) => skill.canonicalName),
    interests: row.interests.map(({ interest }) => interest.canonicalName),
    projects: row.personProjectRelationships
      .filter((relation) => relation.status === "ACTIVE" && relation.projectProfile.status === "PUBLISHED" && relation.projectProfile.deletedAt === null)
      .map(({ projectProfile, role, originalRoleText }) => ({ name: projectProfile.displayName, description: projectProfile.identityText || "", role: originalRoleText || role })),
    asks: row.asks.filter((ask) => ask.status === "ACTIVE").map((ask) => ({ type: askLabels[ask.type] || "Something else", detail: ask.detail, urgency: urgencyLabels[ask.urgency] || "Exploring" })),
    contactPreference: row.contactPreference,
    contacts: canShowPublicContacts(row.contactPreference) ? row.contacts.filter((contact) => contact.visibility === "PUBLIC").map((contact) => ({ method: contactLabels[contact.type] || "Website", value: contact.value })) : [],
  };
}

export function publicProfileMetadata(profile: PublicProfile | null) {
  if (!profile) return { title: "Profile unavailable — Ask Higher", description: "This profile is not available.", robots: { index: false, follow: false } };
  return { title: `${profile.displayName} — Ask Higher`, description: profile.identity.slice(0, 160) || "A profile on Ask Higher.", robots: { index: false, follow: false } };
}
