import type { Role } from "@/lib/session";

export const ASSET_CATEGORIES = {
  LAPTOP: "Laptop / computer",
  PHONE: "Phone / tablet",
  CAMERA: "Camera",
  LENS: "Lens",
  LIGHTING: "Lighting",
  AUDIO: "Audio / mic",
  DRONE: "Drone",
  TRIPOD: "Tripod / gimbal",
  STORAGE: "Storage / drive",
  FURNITURE: "Furniture",
  OTHER: "Other",
} as const;

export type AssetCategory = keyof typeof ASSET_CATEGORIES;
export const categoryLabel = (c: string) => ASSET_CATEGORIES[c as AssetCategory] ?? c;

export const CONDITIONS = { NEW: "New", GOOD: "Good", FAIR: "Fair", DAMAGED: "Damaged" } as const;
export const conditionLabel = (c: string | null) => (c ? CONDITIONS[c as keyof typeof CONDITIONS] ?? c : "");

export const ASSET_STATUS = { AVAILABLE: "Available", ALLOCATED: "With someone", REPAIR: "In repair", LOST: "Lost", RETIRED: "Retired" } as const;
export const statusLabel = (s: string) => ASSET_STATUS[s as keyof typeof ASSET_STATUS] ?? s;

/** Statuses a manager can set by hand. "With someone" only follows from handing the item out. */
export const MANUAL_STATUS = ["AVAILABLE", "REPAIR", "LOST", "RETIRED"] as const;

/** Handing equipment out, taking it back and editing the list is for admins and HR. Everyone can see and ask. */
export const canManageAssets = (role: Role) => role === "ADMIN" || role === "HR";
