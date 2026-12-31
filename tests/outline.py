"""Check millimetres and cut geometry on the exported sign, including XML."""
from xml.etree import ElementTree
import json
import re
from pathlib import Path
from oracle import contours

report = json.loads(Path('dist/report.json').read_text())
root = ElementTree.parse('dist/cut.svg').getroot()
ns = '{http://www.w3.org/2000/svg}'
assert root.tag == ns+'svg'
assert root.attrib == dict(width='156mm', height='54mm', viewBox='0 0 26 9')
g = root.find(ns+'g')
assert g.get("fill") == "none" and abs(float(g.get("stroke-width"))*6 - 0.15) < 1e-10
loops = []
for p in g:
    assert p.tag == ns+'path'
    d = p.get('d')
    assert re.fullmatch(r'M\d+ \d+( L\d+ \d+){3,} Z', d)
    loops.append([list(map(int, point.split())) for point in d[1:-2].split(' L')])
assert loops == report['loops']
contours(report['mask'], loops)
print('BOOK XML validated,', len(loops), 'closed paths')
