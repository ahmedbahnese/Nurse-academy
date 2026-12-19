// Serves the PWA app icons (Batch 17). The PNG bytes live base64 in
// lib/app-icons.ts because binary files cannot go through the GitHub
// snapshot push; the URLs stay stable for the manifest and iOS.

import { APP_ICONS } from "@/lib/app-icons";

export function generateStaticParams() {
  return Object.keys(APP_ICONS).map((name) => ({ name }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const base64 = APP_ICONS[name];
  if (!base64) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(base64, "base64"), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=31536000, immutable"
    }
  });
}
