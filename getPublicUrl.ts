// getPublicUrl.ts
export function getPublicUrl(path: string, bucket = 'baustellen') {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  return `${base}/storage/v1/object/public/${bucket}/${encodeURI(path)}`;
}
