"""Copa de LEYENDA 7. Ejecutar con Blender 5.3 en modo background.

blender --background --factory-startup --python-exit-code 1 --python arte/copa.py
Opcionalmente agrega -- ruta/imagen.png para conservar el render en disco.
"""
from pathlib import Path
from math import sin, cos, pi
from mathutils import Vector
import base64
import bpy
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 80
scene.cycles.max_bounces = 4
scene.cycles.use_denoising = True
scene.cycles.seed = 7
scene.render.resolution_x = scene.render.resolution_y = 192
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.compression = 100
scene.render.film_transparent = True
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
world = bpy.data.worlds.new('Estudio')
world.color = (.24, .21, .23)
scene.world = world


def material(nombre, rgb, metal=0, brillo=.28):
    mat = bpy.data.materials.new(nombre)
    if mat.node_tree is None:
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = brillo
    return mat


oro = material('Oro', (1, .492, .043), .82, .22)
luz = material('Oro claro', (1, .69, .175), .78, .17)
sombra = material('Bronce', (.49, .148, .014), .72)
rojo = material('Carmesí', (.70, .005, .031), .12, .41)
blanco = material('Blanco', (.98, .97, .93), .10, .45)
tinta = material('Obsidiana', (.013, .024, .064), .35, .21)


def objeto(nombre, datos, mat):
    o = bpy.data.objects.new(nombre, datos)
    scene.collection.objects.link(o)
    if mat:
        datos.materials.append(mat)
    return o


def forma(nombre, puntos, caras, mat, bisel=0, suave=False):
    datos = bpy.data.meshes.new(nombre)
    datos.from_pydata(puntos, [], caras)
    datos.update()
    if suave:
        for f in datos.polygons:
            f.use_smooth = True
    o = objeto(nombre, datos, mat)
    if bisel:
        borde = o.modifiers.new('Bisel', 'BEVEL')
        borde.width = bisel
        borde.segments = 3
    return o


def girar(nombre, perfil, mat):
    n = 96
    pts = [(r*cos(2*pi*i/n), r*sin(2*pi*i/n), h) for r,h in perfil for i in range(n)]
    caras = [(j*n+i, j*n+(i+1)%n, (j+1)*n+(i+1)%n, (j+1)*n+i)
             for j in range(len(perfil)-1) for i in range(n)]
    caras += [tuple(reversed(range(n))),tuple(range(len(pts)-n, len(pts)))]
    return forma(nombre, pts, caras, mat, .013, True)


def aro(z, radio, grosor, mat):
    bpy.ops.mesh.primitive_torus_add(major_segments=80, minor_segments=16,
        major_radius=radio, minor_radius=grosor, location=(0,0,z))
    bpy.context.object.data.materials.append(mat)
    bpy.ops.object.shade_smooth()


def curva(nombre, puntos, radio, mat):
    c = bpy.data.curves.new(nombre, 'CURVE')
    c.dimensions = '3D'
    c.bevel_depth = radio
    c.bevel_resolution = 5
    spline = c.splines.new('BEZIER')
    spline.bezier_points.add(len(puntos)-1)
    for punto, pos in zip(spline.bezier_points, puntos):
        punto.co = pos
        punto.handle_left_type = punto.handle_right_type = 'AUTO'
    return objeto(nombre, c, mat)


# Pedestal escalonado, tallo y copa hueca.
girar('Pedestal',[(.84,0),(.89,.05),(.89,.18),(.77,.24),(.70,.57),(.64,.61)],tinta)
aro(.055,.87,.033,oro)
aro(.205,.825,.032,luz)
girar('Pie',[(.75,.58),(.75,.65),(.66,.7),(.64,.74),(.42,.81),(.29,.9),
             (.21,1.03),(.19,1.36),(.3,1.55),(.54,1.72)],oro)
aro(.64,.72,.037,luz)
aro(.76,.57,.035,sombra)
aro(1.06,.22,.054,luz)
aro(1.34,.235,.052,luz)
girar('Cuenco',[(.31,1.48),(.48,1.56),(.68,1.69),(.89,1.91),(1.04,2.2),
                (1.12,2.59),(1.155,3.06),(1.175,3.42),(1.23,3.62),
                (1.15,3.62),(1.1,3.39),(1.045,2.64),(.97,2.24),(.81,1.96),(.5,1.72)],oro)
aro(1.59,.51,.052,luz)
aro(1.76,.735,.04,sombra)
aro(3.43,1.183,.034,sombra)
aro(3.615,1.21,.076,luz)

# Barras y cintas onduladas. Las tres franjas comparten perfil para no dejar grietas.
for signo in (-1,1):
    curva('Asa',[(signo*x,0,z) for x,z in [(1.1,3.25),(1.55,3.50),(1.84,3.4),
          (1.86,3.07),(1.65,2.61),(1.29,2.33),(.97,2.12)]], .105, oro)
    perfil = [(1.58,.07,3.43),(1.60,-.10,3.61),(1.63,-.22,3.42),(1.64,-.24,3.23),
              (1.57,-.30,2.87),(1.65,-.34,2.48),(1.83,-.25,2.08),(1.80,-.23,1.78),(1.68,-.18,1.39)]
    for k,mat in enumerate([rojo,blanco,rojo]):
        pts = [(signo*(x+(u-1.5)*.117),y-.032*(u-1.5)**2,z+(.11 if i==8 and u in (1,2) else 0))
               for i,(x,y,z) in enumerate(perfil) for u in (k,k+1)]
        o = forma('Cinta',pts,[(i,i+1,i+3,i+2) for i in range(0,len(pts)-2,2)],mat,suave=True)
        o.modifiers.new('Dobladillo','SOLIDIFY').thickness = .012

# Escudo esmaltado y un 7 dibujado a mano en relieve.
def relieve(nombre, contorno, frente, alto, mat, bisel=.014):
    n = len(contorno)
    pts = [(x,-frente+y,z+alto) for y in (0,.058) for x,z in contorno]
    caras = [tuple(range(n)),tuple(reversed(range(n,2*n)))]
    caras += [(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
    forma(nombre,pts,caras,mat,bisel)


escudo = [(-.63,.56),(-.63,.04),(-.55,-.25),(-.34,-.47),(0,-.71),(.34,-.47),
          (.55,-.25),(.63,.04),(.63,.56),(0,.64)]
relieve('Escudo',escudo,1.187,2.74,luz,.024)
relieve('Esmalte',[(x*.88,z*.86) for x,z in escudo],1.21,2.74,rojo)
relieve('Dorsal',[(-.30,.365),(-.345,.137),(.067,.137),(-.239,-.402),
                   (.022,-.402),(.334,.188),(.362,.365)],1.269,2.74,blanco)
for x in (-.38,0,.38):
    estrella = [(x+(.147 if i%2==0 else .065)*cos(pi/2+i*pi/5),
                 (.147 if i%2==0 else .065)*sin(pi/2+i*pi/5)) for i in range(10)]
    relieve('Estrella',estrella,.786,.417,oro,.005)


def mirar(o, pos):
    o.rotation_euler = (Vector(pos)-o.location).to_track_quat('-Z','Y').to_euler()


def panel(pos, potencia, ancho, alto, rgb):
    datos = bpy.data.lights.new('Luz de estudio','AREA')
    datos.energy,datos.shape,datos.size,datos.size_y,datos.color = potencia,'RECTANGLE',ancho,alto,rgb
    foco = objeto('Panel',datos,None)
    foco.location = pos
    mirar(foco,(0,0,2))


panel((-4,-3,4.6),525,2.4,5,(1,.9,.76))
panel((4,-2,3.5),340,1.1,5,(1,.97,.87))
panel((-1,3,5.4),680,3,2,(1,.75,.46))
panel((0,-3,7),280,3,2,(1,1,1))
cam = objeto('Vista frontal',bpy.data.cameras.new('Cámara'),None)
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 4.52
cam.location = (0,-12,4.8)
mirar(cam,(0,0,1.88))
scene.camera = cam


def renderizar(archivo):
    scene.render.filepath = str(archivo)
    bpy.ops.render.render(write_still=True)
    imagen = base64.b64encode(archivo.read_bytes()).decode('ascii')
    modulo = ROOT/'src'/'motor'/'copa.js'
    modulo.write_text("// Generado con arte/copa.py en Blender.\nexport const copa7 = 'data:image/png;base64," +
                      imagen + "';\n", encoding='utf8')


if '--' in sys.argv:
    renderizar(Path(sys.argv[sys.argv.index('--')+1]).resolve())
else:
    with tempfile.TemporaryDirectory() as d:
        renderizar(Path(d)/'copa7.png')
