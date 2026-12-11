"use client";

import { useState } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import type { PublicProfile } from "@/lib/public-profile";

export function CopyProfileLink({ path }: { path?: string } = {}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const copy = async () => {
    try { await navigator.clipboard.writeText(path ? new URL(path, window.location.origin).toString() : window.location.href); setState("copied"); } catch { setState("failed"); }
    window.setTimeout(() => setState("idle"), 2500);
  };
  return <button type="button" className="outline-button" onClick={copy} aria-live="polite">{state === "copied" ? "Link copied" : state === "failed" ? "Copy failed — copy from the address bar" : "Copy profile link"}</button>;
}

function Section({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return <section className="preview-section"><div className="section-heading"><p className="text-xs font-bold tracking-[0.18em] text-[var(--muted)]">{title}</p></div>{items.length ? <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="empty-preview">{empty}</p>}</section>;
}

function contactHref(method: string, value: string) { if (/^https?:\/\//i.test(value)) return value; const handle = value.replace(/^@/, ""); if (method === "Telegram") return `https://t.me/${handle}`; if (method === "X") return `https://x.com/${handle}`; if (method === "Email") return `mailto:${value}`; return undefined; }

export function PublicProfileView({ profile }: { profile: PublicProfile }) {
  const projects = profile.projects.map((project) => (project.role ? `${project.name} · ${project.role}` : project.name));
  const asks = profile.asks.map((ask) => `${ask.type}: ${ask.detail} · ${ask.urgency}`);
  return <main className="min-h-screen px-5 pb-16 sm:px-10"><SiteHeader variant="ask" />
    <div className="preview-wrap fade-in">
      <div className="preview-top"><p className="text-xs font-bold tracking-[0.18em] text-[var(--muted)]">PUBLIC PROFILE</p></div>
      <h1 className="preview-name">{profile.displayName}</h1>
      <p className="preview-identity">{profile.identity}</p>
      {profile.timezone && <p className="ask-contact-note">Timezone: {profile.timezone}</p>}
      <div className="preview-grid">
        <Section title="Building" items={projects} empty="No projects shared yet." />
        <Section title="Can help with" items={profile.capabilities} empty="No capabilities shared yet." />
        <Section title="Looking for" items={asks} empty="No open asks right now." />
        <Section title="Interested in" items={profile.interests} empty="No interests shared yet." />
      </div>
      {profile.contacts.length > 0 ? <div className="ask-contact">{profile.contacts.map((contact) => { const href = contactHref(contact.method, contact.value); return href ? <a key={`${contact.method}-${contact.value}`} className="text-button" href={href} target="_blank" rel="noreferrer">{contact.method} <span aria-hidden>↗</span></a> : <span key={`${contact.method}-${contact.value}`} className="text-sm font-semibold">{contact.method}: {contact.value}</span>; })}</div>
        : profile.contactPreference === "INTRO_REQUESTS" || profile.contactPreference === "BOTH" ? <p className="ask-contact-note">Open to intro requests.</p> : null}
      <div className="preview-actions"><CopyProfileLink /><Link href="/ask" className="text-button">Ask the network</Link></div>
    </div></main>;
}

export function UnavailableProfile() {
  return <main className="min-h-screen px-5 pb-16 sm:px-10"><SiteHeader variant="ask" /><div className="question-wrap"><p className="text-xs font-bold tracking-[0.18em] text-[var(--muted)]">NOT AVAILABLE</p><h1 className="question-title">This profile isn’t available.</h1><p className="question-copy">It may not exist, or it isn’t shared publicly.</p><Link href="/ask" className="primary mt-10">Ask the network <span aria-hidden>↗</span></Link></div></main>;
}
