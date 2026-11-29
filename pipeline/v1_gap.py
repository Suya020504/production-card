"""V1 합계 대조에서 5% 넘게 어긋난 칸의 원인 찾기.

실행: python pipeline/v1_gap.py --src data/I0300_csv.gz --year 2023
출력은 집계값만 쓴다. 업체명·제품명·허가번호·품목제조보고번호는 출력하지 않는다(업체는 A, B, C로 표시).

확인 순서
1. 중복 행이 차이를 만드는가(번호가 한 해에 여러 번 나오는지)
2. 한두 개 번호의 큰 값이 차이를 만드는가
3. 업체 하나의 생산량이 여러 유형의 차이와 동시에 맞는가(책자에서 한 업체의 보고가 빠졌을 가능성)
"""
import argparse
import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]


def load(src):
    cols = ['LCNS_NO', 'EVL_YR', 'PRDLST_REPORT_NO', 'H_ITEM_NM', 'PRDCTN_QY']
    if str(src).endswith('.parquet'):
        df = pd.read_parquet(src, columns=cols)
    else:
        df = pd.read_csv(src, usecols=cols, dtype={'LCNS_NO': str, 'PRDLST_REPORT_NO': str})
    return df.dropna(subset=['PRDLST_REPORT_NO', 'PRDCTN_QY'])


def main(src, year, threshold):
    d = load(src)
    agg = json.loads((ROOT / 'public/aggregate.json').read_text(encoding='utf-8'))
    gaps = {t['t']: r[1] - r[2] for t in agg['types'] for r in t['v1'] if r[0] == year and abs(r[3]) >= threshold}
    if not gaps:
        print(f'{year}년에 {threshold}% 넘게 어긋난 칸이 없습니다.')
        return
    # 같은 묶음(즉석섭취식품 등)에서 1% 넘게 어긋난 유형도 함께 본다
    groups = {t.split('(')[0] for t in gaps}
    for t in agg['types']:
        for r in t['v1']:
            if r[0] == year and t['t'].split('(')[0] in groups and abs(r[3]) >= 1:
                gaps[t['t']] = r[1] - r[2]
    print(f'{year}년 차이(원자료 − 책자, 톤):', {k: round(v) for k, v in gaps.items()})
    s = d[(d.EVL_YR == year) & d.H_ITEM_NM.isin(list(gaps))]
    dup = s.duplicated(['PRDLST_REPORT_NO', 'H_ITEM_NM'], keep=False)
    print('1. 중복 행:', int(dup.sum()), '건')
    per_no = s.groupby(['H_ITEM_NM', 'PRDLST_REPORT_NO'], observed=True).PRDCTN_QY.sum() / 1000
    for t in gaps:
        x = per_no[t].sort_values(ascending=False)
        print(f'2. {t}: 가장 큰 번호 {x.iloc[0]:.0f}톤(전체의 {x.iloc[0] / x.sum() * 100:.1f}%)')
    f = s.pivot_table(index='LCNS_NO', columns='H_ITEM_NM', values='PRDCTN_QY', aggfunc='sum', observed=True).fillna(0) / 1000
    f = f.reindex(columns=list(gaps), fill_value=0)
    err = sum((f[t] - g).abs() for t, g in gaps.items()).sort_values()
    print('3. 업체별 생산량과 차이의 오차 합(작을수록 차이를 잘 설명)')
    for i, (lic, e) in enumerate(err.head(3).items()):
        r = f.loc[lic]
        parts = ' / '.join(f'{t} {r[t]:.0f}톤(차이 {gaps[t]:.0f})' for t in gaps)
        print(f'   업체{chr(65 + i)} 오차 합 {e:.0f}톤 | {parts}')
    top = err.index[0]
    yrs = d[(d.LCNS_NO == top) & d.H_ITEM_NM.isin(list(gaps))].groupby('EVL_YR').PRDCTN_QY.sum() / 1000
    print('   업체A 연도별 생산량(톤, 해당 유형 합):', {int(k): round(v) for k, v in yrs.items()})


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', required=True)
    ap.add_argument('--year', type=int, default=2023)
    ap.add_argument('--threshold', type=float, default=5.0)
    a = ap.parse_args()
    main(a.src, a.year, a.threshold)
