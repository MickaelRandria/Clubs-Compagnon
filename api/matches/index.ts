import { fetchCourse, fetchMatches } from '../../server/db/queries.js';
import { handle } from '../../server/http.js';

// GET /api/matches?limit=10 — derniers matchs, du plus récent au plus ancien
// GET /api/matches?vue=course — toute la saison en données compactes, pour la course au classement
export function GET(request: Request) {
  return handle(async () => {
    const params = new URL(request.url).searchParams;
    if (params.get('vue') === 'course') return Response.json(await fetchCourse());
    const requested = Number(params.get('limit') ?? 10);
    const limit = Number.isInteger(requested) ? Math.min(Math.max(requested, 1), 50) : 10;
    return Response.json(await fetchMatches(limit));
  });
}
