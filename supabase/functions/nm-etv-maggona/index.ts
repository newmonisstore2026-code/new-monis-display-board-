import { createClient } from "npm:@supabase/supabase-js@2.120.0";
const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
Deno.serve(async (req) => {
  if (req.method !== "GET" || new URL(req.url).search)
    return new Response(null, { status: 400, headers });
  try {
    const { data: items, error } = await db.rpc("nm_etv_maggona_selected_v11");
    if (error || !Array.isArray(items)) throw Error();
    if (items.length === 0) return Response.json([], { headers });
    // Use the approved H.264 rendition only for the selected Maggona clip.
    for (const item of items) {
      if (item.path === "395b689efec9e1fbe44601b8e6bea18eae7814cd5167bd9b16859c4733bbd68c.mp4") {
        item.path = "04c5cd9fb5e84e0ddcca427680b1bfaaa62c3b42a6aa2896850df50053f41e2e.mp4";
      }
    }
    const paths: string[] = [
      ...new Set<string>(
        items.map((x) => {
          if (!/^[a-f0-9]{64}[.](png|jpg|webp|mp4)$/.test(x.path))
            throw Error();
          return "test-v11/" + x.path;
        }),
      ),
    ];
    const { data, error: err } = await db.storage
      .from("nm-display-media")
      .createSignedUrls(paths, 120);
    if (err || !data) throw Error();
    const urls = new Map(data.map((item) => [item.path, item.signedUrl]));
    return Response.json(
      items.map(({ path, seconds, end }) => {
        const url = urls.get("test-v11/" + path);
        if (!url) throw Error();
        return { path, seconds, end, url };
      }),
      { headers },
    );
  } catch {
    return new Response(null, { status: 503, headers });
  }
});
