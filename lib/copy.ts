// Draft/claim/publish state copy (COB-710). Kept in one place so tests can pin the wording.
export const profileStateCopy = {
  unsavedNote: "Not saved to Ask Higher yet. Sign in to save it as a private draft. Nobody can find it until you publish.",
  signInButton: "Sign in to save this profile",
  signInTitle: "Sign in to save your profile.",
  signInIntro: "Not saved to Ask Higher yet. Sign in to keep this as a private draft. It stays private until you make it discoverable in one last step.",
  sendLinkButton: "Send sign-in link",
  privateDraftNote: "Saved as a private draft. Not discoverable until you give consent and publish.",
  consentLabel: "I’m happy for this profile to be searchable, and for anyone with the link to view its public page.",
  publicLinkNote: "Once published, your profile gets a public page. Anyone who has the link can view it. It isn’t listed by search engines. Contact details you marked private are never shown. You can hide or delete the profile at any time.",
} as const;
