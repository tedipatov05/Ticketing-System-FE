"""Regenerate drawing evidence; requires Poppler and Pillow, no runtime dependency.

The PDF exports have no selectable dimensions or title blocks. Trace element
indices refer to pdftocairo's SVG output for the SHA-256 identified source files.
Anchor checks deliberately stop extraction if an exporter changes element order.
"""
from pathlib import Path
import hashlib
import json
import math
import re
import subprocess
import tempfile
import xml.etree.ElementTree as ET
from PIL import Image, ImageEnhance

OUT = Path(__file__).resolve().parents[1] / 'docs/plans'
SOURCES = OUT / 'sources'


def coords(element):
    numbers = list(map(float, re.findall(r'-?\d*\.?\d+', element.get('d', ''))))
    pairs = list(zip(numbers[::2], numbers[1::2]))
    if element.get('transform'):
        a, b, c, d, e, f = map(float, re.findall(r'-?\d*\.?\d+', element.get('transform')))
        pairs = [(a*x+c*y+e, b*x+d*y+f) for x, y in pairs]
    return pairs


def enhance(image, name):
    ImageEnhance.Contrast(image).enhance(1.5).save(OUT / name, quality=94)


with tempfile.TemporaryDirectory(prefix='cska-plans-') as temp:
    temp = Path(temp)
    roots = {}
    sources = []
    for key, size in [('site', 8400), ('floor', 3600)]:
        pdf = SOURCES / ('BULGARIAN-ARMY-STADIUM-' + key.upper() + '-PLAN.pdf')
        sources.append({'file': pdf.name, 'sha256': hashlib.sha256(pdf.read_bytes()).hexdigest(),
                        'page': 1, 'providedBy': 'User, 2026-12-28'})
        subprocess.run(['pdftocairo', '-svg', str(pdf), str(temp / (key+'.svg'))], check=True)
        subprocess.run(['pdftoppm', '-scale-to', str(size), '-png', '-singlefile', str(pdf), str(temp / key)], check=True)
        roots[key] = ET.parse(temp / (key+'.svg')).getroot()
    r = roots['site']
    p, q = coords(r[20467]), coords(r[20470])
    assert math.dist(p[0], (856.605469, 422.585938)) < .01, 'Site SVG element order changed; retrace anchors'
    scale = math.dist(*p) / 105
    center = [sum(p[j][i]+q[j][i] for j in range(2))/4 for i in range(2)]
    ux = [(p[0][i]-p[1][i])/(105*scale) for i in range(2)]
    uz = [-ux[1], ux[0]]
    def world(point):
        v = [point[i]-center[i] for i in range(2)]
        return [(ux[0]*v[0]+ux[1]*v[1])/scale, (uz[0]*v[0]+uz[1]*v[1])/scale]
    trace = {str(i): [[round(k,6) for k in world(v)] for v in coords(r[i])] for i in range(53326,53410)}
    floor = roots['floor']
    floor_pitch = coords(floor[7523])
    assert math.dist(floor_pitch[0], (1735.328125,803.945312)) < .01, 'Floor SVG element order changed; retrace anchors'
    stair_ids = [28008,28365,28168,28251,27691,27808,27605]
    row_ids = [15656,21557,21516,21803,21762,21721,21680,21639,21598,21977,21932,21887,21843]
    data = {
        'method': 'PDF vectors calibrated to a 105 m touchline; width checked independently. Dimensions are inferred, not annotated.',
        'site': {'svgPitchEdges': [p,q], 'svgCenter': center, 'svgXAxis': ux, 'pointsPerMetre': scale,
                 'pitchWidthCheck': math.dist(p[0],q[1])/scale, 'tracedOutline': trace},
        'floor': {'svgPitchEdge': floor_pitch, 'pointsPerMetre': math.dist(*floor_pitch)/105,
                  'aisleTreadY': [coords(floor[i])[0][1] for i in row_ids],
                  'aisleTreadX': [sorted(v[0] for v in coords(floor[i])) for i in stair_ids]},
        'sources': sources,
    }
    (OUT/'measurements.json').write_text(json.dumps(data,indent=2)+'\n')
    # Original site MediaBox is 1984 square; SVG uses CropBox origin (338,591) from its top left.
    image = Image.open(temp/'site.png'); k=image.width/1984
    transform = (k*scale*ux[0]/6,k*scale*uz[0]/6,k*(center[0]+338-scale*(ux[0]*160+uz[0]*90)),
                 k*scale*ux[1]/6,k*scale*uz[1]/6,k*(center[1]+591-scale*(ux[1]*160+uz[1]*90)))
    registered = image.transform((1920,1080),Image.Transform.AFFINE,transform,Image.Resampling.BICUBIC,fillcolor='white')
    enhance(registered,'site-registered.jpg')
    enhance(registered.crop((1190,640,1510,920)).resize((960,840)),'corner-reference.jpg')
    image=Image.open(temp/'floor.png'); k=image.width/1984; s=data['floor']['pointsPerMetre']
    enhance(image.resize((1800,823)),'main-floor-reference.jpg')
    registered=image.transform((1920,1080),Image.Transform.AFFINE,
        (k*s/6,0,k*(992-160*s),0,k*s/6,k*(803.945312-56*s)),Image.Resampling.BICUBIC,fillcolor='white')
    enhance(registered,'floor-registered.jpg')
print('Evidence regenerated. Independent pitch width:',data['site']['pitchWidthCheck'])
