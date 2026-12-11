import { config } from "dotenv";

config({ path: ".env.local" });
config();

// Database-backed. Run ONLY against a development database. All records are labelled "pp-test-" and removed in `finally`.
async function main() {
  const { prisma } = await import("@/lib/db");
  const { getPublicProfile } = await import("@/lib/public-profile-query");
  const { setPublicPageConsent, publishProfile } = await import("@/lib/persistence/publish");
  const { POST: askPost } = await import("@/app/api/ask/route");
  function assert(condition: unknown, message: string): asserts condition { if (!condition) throw new Error(message); }

  const userId = "pp-test-user";
  const skillSlug = "pp-test-zzskill";
  const ids = { both: "pp-test-both", v1: "pp-test-v1only", pageOnly: "pp-test-pageonly", draft: "pp-test-draft", hidden: "pp-test-hidden", deleted: "pp-test-deleted", revoked: "pp-test-revoked" };
  const pubUserId = "pp-test-user-publish";
  const cleanup = async () => {
    const owned = await prisma.profileOwner.findMany({ where: { userId: pubUserId }, select: { profileId: true } });
    await prisma.profile.deleteMany({ where: { id: { in: owned.map((o) => o.profileId) } } });
    await prisma.skill.deleteMany({ where: { slug: "pp-test-pubskill" } });
    await prisma.user.deleteMany({ where: { id: pubUserId } });
    await prisma.profile.deleteMany({ where: { id: { startsWith: "pp-test-" } } });
    await prisma.skill.deleteMany({ where: { slug: skillSlug } });
    await prisma.user.deleteMany({ where: { id: userId } });
  };
  await cleanup();
  try {
    await prisma.user.create({ data: { id: userId, name: "pp-test user", email: "pp-test-user@ask-higher.local" } });
    const skill = await prisma.skill.create({ data: { canonicalName: "zzpptestskill", slug: skillSlug } });
    const make = async (id: string, opts: { status?: "DRAFT" | "PUBLISHED" | "HIDDEN"; deleted?: boolean; search?: boolean; page?: boolean; owner?: boolean }) => {
      const { status = "PUBLISHED", deleted = false, search = false, page = false, owner = false } = opts;
      await prisma.profile.create({ data: {
        id, type: "PERSON", displayName: `pp-test ${id}`, identityText: `pp-test identity ${id}`, timezone: "UTC", contactPreference: "BOTH", status, deletedAt: deleted ? new Date() : null,
        skills: { create: { skillId: skill.id, source: "CUSTOM", originalText: "zzpptestskill" } },
        asks: { create: { type: "OTHER", detail: "pp-test ask detail", urgency: "EXPLORING", status: "ACTIVE" } },
        contacts: { create: [{ type: "TELEGRAM", value: "@pp_test_public", visibility: "PUBLIC" }, { type: "EMAIL", value: "pp-test-private@secret.example", visibility: "PRIVATE" }] },
        exclusions: { create: { text: "pp-test-exclusion-secret" } },
        consents: { create: [...(search ? [{ type: "DIRECTORY_SEARCH" as const, version: "directory-search-v1" }] : []), ...(page ? [{ type: "PUBLIC_PROFILE_PAGE" as const, version: "public-profile-page-v1" }] : [])] },
        ...(owner ? { owners: { create: { userId, role: "OWNER" } } } : {}),
      } });
    };
    await make(ids.both, { search: true, page: true, owner: true });
    await make(ids.v1, { search: true });
    await make(ids.pageOnly, { page: true });
    await make(ids.draft, { status: "DRAFT", search: true, page: true });
    await make(ids.hidden, { status: "HIDDEN", search: true, page: true });
    await make(ids.deleted, { deleted: true, search: true, page: true });
    await make(ids.revoked, { search: true, page: true });
    await prisma.consentRecord.updateMany({ where: { profileId: ids.revoked, type: "PUBLIC_PROFILE_PAGE" }, data: { revokedAt: new Date() } });

    const visible = await getPublicProfile(ids.both);
    assert(visible && visible.displayName === `pp-test ${ids.both}`, "Profile with both consents must be visible.");
    const json = JSON.stringify(visible);
    assert(json.includes("@pp_test_public"), "Public contact should be shown for direct-contact profiles.");
    assert(!json.includes("pp-test-private@secret.example") && !json.includes("pp-test-exclusion-secret"), "Private contact or exclusion leaked into the public profile object.");
    for (const [label, id] of Object.entries({ v1: ids.v1, pageOnly: ids.pageOnly, draft: ids.draft, hidden: ids.hidden, deleted: ids.deleted, revoked: ids.revoked, nonexistent: "pp-test-nonexistent", malformed: "bad!id" })) assert((await getPublicProfile(id)) === null, `${label} must not be public.`);

    // /ask stays on search consent only; profilePath only when the page is public.
    const ask = async () => (await (await askPost(new Request("http://x/api/ask", { method: "POST", body: JSON.stringify({ query: "Who can help with zzpptestskill?" }) }))).json()) as { matches: Array<{ profileId: string; profilePath?: string }> };
    let result = await ask();
    const byId = (id: string) => result.matches.find((match) => match.profileId === id);
    assert(byId(ids.both)?.profilePath === `/p/${ids.both}`, "Both-consent profile must have a profilePath.");
    assert(byId(ids.v1) && byId(ids.v1)?.profilePath === undefined, "v1-only profile must stay searchable without a profilePath.");
    assert(byId(ids.revoked) && byId(ids.revoked)?.profilePath === undefined, "Revoked-page profile must stay searchable without a profilePath.");
    assert(!byId(ids.pageOnly) && !byId(ids.draft) && !byId(ids.hidden) && !byId(ids.deleted), "Non-search profiles must not appear in /ask.");
    const askJson = JSON.stringify(result);
    assert(!askJson.includes("pp-test-private@secret.example") && !askJson.includes("pp-test-exclusion-secret"), "Private data leaked into /ask.");

    // Revoking the page consent 404s immediately and leaves search untouched.
    const revokeResult = await setPublicPageConsent(ids.both, userId, false);
    assert(revokeResult.publicPage === false, "Revoke must report the page as not public.");
    assert((await getPublicProfile(ids.both)) === null, "Page must be unavailable immediately after page-consent revocation.");
    result = await ask();
    assert(byId(ids.both) && byId(ids.both)?.profilePath === undefined, "After page revocation the profile must stay searchable without a profilePath.");
    assert((await prisma.consentRecord.count({ where: { profileId: ids.both, type: "DIRECTORY_SEARCH", revokedAt: null } })) === 1, "Page revocation must not touch search consent.");
    // Re-grant restores it; revoking search consent hides the page too.
    assert((await setPublicPageConsent(ids.both, userId, true)).publicPage === true && (await getPublicProfile(ids.both)), "Re-granting must restore the page.");
    assert((await prisma.consentRecord.count({ where: { profileId: ids.both, type: "PUBLIC_PROFILE_PAGE", revokedAt: null } })) === 1, "Granting twice must not duplicate consent records.");
    await prisma.consentRecord.updateMany({ where: { profileId: ids.both, type: "DIRECTORY_SEARCH" }, data: { revokedAt: new Date() } });
    assert((await getPublicProfile(ids.both)) === null, "Page must be unavailable immediately after search-consent revocation.");
    // Grant is refused for unpublished profiles and non-owners.
    let refused = false; try { await setPublicPageConsent(ids.draft, userId, true); } catch { refused = true; }
    assert(refused, "Granting page consent for a profile the user does not own must fail.");
    await prisma.profileOwner.create({ data: { userId, profileId: ids.hidden, role: "OWNER" } });
    refused = false; try { await setPublicPageConsent(ids.hidden, userId, true); } catch { refused = true; }
    assert(refused, "Granting page consent for a hidden profile must fail.");
    // Real publish path: page consent is separate, opt-in, and never revoked implicitly by republishing.
    await prisma.user.create({ data: { id: pubUserId, name: "pp-test publisher", email: "pp-test-publisher@ask-higher.local" } });
    const draft = { type: "PERSON", displayName: "pp-test publisher", identity: "pp-test identity", capabilities: [{ id: "pp-test-pubskill", label: "pp-test-pubskill", source: "custom", originalText: "pp-test-pubskill" }], interests: [], projects: [], projectDetails: [], selectedProjects: [], createdProjects: [], customProjectDraft: "", capabilitiesText: "", interestsText: "", asks: [], timezone: "UTC", contacts: [], contactPreference: "INTRO_REQUESTS", links: [], exclusions: [], claimed: true, published: false, status: "DRAFT", capabilityRefined: false, skippedOptionalSteps: [] } as unknown as Parameters<typeof publishProfile>[0];
    const first = await publishProfile(draft, draft, pubUserId);
    assert(first.publicPage === false && (await getPublicProfile(first.id)) === null, "Publishing without the page checkbox must not create a public page.");
    assert((await prisma.consentRecord.count({ where: { profileId: first.id, type: "DIRECTORY_SEARCH", revokedAt: null } })) === 1 && (await prisma.consentRecord.count({ where: { profileId: first.id, type: "PUBLIC_PROFILE_PAGE" } })) === 0, "Search consent only; no page consent record.");
    const second = await publishProfile(draft, draft, pubUserId, { publicPage: true });
    assert(second.id === first.id && second.publicPage === true && (await getPublicProfile(first.id)), "Publishing with the page checkbox must make the page public.");
    await publishProfile(draft, draft, pubUserId);
    assert((await getPublicProfile(first.id)) && (await prisma.consentRecord.count({ where: { profileId: first.id, type: "PUBLIC_PROFILE_PAGE", revokedAt: null } })) === 1, "Republishing without the checkbox must not revoke or duplicate page consent.");
    console.log("Public page DB invariants passed: both-consent visible; v1-only, page-only, draft, hidden, deleted, revoked, nonexistent and malformed unavailable; /ask independence and profilePath; immediate revocation; privacy.");
  } finally {
    await cleanup();
    await prisma.$disconnect();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
