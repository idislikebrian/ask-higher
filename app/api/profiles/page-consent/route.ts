import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth-server";
import { setPublicPageConsent } from "@/lib/persistence/publish";

// Grants or revokes ONLY the PUBLIC_PROFILE_PAGE consent. Search consent is never touched here.
export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const body = await request.json() as { profileId?: unknown; granted?: unknown };
    if (typeof body.profileId !== "string" || typeof body.granted !== "boolean") return NextResponse.json({ error: "A profileId and boolean granted are required." }, { status: 400 });
    return NextResponse.json(await setPublicPageConsent(body.profileId, session.user.id, body.granted));
  } catch (error) {
    if (error instanceof Error && error.message === "Authentication is required.") return NextResponse.json({ error: error.message }, { status: 401 });
    if (error instanceof Error && error.message === "You do not own this profile.") return NextResponse.json({ error: error.message }, { status: 403 });
    if (error instanceof Error && error.message.startsWith("Publish the profile")) return NextResponse.json({ error: error.message }, { status: 409 });
    return NextResponse.json({ error: "Public page setting could not be saved." }, { status: 500 });
  }
}
