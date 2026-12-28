import { NextResponse } from "next/server";
import { getFacePhoto } from "@/lib/friends/server";
import { sniffImageType } from "@/lib/photo-validate";

/** Someone's profile photo, for signed-in people only. The address changes when the photo does, so it can be kept. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const photo = await getFacePhoto(Number((await params).id));
  const type = photo && sniffImageType(photo);
  if (!photo || !type) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return new Response(new Uint8Array(photo), { headers: { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=31536000, immutable" } });
}
