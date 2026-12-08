import sys
from PIL import Image
src,names=sys.argv[1],sys.argv[2:]
a=Image.open(src); print(a.size)
for i,n in enumerate(names):
    a.crop((i*360,0,i*360+360,480)).save(f'../public/cards/{n}.webp',quality=82,method=6)
