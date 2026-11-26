"""Original WishTree gift geometry. Run with blender -b -t 2 -P assets/build_gift.py."""
import bpy
from math import cos, pi, sin
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)

def material(name, color, metallic, roughness):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    if name == 'Crimson velvet':
        shader.inputs['Sheen Weight'].default_value = .24
        shader.inputs['Sheen Tint'].default_value = (.40,.020,.035,1)
        shader.inputs['Sheen Roughness'].default_value = .7
    return mat

velvet = material('Crimson velvet',(.22,.006,.018),.04,.62)
gold = material('Champagne gold',(.83,.51,.15),.82,.32)
inside = material('Warm lining',(.53,.13,.033),.35,.43)

def solid(name, center, dimensions, mat, parent=None, bevel=.045):
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    obj.location = center
    rim = obj.modifiers.new('Rounded edges','BEVEL')
    rim.width = bevel
    rim.segments = 3
    normal = obj.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    normal.keep_sharp = True
    obj.data.materials.append(mat)
    obj.parent = parent
    return obj

def ribbon(name, points, width, mat, parent):
    verts, faces = [], []
    for index, point in enumerate(points):
        tangent = points[min(index+1,len(points)-1)]-points[max(0,index-1)]
        side = tangent.cross(Vector((0,0,1))).normalized() * width / 2
        verts.extend([point+side, point-side])
        if index: faces.append((2*index-2,2*index-1,2*index+1,2*index))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.data.materials.append(mat)
    thickness = obj.modifiers.new('Satin thickness','SOLIDIFY')
    thickness.thickness = .015
    for polygon in mesh.polygons: polygon.use_smooth = True

solid('Base',(0,0,.08),(1.8,1.62,.16),velvet)
solid('Gold interior floor',(0,0,.18),(1.63,1.45,.04),inside,bevel=.015)
for sign in (-1,1):
    solid('Front and back',(0,sign*.76,.44),(1.80,.11,.76),velvet)
    solid('Side walls',(sign*.85,0,.44),(.11,1.48,.76),velvet)
    solid('Gold lip x',(0,sign*.76,.82),(1.80,.105,.026),gold,bevel=.01)
    solid('Gold lip y',(sign*.85,0,.82),(.105,1.50,.026),gold,bevel=.01)
    solid('Vertical front ribbon',(0,sign*.816,.431),(.27,.017,.76),gold,bevel=.01)
    solid('Vertical side ribbon',(sign*.907,0,.431),(.017,.27,.76),gold,bevel=.01)

lid = bpy.data.objects.new('GiftLid',None)
bpy.context.collection.objects.link(lid)
lid.location.z = .84
solid('Lid crown',(0,0,.115),(1.91,1.73,.23),velvet,lid,.052)
solid('Gold lid rim',(0,0,.02),(1.92,1.74,.035),gold,lid,.016)
solid('Gold cross ribbon',(0,0,.235),(1.89,.26,.023),gold,lid,.009)
solid('Gold long ribbon',(0,0,.239),(.26,1.72,.023),gold,lid,.009)
solid('Bow knot',(0,0,.31),(.27,.25,.18),gold,lid,.072)
for index in range(8):
    angle = index*pi/4
    length = (.67 if index%2 else .78)
    points = []
    for sample in range(49):
        t = sample*pi*2/48
        radial = .065+length*(1-cos(t))*.5
        drift = .11*sin(t)
        points.append(Vector((radial*cos(angle)-drift*sin(angle),
                              radial*sin(angle)+drift*cos(angle),
                              .32+.41*(1-cos(t))*.5+.11*sin(t))))
    ribbon('Satin bow loop',points,.17 if index%2 else .20,gold if index%2 else velvet,lid)
for sign in (-1,1):
    points = [Vector((sign*t*.55,-t*.65,.34-t*.09+.065*sin(t*3*pi))) for t in [i/30 for i in range(31)]]
    ribbon('Trailing bow ribbon',points,.19,velvet,lid)

bpy.ops.export_scene.gltf(filepath='public/media/gift.glb',export_format='GLB',export_apply=True)
