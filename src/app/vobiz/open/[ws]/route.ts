// Opens a saved workspace in this browser: the link carries the secret id, so keep it private (it is as good as the cookie it sets).
export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ ws: string }> }) {
  const { ws } = await ctx.params;
  if (!/^[a-f0-9]{32}$/.test(ws)) return new Response('Not found', { status: 404 });
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return new Response(null, {
    status: 302,
    headers: { location: new URL('/vobiz#customers', req.url).toString(), 'set-cookie': `gtm_ws=${ws}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure}` },
  });
}
