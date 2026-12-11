import { prisma } from "@/lib/db";
import { toPublicProfile, type PublicProfile } from "@/lib/public-profile";

// Visibility is enforced in the query itself so non-public rows are never loaded.
export async function getPublicProfile(id: string): Promise<PublicProfile | null> {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null;
  const row = await prisma.profile.findFirst({
    where: { id, type: "PERSON", status: "PUBLISHED", deletedAt: null, AND: [{ consents: { some: { type: "DIRECTORY_SEARCH", revokedAt: null } } }, { consents: { some: { type: "PUBLIC_PROFILE_PAGE", revokedAt: null } } }] },
    select: {
      id: true, type: true, status: true, deletedAt: true, displayName: true, identityText: true, timezone: true, contactPreference: true,
      consents: { where: { revokedAt: null, type: { in: ["DIRECTORY_SEARCH", "PUBLIC_PROFILE_PAGE"] } }, select: { type: true, revokedAt: true } },
      skills: { select: { originalText: true, skill: { select: { canonicalName: true } } } },
      interests: { select: { originalText: true, interest: { select: { canonicalName: true } } } },
      asks: { where: { status: "ACTIVE" }, select: { type: true, detail: true, urgency: true, status: true } },
      contacts: { where: { visibility: "PUBLIC" }, select: { type: true, value: true, visibility: true } },
      personProjectRelationships: { where: { status: "ACTIVE", projectProfile: { status: "PUBLISHED", deletedAt: null } }, select: { status: true, role: true, originalRoleText: true, projectProfile: { select: { displayName: true, identityText: true, status: true, deletedAt: true } } } },
    },
  });
  return row ? toPublicProfile(row) : null;
}
