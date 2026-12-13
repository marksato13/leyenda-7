"""Genera 22 retratos originales con Blender 5.3. Sistema local en mm, origen entre ojos.
blender -b --factory-startup --python-exit-code 1 -P arte/rostros.py
Las dos resoluciones comparten índices entre jugadores, sin fotos ni texturas externas.
"""
import bpy,math,random,json,base64,struct
from pathlib import Path
from math import pi,sin,cos,exp,sqrt
root=Path(__file__).resolve().parents[1]
out=root/'src/mundo/plantel.js'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
def sat(v):return max(0,min(1,v))
def gauss(x,w):return exp(-(x/w)**2)
def smooth(a,b,v):
    t=sat((v-a)/(b-a))
    return t*t*(3-2*t)
def muestra(a,y):
    for p,q in zip(a,a[1:]):
        if y<=q[0]:
            u=sat((y-p[0])/(q[0]-p[0]))
            return tuple(x+(z-x)*u for x,z in zip(p[1:],q[1:]))
    return a[-1][1:]
def b64(buf):return base64.b64encode(buf).decode()
semillas=[1+3*i+7*lado for lado in range(2) for i in range(11)]
dorsales=[1,2,4,3,8,9,7,5,6,10,11]
# Alzado, semiancho, superficie delantera y nuca
anillos=[(-124,7,61,40),(-120,22,76,12),(-113,38,82,-16),(-100,51,85,-51),(-88,59,83,-68),(-72,64,84,-84),(-55,68,84,-93),(-35,72,82,-101),(-18,75,81,-105),(0,74,80,-107),(18,74,82,-107),(43,75,78,-102),(63,72,72,-93),(81,62,62,-80),(96,46,44,-62),(105,28,26,-41),(110,3,-4,-13)]
def modelar(n,lejano):
    sem=semillas[n]
    mark=sem==19
    rng=random.Random(9307+sem)
    def var(a,b,especial):return especial if mark else rng.uniform(a,b)
    ancho=var(.92,1.065,1.035)
    mandibula=var(.84,1.10,.955)
    alto=var(.91,1.015,.971)
    nariz=var(15,22,15.5)
    aleta=var(12,17,14)
    ojo=var(29.7,34,31.7)
    ceja=var(12.7,19,13.8)
    boca=var(19.8,26,22.8)
    inclinacion=var(-1,2.3,1.4)
    corte=1 if mark else (sem+n//4)%5
    barba=0 if mark else n%4
    V=[];F=[];col=[];cierre=[]
    def punto(x,y,z,mat=0,luz=1,dy=0):
        V.append((x/1000,-(z-5)/1000,(136+y*alto)/1000))
        col.append((mat,round(max(.1,min(1.58,luz))*150)))
        cierre.append(round(dy*alto*5))
    def superficie(nu,nv,fn,invertir=False,ciclo=False):
        base=len(V)
        for j in range(nv+1):
            for i in range(nu+1-int(ciclo)):fn(i/nu,j/nv)
        paso=nu+1-int(ciclo)
        for j in range(nv):
            for i in range(nu):
                a=base+j*paso+i;b=base+j*paso+(i+1)%paso
                quad=(a,b,b+paso,a+paso)
                F.append(quad[::-1] if invertir else quad)
    def dim(y):
        r,f,b=muestra(anillos,y)
        return r*ancho*(1+(mandibula-1)*gauss(y+94,34)),f,b
    def relieve(x,y):
        a=abs(x)
        pomulo=5.2*gauss(a-41,21)*gauss(y+23,16)
        orbita=-7.2*gauss(a-ojo,19)*gauss(y,10)
        frente=3.5*gauss(a-ojo,24)*gauss(y-ceja,8)
        dorso=nariz*gauss(a,9.6)*gauss(y+24,30)
        punta=nariz*.69*gauss(a,11)*gauss(y+39,8)
        ala=8.8*gauss(a-aleta,6.9)*gauss(y+43,6.3)
        labio=4.8*gauss(a,23)*gauss(y+69,13)
        menton=4*gauss(a,25)*gauss(y+101,12)
        return pomulo+orbita+frente+dorso+punta+ala+labio+menton
    def frente(x,y):
        r,f,b=dim(y)
        return (f+b)/2+(f-b)/2*sqrt(max(0,1-(x/r)**2))+relieve(x,y)
    def piel(u,v):
        y=alturas[round(v*(len(alturas)-1))]
        # Más aristas en la mitad anterior, sobre nariz y boca
        t=(u-.5)*2*pi;t-=.49*sin(t)
        r,f,b=dim(y);x=r*sin(t)
        z=(f+b)/2+(f-b)/2*cos(t)+relieve(x,y)*smooth(.1,.62,cos(t))
        sombra=1-.17*gauss(abs(x)-ojo,20)*gauss(y,10)-.23*gauss(y+49,5)*gauss(x,18)
        sombra*=1-.16*gauss(y+82,4)*gauss(x,20)
        sombra*=1-.23*smooth(-88,-124,y)
        sombra*=1-.12*smooth(36,74,y)
        if barba:
            sombra*=1-(.18*barba)*smooth(-71+abs(x)*.38,-101+abs(x)*.38,y)*(1-gauss(x,23)*gauss(y+71,11))
        punto(x,y,z,0,sombra)
    alturas=[-124,-120,-113,-105,-99,-92,-84,-78,-72,-68,-62,-56,-50,-47,-44,-41,-38,-34,-29,-23,-17,-12,-7,0,6,12,18,27,39,52,63,74,81,91,99,105,110]
    if lejano:alturas=alturas[::2]
    superficie(24 if lejano else 60,len(alturas)-1,piel,False,True)
    # Unión del cuello por solape interior. La base queda dentro del cuello animado.
    def junta(u,v):
        t=u*2*pi;r=44+10*smooth(0,.34,v)+1.2*v
        punto(r*sin(t),(-39+101*v)/alto-136, -10.5+(r+.6)*cos(t),0,1-.22*smooth(.36,.87,v))
    superficie(16 if lejano else 28,7,junta,False,True)
    def ovalo(x,y,z,rx,ry,rz,mat,luz=1):
        def bola(u,v):
            a=2*pi*u;h=3.06*(v-.5)
            punto(x+rx*cos(h)*sin(a),y+ry*sin(h),z+rz*cos(h)*cos(a),mat,luz)
        superficie(6 if lejano else 12,4 if lejano else 7,bola,False,True)
    for s in (-1,1):
        ovalo(s*74*ancho,-15,-2,12,29,16,0,.92)
        if not lejano:ovalo(s*78*ancho,-14,7,6.5,19,7,0,.54)
        x=s*aleta*.82;y=-46
        ovalo(x,y,frente(x,y)+.2,3.9,1.65,1.35,3)
        # Almendra, iris y ambos párpados se cierran en el mismo plano.
        def ojoP(u,v):
            a=2*u-1; x=s*ojo+15.6*a
            cont=max(.006,(1-a*a)**.76)
            yc=inclinacion*a*s-.4
            y=yc+(-4.6+10*v)*cont
            r=sqrt((a*15.6)**2+(y-.7)**2)
            mat=3 if r<2.55 else 4 if r<5.6 else 5 if r<6.25 else 2
            if not lejano and abs(a*15.6+1.55)<.84 and abs(y-2.25)<.79:mat=6
            z=frente(x,y)+.9+3.8*cont*(1-(2*v-1)**2)
            punto(x,y,z,mat,.98-.34*v**4,-(y-yc))
        superficie(10 if lejano else 24,4 if lejano else 10,ojoP)
        for arriba in (True,False):
            def parpado(u,v):
                a=2*u-1; x=s*ojo+15.6*a
                cont=max(.006,(1-a*a)**.76)
                y0=inclinacion*a*s-.4
                dif=(5.4 if arriba else -4.6)*cont
                y=y0+dif+(4.7 if arriba else -4)*v
                z=frente(x,y)+1.3+sin(pi*v)*1.3-v*1.65
                punto(x,y,z,1 if v==0 and arriba else 0,.73 if v==0 else .98,-dif*(1-v))
            superficie(10 if lejano else 20,2 if lejano else 4,parpado,not arriba)
        def peloCeja(u,v):
            x=s*(ojo-19+41*u)
            y=ceja+sin(u*pi)*4.2-u*3.4+(v-.5)*(6.6-4*u)*(.45+.55*smooth(0,.21,u))
            punto(x,y,frente(x,y)+1+sin(pi*v),1 if u>.045 else 0,.57+u*.39)
        superficie(7 if lejano else 14,2,peloCeja,s<0)
    def labio(u,v):
        a=u*2-1;x=boca*a
        y=-70+1.4*a*a+(v-.5)*11*(1-a*a)**.64
        y+=1.5*gauss(abs(a)-.28,.24)*v
        mat=5 if v==.5 else 7
        punto(x,y,frente(x,y)+1.1+2.6*(1-a*a)*abs(sin(2*pi*v)),mat,.72 if v>.5 else 1)
    superficie(12 if lejano else 24,4 if lejano else 8,labio)
    # Cabello en bandas con dirección y entradas distintas por perfil
    def pelo(u,v):
        a=(u-.5)*2*pi;c=cos(a);f=sin(a)
        borde=-45+46*smooth(-.8,.25,c)+63*smooth(.24,.81,c)-7*gauss(f,.37)*max(c,0)
        borde+=4*sin(3*a+corte)*max(c,0)-16*gauss(abs(a)-1.27,.10)
        if corte==0:borde+=8*max(c,0)
        if corte==2:borde-=9*max(c,0)
        y=borde+(110-borde)*v
        r,fr,b=dim(y)
        ondas=(sin(a*24+v*7)+sin(a*37-v*4))*.54
        altoP=[3,14,21,9,24][corte]
        largo=[2,5,7,4,9][corte]
        raya=gauss(a-.48+.5*v,.075)*max(c,0)
        alza=(altoP+ondas*2-6*raya)*(1+.26*f)*smooth(35,99,y)
        ext=(largo+ondas*.95-2*raya)*smooth(0,.12,v)+.8
        if corte==0:ext=max(ext,2.8);alza=max(alza,3.1*smooth(36,96,y))
        if v==0:ext=-1.1;alza=0
        if corte==4:alza+=2.4*sin(18*a+v*23)
        punto((r+ext)*f-(7 if corte==1 else 1)*v,y+alza,(fr+b)/2+((fr-b)/2+ext)*c,1,1+ondas*.33-.36*raya)
    superficie(24 if lejano else 80,6 if lejano else 12,pelo,False,True)
    # Cerrar la coronilla, la base del mentón queda dentro de la cara.
    paso=24 if lejano else 80
    F.append(tuple(range(len(V)-paso,len(V))))
    nombre=('PER' if n<11 else 'CHI')+' %02d'%dorsales[n%11]+(' MARK' if mark else '')+' LOD'+str(int(lejano))
    mesh=bpy.data.meshes.new(nombre)
    mesh.from_pydata(V,[],F);mesh.update()
    assert not mesh.validate()
    mesh.polygons.foreach_set('use_smooth',[True]*len(F))
    obj=bpy.data.objects.new(nombre,mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location=((n%11-5)*.26,0,-(n//11)*.36)
    obj.hide_set(lejano);obj.hide_render=lejano
    mat=material
    obj.data.materials.append(mat)
    colors=mesh.color_attributes.new(name='Tono',type='FLOAT_COLOR',domain='POINT')
    pal=paleta(n)
    for i,(m,c) in enumerate(col):
        colors.data[i].color=tuple(x*c/150 for x in pal[m])+(1,)
    obj.shape_key_add(name='Base')
    blink=obj.shape_key_add(name='Parpadeo')
    for i,k in enumerate(cierre):
        if k:blink.data[i].co.z+=k/5000
    mesh.calc_loop_triangles()
    idx=[k for tri in mesh.loop_triangles for k in tri.vertices]
    # El triangulado de los quads se comparte, incluso cuando Blender prefiere otra diagonal.
    stream=bytearray()
    for i,p in enumerate(mesh.vertices):
        x,z,y=p.co
        stream.extend(struct.pack('<hhhBBb',round(x*4000),round(y*4000),round(-z*4000),*col[i],cierre[i]))
    assert all(math.isfinite(x) for p in mesh.vertices for x in p.co)
    return idx,b64(stream),len(V)
def rgb(h):return tuple((int(h[i:i+2],16)/255)**2.2 for i in (0,2,4))
def paleta(n):
    s=semillas[n]
    piel=rgb('d49b72' if n==6 else ['e3b08a','c98f68','a8724c','7f4f33','5c3a26'][s%5])
    pelo=rgb('121114' if n==6 else ['1b1410','2e1f17','4a3222','0e0e0f','5f4630'][(s*7+3)%5])
    return [piel,pelo,rgb('eee4dd'),rgb('100907'),rgb('55321c'),rgb('361e17'),(1,1,1),tuple(a*b for a,b in zip(piel,[.86,.47,.54]))]
material=bpy.data.materials.new('Piel y cabello');material.use_nodes=True
tree=material.node_tree
vert=tree.nodes.new('ShaderNodeVertexColor');vert.layer_name='Tono'
tree.links.new(vert.outputs[0],tree.nodes.get('Principled BSDF').inputs['Base Color'])
data=[]
for far in (False,True):
    lod={}
    for i,s in enumerate(semillas):
        idx,buf,n=modelar(i,far)
        if i==0:
            lod['idx']=b64(struct.pack('<'+'H'*len(idx),*idx))
            print('LOD',int(far),n,'vertices',len(idx)//3,'triangulos')
        lod[s]=buf
    data.append(lod)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active;space.shading.color_type='VERTEX';space.clip_start=.001
        space.region_3d.view_rotation=(.70710678,.70710678,0,0)
        space.region_3d.view_perspective='ORTHO';space.region_3d.view_distance=1.8
        space.overlay.show_floor=False;space.overlay.show_axis_x=False;space.overlay.show_axis_y=False
out.write_text('// Blender 5.3 · generado por arte/rostros.py\nexport const plantel='+json.dumps(data,separators=(',',':'))+';\n',encoding='utf8')
print(out.stat().st_size,'bytes')
bpy.ops.wm.save_as_mainfile(filepath=str(root/'arte/Plantel.blend'),compress=True)
