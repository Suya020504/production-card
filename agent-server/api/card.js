import { AGG, D, LNK, DEEP, BASE_K1, BASE_K3, BASE_K5, nm, SLUG, resolveTypeName, CAVEAT } from '../lib/data.mjs';

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const rawType = String((req.query && req.query.type) || 'all').trim();

  if (rawType === 'all' || rawType === '') {
    return res.status(200).json({
      service: '생산 지속 카드 공개 집계 REST API',
      build: AGG.meta.build,
      baseline_all_food_pct: { k1: BASE_K1, k3: BASE_K3, k5: BASE_K5 },
      types_count: D.length,
      types: D.map(d => ({
        slug: SLUG[d.t],
        type: d.t,
        alias: nm(d.t),
        coarse_group: d.g,
        total_numbers: d.nos,
        k1_pct: d.k.k1?.prod ?? null,
        k2_pct: d.k.k2?.prod ?? null,
        k3_pct: d.k.k3?.prod ?? null,
        k3_n: d.k.k3?.n ?? null,
        k3_ci_95: d.k.k3 ? [d.k.k3.lo, d.k.k3.hi] : null,
        k3_upper_listed_pct: LNK.V5.upper_k3[d.t]?.upper_listed ?? null,
        shelf_life_median_days: DEEP.shelf_life_by_coarse_type[d.g]?.median_days ?? null,
      })),
      closures_summary: DEEP.closures.firm_lifespan_before_closure,
      caveat: CAVEAT,
    });
  }

  const resolved = resolveTypeName(rawType);
  if (!resolved) {
    return res.status(404).json({
      error: '간편식 15개 유형에 해당하지 않습니다.',
      available_slugs: Object.values(SLUG),
    });
  }

  const d = D.find(x => x.t === resolved);
  const sh = DEEP.shelf_life_by_coarse_type[d.g];
  return res.status(200).json({
    slug: SLUG[d.t],
    type: d.t,
    alias: nm(d.t),
    coarse_group: d.g,
    total_numbers: d.nos,
    persistence: {
      k1: d.k.k1,
      k2: d.k.k2,
      k3: d.k.k3,
      k5: d.k.k5?.suppressed ? { suppressed: true, n: d.k.k5.n } : d.k.k5,
    },
    linkage: {
      v5_listed_pct: LNK.V5.by_type[d.t] ?? null,
      k3_upper_listed: LNK.V5.upper_k3[d.t] ?? null,
      k3_closure_pct: LNK.closure.k3_by_type[d.t] ?? null,
      relink_k3: d.relink?.k3 ?? null,
    },
    shelf_life_coarse: sh ? {
      parsed_n: sh.shelf_parsed_n,
      median_days: sh.median_days,
      q25_days: sh.q25_days,
      q75_days: sh.q75_days,
      buckets_pct: sh.buckets_pct,
    } : null,
    market_mfds: d.mk.map(r => ({ year: r[0], prod_eok: r[1], domestic_sales_eok: r[2], qty_tons: r[3] })),
    caveat: CAVEAT,
  });
}
