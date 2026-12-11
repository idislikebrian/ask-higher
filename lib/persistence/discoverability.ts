export type DiscoverabilityInput = {
  status: "DRAFT" | "PUBLISHED" | "HIDDEN";
  deletedAt: Date | null;
  identityText: string | null;
  capabilityCount: number;
  hasActiveDirectoryConsent: boolean;
};

export type PublicPageInput = DiscoverabilityInput & { hasActivePublicPageConsent: boolean };

// The public /p/[id] page needs search consent AND its own page consent, on top of PUBLISHED and not deleted.
export function isPublicPageVisible(profile: PublicPageInput): boolean {
  return isProfileDiscoverable(profile) && profile.hasActivePublicPageConsent;
}

export function isProfileDiscoverable(profile: DiscoverabilityInput): boolean {
  return profile.status === "PUBLISHED"
    && profile.deletedAt === null
    && Boolean(profile.identityText?.trim())
    && profile.capabilityCount > 0
    && profile.hasActiveDirectoryConsent;
}
