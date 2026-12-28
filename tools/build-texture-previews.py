"""Build lossless, linear-data previews from the full-resolution surface maps."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1] / 'assets/textures'
out = root / 'preview'
out.mkdir(exist_ok=True)
for name in ['concrete', 'asphalt', 'plastic', 'upholstery', 'coating', 'turf', 'paving']:
    with Image.open(root / (name + '.webp')) as image:
        # BOX averages the packed linear channels, like a mip level; no sRGB conversion.
        image.resize((128, 128), Image.Resampling.BOX).save(out / (name + '.webp'), lossless=True, method=6)
print('Preview texture bytes:', sum(p.stat().st_size for p in out.glob('*.webp')))
