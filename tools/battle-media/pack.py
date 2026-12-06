import io
import json
import pathlib
import subprocess
import tempfile
import urllib.request
from urllib.parse import urlparse

import numpy as np
from scipy import ndimage
from PIL import Image, ImageDraw, ImageFont, ImageOps

root = pathlib.Path("assets/company")
proof = pathlib.Path("tools/battle-media/proof")
proof.mkdir(parents=True, exist_ok=True)
sources = json.loads(pathlib.Path("tools/battle-media/sources.json").read_text())
ids = list(sources["sheets"])
role_count = 8
tile_w, tile_h, anchor_x, ground = 192, 112, 96, 105

def get(url):
    parsed = urlparse(url)
    if parsed.scheme != "https" or not (parsed.hostname or "").endswith(".fal.media"):
        raise ValueError("Unexpected media host")
    with urllib.request.urlopen(url, timeout=60) as reply:
        return reply.read(32_000_000)

def remove_plate(tile):
    rgb = np.asarray(tile.convert("RGB"), dtype=np.int16)
    # The generated cels share an opaque hot-pink plate. Recover partial edge coverage
    # from its actual corner colors instead of keying the violet costumes by hue.
    samples = np.concatenate([rgb[:3,:3].reshape(-1,3), rgb[-3:,:3].reshape(-1,3),
                              rgb[:3,-3:].reshape(-1,3), rgb[-3:,-3:].reshape(-1,3)])
    key = np.median(samples, axis=0)
    if key[0] < 215 or key[1] > 65 or key[2] < 205:
        raise ValueError("Unexpected background "+str(key))
    distance = np.abs(rgb-key).max(axis=2)
    alpha = np.clip((distance-26)/72, 0, 1)
    color = np.clip((rgb-key*(1-alpha[...,None]))/np.maximum(.01,alpha[...,None]),0,255)
    rgba = np.dstack([color,alpha*255]).astype("uint8")
    result = Image.fromarray(rgba)
    return result

def separate_poses(sheet):
    w,h=sheet.size
    if abs(w/h-1)>.05:
        raise ValueError("Expected square four-pose sheet")
    keyed=remove_plate(sheet)
    alpha=np.asarray(keyed.getchannel("A"))
    solid=alpha>0
    groups,count=ndimage.label(ndimage.binary_dilation(solid,iterations=2),structure=np.ones((3,3)))
    boxes=ndimage.find_objects(groups)
    areas=np.bincount(groups.ravel(),weights=solid.ravel())
    candidates=[[] for _ in range(4)]
    for n,box in enumerate(boxes,1):
        if box is None: continue
        ys,xs=box
        col=int((xs.start+xs.stop)/2>=w/2)
        row=int((ys.start+ys.stop)/2>=h/2)
        candidates[2*row+col].append(n)
    if not all(candidates):raise ValueError("Missing cel")
    largest=[max(g,key=lambda n:areas[n]) for g in candidates]
    if min(areas[n] for n in largest)<w*h*.008:raise ValueError("Ambiguous silhouette")
    # Assign complete connected silhouettes even when a weapon crosses the nominal grid line.
    # Detached eyes or embellishments follow the nearest silhouette.
    labels=np.zeros(count+1,dtype=np.uint8)
    labels[largest]=[1,2,3,4]
    seeds=labels[groups]
    distance,(iy,ix)=ndimage.distance_transform_edt(seeds==0,return_indices=True)
    closest=seeds[iy,ix]
    for n,box in enumerate(boxes,1):
        if labels[n] or box is None:continue
        members=(groups[box]==n)&solid[box]
        if not members.any():continue
        gap=float(distance[box][members].min())
        opaque_pixels=int(np.count_nonzero(members & (alpha[box]>=110)))
        if gap>min(w,h)*.085 or (opaque_pixels<5 and gap>5):
            continue
        votes=np.bincount(closest[box][members],minlength=5)
        labels[n]=votes[1:].argmax()+1
    owner=labels[groups]
    pieces=[]
    for i in range(1,5):
        piece=keyed.copy()
        piece.putalpha(Image.fromarray(np.where(owner==i,alpha,0).astype(np.uint8)))
        a=piece.getchannel("A")
        bounds=a.point(lambda value:255 if value>=100 else 0).getbbox()
        if not bounds:raise ValueError("Empty keyed cel")
        l,t,r,b=bounds
        piece=piece.crop((max(0,l-1),max(0,t-1),min(w,r+1),min(h,b+1)))
        pieces.append((piece,body_anchor(piece)))
    return pieces

def body_anchor(image):
    mask=np.asarray(image.getchannel("A"))>150
    _,xs=np.nonzero(mask[int(image.height*.45):int(image.height*.83)])
    return float(np.median(xs)) if len(xs) else image.width/2

def make_strip(sheet,pickup=None):
    pieces=separate_poses(sheet)
    if pickup is not None:
        single=remove_plate(pickup)
        single=single.crop(single.getchannel("A").getbbox())
        height=pieces[3][0].height
        single=single.resize((round(single.width*height/single.height),height),Image.Resampling.LANCZOS)
        pieces[3]=(single,body_anchor(single))
    scale=min(min(98/im.height,92/max(1,pivot),92/max(1,im.width-pivot)) for im,pivot in pieces)
    strip=Image.new("RGBA",(tile_w*4,tile_h))
    sizes=[]
    for i,(im,pivot) in enumerate(pieces):
        sprite=im.resize((max(1,round(im.width*scale)),max(1,round(im.height*scale))),Image.Resampling.LANCZOS)
        x=i*tile_w+anchor_x-round(pivot*scale)
        if x<i*tile_w+1 or x+sprite.width>(i+1)*tile_w-1 or sprite.height>ground:
            raise ValueError("Cel exceeds padded texture")
        strip.alpha_composite(sprite,(x,ground-sprite.height))
        sizes.append(list(sprite.size))
    if max(size[1] for size in sizes)<82:
        raise ValueError("Silhouettes unexpectedly small "+str(sizes))
    return strip,sizes

def cmd(argv,**kwargs):
    return subprocess.check_output(argv,stderr=subprocess.PIPE,**kwargs)

def font(size):
    for name in ["/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
                 "/usr/share/fonts/truetype/noto/NotoSansJP-Regular.ttf"]:
        if pathlib.Path(name).exists():
            return ImageFont.truetype(name,size,index=0)
    raise ValueError("Japanese font missing")

labels=["剣士","盾衛","鐘術師","時織師","鍛冶師","星弓士","潮槍士","指揮者",
        "零時の番鐘","大歯車の番人","天球儀の観測者","満ち潮の巫女","残刻の主"]
palette=["#edaf75","#8be3c5","#cdb5fb","#99dfff","#ffac7a","#b7c8fa","#78dcd5","#e7c783",
         "#cca77d","#fc995f","#b4a4df","#90d7cd","#e2a3a6"]
atlas=Image.new("RGBA",(tile_w*4,tile_h*(len(ids)+role_count)))
rows=[]
sizes={}
for i,ident in enumerate(ids):
    original=Image.open(io.BytesIO(get(sources["sheets"][ident])))
    pickup=sources.get("pickups",{}).get(ident)
    replacement=Image.open(io.BytesIO(get(pickup))) if pickup else None
    strip,sizes[ident]=make_strip(original,replacement)
    rows.append(strip)
    output_row=i if i<role_count else i+role_count
    atlas.alpha_composite(strip,(0,output_row*tile_h))
    if i<role_count:
        echo=ImageOps.colorize(ImageOps.grayscale(strip),black="#092b34",mid="#4db6a9",white="#e2fff2",midpoint=113)
        echo.putalpha(strip.getchannel("A"))
        atlas.alpha_composite(echo,(0,(role_count+i)*tile_h))
atlas.save(root/"battle-atlas.webp",lossless=True,method=6)
atlas.close()

# A human-size viewing sheet also shows every original pose away from the combat HUD.
board=Image.new("RGB",(1184,1050),"#101b1b")
d=ImageDraw.Draw(board)
heading,small,name=font(40),font(17),font(20)
d.text((38,18),"残響の継承",font=heading,fill="#f5e3b9")
d.text((275,44),"戦闘スプライト原画",font=small,fill="#accaaf")
d.line((40,89,1143,89),fill="#64766a",width=1)
def section(y,label,caption):
    d.text((41,y),label,font=name,fill="#efdcad")
    d.text((205,y+4),caption,font=small,fill="#a9bfac")
section(101,"鐘守の八職","待機　／　走り・二姿　／　攻撃・詠唱")
section(622,"五人の番人","待機　／　予兆　／　攻撃　／　攻撃後")
for i,strip in enumerate(rows):
    j=i if i<role_count else i-role_count
    x=38+(j%2)*563
    y=(143 if i<role_count else 664)+(j//2)*117
    d.rounded_rectangle((x,y,x+540,y+106),radius=5,fill="#1d2b29",outline="#34483e",width=1)
    d.line((x+1,y+7,x+1,y+97),fill=palette[i],width=3)
    d.text((x+12,y+5),labels[i],font=small,fill=palette[i])
    for col in range(4):
        tile=strip.crop((col*tile_w,0,(col+1)*tile_w,tile_h)).resize((139,81),Image.Resampling.LANCZOS)
        board.paste(tile,(x+2+col*130,y+24),tile)
board.save(root/"battle-poses.webp",quality=88,method=6)

checks={"frames":sizes}
with tempfile.TemporaryDirectory() as tmp:
    tmp=pathlib.Path(tmp)
    src=tmp/"cover.mp4"
    src.write_bytes(get(sources["film"]))
    movie=root/"living-cover.mp4"
    cmd(["ffmpeg","-nostdin","-y","-i",str(src),"-map","0:v:0","-an","-vf","scale=1280:720:flags=lanczos,setsar=1","-c:v","libx264","-threads","2","-preset","medium","-profile:v","main","-crf","23","-maxrate","1000k","-bufsize","850k","-pix_fmt","yuv420p","-movflags","+faststart",str(movie)])
    meta=json.loads(cmd(["ffprobe","-v","error","-show_entries","stream=codec_type,codec_name,width,height,nb_frames,r_frame_rate,duration","-of","json",str(movie)]))["streams"]
    if len(meta)!=1 or meta[0]["codec_name"]!="h264" or abs(float(meta[0]["duration"])-5)>.15:
        raise ValueError(meta)
    checks["movie"]=meta[0];checks["movie_bytes"]=movie.stat().st_size
    frames=[]
    for time in [0,1.25,2.5,3.75,4.90]:
        jpg=cmd(["ffmpeg","-nostdin","-v","error","-ss",str(time),"-i",str(movie),"-frames:v","1","-vf","scale=320:180","-f","image2pipe","-c:v","mjpeg","-threads","1","-"])
        frames.append(Image.open(io.BytesIO(jpg)).convert("RGB"))
    evidence=Image.new("RGB",(960,360),"#101b1b")
    for i,frm in enumerate(frames):
        evidence.paste(frm,((i%3)*320,(i//3)*180))
    evidence.save(proof/"film-contact.jpg",quality=88)
    motion=float(np.abs(np.asarray(frames[0],dtype=float)-np.asarray(frames[2],dtype=float)).mean())
    if motion<.7:raise ValueError("No visible motion")
    checks["mean_midpoint_difference"]=round(motion,2)
    checks["sounds"]={}
    for region,url in sources["sounds"].items():
        sample=tmp/(region+".mp3");sample.write_bytes(get(url))
        raw=cmd(["ffmpeg","-nostdin","-v","error","-i",str(sample),"-ac","1","-ar","44100","-f","f32le","-"])
        wave=np.frombuffer(raw,dtype="<f4")
        peak=float(np.max(np.abs(wave)))
        if peak<.018:raise ValueError("Silent warning "+region)
        audible=np.flatnonzero(np.abs(wave)>max(.002,peak*.04))
        start=max(0,int(audible[0])-150)
        sampledata=np.zeros(44100,dtype="<f4")
        portion=wave[start:start+44100]
        sampledata[:len(portion)]=portion*(.78/peak)
        sampledata[-800:]*=np.linspace(1,0,800)
        dest=root/("tell-"+region+".mp3")
        cmd(["ffmpeg","-nostdin","-y","-v","error","-f","f32le","-ar","44100","-ac","1","-i","-","-c:a","libmp3lame","-b:a","96k",str(dest)],input=sampledata.tobytes())
        checks["sounds"][region]={"source_peak":round(peak,3),"source_onset_ms":round(start/44.1),"samples":len(sampledata)}
(proof/"inspection.json").write_text(json.dumps(checks,indent=2)+"\n")
print(json.dumps(checks,ensure_ascii=False))
