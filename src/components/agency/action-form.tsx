"use client";

import { useActionState, useId } from "react";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export type FormResult = { error?: string; ok?: boolean; message?: string } | undefined;

export type FieldSpec = {
  name: string;
  label: string;
  type?: "text" | "number" | "date" | "datetime-local" | "time" | "email" | "password" | "file" | "textarea" | "select";
  options?: [string, string][]; // value, label
  defaultValue?: string | number;
  required?: boolean;
  placeholder?: string;
  accept?: string;
  wide?: boolean;
};

/**
 * A form described as data, bound to a server action. Typed values survive errors. With
 * `resetKey`, the form clears whenever that value changes (e.g. the number of saved rows).
 */
export function ActionForm({
  action,
  fields,
  submit,
  resetKey,
}: {
  action: (state: FormResult, formData: FormData) => Promise<FormResult>;
  fields: FieldSpec[];
  submit: string;
  resetKey?: string | number;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  // Several forms can share a page, so field ids are made unique to each.
  const prefix = useId();
  return (
    <form action={formAction} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div key={resetKey} className="grid gap-4 sm:grid-cols-2">
        {fields.map((f) => {
          const id = `${prefix}${f.name}`;
          const common = { id, name: f.name, required: f.required, defaultValue: f.defaultValue, placeholder: f.placeholder };
          return (
            <div key={f.name} className={cn("space-y-2", (f.wide || f.type === "textarea") && "sm:col-span-2")}>
              <Label htmlFor={id}>{f.label}</Label>
              {f.type === "textarea" ? (
                <Textarea {...common} rows={4} />
              ) : f.type === "select" ? (
                <select {...common} className={selectClass}>
                  {f.options?.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              ) : f.type === "file" ? (
                <input id={id} name={f.name} type="file" required={f.required} accept={f.accept} className="block max-w-full text-sm file:mr-3 file:cursor-pointer file:rounded-full file:border file:border-input file:bg-card file:px-4 file:py-1.5 file:text-sm" />
              ) : (
                <Input {...common} type={f.type ?? "text"} step={f.type === "number" ? "any" : undefined} min={f.type === "number" ? 0 : undefined} autoComplete={f.type === "password" ? "new-password" : undefined} />
              )}
            </div>
          );
        })}
      </div>
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-success">{state.message ?? "Saved."}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : submit}</Button>
    </form>
  );
}
