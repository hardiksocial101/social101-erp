import { selectClass } from "@/components/agency/ui";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { JOB_LABEL, JobRole } from "@/lib/agency";
import { humanize } from "@/lib/utils";
import { TaskNature } from "@/lib/work-tags";

export function TagFields({ nature = "", jobRole = "", tags = "" }: { nature?: string; jobRole?: string; tags?: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="space-y-2">
        <Label htmlFor="nature">Nature of work</Label>
        <select id="nature" name="nature" defaultValue={nature} className={selectClass}>
          <option value="">Not set</option>
          {TaskNature.map((n) => <option key={n} value={n}>{humanize(n)}</option>)}
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="jobRole">Role needed</Label>
        <select id="jobRole" name="jobRole" defaultValue={jobRole} className={selectClass}>
          <option value="">Any</option>
          {JobRole.map((r) => <option key={r} value={r}>{JOB_LABEL[r]}</option>)}
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="tags">Tags (comma separated)</Label>
        <Input id="tags" name="tags" defaultValue={tags} placeholder="diwali, urgent-client" />
      </div>
    </div>
  );
}
