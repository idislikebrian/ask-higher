import { readFileSync } from "node:fs";
import { isProfileDiscoverable, isPublicPageVisible } from "@/lib/persistence/discoverability";
import { profileStateCopy } from "@/lib/copy";
import { publicProfileMetadata, toPublicProfile, type PublicProfileRow } from "@/lib/public-profile";

function assert(condition: unknown, message: string): asserts condition { if (!condition) throw new Error(message); }

const row = (overrides: Partial<PublicProfileRow> = {}): PublicProfileRow => ({
  id: "p1", type: "PERSON", status: "PUBLISHED", deletedAt: null, displayName: "Test Person", identityText: "Designer exploring physical computing", timezone: "America/New_York", contactPreference: "BOTH",
  consents: [{ type: "DIRECTORY_SEARCH", revokedAt: null }, { type: "PUBLIC_PROFILE_PAGE", revokedAt: null }],
  skills: [{ skill: { canonicalName: "Product design" }, originalText: null }],
  interests: [{ interest: { canonicalName: "Hardware" }, originalText: null }],
  asks: [{ type: "DEVELOPER", detail: "Need help with firmware", urgency: "ACTIVELY_LOOKING", status: "ACTIVE" }, { type: "FUNDING", detail: "Old ask", urgency: "EXPLORING", status: "FULFILLED" }],
  contacts: [{ type: "TELEGRAM", value: "@public", visibility: "PUBLIC" }, { type: "EMAIL", value: "secret@example.test", visibility: "PRIVATE" }],
  personProjectRelationships: [
    { status: "ACTIVE", role: "Designer", originalRoleText: null, projectProfile: { displayName: "Lamp", identityText: "A lamp", status: "PUBLISHED", deletedAt: null } },
    { status: "INACTIVE", role: null, originalRoleText: null, projectProfile: { displayName: "Old project", identityText: null, status: "PUBLISHED", deletedAt: null } },
    { status: "ACTIVE", role: null, originalRoleText: null, projectProfile: { displayName: "Hidden project", identityText: null, status: "HIDDEN", deletedAt: null } },
  ],
  ...overrides,
});

const visible = toPublicProfile(row());
assert(visible, "Published + consented profile must be visible.");
assert(visible.capabilities.join() === "Product design" && visible.interests.join() === "Hardware", "Capabilities and interests must be shown.");
assert(visible.asks.length === 1 && visible.asks[0].type === "Developer" && visible.asks[0].urgency === "Actively looking", "Only ACTIVE asks with labels must be shown.");
assert(visible.projects.length === 1 && visible.projects[0].name === "Lamp" && visible.projects[0].role === "Designer", "Only active, published projects must be shown.");
assert(visible.contacts.length === 1 && visible.contacts[0].value === "@public", "Only PUBLIC contacts must be shown.");
assert(!JSON.stringify(visible).includes("secret@example.test"), "Private contact leaked.");

assert(toPublicProfile(row({ status: "DRAFT" })) === null, "Drafts must not be public.");
assert(toPublicProfile(row({ status: "HIDDEN" })) === null, "Hidden profiles must not be public.");
assert(toPublicProfile(row({ deletedAt: new Date() })) === null, "Deleted profiles must not be public.");
assert(toPublicProfile(row({ consents: [] })) === null, "Profiles without consent must not be public.");
const SEARCH = { type: "DIRECTORY_SEARCH", revokedAt: null as Date | null };
const PAGE = { type: "PUBLIC_PROFILE_PAGE", revokedAt: null as Date | null };
assert(toPublicProfile(row({ consents: [SEARCH] })) === null, "v1-only (search consent, no page consent) must not be public.");
assert(toPublicProfile(row({ consents: [PAGE] })) === null, "Page consent without search consent must not be public.");
assert(toPublicProfile(row({ consents: [SEARCH, PAGE] })), "Both consents active must be public.");
assert(toPublicProfile(row({ consents: [SEARCH, { ...PAGE, revokedAt: new Date() }] })) === null, "Revoked page consent must hide the page.");
assert(toPublicProfile(row({ consents: [{ ...SEARCH, revokedAt: new Date() }, PAGE] })) === null, "Revoked search consent must hide the page.");
assert(toPublicProfile(row({ consents: [SEARCH, { ...PAGE, revokedAt: new Date() }, PAGE] })), "A fresh page consent after a revoked one must restore visibility.");
assert(toPublicProfile(row({ status: "HIDDEN", consents: [SEARCH, PAGE] })) === null && toPublicProfile(row({ deletedAt: new Date(), consents: [SEARCH, PAGE] })) === null, "Both consents do not override hidden or deleted.");
// Search stays independent of page consent: /ask discoverability depends on DIRECTORY_SEARCH only.
const discoverable = (consents: PublicProfileRow["consents"]) => isProfileDiscoverable({ status: "PUBLISHED", deletedAt: null, identityText: "x", capabilityCount: 1, hasActiveDirectoryConsent: consents.some((c) => c.type === "DIRECTORY_SEARCH" && !c.revokedAt) });
assert(discoverable([SEARCH]) && !discoverable([PAGE]) && discoverable([SEARCH, PAGE]), "Search discoverability must depend on DIRECTORY_SEARCH only.");
const pageVisible = (consents: PublicProfileRow["consents"]) => isPublicPageVisible({ status: "PUBLISHED", deletedAt: null, identityText: "x", capabilityCount: 1, hasActiveDirectoryConsent: consents.some((c) => c.type === "DIRECTORY_SEARCH" && !c.revokedAt), hasActivePublicPageConsent: consents.some((c) => c.type === "PUBLIC_PROFILE_PAGE" && !c.revokedAt) });
assert(!pageVisible([SEARCH]) && !pageVisible([PAGE]) && pageVisible([SEARCH, PAGE]), "isPublicPageVisible needs both consents.");
assert(toPublicProfile(row({ consents: [{ type: "DIRECTORY_SEARCH", revokedAt: new Date() }] })) === null, "Withdrawn consent must hide the profile.");
assert(toPublicProfile(row({ type: "PROJECT" })) === null, "Only PERSON profiles have public pages.");
assert(toPublicProfile(row({ skills: [] })) === null, "Profiles failing the directory minimum must not be public.");

assert(toPublicProfile(row({ contactPreference: "INTRO_REQUESTS" }))?.contacts.length === 0, "Contacts must be hidden unless direct contact is allowed.");
assert(toPublicProfile(row({ contactPreference: "NOT_AVAILABLE" }))?.contacts.length === 0, "Contacts must be hidden when not available.");
const empty = toPublicProfile(row({ asks: [], personProjectRelationships: [], interests: [], contacts: [] }));
assert(empty && empty.asks.length === 0 && empty.projects.length === 0, "Empty sections must be representable.");

const unavailable = publicProfileMetadata(null);
assert(unavailable.robots.index === false && !unavailable.title.includes("Test Person"), "Unavailable metadata must be generic and noindex.");
const meta = publicProfileMetadata(visible);
assert(meta.robots.index === false && meta.title.includes("Test Person"), "Public metadata must be noindex with a title.");

// Query-level filter (not only UI): the query must constrain on status, deletion and consent.
const query = readFileSync("lib/public-profile-query.ts", "utf8");
for (const needle of ['status: "PUBLISHED"', "deletedAt: null", 'type: "DIRECTORY_SEARCH", revokedAt: null', 'type: "PUBLIC_PROFILE_PAGE", revokedAt: null', 'visibility: "PUBLIC"', 'type: "PERSON"']) assert(query.includes(needle), `Public query is missing filter: ${needle}`);

// COB-710 copy.
assert(profileStateCopy.unsavedNote.startsWith("Not saved to Ask Higher yet."), "Unsaved state copy missing.");
assert(/private draft/i.test(profileStateCopy.privateDraftNote), "Private draft copy missing.");
assert(profileStateCopy.signInButton === "Sign in to save this profile", "Sign-in button copy changed.");
const join = readFileSync("components/join-experience.tsx", "utf8");
assert(!join.includes("Claim this profile") && !join.includes("Send claim link"), "Old claim copy still present.");
assert(join.includes("profileStateCopy.signInButton") && join.includes("profileStateCopy.unsavedNote"), "Join flow must use the state copy.");
assert(profileStateCopy.consentLabel === "I’m happy for this profile to be searchable.", "Search consent label must not change meaning.");
assert(/anyone with the link can view/i.test(profileStateCopy.publicPageLabel), "Public-page label must say anyone with the link can view the page.");
const searchEngineCopy = [profileStateCopy.publicLinkNote, profileStateCopy.ownerPageOffNote];
assert(searchEngineCopy.every((text) => /we ask search engines not to list it/i.test(text) && /isn’t a guarantee/i.test(text) && !/isn’t listed by search engines/i.test(text)), "Public-page copy must say we ask search engines not to list it, without guaranteeing it.");
assert(/private/i.test(profileStateCopy.ownerPageOffNote) && /turn it off at any time/i.test(profileStateCopy.ownerPageOffNote), "Owner opt-in copy must cover private contacts and revocation.");
assert(/right away/i.test(profileStateCopy.ownerPageOnNote), "Owner on-state copy must say turning off is immediate.");
assert(/anyone who has the link can view/i.test(profileStateCopy.publicLinkNote) && /private/i.test(profileStateCopy.publicLinkNote), "Public-link note must state link visibility and private contacts.");
assert(join.includes("profileStateCopy.consentLabel") && join.includes("profileStateCopy.publicPageLabel") && join.includes("profileStateCopy.publicLinkNote"), "Publish step must use the consent copy.");
assert(join.includes("useState(false); const [pageConsent, setPageConsent] = useState(false)"), "Public-page checkbox must be unchecked by default.");
assert(join.includes("publicPageConsent: pageConsent") && join.includes("directoryConsent: consent"), "Search and page consent must be sent separately.");
assert(join.includes("disabled={!consent ||") && !join.includes("disabled={!consent || !pageConsent"), "Only search consent gates Publish; page consent is optional.");
assert(join.includes("draft.publicPage === true"), "Owner view/copy controls must require publicPage.");
const ask = readFileSync("app/api/ask/route.ts", "utf8");
assert(ask.includes("isPublicPageVisible") && ask.includes("pageVisible.has(match.profileId)") && !ask.includes("match.profileType === \"PERSON\" ? { ...match, profilePath"), "profilePath must be set only for public-page-visible profiles.");
const pageRoute = readFileSync("app/api/profiles/page-consent/route.ts", "utf8");
assert(pageRoute.includes("setPublicPageConsent") && !pageRoute.includes("DIRECTORY_SEARCH"), "Page consent route must not touch search consent.");
const publish = readFileSync("lib/persistence/publish.ts", "utf8");
const fn = publish.slice(publish.indexOf("export async function setPublicPageConsent"), publish.indexOf("export async function deleteOwnedProfile"));
assert(fn.includes("PUBLIC_PROFILE_PAGE") && !/consentRecord\.(create|updateMany)\([^)]*DIRECTORY_SEARCH/.test(fn), "setPublicPageConsent must only write PUBLIC_PROFILE_PAGE records.");
assert(join.includes("directoryConsent: consent") && join.includes("disabled={!consent"), "Consent must remain an explicit checkbox gating Publish.");
const page = readFileSync("app/p/[id]/page.tsx", "utf8");
assert(page.includes('export const dynamic = "force-dynamic"'), "Public page must stay dynamic so revocation takes effect immediately.");
assert(/index: false/.test(readFileSync("lib/public-profile.ts", "utf8")), "Public pages must stay noindex.");
console.log("Public profile visibility, private-contact exclusion, metadata, query filter and draft-state copy invariants passed.");
