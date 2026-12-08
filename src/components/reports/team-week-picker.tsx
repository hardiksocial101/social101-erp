"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Props = { people: { id: string; name: string }[]; person: string; week: string; prev: string; next: string | null };

/** Choose whose week to look at, and step back and forth a week at a time. */
export function TeamWeekPicker({ people, person, week, prev, next }: Props) {
  const router = useRouter();
  const href = (p: string, w: string) => `/reports?tab=team&person=${encodeURIComponent(p)}&week=${w}`;
  const items = Object.fromEntries(people.map((p) => [p.id, p.name]));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select items={items} value={person} onValueChange={(v) => v && router.push(href(String(v), week))}>
        <SelectTrigger className="w-56" aria-label="Person">
          <SelectValue placeholder="Choose a person" />
        </SelectTrigger>
        <SelectContent>
          {people.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button variant="outline" size="sm" render={<Link href={href(person, prev)} />} nativeButton={false}>
        <ChevronLeft aria-hidden /> Previous week
      </Button>
      {next && (
        <Button variant="outline" size="sm" render={<Link href={href(person, next)} />} nativeButton={false}>
          Next week <ChevronRight aria-hidden />
        </Button>
      )}
    </div>
  );
}
