import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicProfileView } from "@/components/public-profile";
import { getPublicProfile } from "@/lib/public-profile-query";
import { publicProfileMetadata } from "@/lib/public-profile";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return publicProfileMetadata(await getPublicProfile(id));
}

export default async function PublicProfilePage({ params }: Props) {
  const { id } = await params;
  const profile = await getPublicProfile(id);
  // Same response for missing, draft, hidden, deleted and unconsented profiles.
  if (!profile) notFound();
  return <PublicProfileView profile={profile} />;
}
