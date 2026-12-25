import { nanoid } from "nanoid";
import type { ServerSupabaseClient } from "./supabase/server";

function extFromType(type: string): string {
  if (type.includes("png")) return "png";
  if (type.includes("webp")) return "webp";
  if (type.includes("heic") || type.includes("heif")) return "heic";
  if (type.includes("gif")) return "gif";
  return "jpg";
}

export async function saveImage(
  file: File,
  userId: string,
  supabase: ServerSupabaseClient
): Promise<{ url: string; path: string }> {
  const ext = extFromType(file.type || "image/jpeg");
  const path = `${userId}/${nanoid(14)}.${ext}`;
  const { data, error } = await supabase.storage.from("burns").upload(path, file, {
    cacheControl: "31536000",
    contentType: file.type || "image/jpeg",
    upsert: false,
  });
  if (error) throw error;

  const { data: publicData } = supabase.storage.from("burns").getPublicUrl(data.path);
  return { url: publicData.publicUrl, path: data.path };
}

// Include replaced avatars and uploads that never made it into a post.
export async function removeAccountUploads(userId: string, supabase: ServerSupabaseClient) {
  const pageSize = 100;
  for (const bucket of ["avatars", "burns"]) {
    const storage = supabase.storage.from(bucket);
    const folders = [userId];
    for (const folder of folders) {
      // Collect a folder’s paths before deleting so pagination offsets stay stable.
      const paths: string[] = [];
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await storage.list(folder, {
          limit: pageSize,
          offset,
          sortBy: { column: "name", order: "asc" },
        });
        if (error) throw error;
        for (const entry of data) {
          const path = `${folder}/${entry.name}`;
          if (entry.id) paths.push(path);
          else folders.push(path);
        }
        if (data.length < pageSize) break;
      }
      for (let offset = 0; offset < paths.length; offset += pageSize) {
        const { error } = await storage.remove(paths.slice(offset, offset + pageSize));
        if (error) throw error;
      }
    }
  }
}
