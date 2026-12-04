import { postScope } from "@/lib/client-scope";
import { fileResponse } from "@/lib/file-response";
import { NextRequest } from "next/server";
import { canOpen } from "@/lib/access";
import { currentAccount } from "@/lib/account";
import { CLIENT_VISIBLE_STATUSES, type PostStatus } from "@/lib/content";
import { prisma } from "@/lib/prisma";
import { activeReviewLink } from "@/lib/review-link";
import { getSession } from "@/lib/session";

// Serves a post image to signed-in staff, or to the matching client through their review link.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const media = await prisma.postMedia.findUnique({
    where: { id },
    include: { post: { select: { clientId: true, status: true } } },
  });

  const token = request.nextUrl.searchParams.get("t");
  let allowed = false;
  if (media && token) {
    const link = await activeReviewLink(token);
    allowed = link?.clientId === media.post.clientId && CLIENT_VISIBLE_STATUSES.includes(media.post.status as PostStatus);
  }
  if (media && !allowed) {
    const session = await getSession();
    const account = session?.userId ? await currentAccount(session) : null;
    allowed = Boolean(account && (await canOpen(account.role, "content")) && (await prisma.socialPost.count({ where: { id: media.postId, AND: [postScope(account)] } })));
  }
  // One answer for "missing" and "not yours", so ids can't be probed.
  if (!media || !allowed) return new Response("Not found", { status: 404 });

  return fileResponse(request, media.data, { mime: media.mimeType, name: media.fileName, cache: "private, max-age=300" });
}
