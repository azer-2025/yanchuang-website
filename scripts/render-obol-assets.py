"""Render the original mechanical specimen and workshop plates for the homepage.

Run with Blender's Python API (bpy) and Pillow: python scripts/render-obol-assets.py.
"""

import math
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
from mathutils import Vector
from PIL import Image, ImageOps


OUTPUT = Path(__file__).resolve().parents[1] / 'public' / 'media' / 'obol'
FRAMES = 60
FRAME_SIZE = 384
ATLAS_COLUMNS = 6


def material(name, color, metal, roughness, texture=160):
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    nodes = result.node_tree.nodes
    links = result.node_tree.links
    shader = nodes.get('Principled BSDF')
    shader.inputs['Metallic'].default_value = metal
    coords = nodes.new('ShaderNodeTexCoord')
    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = texture
    noise.inputs['Detail'].default_value = 2
    links.new(coords.outputs['Object'], noise.inputs['Vector'])
    color_ramp = nodes.new('ShaderNodeValToRGB')
    for stop, brightness in zip(color_ramp.color_ramp.elements, (.72, 1.14)):
        stop.color = (*[min(1, channel * brightness) for channel in color], 1)
    links.new(noise.outputs['Fac'], color_ramp.inputs[0])
    links.new(color_ramp.outputs['Color'], shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value = roughness
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = .18
    bump.inputs['Distance'].default_value = .008
    links.new(noise.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    return result


def finish(obj, surface, bevel=0, parent=None):
    if surface:
        obj.data.materials.append(surface)
    if bevel:
        border = obj.modifiers.new('Machined edges', 'BEVEL')
        border.width, border.segments = bevel, 3
        border.harden_normals = True
    if parent:
        obj.parent = parent
    return obj


def cylinder(radius, depth, position, surface=None, bevel=0, vertices=96, parent=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=position)
    obj = bpy.context.object
    for poly in obj.data.polygons:
        poly.use_smooth = len(poly.vertices) == 4
    return finish(obj, surface, bevel, parent)


def block(position, size, surface, bevel=.025, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=position)
    obj = bpy.context.object
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, surface, bevel, parent)


def torus(radius, tube, position, surface, parent=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=tube, major_segments=96,
                                    minor_segments=10, location=position)
    obj = bpy.context.object
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return finish(obj, surface, parent=parent)


def drill(obj, holes):
    cutters = [cylinder(radius, 1.0, (x, y, 0), vertices=40) for x, y, radius in holes]
    bpy.ops.object.select_all(action='DESELECT')
    for cutter in cutters:
        cutter.select_set(True)
    bpy.context.view_layer.objects.active = cutters[0]
    if len(cutters) > 1:
        bpy.ops.object.join()
    cutter = bpy.context.object
    bpy.context.view_layer.objects.active = obj
    hole = obj.modifiers.new('Bores', 'BOOLEAN')
    hole.object = cutter
    bpy.ops.object.modifier_apply(modifier=hole.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


def bolt(x, y, z, radius, surface, parent=None):
    head = cylinder(radius, .07, (x, y, z), surface, .007, 6, parent)
    head.rotation_euler.z = .24
    return head


def empty(name):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    return obj


def flange(brass, gold, steel, black, scale=1):
    group = empty('Six-hole drive flange')
    holes = [(math.cos(i * math.tau / 6) * .77, math.sin(i * math.tau / 6) * .77, .095) for i in range(6)]
    ring = cylinder(1, .22, (0, 0, 0))
    drill(ring, holes + [(0, 0, .28)])
    finish(ring, brass, .026, group)
    hub = cylinder(.48, .29, (0, 0, .07))
    drill(hub, [(0, 0, .28)])
    finish(hub, steel, .018, group)
    for radius, z, tube in ((.934, .094, .012), (.901, .104, .005), (.595, .112, .008),
                            (.502, .112, .009), (.306, .215, .011)):
        torus(radius, tube, (0, 0, z), gold if radius > .5 else steel, group)
    for x, y, radius in holes:
        torus(radius + .012, .012, (x, y, .107), gold, group)
    for i in range(24):
        angle = i * math.tau / 24
        dash = block((.865 * math.cos(angle), .865 * math.sin(angle), .110),
                     (.022 if i % 4 == 0 else .013, .003, .003), black, .001, group)
        dash.rotation_euler.z = angle
    for i in range(8):
        angle = i * math.tau / 8
        bolt(.378 * math.cos(angle), .378 * math.sin(angle), .213, .031, gold, group)
    group.scale = (scale,) * 3
    return group


def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def setup(width, height, distance, target=(0, 0, 0), lens=52):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 8
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.world.color = (.045, .045, .045)
    scene.view_settings.view_transform = 'AgX'
    bpy.ops.object.camera_add(location=distance)
    camera = bpy.context.object
    camera.data.lens = lens
    aim(camera, target)
    scene.camera = camera
    for position, energy, size, color in (
        ((-3, 4, 5), 520, 4, (1, .84, .66)),
        ((4, 1, 3), 390, 2.1, (.64, .76, 1)),
        ((1, -4, -2), 460, 2.2, (1, .66, .4)),
    ):
        bpy.ops.object.light_add(type='AREA', location=position)
        light = bpy.context.object
        light.data.energy, light.data.size, light.data.color = energy, size, color
        aim(light, target)
    return scene


def capture(scene, file):
    scene.render.filepath = str(file)
    bpy.ops.render.render(write_still=True)
    with Image.open(file) as frame:
        return frame.convert('RGBA')


def vice(steel, black, brass):
    group = empty('Workshop vice')
    block((0, -.58, -.1), (2.8, .8, .9), black, .11, group)
    block((-.85, .21, .02), (.94, 1.1, 1.2), black, .13, group)
    block((.93, .15, -.04), (.74, .94, 1.15), black, .11, group)
    for x in (-.41, .58):
        block((x, .51, .42), (.2, .55, .82), steel, .032, group)
        for i in range(12):
            block((x, .30 + i*.036, .838), (.17, .013, .026), black, .003, group)
    shaft = cylinder(.13, 2.1, (0, -.54, .44), steel, .01, parent=group)
    shaft.rotation_euler.y = math.pi/2
    for i in range(14):
        thread = torus(.132, .012, (-.55+i*.065, -.54, .44), steel, group)
        thread.rotation_euler.y = math.pi/2
    cylinder(.24, .21, (1.37, -.54, .57), brass, .028, parent=group)
    return group


def caliper(steel, black):
    group = empty('Vernier caliper')
    block((0, 0, 0), (3.7, .23, .12), steel, .018, group)
    for x, width in ((-1.73, .22), (-.44, .32)):
        block((x, -.46, .006), (width, .94, .14), steel, .016, group)
        fine = block((x+.14, -.97, .006), (width, .30, .13), steel, .012, group)
        fine.rotation_euler.z = .7
        block((x, .22, 0), (width*.68, .34, .12), steel, .016, group)
    block((-.37, 0, .095), (.88, .44, .10), black, .023, group)
    block((-.37, .021, .156), (.67, .22, .019), steel, .015, group)
    bolt(-.72, .17, .18, .046, steel, group)
    for i in range(35):
        x = -.9 + i*.078
        mark = .11 if i % 5 == 0 else .056
        block((x, .102 - mark / 2, .062), (.008, mark, .005), black, .001, group)
    return group


def save_plate(scene, local, name, transparent=False):
    image = capture(scene, local)
    if not transparent:
        image = image.convert('RGB')
    image.save(OUTPUT / (name + '.webp'), quality=90, method=6)


def trace(start, end, z, width, surface, parent=None):
    dx, dy = end[0] - start[0], end[1] - start[1]
    strip = block(((start[0] + end[0]) / 2, (start[1] + end[1]) / 2, z),
                  (math.hypot(dx, dy), width, .009), surface, .002, parent)
    strip.rotation_euler.z = math.atan2(dy, dx)


def chip(steel, graphite, parent=None):
    package = empty('Integrated circuit')
    if parent:
        package.parent = parent
    block((0, 0, .11), (1.3, 1.15, .17), graphite, .034, package)
    cylinder(.047, .009, (-.49, .42, .20), steel, .002, 24, package)
    for side in (-1, 1):
        for index in range(8):
            y = -.455 + index * .13
            block((side * .72, y, .066), (.20, .052, .032), steel, .005, package)
            block((side * .823, y, .043), (.09, .053, .038), steel, .005, package)
    return package


def render_directions():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    steel = material('Satin nickel', (.33, .36, .37), .77, .36)
    graphite = material('Graphite ceramic', (.033, .039, .038), .35, .42)
    copper = material('Brass traces', (.53, .285, .089), .77, .31)
    green = material('Solder mask', (.056, .119, .094), .37, .42)
    desk = material('Workshop desk', (.049, .046, .038), .3, .59, 37)
    cream = material('Uncoated paper', (.61, .54, .41), .02, .79)
    ink = material('Report ink', (.067, .077, .068), .04, .75)
    glass = material('Terminal glass', (.018, .037, .033), .31, .31)
    mint = material('Terminal ink', (.18, .36, .25), .13, .51)

    with TemporaryDirectory() as scratch:
        local = Path(scratch) / 'frame.png'
        scene = setup(800, 1100, (1.85, -2.9, 6.9), lens=52)
        block((0, 0, -.87), (14, 14, .25), desk, 0)
        board = empty('Circuit assembly')
        board.location, board.rotation_euler.z = (.38, .04, -.59), -.23
        block((0, 0, -.07), (2.9, 2.4, .14), green, .075, board)
        for x in (-1.25, 1.25):
            for y in (-1, 1):
                torus(.085, .018, (x, y, .014), copper, board)
        for i in range(11):
            y = -.81 + .146 * i
            turn = -.27 + .065 * i
            trace((-1.1, y), (turn, y), .009, .023, copper, board)
            trace((turn, y), (.69 + .03 * i, y + .18), .009, .023, copper, board)
            cylinder(.038, .009, (-1.12, y, .012), copper, .002, 20, board)
        processor = chip(steel, graphite, board)
        processor.location, processor.scale = (.40, .21, .028), (.52,) * 3
        for i in range(5):
            x = -.98 + .38 * i
            block((x, -.94, .056), (.20, .13, .09), graphite, .02, board)
            block((x + .09, -.94, .056), (.04, .13, .093), steel, .005, board)
        block((1.09, .46, .115), (.40, .69, .20), steel, .035, board)
        block((1.30, .46, .113), (.018, .50, .119), graphite, .011, board)
        save_plate(scene, local, 'direction-embedded')

        scene = setup(680, 740, (1.2, -2.05, 3.52), lens=55)
        processor = chip(steel, graphite)
        processor.rotation_euler.z = -.38
        save_plate(scene, local, 'direction-chip', True)

        scene = setup(800, 1100, (1.72, -3.2, 6.38), lens=49)
        block((0, 0, -.9), (14, 14, .25), desk, 0)
        laptop = empty('Laptop')
        laptop.location, laptop.rotation_euler.z = (-.09, -.08, -.63), .16
        block((0, -.37, 0), (2.65, 1.85, .15), steel, .072, laptop)
        block((0, -.25, .078), (2.23, .92, .035), graphite, .035, laptop)
        for row in range(4):
            for col in range(10):
                block((-.95 + .21 * col, -.58 + row * .22, .105),
                      (.163, .155, .027), steel, .018, laptop)
        block((0, -1.035, .077), (.84, .32, .02), graphite, .03, laptop)
        lid = empty('Display hinge')
        lid.parent = laptop
        lid.location, lid.rotation_euler.x = (0, .55, .09), 1.03
        block((0, .79, 0), (2.65, 1.59, .111), steel, .063, lid)
        block((0, .81, .067), (2.40, 1.36, .037), glass, .035, lid)
        trace((-1.07, 1.30), (1.05, 1.30), .09, .019, steel, lid)
        for i, length in enumerate((.72, 1.23, .91, 1.45, 1.19, .63, 1.06, .87)):
            left = -.89 + .11 * (i % 3)
            trace((left, 1.15 - i * .132), (left + length, 1.15 - i * .132),
                  .09, .024, mint if i % 3 else copper, lid)
        save_plate(scene, local, 'direction-software')

        scene = setup(680, 740, (1.2, -1.3, 3.44), lens=50)
        drive = empty('Portable drive')
        drive.rotation_euler.z = .48
        block((0, 0, 0), (1.36, .78, .24), graphite, .09, drive)
        block((0, 0, .126), (1.16, .62, .04), steel, .069, drive)
        for i in range(9):
            trace((-.43 + i * .1, -.25), (-.43 + i * .1, .25), .153, .016, graphite, drive)
        block((.67, 0, -.002), (.30, .33, .113), steel, .014, drive)
        save_plate(scene, local, 'direction-drive', True)

        scene = setup(800, 1100, (-1.43, -2.8, 6.7), lens=53)
        block((0, 0, -.9), (14, 14, .25), desk, 0)
        for x, y, z, angle in ((-.52, .34, -.735, -.31), (.27, -.19, -.684, .16)):
            sheet = empty('Report page')
            sheet.location, sheet.rotation_euler.z = (x, y, z), angle
            block((0, 0, 0), (1.77, 2.36, .034), cream, .022, sheet)
            trace((-.65, .90), (.34, .90), .020, .052, ink, sheet)
            for index, length in enumerate((1.22, .93, 1.14, .72)):
                Y = .70 - .115 * index
                trace((-.66, Y), (-.66 + length, Y), .020, .022, ink, sheet)
            trace((-.66, -.76), (.60, -.76), .020, .015, ink, sheet)
            for index, height in enumerate((.25, .39, .35, .57, .66)):
                block((-.53 + .23 * index, -.71 + height / 2, .025),
                      (.13, height, .011), copper if index == 4 else ink, .003, sheet)
        save_plate(scene, local, 'direction-management')

        scene = setup(680, 740, (1.36, -1.4, 3.43), lens=51)
        pen = empty('Fountain pen and cap')
        pen.rotation_euler.z = -.55
        for length, radius, x, y, surface in (
            (1.3, .083, -.22, -.20, graphite), (.12, .081, .465, -.20, copper),
            (.21, .047, .62, -.20, copper), (.67, .105, .08, .20, graphite),
            (.06, .11, .37, .20, copper),
        ):
            barrel = cylinder(radius, length, (x, y, 0), surface, .025, 48, pen)
            barrel.rotation_euler.y = math.pi / 2
        block((.094, .20, .108), (.44, .046, .031), copper, .02, pen)
        save_plate(scene, local, 'direction-pen', True)


def patinated_surface(name, shadows, body, highlights):
    surface = bpy.data.materials.new(name)
    surface.use_nodes = True
    nodes = surface.node_tree.nodes
    links = surface.node_tree.links
    shader = nodes.get('Principled BSDF')
    shader.inputs['Metallic'].default_value = .63
    shader.inputs['Roughness'].default_value = .64
    coords = nodes.new('ShaderNodeTexCoord')

    mottling = nodes.new('ShaderNodeTexNoise')
    mottling.inputs['Scale'].default_value = 10
    mottling.inputs['Detail'].default_value = 5
    links.new(coords.outputs['Object'], mottling.inputs['Vector'])
    tones = nodes.new('ShaderNodeValToRGB')
    dark, light = tones.color_ramp.elements
    dark.position, dark.color = .23, (*shadows, 1)
    light.position, light.color = .79, (*highlights, 1)
    tones.color_ramp.elements.new(.52).color = (*body, 1)
    links.new(mottling.outputs['Fac'], tones.inputs[0])
    links.new(tones.outputs['Color'], shader.inputs['Base Color'])

    pores = nodes.new('ShaderNodeTexNoise')
    pores.inputs['Scale'].default_value = 110
    pores.inputs['Detail'].default_value = 3
    links.new(coords.outputs['Object'], pores.inputs['Vector'])
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = .46
    bump.inputs['Distance'].default_value = .026
    links.new(pores.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    return surface


def grade_bronze(image):
    alpha = image.getchannel('A')
    tones = ImageOps.grayscale(image).point(lambda pixel: min(255, max(0, (pixel - 24) * 1.06)))
    colored = ImageOps.colorize(tones, '#170f0a', '#dfb67e', mid='#6f4e29')
    colored.putalpha(alpha)
    return colored


def render_bronze():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    bronze = patinated_surface('Cast bronze', (.012, .008, .004), (.11, .050, .015), (.36, .191, .060))
    edges = patinated_surface('Worn bronze', (.024, .012, .004), (.22, .106, .029), (.54, .313, .109))
    inset = patinated_surface('Dark bronze inset', (.009, .008, .005), (.057, .026, .010), (.25, .12, .033))
    oxide = patinated_surface('Oxide', (.006, .005, .002), (.018, .015, .008), (.055, .042, .020))
    with TemporaryDirectory() as scratch:
        local = Path(scratch) / 'frame.png'
        scene = setup(FRAME_SIZE, FRAME_SIZE, (0, 0, 3.5), lens=47)
        for light in (obj for obj in scene.objects if obj.type == 'LIGHT'):
            light.data.energy *= .54
            light.data.color = (1, .81, .57)
        scene.world.color = (.017, .013, .009)

        rotor = flange(bronze, edges, inset, oxide)
        atlas = Image.new('RGBA', (FRAME_SIZE * ATLAS_COLUMNS, FRAME_SIZE * math.ceil(FRAMES / ATLAS_COLUMNS)))
        for index in range(FRAMES):
            phase = index / FRAMES * math.tau
            rotor.rotation_euler = (.14 + .18 * math.sin(phase), -.22 + phase, -.17 - .16 * math.sin(phase))
            image = grade_bronze(capture(scene, local))
            if index == 0:
                image.save(OUTPUT / 'bronze-poster.webp', quality=93)
            atlas.paste(image, ((index % ATLAS_COLUMNS) * FRAME_SIZE, (index // ATLAS_COLUMNS) * FRAME_SIZE))
        atlas.save(OUTPUT / 'bronze-turn.webp', quality=88, method=6)


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    brass = material('Satin bronze', (.64, .325, .103), .83, .31)
    gold = material('Polished bronze edges', (.89, .507, .217), .87, .23)
    steel = material('Brushed steel', (.36, .37, .37), .79, .32)
    black = material('Cast graphite', (.085, .076, .063), .66, .43, 55)
    bench = material('Workshop surface', (.052, .044, .035), .24, .58, 28)
    with TemporaryDirectory() as scratch:
        local = Path(scratch) / 'frame.png'
        scene = setup(FRAME_SIZE, FRAME_SIZE, (0, 0, 3.5), lens=47)
        rotor = flange(brass, gold, steel, black)
        atlas = Image.new('RGBA', (FRAME_SIZE*ATLAS_COLUMNS, FRAME_SIZE*math.ceil(FRAMES/ATLAS_COLUMNS)))
        for i in range(FRAMES):
            phase = i / FRAMES * math.tau
            rotor.rotation_euler = (.14 + .18*math.sin(phase), -.22 + phase, -.17 - .16*math.sin(phase))
            image = capture(scene, local)
            if not i:
                image.save(OUTPUT / 'flange-poster.webp', quality=92)
            atlas.paste(image, ((i % ATLAS_COLUMNS)*FRAME_SIZE, (i // ATLAS_COLUMNS)*FRAME_SIZE))
        atlas.save(OUTPUT / 'flange-turn.webp', quality=87, method=6)

        scene = setup(730, 1070, (1.65, -1.45, 5), target=(0, 0, 0), lens=48)
        fixture = vice(steel, black, brass)
        fixture.rotation_euler = (.32, -.33, -.54)
        save_plate(scene, local, 'fixture', True)

        scene = setup(730, 1080, (1.7, -.7, 5.25), lens=46)
        gauge = caliper(steel, black)
        gauge.rotation_euler = (.13, -.11, 1.06)
        save_plate(scene, local, 'caliper', True)

        scene = setup(800, 1100, (2.2, -3.7, 6.8), target=(0, -.05, 0), lens=55)
        block((0, 0, -.86), (14, 14, .25), bench, 0)
        mount = block((.55, .08, -.64), (2.85, 2.15, .24), bevel=0, surface=None)
        drill(mount, [(1.64, .82, .13), (-.54, .82, .13), (1.64, -.66, .13), (-.54, -.66, .13)])
        finish(mount, black, .06)
        for x, y in ((1.64, .82), (-.54, .82), (1.64, -.66), (-.54, -.66)):
            torus(.16, .025, (x, y, -.50), steel)
        for index in range(4):
            bolt(-1.1 + index*.44, -1.55, -.69, .1, steel)
        save_plate(scene, local, 'assembly', False)

        scene = setup(800, 1100, (-1.8, -3.5, 6.8), target=(0, -.05, 0), lens=51)
        block((0, 0, -.73), (14, 14, .25), bench, 0)
        for index, height in enumerate((.23, .38, .61)):
            gauge_block = block((-.88 + index * .52, .93, -.605 + height / 2),
                                (.43, .89, height), steel, .018)
            gauge_block.rotation_euler.z = -.28
        for index, length in enumerate((.68, .88, 1.1)):
            pin = cylinder(.08, length, (-.91 + index * .55, -1.29, -.52), brass, .012)
            pin.rotation_euler = (math.pi / 2, 0, -.28)
        save_plate(scene, local, 'inspection', False)

        scene = setup(1280, 680, (1.4, -2.55, 6.15), lens=57)
        block((0, 0, -.78), (16, 16, .25), bench, 0)
        rotor = flange(brass, gold, steel, black, 1.05)
        rotor.location = (0, -.10, -.34)
        gauge = caliper(steel, black)
        gauge.location, gauge.rotation_euler.z = (2.18, .70, -.53), 1.1
        fixture = vice(steel, black, brass)
        fixture.location, fixture.rotation_euler.z = (-2.3, .76, -.38), -.4
        save_plate(scene, local, 'workbench', False)


if __name__ == '__main__':
    if '--bronze' in sys.argv:
        render_bronze()
    elif '--directions' in sys.argv:
        render_directions()
    else:
        main()
        render_directions()
        render_bronze()
