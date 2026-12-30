import numpy as np
from PIL import Image, ImageFilter
z=np.load('fond.npz'); ciel=Image.fromarray((z['c'][300:850,1050:1850]*255).astype('u1'))
def sur(p,w,h,flou):
    f=ciel.resize((w,h),Image.BICUBIC).filter(ImageFilter.GaussianBlur(flou)).convert('RGBA'); i=Image.open(p).convert('RGBA').resize((w,h),Image.LANCZOS); f.alpha_composite(i); return f.convert('RGB')
if __name__ == '__main__': sur('p_maitresse.png',1600,1100,9).save('ile-maitresse.jpg',quality=93)
P=Image.new('RGB',(1612,1112),'white')
for k,t in enumerate(('arche','dalle','aiguille','grappe')): P.paste(sur(f'p_{t}.png',800,550,6),((k%2)*812,(k//2)*562))
P.save('iles-satellites.jpg',quality=92)
