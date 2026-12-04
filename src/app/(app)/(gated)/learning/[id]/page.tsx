import Link from "next/link";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { deleteModule, moveLessonUp, removeLesson, saveLesson, saveModule, setLessonDone, setPublished } from "@/app/actions/learning";
import { ActionForm } from "@/components/agency/action-form";
import { ProgressBar } from "@/components/agency/ui";
import { lessonFields, moduleFields } from "@/components/learning/module-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileLink } from "@/components/viewer/file-link";
import { MediaFrame } from "@/components/viewer/media-frame";
import { requireModule } from "@/lib/access";
import { canManageLearning, forRole, LEARNING_LABEL } from "@/lib/learning";
import { viewOf } from "@/lib/media";
import { prisma } from "@/lib/prisma";

export default async function ModulePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireModule("learning");
  const manage = canManageLearning(session.role);
  const me = await prisma.employee.findUniqueOrThrow({ where: { id: session.employeeId }, select: { jobRole: true } });
  const { id } = await params;
  const m = await prisma.learningModule.findFirst({
    where: { id, ...(!manage && forRole(me.jobRole)) },
    // File contents are never loaded here; the browser fetches each one when opened.
    include: {
      lessons: {
        orderBy: { position: "asc" },
        select: { id: true, title: true, body: true, videoUrl: true, linkUrl: true, fileName: true, mimeType: true, progress: { where: { employeeId: session.employeeId } } },
      },
    },
  });
  if (!m) notFound();
  const done = m.lessons.filter((l) => l.progress.length).length;
  const forMe = m.published && (!m.jobRole || m.jobRole === me.jobRole);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href="/learning" className="eyebrow hover:underline">Learning · {LEARNING_LABEL[m.category]}</Link>
        <h1 className="page-title mt-1 break-words">{m.title}</h1>
        <p className="mt-1 flex flex-wrap items-center gap-2">
          {m.required && <Badge>Required</Badge>}
          {!m.published && <Badge variant="outline">Draft, only managers can see it</Badge>}
        </p>
        {m.summary && <p className="mt-2 text-sm break-words whitespace-pre-wrap text-neutral-600">{m.summary}</p>}
        {forMe && m.lessons.length > 0 && <div className="mt-3 space-y-1"><p className="text-xs text-neutral-500">{done} of {m.lessons.length} lessons done</p><ProgressBar done={done} total={m.lessons.length} /></div>}
      </div>

      {manage && (
        <div className="flex flex-wrap items-center gap-3">
          <form action={setPublished.bind(null, m.id, !m.published)}><Button type="submit" size="sm" variant={m.published ? "outline" : "default"} disabled={!m.published && m.lessons.length === 0}>{m.published ? "Unpublish" : "Publish to the team"}</Button></form>
          {!m.published && m.lessons.length === 0 && <span className="text-xs text-neutral-500">Add a lesson first.</span>}
        </div>
      )}

      {m.lessons.length === 0 && <p className="text-sm text-neutral-500">No lessons yet.</p>}
      {m.lessons.map((l, i) => {
        const video = l.videoUrl ? viewOf(l.videoUrl) : null;
        const finished = l.progress.length > 0;
        return (
          <Card key={l.id}>
            <CardHeader><CardTitle className="flex items-center gap-2">{finished && <Check className="size-4 text-success" aria-label="Done" />}{i + 1}. {l.title}</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              {video && <div className="aspect-video w-full overflow-hidden rounded-xl border"><MediaFrame view={video} title={l.title} /></div>}
              {l.videoUrl && !video && <a href={l.videoUrl} target="_blank" rel="noreferrer noopener" className="block font-semibold break-all text-primary hover:underline">Watch the video</a>}
              {l.body && <p className="leading-relaxed break-words whitespace-pre-wrap">{l.body}</p>}
              {l.fileName && <FileLink href={`/api/lessons/${l.id}`} mime={l.mimeType} name={l.fileName} className="block font-semibold text-primary hover:underline">Open {l.fileName}</FileLink>}
              {l.linkUrl && <FileLink href={l.linkUrl} name={l.title} className="block font-semibold break-all text-primary hover:underline">{l.linkUrl}</FileLink>}
              {forMe && (
                <form action={setLessonDone.bind(null, l.id, !finished)}><Button type="submit" size="sm" variant={finished ? "ghost" : "outline"}>{finished ? "Mark as not done" : "Mark as done"}</Button></form>
              )}
              {manage && (
                <details>
                  <summary className="cursor-pointer text-xs text-neutral-500">Edit this lesson</summary>
                  <div className="mt-3 space-y-3 border-t pt-3">
                    <ActionForm action={saveLesson.bind(null, m.id, l.id)} submit="Save lesson" fields={lessonFields(l)} />
                    <div className="flex gap-2">
                      {i > 0 && <form action={moveLessonUp.bind(null, m.id, l.id)}><Button type="submit" size="sm" variant="outline">Move up</Button></form>}
                      <form action={removeLesson.bind(null, m.id, l.id)}><Button type="submit" size="sm" variant="ghost">Remove lesson</Button></form>
                    </div>
                  </div>
                </details>
              )}
            </CardContent>
          </Card>
        );
      })}

      {manage && (
        <>
          <Card>
            <CardHeader><CardTitle>Add a lesson</CardTitle></CardHeader>
            <CardContent><ActionForm action={saveLesson.bind(null, m.id, null)} submit="Add lesson" resetKey={m.lessons.length} fields={lessonFields()} /></CardContent>
          </Card>
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-primary">Module settings</summary>
            <Card className="mt-3">
              <CardContent className="space-y-3">
                <ActionForm action={saveModule.bind(null, m.id)} submit="Save module" fields={moduleFields(m)} />
                <form action={deleteModule.bind(null, m.id)}><Button type="submit" size="sm" variant="ghost">Delete this module and its lessons</Button></form>
              </CardContent>
            </Card>
          </details>
        </>
      )}
    </div>
  );
}
