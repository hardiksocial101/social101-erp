// Encryption with the data key. No database here, so anything may import it, including the database
// client itself, which decrypts as it reads.
//
// The key comes from DATA_KEY: 32 random bytes written in base64. DATA_KEY_PREVIOUS holds the old
// one while changing keys. Losing the key means losing everything encrypted with it.
import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const TEXT = "enc:v2:";
const FILE = Buffer.from("S1V2");

export type DataKey = { id: string; key: Buffer };

function parse(value: string | undefined): DataKey | null {
  const text = value?.trim();
  if (!text) return null;
  const key = Buffer.from(text, "base64");
  return key.length === 32 ? { id: createHash("sha256").update(key).digest("hex").slice(0, 8), key } : null;
}

export const configuredKeys = () => [parse(process.env.DATA_KEY), parse(process.env.DATA_KEY_PREVIOUS)].filter((k): k is DataKey => k !== null);

export const currentKey = () => parse(process.env.DATA_KEY);

function keyFor(id: string) {
  const found = configuredKeys().find((k) => k.id === id);
  if (!found) throw new Error(`This data was encrypted with data key ${id}, which isn't in the hosting settings. Put it back as DATA_KEY or DATA_KEY_PREVIOUS.`);
  return found.key;
}

function lock(plain: Buffer, with_: DataKey) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", with_.key, iv);
  const data = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]);
}

function unlock(raw: Buffer, key: Buffer) {
  const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
}

export const encryptText = (text: string, key: DataKey) => `${TEXT}${key.id}:${lock(Buffer.from(text, "utf8"), key).toString("base64")}`;

/** The id of the key a stored text was encrypted with, or null if it isn't under a data key. */
export const textKeyId = (value: string) => (value.startsWith(TEXT) ? value.slice(TEXT.length, TEXT.length + 8) : null);

/** Gives back the original, whether the stored value is encrypted or was saved before encryption. */
export function openText(value: string) {
  const id = textKeyId(value);
  return id ? unlock(Buffer.from(value.slice(TEXT.length + 9), "base64"), keyFor(id)).toString("utf8") : value;
}

export const encryptBytes = (bytes: Uint8Array, key: DataKey) => new Uint8Array(Buffer.concat([FILE, Buffer.from(key.id, "hex"), lock(Buffer.from(bytes), key)]));

export function fileKeyId(bytes: Uint8Array) {
  return bytes.length > 36 && FILE.every((b, i) => bytes[i] === b) ? Buffer.from(bytes.subarray(4, 8)).toString("hex") : null;
}

export function openBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const id = fileKeyId(bytes);
  return new Uint8Array(id ? unlock(Buffer.from(bytes.subarray(8)), keyFor(id)) : bytes);
}

const opened = new WeakMap<object, Record<string, unknown>>();

/** One field of a row whose figures may be kept together in its encrypted `sealed` column. */
export function figure<R extends { sealed: string | null }, K extends keyof R & string>(row: R, name: K): R[K] {
  if (!row.sealed) return row[name];
  let all = opened.get(row);
  if (!all) opened.set(row, (all = JSON.parse(openText(row.sealed)) as Record<string, unknown>));
  return all[name] as R[K];
}
