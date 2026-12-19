// Static assets are served first. Only the two solve routes reach the private services.
function reply(status, body = '{}') {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  });
}

// The dispatcher returns the approved lane (1 Rust, 2 Rattle), or zero to refuse.
export async function handle(request, env, dispatch) {
  const url = new URL(request.url);
  const route = /^\/api\/(rust|rattle)\/solve$/.exec(url.pathname);
  if (!route) return reply(404);
  if (request.method !== 'GET') return reply(405);
  const origin = request.headers.get('Origin');
  if ((origin && origin !== url.origin) || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    return reply(403);
  }

  const query = /^\?p=(\d{81})&n=(1|10|100)&b=([01])&c=([01])$/.exec(url.search);
  if (!query || !env.PUZZLES.includes(query[1])) return reply(400);
  const engine = route[1];
  const requested = engine === 'rust' ? 1 : 2;
  try {
    const lane = dispatch(requested, Number(query[2]), Number(query[3]), Number(query[4]));
    if (lane === 0) return reply(400);
    if (lane !== requested) return reply(503);
    const service = lane === 1 ? env.RUST : env.RATTLE;
    const key = `${engine}:${request.headers.get('CF-Connecting-IP') ?? 'local'}`;
    if (!(await env.LIMIT.limit({ key })).success) return reply(429);
    // The VPC binding selects the host and port. Send only the validated query.
    const result = await service.fetch(new Request(`http://localhost/solve${url.search}`, {
      redirect: 'manual', signal: AbortSignal.timeout(15000),
    }));
    if (result.status !== 200) return reply(502);
    return reply(200, result.body);
  } catch {
    return reply(503);
  }
}

// Standalone policy for readers running the example with the two local engines.
function standalone(lane, attempts, bug, checked) {
  const allowed = bug ? attempts === 1 : checked === 1;
  return allowed ? lane : 0;
}

export default { fetch: (request, env) => handle(request, env, standalone) };
