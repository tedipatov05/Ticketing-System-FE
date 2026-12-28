"""Build small, linear surface-detail maps. Requires Pillow; never ships source scans.
R = normalized albedo luminance, G = roughness, B = relative height.
Use --source-dir /tmp to reuse the downloaded originals, or download from manifest.
"""
import argparse, hashlib, json, math, random, urllib.request
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageStat

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets/textures'
p = argparse.ArgumentParser()
p.add_argument('--source-dir', type=Path, default=Path('/tmp/stadium-material-sources'))
args = p.parse_args()
args.source_dir.mkdir(parents=True, exist_ok=True)
manifest = json.loads((OUT / 'sources.json').read_text())

def save(name, channels):
    im = Image.merge('RGB', channels)
    im.save(OUT / (name + '.webp'), lossless=True, method=6)
    print(name, im.size, (OUT / (name + '.webp')).stat().st_size)

def noise(n, seed, levels):
    rng = random.Random(seed); out = Image.new('L', (n, n), 128)
    # Wrap padding before interpolation keeps the generated tile periodic.
    for size, strength in levels:
        data = [rng.randrange(256) for _ in range(size * size)]
        tile = Image.new('L', (size+2, size+2))
        tile.putdata([data[((y-1)%size)*size + (x-1)%size] for y in range(size+2) for x in range(size+2)])
        scale = n / size
        tile = tile.resize((round((size+2)*scale),)*2, Image.Resampling.BILINEAR)
        tile = tile.crop((round(scale), round(scale), round(scale)+n, round(scale)+n))
        out = Image.blend(out, tile, strength)
    return out

for name in ['concrete', 'asphalt']:
    maps = {}
    for source in (f for f in manifest['files'] if f['name'] == name):
        file = args.source_dir / ('stadium-' + name + '-' + source['kind'] + '.jpg')
        if not file.exists():
            urllib.request.urlretrieve(source['url'], file)
        if hashlib.md5(file.read_bytes()).hexdigest() != source['md5']:
            raise ValueError('Source checksum mismatch: ' + str(file))
        maps[source['kind']] = Image.open(file).convert('L').resize((1024, 1024), Image.Resampling.LANCZOS)
    albedo = maps['Diffuse']; mean = ImageStat.Stat(albedo).mean[0]
    # Preserve scan structure, neutralize capture tint and suppress heavy weathering.
    albedo = albedo.point(lambda v: max(0, min(255, round(128 + (v-mean)*1.3))))
    height = maps.get('Displacement', maps.get('Bump'))
    # Retain fine scanned grain even where the source height has mostly broad relief.
    height = Image.blend(height, maps['Diffuse'], 0.25).filter(ImageFilter.GaussianBlur(0.45))
    save(name, [albedo, maps['Rough'], height])

n = 512
# Injection-moulded polypropylene: microscopic stipple, no painted scratches.
micro = noise(n, 2401, [(128, .6), (512, .45)])
save('plastic', [Image.new('L', (n,n), 128), micro.point(lambda v: 120+(v-128)*.22), micro])
# Upholstery grain: small irregular cells, kept below the size of a seam.
gr = noise(n, 5319, [(64, .7), (170, .45), (512, .15)])
save('upholstery', [gr.point(lambda v: 128+(v-128)*.08), gr.point(lambda v: 175+(v-128)*.28), gr])
# Fine paint / metal finish, with a directional component in the roughness only.
metal = noise(n, 19, [(32,.4),(256,.5)])
save('coating', [metal.point(lambda v: 128+(v-128)*.12), metal.point(lambda v: 150+(v-128)*.2), metal])

# Fine, short grass: randomly oriented blades, seamless one-metre tile.
n = 1024
grass = noise(n, 1894, [(16,.4),(128,.35),(512,.45)])
height = grass.copy(); draw = ImageDraw.Draw(grass); hd = ImageDraw.Draw(height); rng = random.Random(1879)
for i in range(65000):
    x,y=rng.randrange(n),rng.randrange(n); angle=rng.uniform(0,math.tau)
    length=rng.uniform(3,13); dx,dy=math.cos(angle)*length,math.sin(angle)*length
    light=rng.randrange(68,194); thick=1 if rng.random()<.7 else 2
    for ox in [-n,0,n]:
        for oy in [-n,0,n]:
            if -15 < x+ox < n+15 and -15 < y+oy < n+15:
                line=(x+ox,y+oy,x+ox+dx,y+oy+dy)
                draw.line(line, fill=light, width=thick); hd.line(line, fill=light, width=thick)
save('turf', [grass, grass.point(lambda v: 224+(v-128)*.1), height.filter(ImageFilter.GaussianBlur(.5))])

# Rectangular concrete pavers. Tile covers 2 x 2 m; joints about 5 mm.
n=1024; fine=noise(n, 791, [(32,.35),(512,.55)])
albedo=fine.point(lambda v: 128+(v-128)*.3); height=Image.new('L',(n,n),180)
ad=ImageDraw.Draw(albedo); hd=ImageDraw.Draw(height); rng=random.Random(832)
for row in range(8):
    for col in range(-1,5):
        x=col*256+(128 if row%2 else 0); y=row*128
        ad.rectangle((x,y,x+255,y+127),fill=128+rng.randrange(-7,8))
        ad.line((x,y,x+255,y),fill=81,width=3);ad.line((x,y,x,y+127),fill=81,width=3)
        hd.line((x,y,x+255,y),fill=42,width=3);hd.line((x,y,x,y+127),fill=42,width=3)
albedo=Image.blend(albedo,fine,.15)
save('paving',[albedo,Image.new('L',(n,n),220),height.filter(ImageFilter.GaussianBlur(.65))])
