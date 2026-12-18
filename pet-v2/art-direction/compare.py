from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import cv2 as cv, numpy as np
root=Path(__file__).resolve().parent
cv.setRNGSeed(5)

def subject(folder, edge, floor, bg):
    src=cv.imread(str(next((root/folder).glob('*.png'))))[:,:edge].copy()
    h,w=src.shape[:2]
    if folder.startswith('C'): src[485:,625:]=bg
    b,g,r=cv.split(src.astype('float32'))
    chroma=np.hypot((r-b)+(bg[0]-bg[2]),(g-b)+(bg[0]-bg[1]))
    delta=np.abs(b-bg[0])
    mask=np.full((h,w),cv.GC_PR_BGD,np.uint8)
    mask[(chroma>13)|(delta>28)]=cv.GC_PR_FGD
    mask[(chroma>39)|(delta>105)]=cv.GC_FGD
    mask[(chroma<6)&(delta<10)]=cv.GC_BGD
    mask[floor:]=0
    mask[:,0:4]=0;mask[:,:][-3:]=0;mask[:3]=0;mask[:,-4:]=0
    cv.grabCut(src,mask,None,np.zeros((1,65)),np.zeros((1,65)),4,cv.GC_INIT_WITH_MASK)
    matte=((mask==1)|(mask==3)).astype(np.uint8)
    n,labels,stats,centers=cv.connectedComponentsWithStats(matte)
    matte=np.uint8(labels==np.argmax(stats[1:,4])+1)*255
    matte=cv.morphologyEx(matte,cv.MORPH_CLOSE,np.ones((4,4),np.uint8))
    contours,_=cv.findContours(matte,cv.RETR_CCOMP,cv.CHAIN_APPROX_SIMPLE)
    for ct in contours:
        if cv.contourArea(ct)<950: cv.drawContours(matte,[ct],0,255,-1)
    matte=cv.GaussianBlur(cv.erode(matte,np.ones((3,3),np.uint8)),(7,7),1.05)
    im=Image.fromarray(cv.cvtColor(src,cv.COLOR_BGR2RGB));im.putalpha(Image.fromarray(matte))
    print(folder,im.getbbox());return im.crop(im.getbbox())

pets=[subject('A-jade',781,905,(227,215,215)),subject('B-cream',667,932,(228,220,219)),subject('C-clock',723,983,(209,202,201))]
S=2
board=Image.new('RGB',(1000*S,810*S),'#faf9f5')
d=ImageDraw.Draw(board)
ink='#163733';muted='#57706c';gold='#995329';light='#b7cec9'
def text(x,y,value,size,color=ink,latin=False,anchor='lm',bold=False):
    path='/System/Library/Fonts/'+(('Supplemental/Arial Bold.ttf' if bold else 'Supplemental/Arial.ttf') if latin else 'Hiragino Sans GB.ttc')
    ft=ImageFont.truetype(path,size*S,index=0 if latin else int(bold))
    d.text((x*S,y*S),value,font=ft,fill=color,anchor=anchor)

def rect(a,b,c,e,r,f): d.rounded_rectangle(tuple(v*S for v in (a,b,c,e)),radius=r*S,fill=f)
text(47,36,'SALARY CLOCK    /    CHARACTER STUDY      01',12,muted,True,bold=True)
text(45,86,'薪时钟   /   谁来陪你上班？',31,bold=True)
text(954,86,'角色概念稿   ·   非实时渲染',15,muted,anchor='rm')
d.line((46*S,122*S,954*S,122*S),fill='#cbd7d2',width=S)
rect(30,201,970,457,19,'#e8eeed');rect(30,472,970,728,19,'#1d2d39')
centres=[190,500,810]
for i,(x,pet) in enumerate(zip(centres,pets)):
    text(x,155,['A   青玉灵龙','B   奶油幼龙','C   打工小神兽'][i],21,ink,anchor='mm',bold=True)
    text(x,182,['琥珀角   /   如意云尾','薄荷角   /   铃铛与肉垫','半睁眼   /   时钟领带'][i],14,muted,anchor='mm')
    for top,height in [(201,208),(472,160)]:
        cx=x*S;cy=(top+128)*S;hh=height*S;ww=round(pet.width*hh/pet.height)
        scaled=pet.resize((ww,hh),Image.Resampling.LANCZOS)
        ground=cy+hh//2
        shadow=Image.new('RGBA',board.size);ds=ImageDraw.Draw(shadow);rad=ww*.43
        ds.ellipse((cx-rad,ground-8*S,cx+rad,ground+3*S),fill=(1,17,23,64 if top==201 else 126))
        shadow=shadow.filter(ImageFilter.GaussianBlur(5*S));board.paste(shadow,(0,0),shadow)
        board.paste(scaled,(cx-ww//2,cy-hh//2),scaled)
for x in [345,655]:
    for y,color in [(201,'#d3dedd'),(472,'#354754')]:d.line((x*S,(y+22)*S,x*S,(y+234)*S),fill=color,width=S)
text(47,767,'浅底：角色高 208 px     /     深底：角色高 160 px',15,ink)
text(953,767,'按 256 × 256 桌宠窗口模拟  ·  原尺寸查看',14,muted,anchor='rm')
board.resize((1000,810),Image.Resampling.LANCZOS).save(root/'薪时钟-桌宠等高对照.png')
