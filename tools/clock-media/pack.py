import hashlib
import io
import json
import pathlib
import urllib.request
from PIL import Image, ImageDraw, ImageFont, ImageOps

root=pathlib.Path("assets/company")
url=pathlib.Path("tools/clock-media/source.txt").read_text().strip()
if not url.startswith(("https://v3b.fal.media/", "https://v3.fal.media/")): raise ValueError("Unexpected delivery URL")
with urllib.request.urlopen(url, timeout=45) as reply:
    data=reply.read(4_000_000)
source=Image.open(io.BytesIO(data)).convert("RGBA")
frame=384
cols=source.width//frame
if not cols or source.width%frame or source.height%frame or cols*(source.height//frame)<24:
    raise ValueError(str(source.size))
tile=160
extent=152
pivot=(192,174)
warm=[]
cool=[]
coverage=[]
for index in range(24):
    x,y=index%cols*frame,index//cols*frame
    cel=source.crop((x,y,x+frame,y+frame))
    alpha=cel.getchannel("A")
    if max(alpha.getpixel(point) for point in [(0,0),(383,0),(0,383),(383,383)])>5:raise ValueError("Opaque export")
    box=alpha.point(lambda v:255 if v>18 else 0).getbbox()
    if box and (box[0]<pivot[0]-extent or box[1]<pivot[1]-extent or box[2]>pivot[0]+extent or box[3]>pivot[1]+extent):
        raise ValueError("Clipped stroke "+str((index,box)))
    a,b=pivot
    cel=cel.crop((a-extent,b-extent,a+extent,b+extent)).resize((tile,tile),Image.Resampling.LANCZOS)
    alpha=cel.getchannel("A")
    cel.putalpha(alpha.point(lambda v:round(255*(v/255)**.80)))
    warm.append(cel)
    coverage.append(sum(cel.getchannel("A").getdata())//255)
    h,s,v=cel.convert("RGB").convert("HSV").split()
    h=h.point(lambda n:136 if n<85 or n>240 else 160)
    s=s.point(lambda n:min(245,round(60+.73*n)))
    icy=Image.merge("HSV",(h,s,v)).convert("RGBA")
    icy.putalpha(cel.getchannel("A"));cool.append(icy)
if max(coverage)<160 or coverage[-1]>=.12*max(coverage):
    raise ValueError("Unexpected first/last frame order "+str(coverage))
atlas=Image.new("RGBA",(12*tile,4*tile))
for band,frames in enumerate([warm,cool]):
    for i,im in enumerate(frames):
        atlas.paste(im,((i%12)*tile,(band*2+i//12)*tile))
atlas.save(root/"clock-cues.webp",lossless=True,method=6)

# Show the two uses of the exported animation together, at their actual sprite proportions.
background=Image.open("assets/arena.jpg").convert("RGB")
field=ImageOps.fit(background,(340,214))
field=Image.blend(field,Image.new("RGB",field.size,"#101c1c"),.48)
battle=Image.open(root/"battle-atlas.webp").convert("RGBA")
def body(row,col,scale):
    rect=(col*192,row*112,(col+1)*192,(row+1)*112)
    return battle.crop(rect).resize((round(192*scale),round(112*scale)),Image.Resampling.LANCZOS)
font=ImageFont.truetype("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",17)
boards=[]
for i in range(24):
    board=Image.new("RGB",(688,251),"#101b1a")
    label=ImageDraw.Draw(board)
    label.text((18,5),"番人の行動変化",font=font,fill="#f0d698")
    label.text((366,5),"時織師の針止め",font=font,fill="#a9dceb")
    for side,(fx,radius,flat,row,scale,feet) in enumerate([(warm,62,.91,16,.79,161),(cool,102,.68,3,.54,147)]):
        pane=field.copy().convert("RGBA")
        width=round(2*extent*radius/104)
        art=fx[i].resize((width,round(width*flat)),Image.Resampling.LANCZOS)
        center=(170,feet-44 if side==0 else feet-3)
        pane.alpha_composite(art,(center[0]-art.width//2,center[1]-art.height//2))
        sprite=body(row,0 if side==0 else (3 if i<10 else 0),scale)
        pane.alpha_composite(sprite,(170-sprite.width//2,feet-round(105*scale)))
        board.paste(pane,(4+344*side,33))
    boards.append(board)
boards[0].save(root/"clock-preview.webp",save_all=True,append_images=boards[1:],duration=[50]*23+[600],loop=0,quality=86,method=4)
print(json.dumps({"source_sha256":hashlib.sha256(data).hexdigest(),"source_size":source.size,"atlas_size":atlas.size,"coverage":coverage}))
