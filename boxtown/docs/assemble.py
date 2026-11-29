#!/usr/bin/env python3
"""조사 조각(ref/*.md)과 자동 생성 표를 합쳐 docs/GAME_REFERENCE.md를 만든다. 사용: python3 assemble.py <ref 폴더>"""
import re, subprocess, sys, os
ref = sys.argv[1]
here = os.path.dirname(os.path.abspath(__file__))
rd = lambda n: open(os.path.join(ref, n), encoding='utf-8').read().rstrip() + '\n'
def demote(txt):  # 조각의 첫 H1을 지우고 나머지 제목을 한 단계씩 내린다
    lines = txt.split('\n'); out = []; first = True
    for l in lines:
        if first and l.startswith('# '): first = False; continue
        m = re.match(r'^(#{2,5}) ', l)
        out.append(('#' + l) if m else l)
    return '\n'.join(out).strip() + '\n'
tables = subprocess.check_output(['python3', os.path.join(here, 'build_tables.py')]).decode('utf-8')
tables = re.sub(r'^### ', '#### ', tables, flags=re.M)
doc = [rd('intro.md'), '\n---\n\n## 3. 핵심 수치 표 (코드에서 자동 추출)\n\n> 아래 표는 `docs/data/boxtown-data.json`에서 `docs/build_tables.py`가 만든 것이다. 소스 값이 바뀌면 `extract`(실행 중 게임에서 뽑기) 후 다시 만든다.\n\n', tables,
       '\n---\n\n## 4. 상세 조사 A — 플레이어·체력·무기·주민·경찰·은행·군사 기지·PvP\n\n> 소스를 읽고 정리한 규칙과 수치. 모든 수치에 `파일:줄` 출처가 있다(줄 번호는 조사 시점 기준).\n\n', demote(rd('partA.md')),
       '\n---\n\n## 5. 상세 조사 B — 직업·보수·평판·가게·사건·레이스·오락실·아이템·가구·집·판매장·낮밤·음악·로비\n\n', demote(rd('partB.md')),
       '\n---\n\n## 6. 상세 조사 C — 차량 물리·탈것·교통·기차·월드·네트워크·에셋·배포·파일 구성\n\n', demote(rd('partC.md')),
       '\n---\n\n' + rd('outro.md')]
open(os.path.join(here, 'GAME_REFERENCE.md'), 'w', encoding='utf-8').write('\n'.join(doc))
print('ok', sum(len(x) for x in doc))
