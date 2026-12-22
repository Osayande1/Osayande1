// Vercel port: document file storage on Vercel Blob.
//
// Implements the Hatch BlobClient surface used by server/src/actions.ts
// (put / getUrl / delete / head / list). Files are stored privately; a
// download URL is a short-lived signed URL from `head()`, so a document
// link only works for someone who can already call the app.

import { del, head, list, put } from "@vercel/blob";

export interface BlobPutOptions {
  contentType?: string;
}
export interface BlobUrlOptions {
  expiresIn?: number;
}
export interface BlobMetadata {
  pathname: string;
  size: number;
  uploadedAt: string;
  url: string;
  downloadUrl?: string;
}
export interface BlobClient {
  put(key: string, data: Blob | Buffer | Uint8Array | ArrayBuffer | string, options?: BlobPutOptions): Promise<void>;
  getUrl(key: string, options?: BlobUrlOptions): Promise<string>;
  delete(key: string): Promise<void>;
  head(key: string): Promise<BlobMetadata | null>;
  list(prefix?: string): Promise<BlobMetadata[]>;
}

const TOKEN = process.env.BLOB_READ_WRITE_TOKEN || "";

function blobUrlFor(pathname: string): string {
  // @vercel/blob `put` returns the canonical URL; for a private store the
  // same pathname can be addressed through the store's public base URL.
  // `head()` is the reliable way to get a signed download URL, so getUrl
  // uses that; this helper is only a fallback.
  return pathname;
}

export const vercelBlobs: BlobClient = {
  async put(key, data, options) {
    if (!TOKEN) throw new Error("Document storage is not configured on this deployment (BLOB_READ_WRITE_TOKEN).");
    const body =
      data instanceof Uint8Array
        ? (data as Uint8Array)
        : typeof data === "string"
          ? data
          : data instanceof ArrayBuffer
            ? new Uint8Array(data)
            : data;
    await put(key, body as never, {
      access: "private",
      token: TOKEN,
      addRandomSuffix: false,
      contentType: options?.contentType,
    });
  },

  async getUrl(key) {
    if (!TOKEN) throw new Error("Document storage is not configured on this deployment (BLOB_READ_WRITE_TOKEN).");
    const meta = await head(key, { token: TOKEN });
    return meta.downloadUrl || meta.url || blobUrlFor(key);
  },

  async delete(key) {
    if (!TOKEN) return;
    try {
      const meta = await head(key, { token: TOKEN });
      await del(meta.url, { token: TOKEN });
    } catch {
      /* already gone */
    }
  },

  async head(key) {
    if (!TOKEN) return null;
    try {
      const meta = await head(key, { token: TOKEN });
      return {
        pathname: meta.pathname,
        size: meta.size,
        uploadedAt: meta.uploadedAt.toISOString(),
        url: meta.url,
        downloadUrl: meta.downloadUrl,
      };
    } catch {
      return null;
    }
  },

  async list(prefix) {
    if (!TOKEN) return [];
    const res = await list({ token: TOKEN, prefix });
    return res.blobs.map((b) => ({
      pathname: b.pathname,
      size: b.size,
      uploadedAt: b.uploadedAt.toISOString(),
      url: b.url,
      downloadUrl: b.downloadUrl,
    }));
  },
};
