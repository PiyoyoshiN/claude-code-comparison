from pathlib import Path
from io import BytesIO
from urllib.request import urlopen
from PIL import Image
import json
sources = json.loads(Path("tools/fal-release/sources.json").read_text())
out = Path("assets/company")
out.mkdir(parents=True, exist_ok=True)
def download(url):
    if not url.startswith("https://v3b.fal.media/files/"):
        raise ValueError("Unexpected media source")
    with urlopen(url, timeout=45) as response:
        return response.read()
def atlas(key, names, cols, size):
    image = Image.open(BytesIO(download(sources[key]))).convert("RGB")
    w,h = image.size
    if w < 1500 or h < 900:
        raise ValueError("Unexpected atlas resolution")
    for i, name in enumerate(names):
        x,y = i % cols,i // cols
        box = (round(x*w/cols)+12,round(y*h/2)+12,round((x+1)*w/cols)-12,round((y+1)*h/2)-12)
        tile = image.crop(box)
        tile.thumbnail(size, Image.Resampling.LANCZOS)
        tile.save(out/(name+".webp"),quality=87,method=6)
atlas("portraits", ["blade","ward","chime","weaver","smith","archer","tide","conductor"],4,(320,360))
atlas("guardians", ["guardian-tower","guardian-forge","guardian-sky","guardian-tide","guardian-heart","ending"],3,(540,450))
hero = Image.open(BytesIO(download(sources["cover"]))).convert("RGB")
hero.thumbnail((1720,980),Image.Resampling.LANCZOS)
hero.save(out/"inheritance.webp", quality=87, method=6)
for name,url in sources["sounds"].items():
    data=download(url)
    if len(data)<1000 or data.lstrip().startswith(b"<"):
        raise ValueError("Invalid sound file "+name)
    (out/(name+".mp3")).write_bytes(data)
