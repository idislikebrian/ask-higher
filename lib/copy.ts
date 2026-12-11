// Draft/claim/publish state copy (COB-710). Kept in one place so tests can pin the wording.
export const profileStateCopy = {
  unsavedNote: "Not saved to Ask Higher yet. Sign in to save it as a private draft. Nobody can find it until you publish.",
  signInButton: "Sign in to save this profile",
  signInTitle: "Sign in to save your profile.",
  signInIntro: "Not saved to Ask Higher yet. Sign in to keep this as a private draft. It stays private until you make it discoverable in one last step.",
  sendLinkButton: "Send sign-in link",
  privateDraftNote: "Saved as a private draft. Not discoverable until you give consent and publish.",
  consentLabel: "I’m happy for this profile to be searchable.",
  publicPageLabel: "Also give this profile a public page that anyone with the link can view.",
  publicLinkNote: "Optional. A public page is a separate choice from search. Anyone who has the link can view it. We ask search engines not to list it, but that isn’t a guarantee. Contact details you marked private are never shown. You can turn it off at any time.",
  ownerPageOffNote: "Your public page is off. Turning it on lets anyone who has the link view your profile. We ask search engines not to list it, but that isn’t a guarantee. Private contact details are never shown, and you can turn it off at any time. This doesn’t change whether you appear in search.",
  ownerPageOnNote: "Your public page is on. Anyone who has the link can view it. Turning it off makes the link stop working right away. It doesn’t change whether you appear in search.",
  ownerPageEnable: "Turn on public page",
  ownerPageDisable: "Turn off public page",
  ownerPageCheckbox: "I understand anyone with the link can view my public page.",
} as const;
