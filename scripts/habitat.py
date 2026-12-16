"""Run with blender -b --factory-startup -P scripts/habitat.py from the repo root.
Units are metres. Helpers accept (east, south, height) in the floor plan.
The editable document retains individual furniture; only the delivery mesh is batched.
"""

import bpy, bmesh, math, random
from math import sin, cos, pi
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree

rng = random.Random(51)
bpy.ops.wm.read_factory_settings(use_empty=True)
root = Path(__file__).resolve().parents[1]
out = root / "public/demo/residence.glb"
src = root / "design/habitat.blend"
src.parent.mkdir(exist_ok=True)
mats = {}
iv = "EFECE4"
oak = "91654B"
dark = "27292A"
brown = "513B31"
sage = "606854"
mint = "B4B29F"
rust = "CF7046"
brass = "BB9053"
stone = "CDC6B9"
ice = "C9E1E8"


def room(name):
    global group
    group = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(group)


def material(c):
    if c not in mats:
        m = bpy.data.materials.new(c)
        m.use_nodes = True
        bs = m.node_tree.nodes.get("Principled BSDF")
        rgb = [(int(c[i : i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)]
        bs.inputs["Base Color"].default_value = (*rgb, 1)
        bs.inputs["Roughness"].default_value = 0.32 if c in (brass, ice, dark) else 0.74
        bs.inputs["Metallic"].default_value = 0.55 if c == brass else 0.02
        m.diffuse_color = (*rgb, 1)
        mats[c] = m
    return mats[c]


def mesh(verts, faces, x, y, z, c, name="Detail", smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(material(c))
    ob = bpy.data.objects.new(name, data)
    ob.location = (x, -y, z)
    group.objects.link(ob)
    if smooth:
        for f in data.polygons:
            f.use_smooth = True
    return ob


def box(x, y, z, w, d, h, c, r=0.015, name="Joinery", angle=0):
    vs = [(i * w / 2, j * d / 2, k * h / 2) for k in (-1, 1) for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]
    ob = mesh(
        vs,
        [(3, 2, 1, 0), (4, 5, 6, 7)] + [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)],
        x,
        y,
        z,
        c,
        name,
    )
    ob.rotation_euler.z = angle
    if r:
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=min(r, 0.47 * min(w, d, h)),
            segments=4 if r > 0.05 else 2,
            affect="EDGES",
        )
        bm.to_mesh(ob.data)
        bm.free()
    return ob


def lathe(x, y, z, profile, c, name="Ceramic", n=24):
    v = [(r * cos(i * 2 * pi / n), r * sin(i * 2 * pi / n), h) for r, h in profile for i in range(n)]
    f = [
        (j + i, j + (i + 1) % n, j + (i + 1) % n + n, j + i + n)
        for j in range(0, len(v) - n, n)
        for i in range(n)
    ]
    ob = mesh(v, f + [tuple(reversed(range(n))), tuple(range(len(v) - n, len(v)))], x, y, z, c, name, True)
    for p in ob.data.polygons[-2:]:
        p.use_smooth = False
    return ob


def disc(x, y, z, r, h, c, name="Round", n=24):
    return lathe(x, y, z, [(r, -h / 2), (r, h / 2)], c, name, n)


def soft(x, y, z, w, d, h, c, p=0.55, name="Textile", n=24):
    def pow2(a):
        return math.copysign(abs(a) ** p, a)

    v = []
    angles = [pi * (j / 12 - 0.5) for j in range(13)]
    if p < 0.6:
        for k in (0.11, 0.035, 0.007, 0.0006):
            angles.extend([-pi / 2 + k, pi / 2 - k])
    for b in sorted(angles):
        for i in range(n):
            a = 2 * pi * i / n
            crease = 1 + 0.024 * cos(a * 9 + 2 * b) * sin(b * 2) ** 2
            v.append(
                (
                    w * 0.5 * pow2(cos(b) * cos(a)),
                    d * 0.5 * pow2(cos(b) * sin(a)),
                    h * 0.5 * pow2(sin(b)) * crease,
                )
            )
    ob = mesh(
        v,
        [
            (j + i, j + (i + 1) % n, j + (i + 1) % n + n, j + i + n)
            for j in range(0, len(v) - n, n)
            for i in range(n)
        ],
        x,
        y,
        z,
        c,
        name,
        True,
    )
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.0001)
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    return ob


import numpy as np

sand = "CDC2AF"
linen = "ECE6D9"
brass = "AD865A"
smoke = "91ACB6"
onyx = "373737"
light = "FFE6B8"
oakfloor = "BA9578"


def rod(a, b, r, c):
    delta = Vector((b[0] - a[0], a[1] - b[1], b[2] - a[2]))
    o = disc(*[(u + v) / 2 for u, v in zip(a, b)], r, delta.length, c, n=8)
    o.rotation_euler = delta.to_track_quat("Z", "Y").to_euler()
    return o


def shrub(x, y, z, s, tree=False):
    # Branching stems and tapered, folded leaves in several tones
    if tree:
        lathe(x, y, z, [(0.17, 0), (0.25, 0.08), (0.29, 0.47), (0.26, 0.52)], "938B7F")
        disc(x, y, z + 0.52, 0.24, 0.014, brown)
        z += 0.52
    v = []
    f = []
    for i in range(11 if tree else 6):
        a = 2.4 * i
        length = rng.uniform(0.5, 0.95) * s
        spread = s * rng.uniform(0.14, 0.36)
        base = (x, y, z)
        branch = (x + spread * cos(a), y + spread * sin(a), z + length)
        trunk = (x + 0.036 * sin(i), y + 0.028 * cos(i), z + 0.34 * s)
        rod(base, trunk, 0.009 if tree else 0.006, brown if tree else sage)
        rod(trunk, branch, 0.008 if tree else 0.005, brown if tree else sage)
        for j in range(35 if tree else 13):
            t = rng.uniform(0.55, 1)
            phi = rng.random() * pi * 2
            size = rng.uniform(0.075, 0.178) if tree else rng.uniform(0.08, 0.19)
            origin = Vector(
                (
                    trunk[0] + (branch[0] - trunk[0]) * t,
                    -trunk[1] - (branch[1] - trunk[1]) * t,
                    trunk[2] + (branch[2] - trunk[2]) * t,
                )
            )
            along = Vector((cos(phi), sin(phi), rng.uniform(-0.35, 1.35))) * size
            cross = Vector((-sin(phi), cos(phi), 0)) * size * 0.29
            k = len(v)
            v.extend(
                [
                    tuple(origin),
                    tuple(origin + along * 0.55 + cross),
                    tuple(origin + along * 0.55 + Vector((0, 0, 0.035))),
                    tuple(origin + along * 0.55 - cross),
                    tuple(origin + along),
                ]
            )
            f.extend([(k, k + 2, k + 1), (k, k + 3, k + 2), (k + 1, k + 2, k + 4), (k + 2, k + 3, k + 4)])
    o = mesh(v, f, 0, 0, 0, rng.choice(["4B5F35", "677540", "819059", "394E36"]), "Foliage")
    for poly in o.data.polygons:
        poly.use_smooth = True


def vase(x, y, z, r, c):
    lathe(
        x,
        y,
        z,
        [
            (r * 0.6, 0),
            (r, r * 0.6),
            (r * 0.91, r * 1.18),
            (r * 0.3, r * 1.66),
            (r * 0.29, r * 1.9),
            (r * 0.21, r * 1.9),
            (r * 0.2, r * 1.6),
        ],
        c,
    )


def books(x, y, z, count):
    for i in range(count):
        h = rng.uniform(0.21, 0.36)
        box(x + i * 0.065, y, z + h / 2, 0.06, 0.19, h, rng.choice([oak, dark, iv, mint, "AC7249"]), 0.004)
        box(x + i * 0.065, y + 0.097, z + 0.072, 0.043, 0.004, 0.009, brass, 0)


def chair(x, y, a=0, c=sand):
    for k in [-1, 1]:
        for l in [-1, 1]:
            rod((x + k * 0.23, y + l * 0.23, 0.01), (x + k * 0.17, y + l * 0.17, 0.44), 0.021, brown)
    soft(x, y, 0.46, 0.59, 0.58, 0.14, c, 0.58).rotation_euler.z = a
    verts = []
    faces = []
    for j in range(25):
        u = a - 1.51 + j * 3.02 / 24
        for i in range(10):
            b = 2 * pi * i / 10
            r = 0.277 + 0.048 * cos(b)
            verts.append((r * sin(u), -r * cos(u), 0.637 + 0.227 * sin(b) + 0.079 * cos(u - a)))
            if j < 24:
                faces.append((j * 10 + i, j * 10 + (i + 1) % 10, j * 10 + (i + 1) % 10 + 10, j * 10 + i + 10))
    faces += [tuple(range(10)), tuple(reversed(range(240, 250)))]
    mesh(verts, faces, x, y, 0, c, "Curved back", True)


def led(x, y, z, w, h=0.028, bed=False):
    box(x, y, z, w, 0.032, h, light, 0.007, "BedLamp" if bed else "WarmLamp")


def slats(x, y, z, w, h, count):
    box(x, y, z, w, 0.085, h, brown)
    for i in range(count):
        box(x - w / 2 + (i + 0.5) * w / count, y + 0.065, z, w / count * 0.52, 0.068, h, oak, 0.008)


def modular(x, y, z, w, d, h, c):
    soft(x, y, z, w, d, h, c, 0.34, n=32)


def basin(x, y, z, r, c):
    lathe(
        x,
        y,
        z,
        [
            (r * 0.7, 0),
            (r * 0.97, r * 0.32),
            (r, r * 0.54),
            (r * 0.9, r * 0.54),
            (r * 0.82, r * 0.26),
            (r * 0.45, r * 0.12),
            (0.02, r * 0.11),
        ],
        c,
        n=48,
    )
    disc(x, y, z + r * 0.13, 0.028, 0.01, brass)


room("01 • Architecture")
# The main slab stops at the facade. A second inset plinth carries the garden.
for x, y, w, d in [(0, -0.51, 12.54, 6.68), (-0.15, 3.46, 6.06, 1.32)]:
    box(x, y, -0.32, w - 0.14, d - 0.14, 0.32, "363331", 0.066)
    box(x, y, -0.126, w, d, 0.19, "C6BFB1", 0.035)
    box(x, y, -0.036, w - 0.065, d - 0.065, 0.018, brown, 0.006)
for j in range(33):
    x = -6.22
    while x < 6.21:
        end = min(6.22, x + (rng.uniform(0.6, 2.3) if x == -6.22 else 2.46))
        if end - x > 0.01:
            n = max(1, round((end - x) * 10))
            v = [
                (x + (end - x) * i / n, 3.80 - 0.2 * j - 0.2 * k / 2, 0)
                for i in range(n + 1)
                for k in range(3)
            ]
            mesh(
                v,
                [(i, i + 1, i + 4, i + 3) for i in range(3 * n) if i % 3 != 2],
                0,
                0,
                0,
                oakfloor,
                "Parquet",
            )
        x = end


def wall(x, y, w, d, h=3):
    box(x, y, h / 2, w, d, h, "E3DED2", 0.018)
    box(x, y, h + 0.01, w + 0.012, d + 0.012, 0.034, "6C6157", 0.008)
    box(x, y, 0.058, w + 0.018, d + 0.018, 0.116, "A59C8F", 0.008)


wall(0, -3.7, 12.48, 0.2)
wall(-6.13, -2.44, 0.19, 2.47)
wall(6.13, -1.48, 0.19, 4.34)
wall(2.6, -1.74, 0.15, 3.84)
wall(5.02, 0.66, 2.21, 0.13, 1.69)
wall(-5.05, 0.56, 2.24, 0.15, 1.43)
for sign in [-1, 1]:
    wall(6.13 * sign, 1.76, 0.19, 2.09, 0.51)
wall(-6.13, -0.24, 0.19, 1.94, 0.51)
# Panoramic window, split curtains with their pivots at the jambs
box(-1.89, -3.57, 1.49, 2.42, 0.05, 2.97, "A8BAC1", name="Glass")
for x in [-3.1, -2.31, -1.51, -0.7]:
    box(x, -3.5, 1.48, 0.034, 0.06, 2.96, dark)
for z in [0.06, 2.94]:
    box(-1.9, -3.5, z, 2.43, 0.1, 0.05, dark)
for sign in [-1, 1]:
    vs = []
    for j in range(10):
        for i in range(81):
            vs.append(
                (
                    -sign * 1.21 * i / 80,
                    0.054 * cos(pi * i / 5) + 0.012 * sin(j + i / 6),
                    0.028 + j * 0.32 + 0.014 * sin(i / 3),
                )
            )
    mesh(
        vs,
        [(i, i + 1, i + 82, i + 81) for i in range(729) if i % 81 < 80],
        -1.89 + sign * 1.21,
        -3.34,
        0,
        "D9D2C5",
        "DrapeL" if sign == -1 else "DrapeR",
        True,
    )

room("02 • Salon")
# Travertine media wall, fluted walnut end panel and floating console
slats(0.94, -3.53, 1.5, 3.13, 3, 42)
box(0.68, -3.375, 1.58, 2.59, 0.13, 2.42, "D5C9B4")
led(0.68, -3.29, 2.76, 2.55)
box(0.68, -3.25, 1.62, 2.17, 0.085, 1.26, "111314")
box(0.68, -3.2, 1.62, 2.1, 0.015, 1.18, "19242E", 0.003, "Television")
box(0.78, -3.13, 0.38, 3.06, 0.62, 0.34, brown, 0.03)
for i in range(4):
    box(-0.37 + i * 0.766, -2.807, 0.38, 0.75, 0.033, 0.314, oak, 0.007)
led(0.78, -2.86, 0.202, 2.94)
box(0.62, -3.03, 0.61, 1.25, 0.17, 0.105, dark, 0.04)
vase(2, -3.01, 0.56, 0.155, iv)
vase(1.75, -3.03, 0.56, 0.085, dark)
box(-4.22, -3.39, 2.743, 1.19, 0.38, 0.373, iv, 0.083)
box(-4.22, -3.19, 2.664, 1.03, 0.026, 0.05, dark, name="Vent")
shrub(-1.96, -2.731, 0, 2.21, True)
# Woven rug, sectional, contrasting bolsters
box(0.02, -0.59, 0.035, 4.24, 3.81, 0.065, "B2A996", 0.028)
for k in [-1, 1]:
    for j in range(3):
        box(0.02, -0.59 + k * (1.66 + j * 0.049), 0.071, 4.01, 0.017, 0.004, brown, 0)
for i in range(3):
    x = -1.08 + i * 1.06
    d = 1.89 if i == 2 else 1.08
    y = 0.91 - d / 2
    box(x, y, 0.165, 1.024, d - 0.035, 0.194, brown, 0.027)
    modular(x, y, 0.389, 1.049, d, 0.37, linen)
    modular(x, 0.806, 0.662, 1.055, 0.31, 0.755, linen)
    soft(x, 0.566, 0.816, 0.974, 0.294, 0.61, "E6DFD2", 0.54).rotation_euler.x = 0.22
for sign in [-1, 1]:
    modular(sign * 1.656, 0.398, 0.52, 0.274, 1.102, 0.646, linen)
    for j in range(2):
        ob = soft(
            sign * (1.29 - j * 0.385),
            0.246 - j * 0.068,
            0.81,
            0.55,
            0.23,
            0.542,
            [sage, "B28768", brown, sand][sign + 1 + j],
            0.63,
        )
        ob.rotation_euler = (0.18, sign * 0.19, sign * 0.26)
# Leather barrel chair and black stone table
chair(-1.81, -1.43, -2.21, "9B5937")
disc(-0.225, -0.995, 0.237, 0.555, 0.34, brown, n=48)
disc(-0.225, -0.995, 0.426, 0.733, 0.084, onyx, n=64)
for i, c in enumerate([iv, dark, iv]):
    box(-0.435, -1.08, 0.489 + i * 0.039, 0.415, 0.303, 0.036, c, 0.004, angle=-0.26)
vase(0.061, -0.884, 0.47, 0.123, "957B5E")
vase(0.241, -1.048, 0.47, 0.07, iv)
disc(1.993, 0.31, 0.067, 0.211, 0.083, dark)
rod((1.993, 0.31, 0.052), (1.993, 0.31, 1.632), 0.018, brass)
soft(1.993, 0.31, 1.65, 0.432, 0.432, 0.425, light, 1, "WarmLamp")

room("03 • Suite")
slats(4.36, -3.51, 1.52, 3.31, 2.98, 40)
box(4.36, -3.36, 0.757, 3.31, 0.112, 1.5, "AE967E", 0.05)
led(4.36, -3.286, 1.505, 3.28, 0.042, True)
box(4.36, -3.363, 2.171, 1.51, 0.066, 1.094, dark)
box(4.36, -3.311, 2.171, 1.446, 0.036, 1.03, "E0D6BE")
disc(4.605, -3.28, 2.345, 0.154, 0.017, "B5613A", n=48).rotation_euler.x = pi / 2
for j, c in enumerate(["C4AD8C", "958F78", "545E52", "38453F"]):
    v = []
    faces = []
    for k in range(49):
        x = k / 48
        z = 0.504 - 0.09 * j + 0.087 * cos(x * 8 + j) + 0.04 * sin(x * 13 + j * 3) + 0.01 * sin(x * 36)
        v.extend([(x * 1.4, 0, 0), (x * 1.4, 0, z)])
        if k:
            faces.append((2 * k - 2, 2 * k, 2 * k + 1, 2 * k - 1))
    mesh(v, faces, 3.66, -3.278 + 0.008 * j, 1.676, c, "Landscape")
box(4.36, -1.48, 0.036, 2.979, 3.656, 0.067, "B2A996")
box(4.36, -1.54, 0.282, 2.156, 3.02, 0.377, brown, 0.065)
modular(4.36, -1.54, 0.556, 2.077, 2.941, 0.316, iv)
for sign in [-1, 1]:
    x = 4.36 + sign * 1.376
    box(x, -2.834, 0.406, 0.553, 0.64, 0.45, oak, 0.041)
    disc(x, -2.835, 0.666, 0.141, 0.056, brass)
    soft(x, -2.835, 0.854, 0.329, 0.329, 0.332, light, 1, "BedLamp")
    for j, c in enumerate([sand, iv]):
        soft(
            4.36 + 0.49 * sign, -2.777 + 0.295 * j, 1.045 - 0.132 * j, 0.951, 0.427, 0.604, c, 0.48
        ).rotation_euler.x = -0.52
    soft(4.36 + 0.39 * sign, -2.141, 0.951, 0.72, 0.33, 0.414, sage, 0.49).rotation_euler.x = -0.42


# Continuous draped linen. Side folds and a narrow ribbed throw fall around the mattress.
def quilt(start, end, height, c, throw=False):
    vs = []
    faces = []
    for j in range(35):
        t = j / 34
        for i in range(65):
            u = (i - 32) / 32
            fold = 0.014 * sin(33 * u + 6 * t) + 0.009 * sin(24 * u - 11 * t) + 0.018 * cos(29 * t + 8 * u)
            fall = max(0, abs(u) - 0.77) / 0.23
            foot = 0 if throw else max(0, t - 0.9) * 10
            x = u * 1.32 - math.copysign(0.198 * fall**2, u)
            z = height + fold - 0.448 * fall**2 - 0.327 * foot**2 + 0.025 * cos(7 * u + 2 * t)
            if throw:
                z += 0.013 * cos(t * 30 * pi)
            vs.append((x, -start - (end - start) * t + 0.033 * sin(u * 7) + 0.10 * foot**2, z))
            if i and j:
                a = j * 65 + i
                faces.append((a - 66, a - 1, a, a - 65))
    mesh(vs, faces, 4.36, 0, 0, c, "Blanket", True)


quilt(-2.12, 0.019, 0.877, linen)
quilt(-0.966, -0.203, 0.951, "716B57", True)
modular(4.36, -1.907, 0.921, 2.172, 0.365, 0.17, iv)
box(4.36, 0.269, 0.222, 1.778, 0.413, 0.398, brown, 0.064)
modular(4.36, 0.269, 0.483, 1.809, 0.452, 0.149, sand)

room("04 • Kitchen")
for i in range(4):
    x = -5.661 + i * 0.698
    box(x, -3.113, 0.506, 0.682, 0.917, 0.982, oak)
    box(x, -2.64, 0.866, 0.329, 0.039, 0.016, brass)
    if i == 0:
        box(x, -3.149, 1.417, 0.697, 0.944, 2.834, onyx)
        box(x, -2.657, 1.88, 0.676, 0.029, 1.72, "4A4844")
        box(x, -2.626, 1.66, 0.038, 0.046, 1.152, brass)
    else:
        box(x, -3.347, 2.182, 0.687, 0.438, 0.533, brown)
        box(x, -3.556, 1.437, 0.696, 0.052, 0.859, "D5C9B4")
led(-4.244, -3.154, 1.91, 2.076)
box(-4.24, -3.119, 1.021, 2.093, 0.972, 0.089, "D5C9B4")
box(-4.794, -3.074, 1.073, 0.847, 0.649, 0.022, dark)
for j in [-1, 1]:
    for k in [-1, 1]:
        disc(-4.795 + j * 0.203, -3.074 + k * 0.15, 1.097, 0.116, 0.018, "525251")
box(-3.702, -3.058, 1.07, 0.72, 0.498, 0.029, "575A54")
rod((-3.703, -3.39, 1.05), (-3.703, -3.39, 1.448), 0.023, brass)
rod((-3.703, -3.39, 1.448), (-3.703, -3.119, 1.448), 0.023, brass)
box(-5.728, -1.411, 0.487, 0.62, 2.45, 0.967, oak)
box(-5.716, -1.418, 1.013, 0.692, 2.46, 0.087, "D5C9B4")
for j in range(3):
    lathe(-5.746, -1.85 + j * 0.267, 1.062, [(0.109, 0), (0.11, 0.269 - 0.055 * j)], iv)
disc(-3.744, -0.942, 0.444, 0.335, 0.882, brown)
disc(-3.744, -0.942, 0.926, 0.846, 0.088, "D5C9B4", n=48)
for i in range(4):
    a = i * pi / 2 + 0.21
    chair(-3.744 + 1.048 * sin(a), -0.942 + 1.048 * cos(a), a, "756451")
    x = -3.744 + 0.552 * sin(a)
    y = -0.942 + 0.552 * cos(a)
    disc(x, y, 0.986, 0.189, 0.025, dark)
    disc(x, y, 1.012, 0.152, 0.03, iv)
vase(-3.744, -0.942, 0.973, 0.108, "72644D")
shrub(-3.744, -0.942, 1.166, 0.435)

room("05 • Library")
slats(-5.047, 0.684, 0.723, 2.161, 1.432, 24)
box(-4.93, 1.616, 0.037, 2.032, 1.63, 0.063, "B2A996")
box(-4.98, 1.172, 0.769, 2.121, 0.827, 0.076, oak)
for x in [-5.857, -4.132]:
    box(x, 1.17, 0.387, 0.108, 0.693, 0.758, brown)
box(-4.782, 0.988, 1.249, 0.115, 0.075, 0.735, dark)
box(-4.782, 1.064, 1.364, 1.051, 0.089, 0.649, dark)
box(-4.782, 1.117, 1.364, 0.995, 0.023, 0.591, "496570")
box(-4.785, 1.428, 0.842, 0.633, 0.205, 0.039, iv)
books(-5.851, 1.008, 0.809, 6)
chair(-4.803, 2.029, 0.06, sage)
vase(-4.057, 1.136, 0.815, 0.113, dark)
shrub(-3.469, 1.557, 0, 1.22, True)

room("06 • Bath")
for i in range(5):
    for j in range(3):
        box(3.062 + i * 0.65, 1.101 + 0.663 * j, 0.043, 0.641, 0.654, 0.08, "BDB7AB")
box(5.157, 0.753, 0.874, 1.749, 0.059, 1.731, "D5C9B4")
disc(5.243, 0.811, 1.238, 0.41, 0.046, brass, n=48).rotation_euler.x = pi / 2
disc(5.243, 0.841, 1.238, 0.373, 0.032, "9DAEAC", n=48).rotation_euler.x = pi / 2
box(5.217, 1.14, 0.493, 1.42, 0.621, 0.688, oak)
box(5.217, 1.14, 0.867, 1.47, 0.671, 0.06, iv)
basin(5.214, 1.159, 0.894, 0.258, iv)
tub = lathe(
    3.737,
    1.833,
    0.084,
    [(0.42, 0), (0.592, 0.512), (0.588, 0.61), (0.534, 0.633), (0.499, 0.502), (0.414, 0.159)],
    iv,
    "Stone bath",
    56,
)
tub.scale.y = 1.449
disc(3.737, 1.833, 0.517, 0.496, 0.013, "7CA29D", n=48).scale.y = 1.419
rod((3.043, 1.803, 0.079), (3.043, 1.803, 0.939), 0.021, brass)
rod((3.043, 1.803, 0.939), (3.284, 1.803, 0.939), 0.021, brass)
for j in range(3):
    disc(5.042 + j * 0.216, 2.282, 0.179, 0.101, 0.195, iv)
box(5.29, 2.28, 0.088, 0.88, 0.473, 0.073, brown)
room("07 • Loggia")
for i in range(14):
    box(-0.15, 1.977 + i * 0.154, 0.045, 5.991, 0.148, 0.089, "835E49", 0.006)
for i in [-1, 1]:
    x = -0.15 + 2.412 * i
    box(x, 3.653, 0.303, 1.17, 0.713, 0.461, "78796C", 0.027)
    box(x, 3.653, 0.541, 1.072, 0.604, 0.02, brown)
    for j in range(6):
        shrub(x - 0.473 + 0.187 * j, 3.683 + sin(j) * 0.121, 0.544, rng.uniform(0.29, 0.61))
for x in [-1.112, 0.802]:
    chair(x, 2.979, (-1 if x < 0 else 1) * 1.117, linen)
disc(-0.15, 3.066, 0.293, 0.161, 0.482, dark)
disc(-0.15, 3.066, 0.548, 0.427, 0.051, "D5C9B4")
basin(-0.15, 3.066, 0.581, 0.126, brass)
box(-0.15, 3.012, 0.03, 5.95, 2.095, 0.053, brown)
box(-0.15, 4.044, 0.49, 5.98, 0.037, 0.873, smoke, 0.005, "Balustrade")
for z in [0.101, 0.941]:
    box(-0.15, 4.044, z, 5.98, 0.061, 0.043, dark)
for x in [-3.12, -1.638, 1.335, 2.824]:
    box(x, 4.042, 0.52, 0.036, 0.043, 0.865, dark)


# Textures are generated locally, packed into the source and embedded in the glTF.
def finish(name, colors, repeat):
    size = 256
    yy, xx = np.mgrid[0:size, 0:size] * 2 * pi / size
    noise = np.random.default_rng(7).normal(0, 1, xx.shape)
    if name == "Walnut":
        t = yy + 0.073 * sin_field(xx, yy)
        value = 0.93 + 0.06 * np.sin(28 * t) + 0.05 * np.sin(t * 68) + 0.03 * noise
    elif name == "Limestone":
        t = xx + yy + 0.25 * np.sin(3 * xx + np.sin(3 * yy)) + 0.063 * np.sin(13 * yy)
        value = 0.96 - 0.16 * np.exp(-19 * abs(np.sin(t * 2))) + 0.028 * noise
    else:
        value = 0.945 + 0.045 * noise + 0.028 * np.cos(78 * yy) * np.sin(xx * 83)
    for color in colors:
        mat = material(color)
        image = bpy.data.images.new(name + color, width=size, height=size)
        rgb = [int(color[i : i + 2], 16) / 255 for i in (0, 2, 4)]
        image.pixels.foreach_set(
            np.stack([*(np.clip(value * k, 0, 1) for k in rgb), np.ones_like(value)], axis=-1)
            .astype("f")
            .ravel()
        )
        image.pack()
        nodes = mat.node_tree.nodes
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = image
        tex.location = (-400, 320)
        mat.node_tree.links.new(tex.outputs[0], nodes.get("Principled BSDF").inputs[0])
        for ob in bpy.context.scene.objects:
            if ob.active_material != mat:
                continue
            uv = ob.data.uv_layers.new()
            for poly in ob.data.polygons:
                axis = max(range(3), key=lambda i: abs(poly.normal[i]))
                for l in poly.loop_indices:
                    x, y, z = ob.data.vertices[ob.data.loops[l].vertex_index].co
                    u, v = ((y, z), (x, z), (x, y))[axis]
                    uv.data[l].uv = (u / repeat, (v + ob.location.y * 0.15) / repeat)


def sin_field(x, y):
    return np.sin(x * 2 + np.sin(3 * y)) + 0.22 * np.sin(6 * x + y * 2)


bpy.context.view_layer.update()
finish("Walnut", [oakfloor, oak], 1.86)
finish("Limestone", ["D5C9B4", onyx], 1.46)
finish("Wool", [linen, "B2A996"], 0.68)
# Use extra samples across large flat surfaces for baked contact shading.
for ob in bpy.context.scene.objects:
    if ob.name.startswith("Joinery") and max(ob.dimensions) > 1.24:
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        for step in [0.86, 0.43, 0.214]:
            edges = [e for e in bm.edges if e.calc_length() > step]
            if edges:
                bmesh.ops.subdivide_edges(bm, edges=edges, cuts=1, use_grid_fill=True)
        bm.to_mesh(ob.data)
        bm.free()
# Keep the source editable. Merge only static geometry for the browser.
for ob in bpy.context.scene.objects:
    if ob.name.startswith("Balustrade"):
        ob.active_material.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value = 0.2
    if ob.active_material.name not in (
        "4B5F35",
        "677540",
        "819059",
        "394E36",
        linen,
        "716B57",
        sand,
        "756451",
        "9B5937",
        sage,
        "D9D2C5",
    ):
        ob.active_material.use_backface_culling = True
bpy.context.view_layer.update()
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(src), compress=True)
dynamic = ("BedLamp", "WarmLamp", "Television", "Glass", "DrapeL", "DrapeR", "Vent", "Balustrade")
batches = {}
for ob in list(bpy.context.scene.objects):
    key = next((k for k in dynamic if ob.name.split(".")[0] == k), ob.active_material.name)
    batches.setdefault(key, []).append(ob)
for key, obs in batches.items():
    if len(obs) > 1:
        with bpy.context.temp_override(active_object=obs[0], selected_editable_objects=obs):
            bpy.ops.object.join()
    obs[0].name = key

# Approximate diffuse contact shadows at vertices; lights remain live.
bpy.context.view_layer.update()
verts = []
faces = []
for ob in bpy.context.scene.objects:
    if ob.name in dynamic:
        continue
    start = len(verts)
    verts.extend(ob.matrix_world @ v.co for v in ob.data.vertices)
    faces.extend(tuple(start + i for i in f.vertices) for f in ob.data.polygons)
tree = BVHTree.FromPolygons(verts, faces)
rays = [Vector((cos(i * 2.4), sin(i * 2.4), 0.2 + (i % 4) * 0.54)).normalized() for i in range(12)]
for ob in bpy.context.scene.objects:
    if ob.name in dynamic:
        continue
    data = ob.data
    layer = data.color_attributes.new(name="AO", type="BYTE_COLOR", domain="POINT")
    for v in data.vertices:
        p = ob.matrix_world @ v.co
        normal = ob.matrix_world.to_3x3() @ v.normal
        occ = 0
        for ray in rays:
            d = (ray + normal * 1.2).normalized()
            hit = tree.ray_cast(p + normal * 0.004, d, 1.1)[3]
            if hit is not None:
                occ += 1 - hit / 1.1
        val = max(0.25, 1 - occ * 0.071)
        layer.data[v.index].color = (val, val, val, 1)
bpy.ops.export_scene.gltf(
    filepath=str(out),
    export_format="GLB",
    export_vertex_color="ACTIVE",
    export_all_vertex_colors=True,
    export_materials="EXPORT",
)
