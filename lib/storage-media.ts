function getProjectUrl(): URL {
  const configuredUrl = process.env.SUPABASE_URL;
  if (!configuredUrl) {
    throw new Error("SUPABASE_URL is not configured.");
  }

  const projectUrl = new URL(configuredUrl);
  projectUrl.pathname = projectUrl.pathname
    .replace(/\/rest\/v1(?:\/user)?\/?$/i, "")
    .replace(/\/+$/, "");
  projectUrl.search = "";
  projectUrl.hash = "";
  return projectUrl;
}

export function getStorageObjectPath(
  value: string | null,
  bucket: string
): string | null {
  if (!value?.trim() || !/^[a-z0-9][a-z0-9_-]*$/i.test(bucket)) return null;

  const projectUrl = getProjectUrl();
  const publicBucketPrefix = `/storage/v1/object/public/${bucket}/`;
  let objectPath = value.trim();

  if (/^https?:\/\//i.test(objectPath)) {
    try {
      const mediaUrl = new URL(objectPath);
      if (
        mediaUrl.origin !== projectUrl.origin ||
        !mediaUrl.pathname.startsWith(publicBucketPrefix)
      ) {
        return null;
      }
      objectPath = decodeURIComponent(
        mediaUrl.pathname.slice(publicBucketPrefix.length)
      );
    } catch {
      return null;
    }
  }

  objectPath = objectPath.replace(/^\/+/, "");
  if (objectPath.startsWith(`${bucket}/`)) {
    objectPath = objectPath.slice(bucket.length + 1);
  }

  const segments = objectPath.split("/");
  if (
    !objectPath ||
    segments.some(
      (segment) =>
        !segment ||
        segment === "." ||
        segment === ".." ||
        /[\u0000-\u001f]/.test(segment)
    )
  ) {
    return null;
  }

  return objectPath;
}

export function getStoragePublicUrl(
  value: string | null,
  bucket: string
): string | null {
  const objectPath = getStorageObjectPath(value, bucket);
  if (!objectPath) return null;

  const baseUrl = getProjectUrl().toString().replace(/\/$/, "");
  const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
  return `${baseUrl}/storage/v1/object/public/${bucket}/${encodedPath}`;
}
