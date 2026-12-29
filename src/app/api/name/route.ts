import { saveName } from "@/lib/auth/actions";

/** A name still being typed as Edit profile closes. A page on its way out can only post plain text and can't hear back. */
export async function POST(request: Request) {
  // Only from this site's own pages.
  if (request.headers.get("sec-fetch-site") !== "same-origin") return new Response(null, { status: 403 });
  const { error } = await saveName((await request.text()).slice(0, 200));
  return new Response(null, { status: error ? 400 : 204 });
}
