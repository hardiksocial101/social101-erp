"use server";

import { revalidatePath } from "next/cache";
import { record } from "@/lib/audit";
import { requireRole } from "@/lib/dal";
import { protectEverything } from "@/lib/data-key";

type State = { error?: string; ok?: boolean; message?: string } | undefined;

export async function encryptData(_s: State, formData: FormData): Promise<State> {
  const session = await requireRole(["ADMIN"]);
  if (formData.get("saved") !== "on") return { error: "First confirm that you've saved the key and have a database backup." };
  const result = await protectEverything();
  if ("error" in result) return { error: result.error };
  await record(session, "SETTINGS", `Encrypted data under the data key (${result.changed} items rewritten)`, { alert: true });
  revalidatePath("/settings", "layout");
  return { ok: true, message: result.changed ? `Done. ${result.changed} items were encrypted.` : "Everything was already encrypted." };
}
