export const MAX_MEDIA_ASSETS = 10;

export type MediaAsset = {
  path: string;
  url: string;
  contentType: string;
};

export function getMediaFileName(path: string): string {
  const fileName = path.split("/").pop() ?? path;
  return fileName.replace(/^\d+-[0-9a-f]{8}-[0-9a-f-]{27}-(.+)$/i, "$1");
}

export function getMediaContentType(path: string): string {
  return /\.mp4$/i.test(path) ? "video/mp4" : "image";
}

export function encodeMediaPaths(paths: string[]): string | null {
  if (paths.length === 0) return null;
  return paths.length === 1 ? paths[0] : JSON.stringify(paths);
}

export function readStoredMediaPaths(
  value: string | null,
  validatePath: (path: unknown) => string | null
): string[] {
  if (!value) return [];

  if (value.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (!Array.isArray(parsed)) return [];
      const paths = parsed.map(validatePath);
      return paths.every((path): path is string => path !== null) ? paths : [];
    } catch {
      return [];
    }
  }

  const path = validatePath(value);
  return path ? [path] : [];
}

export function validateMediaPathList(
  value: unknown,
  validatePath: (path: unknown) => string | null
): { paths: string[] } | { error: string } {
  if (!Array.isArray(value) || value.length > MAX_MEDIA_ASSETS) {
    return {
      error: `Pilih maksimal ${MAX_MEDIA_ASSETS} file media.`,
    };
  }

  const paths = value.map(validatePath);
  if (paths.some((path) => path === null)) {
    return { error: "Pastikan semua media berasal dari bucket yang sesuai." };
  }
  if (new Set(paths).size !== paths.length) {
    return { error: "File media yang sama tidak boleh dipilih lebih dari sekali." };
  }

  return { paths: paths as string[] };
}
