# Style ids must exist in src/gfx/terrainStyles, or the block is drawn as meadow.
# All terrain proposals in one level: seven crosses, each laid out like the bog level. python3 level.py OUT.json
import json,sys
B=lambda *a:list(a)
SETS=[  # name, grid place, [(style,name,left look,right look) forward,right,back,left, fifth beyond one arm]
 ('Forest',(-1,-1),[('forest','Mossy Forest','Stepped','Strata'),('forestTrees','Old Trees','Oak','Birch'),('forestAutumn','Autumn','Golden','Crimson'),('forestCanopy','Treetops','Summer','Blossom')]),
 ('Ice',(0,-1),[('ice','Snow on Blue Ice','Slabs','Glacier'),('ice-crystal','Crystal','Columns','Shards'),('ice-lake','Frozen Lake','Snowy edge','Clear'),('ice-rock','Snowy Rock','Deep','Light'),('ice-igloo','Igloo','Bricks','Carved')]),
 ('Cloud',(1,-1),[('cloud_billow','Billow','Heaped','Drifting'),('cloud_sunset','Sunset','Rolls','Glow'),('cloud_scroll','Scroll','Curls','Waves'),('cloud_storm','Storm','Thunder','Brewing')]),
 ('Canyon',(-1,0),[('canyon','Caprock','Stepped','Strata'),('canyonSlot','Slot Canyon','Flutes','Waves'),('canyonBasalt','Basalt Gorge','Broken','Columns'),('canyonCopper','Copper Canyon','Splinters','Facets')]),
 ('Bog',(0,0),[('bogPeat','Peat','Cut','Old wood'),('bogReed','Reeds','Thatch','Wattle'),('bogMire','Mire','Slumped','Fungus'),('bogLily','Lily','Shelves','Trailing')]),
 ('Beach',(1,0),[('beachcastle','Sandcastle','Moulded','Dripped'),('beachcoral','Coral','Star coral','Brain coral'),('beachwood','Driftwood','Planks','Logs'),('beachrocks','Sea Rocks','Boulders','Columns')]),
 ('Desert',(0,1),[('desert','Dunes','Stepped','Strata'),('desert_lake','Dried Lake','Clay plates','Salt crust'),('desert_fossil','Fossil Cliffs','Shells','Bones'),('desert_town','Desert Town','Plastered','Bare brick'),('desert_bloom','In Bloom','Flowers','Cactus')]),
]
PITCH=76; SPLIT=True
FIFTH={'Ice':0,'Desert':2}  # the arm that the fifth design stands beyond (it points out of the level)
P=[];n=0;where=[]
def add(t,pos,props={},scale=(1,1,1),yaw=0):
    global n;n+=1;P.append(dict(id=f'p{n}',type=t,pos=[round(x,3) for x in pos],rot=0,yaw=yaw,scale=list(scale),props=props))
def block(w,h,d,x,y,z,style,sides,more={}): add('terrain_block',(x,y,z),dict(sides=sides,**({'style':style} if style else {}),**more),(w/8,h,d/8))
add('start',(0,.1,0),yaw=180)
for name,(gx,gz),opts in SETS:
    cx,cz=gx*PITCH,gz*PITCH; block(9,3,9,cx,-3,cz,None,'v2'); arms=[]
    for i,(style,label,a,b) in enumerate(opts):
        k=i if i<4 else FIFTH[name]; far=0 if i<4 else 28
        at=lambda u,v:[(cx+u,cz-v),(cx+v,cz+u),(cx-u,cz+v),(cx-v,cz-u)][k]   # forward is -z, then +x, +z, -x
        def b_(w,h,d,u,y,v,s,more={}): x,z=at(u,v+far); block(*((w,h,d) if k%2==0 else (d,h,w)),x,y,z,style,s,more)
        alone={'join':'off'} if name=='Cloud' else {}  # a thin path joined to a cloud island makes a strip of wall stand up along the island's edge
        if far: b_(3,.7,6.2,0,-.75,10,'v2',alone)
        else: b_(3,.7,8.7,0,-.75,8.75,'v2',alone)
        if SPLIT: b_(12,3,22,-6,-3,24,'v2'); b_(12,3,22,6,-3,24,'v1')
        else: b_(24,3,22,0,-3,24,'v2')
        for sg,s in((-1,'v2'),(1,'v1')):
            b_(2.6,1.2,2.6,sg*3.2,0,19.2,s); b_(7,2.4,6,sg*7.4,0,22,s); b_(4.4,5,4.4,sg*8.6,0,28.6,s)
        b_(3.4,.7,3.4,0,3.0,26,'v2')
        face=[0,-90,180,90][k]
        for text,u,v in((label,3.2,14.2),(a,-7.4,17.2),(b,7.4,17.2)): x,z=at(u,v+far); add('signpost',(x,0,z),{'text':text},yaw=face)
        mx,mz=at(0,far+24); x,z=at(0,far+15.3); arms.append(dict(name=label,style=style,looks=[a,b],mid=[mx,mz],half=[12,11] if k%2==0 else [11,12],at=[x,.05,z],yaw=[180,90,0,-90][k]))
    where.append(dict(name=name,at=[cx,.05,cz],designs=arms))
# meadow bridges between neighbouring crosses, from the back of one island to the back of the next
G={s[1] for s in SETS}
for gx,gz in G:
    if (gx+1,gz) in G: block(7,.7,3,gx*PITCH+PITCH/2,-.75,gz*PITCH,None,'v2')
    if (gx,gz+1) in G: block(3,.7,7,gx*PITCH,-.75,gz*PITCH+PITCH/2,None,'v2')
json.dump(dict(name='All terrain designs',version=1,settings=dict(killY=-20,skybox={'v':1,'base':'grass'}),parts=P,where=where),open(sys.argv[1],'w'))
print(len(P),'parts')
