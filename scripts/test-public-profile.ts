import { readFileSync } from "node:fs";
import { profileStateCopy } from "@/lib/copy";
import { publicProfileMetadata, toPublicProfile, type PublicProfileRow } from "@/lib/public-profile";

function assert(condition: unknown, message: string): asserts condition { if (!condition) throw new Error(message); }

const row = (overrides: Partial<PublicProfileRow> = {}): PublicProfileRow => ({
  id: "p1", type: "PERSON", status: "PUBLISHED", deletedAt: null, displayName: "Test Person", identityText: "Designer exploring physical computing", timezone: "America/New_York", contactPreference: "BOTH",
  consents: [{ type: "DIRECTORY_SEARCH", revokedAt: null }],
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
for (const needle of ['status: "PUBLISHED"', "deletedAt: null", 'type: "DIRECTORY_SEARCH", revokedAt: null', 'visibility: "PUBLIC"', 'type: "PERSON"']) assert(query.includes(needle), `Public query is missing filter: ${needle}`);

// COB-710 copy.
assert(profileStateCopy.unsavedNote.startsWith("Not saved to Ask Higher yet."), "Unsaved state copy missing.");
assert(/private draft/i.test(profileStateCopy.privateDraftNote), "Private draft copy missing.");
assert(profileStateCopy.signInButton === "Sign in to save this profile", "Sign-in button copy changed.");
const join = readFileSync("components/join-experience.tsx", "utf8");
assert(!join.includes("Claim this profile") && !join.includes("Send claim link"), "Old claim copy still present.");
assert(join.includes("profileStateCopy.signInButton") && join.includes("profileStateCopy.unsavedNote"), "Join flow must use the state copy.");
assert(/anyone (with|who has) the link/i.test(profileStateCopy.consentLabel), "Consent label must say anyone with the link can view the page.");
assert(/anyone who has the link can view/i.test(profileStateCopy.publicLinkNote) && /private/i.test(profileStateCopy.publicLinkNote), "Public-link note must state link visibility and private contacts.");
assert(join.includes("profileStateCopy.consentLabel") && join.includes("profileStateCopy.publicLinkNote") && !join.includes("happy for this profile to be searchable.</span>"), "Publish step must use the updated consent copy.");
assert(join.includes("directoryConsent: consent") && join.includes("disabled={!consent"), "Consent must remain an explicit checkbox gating Publish.");
const page = readFileSync("app/p/[id]/page.tsx", "utf8");
assert(page.includes('export const dynamic = "force-dynamic"'), "Public page must stay dynamic so revocation takes effect immediately.");
assert(/index: false/.test(readFileSync("lib/public-profile.ts", "utf8")), "Public pages must stay noindex.");
console.log("Public profile visibility, private-contact exclusion, metadata, query filter and draft-state copy invariants passed.");
