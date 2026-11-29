#!/usr/bin/env python3
"""boxtown-data.json(코드에서 자동 추출)을 읽어 문서용 표(Markdown 조각)를 만든다. 사용: python3 build_tables.py > tables.md"""
import json, math, os
d = json.load(open(os.path.join(os.path.dirname(__file__), 'data', 'boxtown-data.json')))
L, S = d['live'], d['source']
out = []
w = out.append
won = lambda n: f'{int(round(n)):,}'

# ---- 무기 ----
w('### 무기 표 (js/weapons.js `WEAPONS`)')
w('')
w('| id | 이름 | 종류 | 피해(dmg) | 연사 간격 cd(s) | 초당 발사 | 사거리(m) | 퍼짐(spread) | 알갱이 | 자동 | 차 피해 | 밀침 push | 이론 DPS | 시민(160) 처치 | PvP 피해(×0.8, 상한 85) | PvP 100HP 처치 |')
w('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')
for x in L['WEAPONS']:
    if x.get('rocket'):
        w(f"| {x['id']} | {x['name']} | 로켓(폭발) | 직접 피해 없음(폭발 반경 8m: 반경 80% 안 주민은 날아감, 그 밖은 60) | {x['cd']} | {1/x['cd']:.2f} | {x['range']} | - | 1 | - | 폭발 140×거리감쇠 | - | - | 폭발 | 폭발 110×(1−d/(r+1))×0.8 | - |")
        continue
    pel = x.get('pellets', 1); dmg = x['dmg']
    dps = dmg * pel / x['cd']
    kill_c = math.ceil(160 / (dmg * pel)) if pel == 1 else f"{math.ceil(160/(dmg*pel))}발(알갱이 전부 명중 시)"
    pv = min(85, dmg * 0.8)
    pvk = math.ceil(100 / pv)
    kind = '근접' if x.get('melee') else '총'
    w(f"| {x['id']} | {x['name']} | {kind} | {dmg}{'×'+str(pel) if pel>1 else ''} | {x['cd']} | {1/x['cd']:.2f} | {x['range']} | {x.get('spread','-')} | {pel} | {'예' if x.get('auto') else '아니오'} | {x['carDmg']} | {x.get('push','-')} | {dps:.0f} | {kill_c}{'' if pel>1 else '방'} | {pv:.1f}{'/알갱이' if pel>1 else ''} | {pvk if pel==1 else str(math.ceil(100/(pv*pel)))+'발(전부 명중)'} |")
w('')
w('이론 DPS = dmg × 알갱이 ÷ cd (퍼짐·거리 감쇠·재장전 없음, 탄약 무제한). 근접은 `arc`(부채꼴 각 코사인)와 `range` 안의 대상에게 모두 맞는다: 주먹 range 2.1 arc 0.5, 방망이 range 2.7 arc 0.35.')
w('')

# ---- 차 ----
w('### 차·탈것 성능 표 (js/vehicles.js `SPECS` + js/dealer.js `CARS`)')
w('')
w('| key | 이름 | 값(원) | 무게(kg) | 엔진 가속(m/s²) | 최고속도 m/s | km/h | 접지 grip | 조향 steer(rad) | 최고 90%까지(s) | 해금 조건 |')
w('|---|---|---|---|---|---|---|---|---|---|---|')
names = {'pizza': '피자 배달', 'taxi': '택시 기사', 'cargo': '화물 기사', 'farmer': '농부', 'nurse': '간호사', 'fire': '소방관', 'race': '레이서'}
for c in d['carTable']:
    t90 = 1.472 * c['vmaxMps'] / c['engine']
    req = f"{names.get(c['requires'][0], c['requires'][0])} {c['requires'][1]}단계" if c['requires'] else '-'
    w(f"| {c['key']} | {c['name']} | {won(c['price'])} | {c['massKg']} | {c['engine']} | {c['vmaxMps']} | {c['vmaxKmh']} | {c['grip']} | {c['steer']} | {t90:.1f} | {req} |")
w('')
w('"최고 90%까지" = 엔진 가속 모델 a·(1−(v/vmax)²)에서 v(t)=vmax·tanh(a·t/vmax)로 계산한 값(평지, 접지 충분). 판매 목록에 없는 차(경찰차 등):')
w('')
w('| key | 무게 | 엔진 | vmax(m/s) | grip | steer |')
w('|---|---|---|---|---|---|')
sold = {c['key'] for c in d['carTable']}
for k, s in L['SPECS'].items():
    if k not in sold:
        w(f"| {k} | {s['mass']} | {s['engine']} | {s['vmax']} ({round(s['vmax']*3.6)} km/h) | {s['grip']} | {s['steer']} |")
w('')
w('배(`BOAT_SPECS`, js/vehicles.js): ' + ', '.join(f"`{k}` 무게 {v['mass']} 추력 {v['thrust']} 최고 {v['vmax']} m/s({round(v['vmax']*3.6)} km/h)" for k, v in S['BOAT_SPECS'].items()))
w('')

# ---- 치장품 ----
w('### 치장품/스킨 전체 목록 (js/cosmetics.js)')
w('')
slot_name = {'head': '머리', 'face': '얼굴', 'neck': '몸', 'back': '등'}
total = 0
for slot, items in S['cosmetics']['ITEMS'].items():
    w(f"**{slot_name[slot]} ({slot}) — {len(items)}종**")
    w('')
    w('| id | 이름 | 값(원) |')
    w('|---|---|---|')
    for k, (nm, pr) in items.items():
        total += pr
        w(f"| {k} | {nm} | {won(pr) if pr else '처음부터 있음/무료'} |")
    w('')
w(f"치장품 전부 사는 값(색 제외): **{won(total)}원**. 🤪가 붙은 것은 병맛 시리즈(머리 16, 얼굴 8, 몸 5, 등 7).")
w('')
cp = S['cosmetics']['COLOR_PRICE']
w('색(`COLORS`): ' + ', '.join(f"{k} {len(v)}색" for k, v in S['cosmetics']['COLORS'].items()) + f". 색 하나 값: 머리색·윗옷·바지·신발 각 {cp['hat']}원, 피부 {cp['skin']}원(단, 사람 살색이 아닌 색은 {S['cosmetics']['SPECIAL_SKIN']}원).")
w('')

# ---- 아이템 ----
w('### 음식·소모품 (js/items.js `ITEMS`, 가방 최대 16칸)')
w('')
w('| id | 이름 | 값(원) | 효과 | 설명 | 파는 곳 |')
w('|---|---|---|---|---|---|')
shop_of = {}
for sh, ids in L['MENUS'].items():
    for i in ids: shop_of.setdefault(i, []).append({'store': '편의점', 'cafe': '카페', 'pizza': '피자집', 'burger': '버거', 'mart': '마트'}[sh])
for k, (nm, pr, kind, amt, desc) in L['ITEMS'].items():
    w(f"| {k} | {nm} | {won(pr)} | {kind} {amt} | {desc} | {', '.join(shop_of.get(k, ['-']))} |")
w('')
w('내 가게(`shops.js`)에서는 모든 물건 20% 할인.')
w('')

# ---- 가구 ----
w('### 가구 (js/furnish.js, 집당 최대 ' + str(S['furnish']['MAX']) + '개)')
w('')
w('| id | 이름 | 값(원) |')
w('|---|---|---|')
for k, nm, pr in S['furnish']['ITEMS']:
    w(f"| {k} | {nm} | {won(pr)} |")
w('')

# ---- 가게 ----
w('### 가게 운영 (js/shops.js)')
w('')
w('| id | 이름 | 사는 값 | 분당 벌이(직원 0) | 직원 1명당 | 금전함 한도 |')
w('|---|---|---|---|---|---|')
for k, v in S['shops']['DEF'].items():
    w(f"| {k} | {v['name']} | {won(v['price'])} | {v['rate']} | +40% (최대 {S['shops']['MAX_STAFF']}명) | 15분치 + 직원당 5분치 = {won(v['rate']*15)}~{won(v['rate']*(1+0.4*3)*30)}원 |")
w('')
w('직원 고용 비용 = 가게 값 × 0.35 × (현재 직원 수+1) (50원 단위 반올림).')
w('')

# ---- 일일 퀘스트 ----
w('### 오늘의 일거리 후보 (js/stats.js `POOL`, 매일 3개 선택)')
w('')
w('| 기록 이름 | 목표 | 문구 | 보상(원) |')
w('|---|---|---|---|')
for k, g, t, r in S['stats']['POOL']:
    w(f"| {k} | {g} | {t} | {won(r)} |")
w('')

# ---- 큰 사건 ----
w('### 큰 사건 (js/events.js `TYPES`)')
w('')
w('| id | 이름 | 제한 시간(s) | 기본 보상(원, ×0.6 전) | 쌓는 평판 | 비고 |')
w('|---|---|---|---|---|---|')
for k, v in S['events']['TYPES'].items():
    w(f"| {k} | {v['icon']} {v['name']} | {v['dur']} | {v['base']} | {v['kind'] or '-'} | {v['hint']} |")
w('')

# ---- 낚시 ----
w('### 낚시 확률표 (js/jobs.js `FISH`, 합 100)')
w('')
w('| 물고기 | 값(원, ×0.6 전) | 확률(%) |')
w('|---|---|---|')
for f in S['jobs']['FISH']:
    w(f"| {f['name']} | {f['price']} | {f['weight']} |")
w('')

# ---- 주민 ----
w('### 주민 종류 (js/npc.js)')
w('')
w('| 종류 | 최대 HP | 몸 크기 배율 |')
w('|---|---|---|')
for k, v in S['npc']['MAXHP'].items():
    w(f"| {k} | {v} | ×{S['npc']['SCALE'][k]} |")
w('')

# ---- 경주 ----
w('### 서킷 레이스 코스 (js/race.js; 길이는 실행 중 길 그물에서 계산한 값)')
w('')
w('| id | 이름 | 바퀴 | 한 바퀴(m) | 총거리(m) | 체크포인트 | 금(s) | 은(s) | 동(s) |')
w('|---|---|---|---|---|---|---|---|---|')
for c in L['courses']:
    w(f"| {c['id']} | {c['name']} | {c['laps']} | {c['lengthM']} | {c['distanceM']} | {c['checkpoints']} | {c['gold']} | {c['silver']} | {c['bronze']} |")
w('')
w('메달 기준 평균 속도: 금 22 m/s, 은 17, 동 13 (시간 = 총거리÷속도 + 4초).')
w('')

# ---- 요약 ----
w('### 월드 크기·규모 (실행 중 측정)')
w('')
wd = L['WORLD']
w(f"- 월드 범위 x {wd['x0']}~{wd['x1']}, z {wd['z0']}~{wd['z1']} (약 {wd['x1']-wd['x0']}×{wd['z1']-wd['z0']} m), 지형 격자 {wd['cell']}m, 해수면 y={L['SEA']}")
w(f"- 배치된 건물류 {L['placedBuildings']}개, 교통 차 {L['trafficCars']}대, 주민 {L['residents']}명, 고정 차량 {L['cars']}대(경찰차·판매장·잔교 배 등 제외 규칙은 코드 참조)")
w('')
print('\n'.join(out))
