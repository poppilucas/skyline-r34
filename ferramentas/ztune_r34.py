# Transforma o R34 GT-R (Lexyc16, CC BY 4.0) no Nismo Z-Tune, no Blender:
#   - para-lamas dianteiros e traseiros mais largos (a lataria em volta das rodas vai para fora, sumindo antes das portas);
#   - rodas Nismo LM GT4 pretas (5 raios largos e concavos, aro 18), um pouco mais para fora, acompanhando os para-lamas;
#   - capo com a tomada de ar larga e baixa, com 4 laminas (aberturas viradas para a frente);
#   - para-choque da frente novo, gerado do zero (o do GT-R sai inteiro): tomada larga no meio com o intercooler aparecendo,
#     setas pequenas, uma abertura de cada lado e outra mais baixa, dutos com 2 aletas na frente das rodas e o labio na
#     cor do carro;
#   - a carroceria 25 mm mais baixa (as rodas ficam no lugar).
# A cor prata do Z-Tune e um preset da pintura do site (js/pintura.js), nao vem do modelo.
# Entrada: o modelo ja em metros e sem compressao (node prepara_r34.mjs original.glb base.glb --cru).
# Uso: blender -b --python ztune_r34.py -- base.glb saida.glb   (testado no Blender 5.3)
# Depois: comprime_r34.mjs -> ao_r34.mjs -> texturas_r34.mjs (como o modelo original), saida em modelo/r34_ztune.glb.
# Coordenadas no Blender: frente = +X, cima = +Z, largura = Y; origem no chao, entre os eixos.
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt
from mathutils import kdtree
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
ENT, SAI = args[0], args[1]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=ENT)
P = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}
for o in P.values(): assert o.matrix_world == Matrix.Identity(4), o.name

def ss(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)

def normais(me):
    return [Vector(c.vector) for c in me.corner_normals]

# ---------------------------------------------------------------- medidas
EIXO, ZC = 1.336, 0.325           # centro das rodas (x = +-EIXO, altura ZC); pneus: centro em y = +-0.712
Y_PNEU = 0.712
ALARGA_F, ALARGA_T = 0.022, 0.026  # quanto cada para-lama vai para fora (m), no arco da roda
RODA_FORA = 0.018                  # rodas e pneus vao junto para fora

# ---------------------------------------------------------------- para-lamas mais largos
def desloc(x, y, z):
    """deslocamento em y (para fora) de um ponto da lataria: forte em volta dos arcos, some antes das portas,
    da linha de cintura para cima e no meio do carro."""
    ay = abs(y)
    if ay < 0.45: return 0.0
    wy = ss(0.48, 0.70, ay)
    wz = 1 - ss(0.80, 0.97, z)
    tot = 0.0
    for xc, A in ((EIXO, ALARGA_F), (-EIXO, ALARGA_T)):
        r = math.hypot(x - xc, z - ZC)
        wr = 1 - ss(0.44, 0.90, r)
        wx = ss(0.86, 1.04, x) if xc > 0 else 1 - ss(-1.00, -0.80, x)   # porta dianteira: x 0.86 .. -0.80
        tot += A * wr * wx
    return math.copysign(tot * wy * wz, y)

def alargar(o):
    me = o.data; cn = normais(me); e = 1e-3
    grad = []
    for v in me.vertices:
        x, y, z = v.co
        grad.append(Vector(((desloc(x + e, y, z) - desloc(x - e, y, z)) / (2 * e),
                            (desloc(x, y + e, z) - desloc(x, y - e, z)) / (2 * e),
                            (desloc(x, y, z + e) - desloc(x, y, z - e)) / (2 * e))))
    mov = 0
    for v in me.vertices:
        d = desloc(*v.co)
        if d: v.co.y += d; mov += 1
    if not mov: return 0
    # normais: n' = J^-T n, com J = I + y^ (grad)^T  ->  n' = n - grad * n.y / (1 + grad.y)
    novas = []
    for li, l in enumerate(me.loops):
        g, n = grad[l.vertex_index], cn[li]
        novas.append((n - g * (n.y / (1 + g.y))).normalized() if g.length > 0 else n)
    me.normals_split_custom_set(novas)
    return mov

for nome, o in P.items():
    if nome in ('Material.010', 'Material.012'): continue
    m = alargar(o)
    if m: print('alargado', nome, m, 'vertices')

# ---------------------------------------------------------------- pneus: para fora junto
me = P['Material.010'].data; cn = normais(me)
for v in me.vertices: v.co.y += math.copysign(RODA_FORA, v.co.y)
me.normals_split_custom_set(cn)

# ---------------------------------------------------------------- rodas Nismo LM GT4 (pretas, 5 raios)
def torno(bm, perfil, n=72):
    """superficie de revolucao em volta do eixo Y (para fora = +Y). perfil: [(raio, profundidade)]"""
    aneis = []
    for r, d in perfil:
        if r < 1e-6: c = bm.verts.new((0, d, 0)); aneis.append([c] * n); continue
        aneis.append([bm.verts.new((r * math.cos(2 * math.pi * i / n), d, r * math.sin(2 * math.pi * i / n))) for i in range(n)])
    faces = []
    for a, b in zip(aneis, aneis[1:]):
        for i in range(n):
            j = (i + 1) % n
            vs = []
            for v in (a[i], a[j], b[j], b[i]):
                if v not in vs: vs.append(v)
            if len(vs) >= 3: faces.append(bm.faces.new(vs))
    return faces

def orientar(bm, faces, sonda, esperado):
    """vira a peca inteira se a face de sonda nao aponta para o lado esperado"""
    f = faces[sonda]; f.normal_update()
    if f.normal.dot(Vector(esperado)) < 0: bmesh.ops.reverse_faces(bm, faces=faces)

def roda_canonica():
    """uma roda com o centro na origem e a face para +Y (y = 0 e o plano da borda do aro)"""
    bm = bmesh.new()
    # aro: tambor por dentro do pneu (talao em r = 0.209) e a borda arredondada que aparece
    n = 72; aro = torno(bm, [(0.2075, -0.20), (0.2075, -0.022), (0.212, -0.011), (0.220, -0.005), (0.229, -0.0015),
                            (0.2345, -0.003), (0.236, -0.010), (0.236, -0.030)], n)
    orientar(bm, aro, n * 3 + 5, (0, 1, 0))
    # cubo no fundo da concavidade, com a tampa no centro
    n = 48; cubo = torno(bm, [(0.0, -0.047), (0.028, -0.047), (0.032, -0.052), (0.036, -0.058), (0.078, -0.061),
                             (0.083, -0.066), (0.083, -0.10)], n)
    orientar(bm, cubo, n * 3 + 3, (0, 1, 0))
    # disco de freio (aparece entre os raios)
    n = 64; disco = torno(bm, [(0.095, -0.115), (0.185, -0.115), (0.185, -0.15)], n)
    orientar(bm, disco, 5, (0, 1, 0))
    # 5 porcas entre os raios
    for k in range(5):
        a = 2 * math.pi * k / 5 + math.pi / 2 + math.pi / 5
        m = Matrix.Translation((0.0572 * math.cos(a), -0.050, 0.0572 * math.sin(a))) @ Matrix.Rotation(-math.pi / 2, 4, 'X')
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.0095, radius2=0.0095, depth=0.024, matrix=m)
    # 5 raios largos e concavos: mais fundos no centro, mais largos na ponta, com as bordas da frente arredondadas
    r0, r1, nr, nt = 0.062, 0.211, 12, 8
    for k in range(5):
        th = 2 * math.pi * k / 5 + math.pi / 2
        c, s = math.cos(th), math.sin(th)
        frente, tras = [], []
        for i in range(nr + 1):
            u = i / nr; r = r0 + (r1 - r0) * u
            w = 0.032 + (0.041 - 0.032) * u          # meia largura: quase constante (raio largo e reto)
            df = -0.017 - 0.041 * (1 - u) ** 1.5      # concavo: mais fundo no centro
            lf, lt = [], []
            for j in range(nt + 1):
                q = -1 + 2 * j / nt                   # frente com uma aresta leve no meio e as bordas arredondadas
                for lista, t, d in ((lf, q * w, df + 0.003 * (1 - abs(q)) - 0.007 * abs(q) ** 4), (lt, q * w * 0.94, df - 0.030)):
                    lista.append(bm.verts.new((r * c - t * s, d, r * s + t * c)))
            frente.append(lf); tras.append(lt)
        fs = []
        for i in range(nr):
            for j in range(nt):
                fs.append(bm.faces.new([frente[i][j], frente[i][j + 1], frente[i + 1][j + 1], frente[i + 1][j]]))
                fs.append(bm.faces.new([tras[i][j + 1], tras[i][j], tras[i + 1][j], tras[i + 1][j + 1]]))
            fs.append(bm.faces.new([frente[i][0], frente[i + 1][0], tras[i + 1][0], tras[i][0]]))
            fs.append(bm.faces.new([frente[i][nt], tras[i][nt], tras[i + 1][nt], frente[i + 1][nt]]))
        bmesh.ops.recalc_face_normals(bm, faces=fs)
        orientar(bm, fs, 0, (0, 1, 0))
    return bm

def montar_rodas():
    o = P['Material.012']; me = o.data; mat = me.materials[0]
    canon = roda_canonica(); bm = bmesh.new()
    for sx in (1, -1):
        for sy in (1, -1):
            tmp = canon.copy()
            M = Matrix.Translation((sx * EIXO, sy * (Y_PNEU + RODA_FORA + 0.166), ZC))
            if sy < 0: M = M @ Matrix.Scale(-1, 4, (0, 1, 0))
            bmesh.ops.transform(tmp, matrix=M, verts=tmp.verts)
            if sy < 0: bmesh.ops.reverse_faces(tmp, faces=tmp.faces)
            tm = bpy.data.meshes.new('tmp'); tmp.to_mesh(tm); tmp.free(); bm.from_mesh(tm); bpy.data.meshes.remove(tm)
    canon.free()
    for f in bm.faces: f.smooth = True
    for e in bm.edges:   # quinas vivas acima de 35 graus
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(35): e.smooth = False
    if me.has_custom_normals:
        bpy.context.view_layer.objects.active = o; bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bm.to_mesh(me); bm.free()
    me.materials.clear(); me.materials.append(mat)
    b = mat.node_tree.nodes.get('Principled BSDF')
    for l in list(mat.node_tree.links):
        if l.to_node == b and l.to_socket.name in ('Base Color', 'Metallic', 'Roughness'): mat.node_tree.links.remove(l)
    b.inputs['Base Color'].default_value = (0.06, 0.06, 0.062, 1)   # preto grafite: na cena noturna os raios ainda aparecem
    b.inputs['Metallic'].default_value = 0.6
    b.inputs['Roughness'].default_value = 0.35
    mat.diffuse_color = (0.02, 0.02, 0.02, 1)
    mat.use_backface_culling = False
    print('rodas:', len(me.vertices), 'vertices,', len(me.polygons), 'faces')

montar_rodas()

# ---------------------------------------------------------------- juntar pecas novas numa malha que ja existe
def juntar(alvo, me_novo, suave=True, nn=None):
    """junta me_novo ao objeto alvo (mesmo material) sem mexer nas normais que ja existem (nn: normais da peca nova)"""
    cn = normais(alvo.data); v0 = alvo.data.vertices[0].co.copy()
    me_novo.materials.append(alvo.data.materials[0])
    for f in me_novo.polygons: f.use_smooth = suave
    if nn is None: nn = normais(me_novo)
    o = bpy.data.objects.new('novo', me_novo); bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); alvo.select_set(True)
    bpy.context.view_layer.objects.active = alvo; bpy.ops.object.join()
    me = alvo.data
    assert len(me.loops) == len(cn) + len(nn) and (me.vertices[0].co - v0).length < 1e-9 and len(me.materials) == 1
    me.normals_split_custom_set(cn + nn)

# ---------------------------------------------------------------- pecas soltas de uma malha
def ilhas_de(me):
    """grupos de faces ligadas entre si (cada peca solta da malha)"""
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); vist, out = set(), []
    for f in bm.faces:
        if f.index in vist: continue
        pilha, fs = [f], []; vist.add(f.index)
        while pilha:
            g = pilha.pop(); fs.append(g.index)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in vist: vist.add(h.index); pilha.append(h)
        out.append(fs)
    bm.free(); return out

# ---------------------------------------------------------------- para-choque da frente do Z-Tune, feito do zero
# O para-choque do GT-R sai inteiro (lataria, labio, grades, setas) e entra um novo, gerado aqui:
#   - a forma de fora segue a do antigo (amostrada depois do alargar), para encaixar no friso, nos farois e nos para-lamas,
#     mas lisa: os buracos antigos sao preenchidos e o meio vira uma curva unica (sem o degrau do GT-R);
#   - aberturas do Z-Tune: a tomada larga no meio (com o intercooler aparecendo), setas pequenas nos cantos de cima,
#     uma abertura de cada lado da tomada, outra mais baixa embaixo dela, e os dutos verticais na frente das rodas;
#   - cada abertura tem a borda arredondada, uma parede curta na cor do carro e o fundo preto;
#   - embaixo, o labio na cor do carro que sai para a frente.
# A superficie e uma malha triangulada (Delaunay) no plano (s, z) da frente (s = comprimento ao longo da curva em planta),
# com as normais calculadas da propria superficie: o brilho fica liso mesmo com triangulos.
PC_CX, PC_CY = 1.50, 0.007      # eixo vertical das amostras (a carroceria esta 7 mm deslocada em y)
Z_BOT, Z_REF = 0.172, 0.40      # base da face (dali sai o labio); altura da curva que mede s
RHO = 0.006                     # raio das bordas das aberturas


class Construtor:
    """vertices com normal propria (vira a normal de cada canto) e faces; vira uma malha para juntar()"""
    def __init__(self): self.v, self.n, self.f = [], [], []
    def vert(self, p, n):
        self.v.append(Vector(p)); self.n.append(Vector(n).normalized()); return len(self.v) - 1
    def face(self, idx):
        if len(set(idx)) == len(idx): self.f.append(list(idx))
    def faixa(self, a, b, fechado=False):
        m = len(a)
        for i in range(m if fechado else m - 1):
            j = (i + 1) % m; self.face([a[i], a[j], b[j], b[i]])
    def leque(self, anel, centro, n):
        c = self.vert(centro, n)
        for i in range(len(anel)): self.face([c, anel[i], anel[(i + 1) % len(anel)]])
    def malha(self, nome):
        fs = []
        for f in self.f:     # a ordem dos vertices segue a normal
            p = [self.v[i] for i in f]; gn = (p[1] - p[0]).cross(p[2] - p[0])
            if len(f) == 4: gn += (p[2] - p[0]).cross(p[3] - p[0])
            nm = sum((self.n[i] for i in f), Vector())
            fs.append(f if gn.dot(nm) >= 0 else f[::-1])
        me = bpy.data.meshes.new(nome); me.from_pydata(self.v, [], fs); me.update()
        nn = [self.n[me.loops[li].vertex_index] for p in me.polygons for li in p.loop_indices]
        return me, nn


def pc_velho():
    """faces de cada malha que sao do para-choque antigo: pecas soltas na frente das rodas, abaixo dos farois e do friso"""
    apaga = {}
    for nome, o in P.items():
        if nome in ('Material.010', 'Material.012'): continue
        me = o.data
        for fs in ilhas_de(me):
            vs = {vi for fi in fs for vi in me.polygons[fi].vertices}
            xs = [me.vertices[i].co.x for i in vs]; zs = [me.vertices[i].co.z for i in vs]
            if min(xs) > 1.55 and max(zs) < 0.60 and min(zs) < 0.52: apaga.setdefault(nome, set()).update(fs)
    return apaga


def pc_apagar(apaga):
    for nome, sel in apaga.items():
        me = P[nome].data; cn = normais(me)
        resto = [cn[li] for p in me.polygons if p.index not in sel for li in p.loop_indices]
        bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in sel], context='FACES'); bm.to_mesh(me); bm.free()
        assert len(me.loops) == len(resto); me.normals_split_custom_set(resto)
    print('para-choque antigo:', {k: len(v) for k, v in apaga.items()}, 'faces apagadas')


def pc_envelope(apaga):
    """tabela do raio da face (em volta do eixo PC_CX, PC_CY) por angulo e altura, com os buracos antigos preenchidos;
    tambem a costura de cima (friso/farois/para-lama) por angulo e o fim de cada lado (arco da roda/para-lama) por altura"""
    vs, ps, tag = [], [], []
    for nome, o in P.items():
        if nome in ('Material.010', 'Material.012'): continue
        me = o.data; b = len(vs); vs += [v.co.copy() for v in me.vertices]; sel = apaga.get(nome, set())
        for p in me.polygons: ps.append([b + i for i in p.vertices]); tag.append((nome, p.index in sel))
    bvh = BVHTree.FromPolygons(vs, ps)
    def tipo(f, z):    # 1 pele do para-choque velho, 2 outra peca, 3 parede/buraco, 0 nada
        d = Vector((math.cos(f), math.sin(f), 0)); h = bvh.ray_cast(Vector((PC_CX, PC_CY, z)) + d * 2.0, -d)
        if h[0] is None: return 0, float('nan')
        nome, ap = tag[h[2]]; r = 2.0 - h[3]
        if not ap: return 2, r
        if nome not in ('Material.001', 'Material.002') or h[1].dot(d) < 0.5: return 3, r
        return 1, r
    FI = np.radians(np.arange(-95.0, 95.01, 1.0)); Z = np.round(np.arange(0.14, 0.6201, 0.005), 4)
    nz, nf = len(Z), len(FI)
    R = np.full((nz, nf), np.nan); K = np.zeros((nz, nf), int)
    for j in range(nz):
        for k in range(nf): K[j, k], R[j, k] = tipo(FI[k], Z[j])
    def bissec(a, b, fa, f):     # f(a) == fa, f(b) != fa: acha a troca
        for _ in range(9):
            m = (a + b) / 2
            if f(m) == fa: a = m
            else: b = m
        return (a + b) / 2
    # costura de cima por coluna: o ponto mais alto da pele (no canto ela passa por tras do friso e sobe ate o farol)
    z_cost = np.full(nf, np.nan)
    for k in range(nf):
        for j in range(nz - 2, 0, -1):
            if Z[j] < 0.44: break
            if K[j, k] == 1 and K[j + 1, k] != 1:
                z_cost[k] = bissec(Z[j], Z[j + 1], 1, lambda z: 1 if tipo(FI[k], z)[0] == 1 else 0); break
    # fim de cada lado por linha: a pele mais de fora
    k0 = int(np.argmin(np.abs(FI)))
    f_fim = np.full((nz, 2), np.nan)
    for j in range(nz):
        for lado, passo in ((0, -1), (1, 1)):
            ult = None; k = k0
            while 0 <= k < nf:
                if K[j, k] == 1: ult = k
                k += passo
            if ult is not None and 0 <= ult + passo < nf:
                f_fim[j, lado] = bissec(FI[ult], FI[ult + passo], 1, lambda f: 1 if tipo(f, Z[j])[0] == 1 else 0)
    # preenche: pele valida; buracos por linha (so abaixo da costura); acima da costura repete a ultima altura boa
    T = np.where(K == 1, R, np.nan)
    for k in range(nf):         # atras do friso (outra peca na frente): liga a pele de baixo com a de cima
        col = T[:, k]; ok = np.nonzero(~np.isnan(col))[0]
        if len(ok) < 2: continue
        vao = np.zeros(nz, bool); vao[ok[0]:ok[-1]] = True; vao &= np.isnan(col) & (K[:, k] == 2)
        if vao.any(): col[vao] = np.interp(np.nonzero(vao)[0], ok, col[ok])
    for j in range(nz):
        ok = ~np.isnan(T[j]); abaixo = ~(Z[j] > np.nan_to_num(z_cost, nan=9.0) - 0.001)
        dentro = np.zeros(nf, bool)
        if not np.isnan(f_fim[j]).any(): dentro = (FI >= f_fim[j, 0] - 0.02) & (FI <= f_fim[j, 1] + 0.02)
        if ok.sum() >= 2:
            ki = np.nonzero(ok)[0]; alvo = dentro & abaixo & ~ok
            T[j, alvo] = np.interp(np.nonzero(alvo)[0], ki, T[j, ki])
    for k in range(nf):
        col = T[:, k]; ok = np.nonzero(~np.isnan(col))[0]
        if len(ok): col[:ok[0]] = col[ok[0]]; col[ok[-1] + 1:] = col[ok[-1]]
    for j in range(nz):
        lin = T[j]; ok = np.nonzero(~np.isnan(lin))[0]
        if len(ok): lin[:] = np.interp(np.arange(nf), ok, lin[ok])
    def suavizar(A, sf, sz):
        def nucleo(s):
            n = max(1, int(3 * s)); x = np.arange(-n, n + 1); w = np.exp(-x * x / (2 * s * s)); return w / w.sum(), n
        w, n = nucleo(sf); B = np.pad(A, ((0, 0), (n, n)), mode='edge'); A = sum(w[i] * B[:, i:i + A.shape[1]] for i in range(len(w)))
        w, n = nucleo(sz); B = np.pad(A, ((n, n), (0, 0)), mode='edge'); return sum(w[i] * B[i:i + A.shape[0], :] for i in range(len(w)))
    T = suavizar(T, 1.2, 1.2)
    # o meio vira uma parabola em planta (x = a - b y^2), casada com a forma de fora em |y| = 0.48
    for j in range(nz):
        x = PC_CX + T[j] * np.cos(FI); y = T[j] * np.sin(FI)
        dir_ = (FI > 0.05) & (FI < 1.4); esq = (FI < -0.05) & (FI > -1.4)
        x48 = 0.5 * (np.interp(0.48, y[dir_], x[dir_]) + np.interp(0.48, -y[esq][::-1], x[esq][::-1]))
        b = 0.30 + 0.15 * ss(0.24, 0.45, Z[j]); a = x48 + b * 0.48 ** 2
        for k in range(nf):
            if abs(y[k]) >= 0.48: continue
            c, s2 = math.cos(FI[k]), math.sin(FI[k]) ** 2
            rp = (a - PC_CX) if s2 < 1e-9 else (-c + math.sqrt(c * c + 4 * b * s2 * (a - PC_CX))) / (2 * b * s2)
            w = 1 - ss(0.40, 0.48, abs(y[k])); T[j, k] = T[j, k] * (1 - w) + rp * w
    T = suavizar(T, 1.0, 1.0)
    # no miolo da face (longe do friso e do para-lama) alisa mais: tira as ondas que sobram dos buracos antigos
    w = np.outer(1 - np.array([ss(0.47, 0.52, z) for z in Z]), 1 - np.array([ss(math.radians(68), math.radians(78), abs(f)) for f in FI]))
    T = T + w * (suavizar(T, 2.5, 2.5) - T)
    return FI, Z, T, z_cost, f_fim


def para_choque():
    corpo, escuro = P['Material.001'], P['Material.003']
    apaga = pc_velho()
    FI, Z, T, z_cost, f_fim = pc_envelope(apaga)
    pc_apagar(apaga)
    nf, nz = len(FI), len(Z); F0, DF, Z0, DZ = FI[0], FI[1] - FI[0], Z[0], Z[1] - Z[0]

    def cr(p0, p1, p2, p3, t):
        return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
    def raio(f, z):
        fi, zj = (f - F0) / DF, (z - Z0) / DZ
        i = min(max(int(math.floor(fi)), 1), nf - 3); j = min(max(int(math.floor(zj)), 1), nz - 3)
        t, u = fi - i, zj - j
        lin = [cr(T[jj, i - 1], T[jj, i], T[jj, i + 1], T[jj, i + 2], t) for jj in (j - 1, j, j + 1, j + 2)]
        return cr(*lin, u)
    def Fp(f, z):
        r = raio(f, z); return Vector((PC_CX + r * math.cos(f), PC_CY + r * math.sin(f), z))
    # s: comprimento ao longo da curva em planta na altura Z_REF (s = 0 no meio)
    fs_ = np.radians(np.arange(-92.0, 92.01, 0.25)); pts = [Fp(f, Z_REF) for f in fs_]
    S = np.concatenate([[0.0], np.cumsum([(b - a).length for a, b in zip(pts, pts[1:])])])
    S -= np.interp(0.0, fs_, S)
    Ys = np.array([p.y - PC_CY for p in pts]); Xs = np.array([p.x for p in pts])
    def fi_de(s): return float(np.interp(s, S, fs_))
    def s_de_y(y): return float(np.interp(y, Ys, S))                     # na frente (y cresce com s)
    meio = len(fs_) // 2
    def s_de_x(x): return float(np.interp(-x, -Xs[meio:], S[meio:]))     # no lado (+y), x cai com s
    def G(s, z): return Fp(fi_de(s), z)
    def N(s, z, h=1e-3):
        n = (G(s + h, z) - G(s - h, z)).cross(G(s, z + h) - G(s, z - h)); return n.normalized()
    # fim de cada lado (em s) por altura e costura de cima (em z) por s
    zs_lin = Z[~np.isnan(f_fim).any(axis=1)]
    s_fim_d = np.array([float(np.interp(f, fs_, S)) for f in f_fim[~np.isnan(f_fim).any(axis=1), 1]])
    s_fim_e = np.array([float(np.interp(f, fs_, S)) for f in f_fim[~np.isnan(f_fim).any(axis=1), 0]])
    okc = ~np.isnan(z_cost); s_cost = np.array([float(np.interp(f, fs_, S)) for f in FI[okc]]); z_cost_ = z_cost[okc]

    # ------------------------------------------------ contorno de fora: lado direito (sobe), cima (direita->esquerda), lado esquerdo (desce)
    def ztopo(s): return float(np.interp(s, s_cost, z_cost_)) - 0.002
    def sfim(z, lado): return float(np.interp(z, zs_lin, s_fim_d if lado > 0 else s_fim_e)) - lado * 0.002
    def lado_pts(lado):
        out = []; z = Z_BOT
        while True:
            s = sfim(z, lado)
            if z >= ztopo(s) - 1e-4: break
            out.append((s, z)); z += 0.008
        return out
    dir_pts = lado_pts(1); esq_pts = lado_pts(-1)
    s_a, s_b = dir_pts[-1][0], esq_pts[-1][0]          # cima: de s_a (direita) ate s_b (esquerda)
    n_cima = max(2, int((s_a - s_b) / 0.012))
    cima = [(s_a + (s_b - s_a) * i / n_cima, ztopo(s_a + (s_b - s_a) * i / n_cima)) for i in range(n_cima + 1)]
    contorno = dir_pts + cima + esq_pts[::-1]
    # tira pontos quase repetidos
    limpo = [contorno[0]]
    for p in contorno[1:]:
        if math.dist(p, limpo[-1]) > 0.004: limpo.append(p)
    contorno = limpo

    def tangente2d(pts, i, fechado):
        n = len(pts)
        a = pts[(i - 1) % n] if (fechado or i > 0) else pts[i]
        b = pts[(i + 1) % n] if (fechado or i < n - 1) else pts[i]
        ds, dz = b[0] - a[0], b[1] - a[1]; l = math.hypot(ds, dz) or 1.0
        return ds / l, dz / l

    # ------------------------------------------------ aberturas (em s, z), cada uma: contorno no sentido anti-horario
    def ret(s0, s1, z0, z1, rr, incl=0.0, passo=0.010):
        pts = []
        cantos = [((s1 - rr, z0 + rr), -90), ((s1 - rr, z1 - rr), 0), ((s0 + rr, z1 - rr), 90), ((s0 + rr, z0 + rr), 180)]
        for (cs, cz), a0 in cantos:
            for q in range(5):
                a = math.radians(a0 + 22.5 * q); pts.append((cs + rr * math.cos(a), cz + rr * math.sin(a)))
        cheio = []                                  # mais pontos nos lados retos
        for i in range(len(pts)):
            a, b = pts[i], pts[(i + 1) % len(pts)]; cheio.append(a)
            d = math.dist(a, b); n = int(d / passo)
            for q in range(1, n): cheio.append((a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n))
        return [(s + incl * (z - z0), z) for s, z in cheio]
    def espelho(pts): return [(-s, z) for s, z in reversed(pts)]

    s_tom = s_de_y(0.335)
    TOMADA = ret(-s_tom, s_tom, 0.250, 0.465, 0.032, passo=0.014)
    aberturas = [('tomada', TOMADA)]
    for nome, y0, y1, z0, z1, rr in (('lateral', 0.470, 0.725, 0.285, 0.385, 0.022),
                                     ('baixa', 0.480, 0.700, 0.192, 0.236, 0.013),
                                     ('seta', 0.560, 0.680, 0.440, 0.505, 0.012)):
        p = ret(s_de_y(y0), s_de_y(y1), z0, z1, rr)
        aberturas += [(nome, p), (nome, espelho(p))]
    # dutos na frente das rodas: inclinados para tras no alto
    sd0, sd1 = s_de_x(1.885), s_de_x(1.790)
    duto = ret(sd0, sd1, 0.268, 0.470, 0.016, incl=(s_de_x(1.790 - 0.035) - sd1) / 0.202, passo=0.010)
    aberturas += [('duto', duto), ('duto', espelho(duto))]

    # ------------------------------------------------ malha da face: Delaunay com as bordas, buracos fora
    def anel0(pts, fechado, sinal):
        """borda da face (afastada RHO da borda nominal, para o lado da face); m aponta para fora da face"""
        out = []
        for i, (s, z) in enumerate(pts):
            ts, tz = tangente2d(pts, i, fechado)
            ms, mz = (-tz * sinal, ts * sinal)          # buraco anti-horario: esquerda = para dentro do buraco
            out.append(((s - ms * RHO, z - mz * RHO), (ms, mz)))
        return out
    # contorno de fora (anti-horario: sobe na direita, volta por cima, desce na esquerda); m = direita da tangente
    a_fora = anel0(contorno, False, -1)
    a_fora[0] = ((contorno[0][0] - RHO, Z_BOT), (1.0, 0.0)); a_fora[-1] = ((contorno[-1][0] + RHO, Z_BOT), (-1.0, 0.0))
    base_s0, base_s1 = a_fora[-1][0][0], a_fora[0][0][0]
    nb = int((base_s1 - base_s0) / 0.012)
    base = [(base_s0 + (base_s1 - base_s0) * i / nb, Z_BOT) for i in range(1, nb)]
    poli_fora = base + [p for p, _ in a_fora]          # esquerda->direita na base, depois o contorno
    aneis = [(nome, anel0(pts, True, 1), pts) for nome, pts in aberturas]
    verts2, arestas = [], []
    def laco(lista):
        i0 = len(verts2); verts2.extend(lista); n = len(lista)
        for i in range(n): arestas.append((i0 + i, i0 + (i + 1) % n))
        return list(range(i0, i0 + n))
    idx_fora = laco(poli_fora)
    idx_aneis = [laco([p for p, _ in a]) for _, a, _ in aneis]
    def dentro(p, poli):
        c = False; n = len(poli)
        for i in range(n):
            (x1, y1), (x2, y2) = poli[i], poli[(i + 1) % n]
            if (y1 > p[1]) != (y2 > p[1]) and p[0] < x1 + (p[1] - y1) * (x2 - x1) / (y2 - y1): c = not c
        return c
    polis_buraco = [[p for p, _ in a] for _, a, _ in aneis]
    kd = kdtree.KDTree(len(verts2))
    for i, p in enumerate(verts2): kd.insert((p[0], p[1], 0), i)
    kd.balance()
    HS, HZ = 0.016, 0.011
    s_min = min(p[0] for p in poli_fora); s_max = max(p[0] for p in poli_fora); z_max = max(p[1] for p in poli_fora)
    for iz in range(int((z_max - Z_BOT) / HZ) + 1):
        z = Z_BOT + HZ * (iz + 0.5)
        for is_ in range(int((s_max - s_min) / HS) + 1):
            s = s_min + HS * (is_ + 0.5 * (iz % 2))
            if kd.find((s, z, 0))[2] < 0.7 * HS: continue
            if not dentro((s, z), poli_fora) or any(dentro((s, z), pb) for pb in polis_buraco): continue
            verts2.append((s, z))
    cdt = delaunay_2d_cdt([Vector(p) for p in verts2], arestas, [], 0, 1e-7)
    ov, of, orig = cdt[0], cdt[2], cdt[3]
    c_corpo, c_escuro, c_extra = Construtor(), Construtor(), {}
    vid = {}
    def vface(i):
        if i not in vid:
            s, z = ov[i]; vid[i] = c_corpo.vert(G(s, z), N(s, z))
        return vid[i]
    entrada = {}
    for i, o in enumerate(orig):
        for k in o: entrada[k] = i
    for tri in of:
        cs = sum(ov[i][0] for i in tri) / 3; cz = sum(ov[i][1] for i in tri) / 3
        if not dentro((cs, cz), poli_fora) or any(dentro((cs, cz), pb) for pb in polis_buraco): continue
        c_corpo.face([vface(i) for i in tri])
    def vid_entrada(k): return vface(entrada[k])

    # ------------------------------------------------ bordas arredondadas, paredes e fundos
    def tangente3(pts, i, fechado):
        n = len(pts); a = pts[(i - 1) % n] if (fechado or i > 0) else pts[i]; b = pts[(i + 1) % n] if (fechado or i < n - 1) else pts[i]
        return (G(*b) - G(*a)).normalized()
    def borda(pts_nom, anel, idx, fechado, w_de, prof_corpo, prof_total=None, alvo_fundo=None):
        """filete (Bezier) da face ate a parede; parede na cor do carro ate prof_corpo; o resto preto ate prof_total.
        w_de(i, P1): direcao da parede no ponto i. Devolve o anel do fim (para o fundo)."""
        n = len(pts_nom); aneis_c = [[vid_entrada(k) for k in idx], [], [], [], []]; ps_fim = []
        for i in range(n):
            (s0, z0), _ = anel[i]
            P0 = G(s0, z0); P1 = G(*pts_nom[i]); w = w_de(i, P1); P2 = P1 + w * RHO
            E = tangente3(pts_nom, i, fechado); n0 = N(s0, z0)
            sinal = 1 if (P1 - P0).cross(E).dot(n0) > 0 else -1
            for q, t in enumerate((0.25, 0.5, 0.75, 1.0)):
                p = (1 - t) ** 2 * P0 + 2 * t * (1 - t) * P1 + t * t * P2
                T_ = (2 * (1 - t) * (P1 - P0) + 2 * t * (P2 - P1)).normalized()
                aneis_c[q + 1].append(c_corpo.vert(p, T_.cross(E) * sinal))
            nw = w.cross(E) * sinal
            ps_fim.append((P2, w, nw))
        for a, b in zip(aneis_c, aneis_c[1:]): c_corpo.faixa(a, b, fechado)
        a_mid_c = [c_corpo.vert(p + w * prof_corpo, nw) for p, w, nw in ps_fim]
        c_corpo.faixa(aneis_c[-1], a_mid_c, fechado)
        if prof_total is None and alvo_fundo is None: return None
        a_mid_e = [c_escuro.vert(p + w * prof_corpo, nw) for p, w, nw in ps_fim]
        a_fim = []
        for p, w, nw in ps_fim:
            lam = prof_total if alvo_fundo is None else alvo_fundo(p, w)
            a_fim.append(c_escuro.vert(p + w * lam, nw))
        c_escuro.faixa(a_mid_e, a_fim, fechado)
        return [c_escuro.v[k] for k in a_fim]

    # contorno de fora: enrola para dentro (fica atras do friso/para-lama; no arco da roda vira a aba)
    def w_fora(i, P1):
        s, z = contorno[i]; n = N(s, z); h = Vector((n.x, n.y, 0)).normalized(); return -h
    borda(contorno, a_fora, idx_fora[len(base):], False, w_fora, 0.022)

    x_frente = G(0.0, 0.36).x
    X_IC = x_frente - 0.085                         # frente do intercooler
    for (nome, anel, pts), idx in zip(aneis, idx_aneis):
        sc = sum(p[0] for p in pts) / len(pts); zc = sum(p[1] for p in pts) / len(pts)
        nc = N(sc, zc)
        if nome == 'tomada':
            w = Vector((-1, 0, 0))
            fim = borda(pts, anel, idx, True, lambda i, P1: w, 0.012, alvo_fundo=lambda p, w_: p.x - (X_IC - 0.04))
            c_escuro.leque([c_escuro.vert(p, (1, 0, 0)) for p in fim], sum(fim, Vector()) / len(fim), (1, 0, 0))
        elif nome == 'seta':
            w = -nc
            fim = borda(pts, anel, idx, True, lambda i, P1: w, 0.002, prof_total=0.014)
            cr_ = c_extra.setdefault('Material.004', Construtor())      # refletor cromado no fundo
            cr_.leque([cr_.vert(p, -w) for p in fim], sum(fim, Vector()) / len(fim), -w)
            # lente (vidro escuro) quase rente a face
            cv = c_extra.setdefault('Material.006', Construtor())
            lente = [cv.vert(G(*p) + w * (RHO + 0.003), -w) for p in pts]
            cv.leque(lente, sum((cv.v[k] for k in lente), Vector()) / len(lente), -w)
        elif nome == 'duto':
            w = -Vector((nc.x, nc.y, 0)).normalized()
            fim = borda(pts, anel, idx, True, lambda i, P1: w, 0.010, prof_total=0.050)
            c_escuro.leque([c_escuro.vert(p, -w) for p in fim], sum(fim, Vector()) / len(fim), -w)
        else:
            w = -nc
            prof = 0.045 if nome == 'lateral' else 0.035
            fim = borda(pts, anel, idx, True, lambda i, P1: w, 0.010, prof_total=prof)
            c_escuro.leque([c_escuro.vert(p, -w) for p in fim], sum(fim, Vector()) / len(fim), -w)

    # ------------------------------------------------ aletas dos dutos (2 em cada, na cor do carro)
    incl_d = (s_de_x(1.790 - 0.035) - sd1) / 0.202
    for sg in (1, -1):
        for frac in (0.36, 0.68):
            fileira = []
            for q in range(13):
                z = 0.282 + (0.456 - 0.282) * q / 12
                s = sg * (sd0 + frac * (sd1 - sd0) + incl_d * (z - 0.268))
                p = G(s, z); n = N(s, z); E = (G(s + 0.001, z) - G(s - 0.001, z)).normalized()
                fileira.append((p - n * 0.004, p - n * 0.050, E, n))
            a = [c_corpo.vert(f - E * 0.0022, -E) for f, b, E, n in fileira]; a2 = [c_corpo.vert(b - E * 0.0022, -E) for f, b, E, n in fileira]
            b_ = [c_corpo.vert(f + E * 0.0022, E) for f, b, E, n in fileira]; b2 = [c_corpo.vert(b + E * 0.0022, E) for f, b, E, n in fileira]
            c_corpo.faixa(a, a2); c_corpo.faixa(b_, b2)
            fa = [c_corpo.vert(f - E * 0.0022, n) for f, b, E, n in fileira]; fb = [c_corpo.vert(f + E * 0.0022, n) for f, b, E, n in fileira]
            c_corpo.faixa(fa, fb)

    # ------------------------------------------------ intercooler: aletas horizontais finas atras da tomada
    ci = Construtor()
    y_ic = 0.318; z_ic0, z_ic1 = 0.262, 0.452
    n_al = int((z_ic1 - z_ic0) / 0.0085)
    for q in range(n_al + 1):
        z = z_ic0 + (z_ic1 - z_ic0) * q / n_al
        for (dz, nz_) in ((0.0012, 1), (-0.0012, -1)):
            a = ci.vert((X_IC, PC_CY - y_ic, z + dz), (0, 0, nz_)); b = ci.vert((X_IC, PC_CY + y_ic, z + dz), (0, 0, nz_))
            a2 = ci.vert((X_IC - 0.03, PC_CY - y_ic, z + dz), (0, 0, nz_)); b2 = ci.vert((X_IC - 0.03, PC_CY + y_ic, z + dz), (0, 0, nz_))
            ci.face([a, b, b2, a2])
        a = ci.vert((X_IC, PC_CY - y_ic, z - 0.0012), (1, 0, 0)); b = ci.vert((X_IC, PC_CY + y_ic, z - 0.0012), (1, 0, 0))
        c = ci.vert((X_IC, PC_CY + y_ic, z + 0.0012), (1, 0, 0)); d = ci.vert((X_IC, PC_CY - y_ic, z + 0.0012), (1, 0, 0))
        ci.face([a, b, c, d])
    # tanques dos lados (pretos); atras das aletas fica o fundo preto da tomada
    for sy in (-1, 1):
        y0 = PC_CY + sy * y_ic
        q = [c_escuro.vert((X_IC + 0.004, y0, z_ic0 - 0.01), (1, 0, 0)), c_escuro.vert((X_IC + 0.004, y0 + sy * 0.03, z_ic0 - 0.01), (1, 0, 0)),
             c_escuro.vert((X_IC + 0.004, y0 + sy * 0.03, z_ic1 + 0.01), (1, 0, 0)), c_escuro.vert((X_IC + 0.004, y0, z_ic1 + 0.01), (1, 0, 0))]
        c_escuro.face(q)

    # ------------------------------------------------ labio: sai da base da face para a frente, na cor do carro
    perfil = [(0.0, Z_BOT), (0.003, Z_BOT - 0.008), (0.011, Z_BOT - 0.0155), (0.025, 0.1525), (0.033, 0.1495),
              (0.0375, 0.1445), (0.037, 0.1385), (0.032, 0.1345), (0.020, 0.1330), (-0.12, 0.1330)]
    base_idx = [idx_fora[-1]] + idx_fora[:len(base)] + [idx_fora[len(base)]]     # esquerda -> direita
    base_pts = [verts2[k] for k in base_idx]
    s_lim = max(abs(base_pts[0][0]), abs(base_pts[-1][0]))
    aneis_l = []
    for k, (s, z) in zip(base_idx, base_pts):
        n = N(s, z); h = Vector((n.x, n.y, 0)).normalized(); p0 = G(s, z)
        tau = 1 - ss(s_lim - 0.24, s_lim - 0.02, abs(s))
        def pp(q):
            d, zz = perfil[q]
            return (d * tau if d > 0 else d * (0.3 + 0.7 * tau)), Z_BOT + (zz - Z_BOT) * (0.35 + 0.65 * tau)
        lin = [vid_entrada(k)]
        for q in range(1, len(perfil)):
            d, zz = pp(q); da, za = pp(q - 1)
            db, zb = pp(q + 1) if q + 1 < len(perfil) else (d, zz)
            td, tz = db - da, zb - za; l = math.hypot(td, tz) or 1
            nn_ = h * (-tz / l) + Vector((0, 0, td / l))
            lin.append(c_corpo.vert(Vector((p0.x, p0.y, 0)) + h * d + Vector((0, 0, zz)), nn_))
        aneis_l.append(lin)
    for a, b in zip(aneis_l, aneis_l[1:]):
        for q in range(len(perfil) - 1): c_corpo.face([a[q], a[q + 1], b[q + 1], b[q]])
    for lin, sinal in ((aneis_l[0], -1), (aneis_l[-1], 1)):          # tampas das pontas
        E = (G(base_pts[-1 if sinal > 0 else 0][0] + 0.001 * sinal, Z_BOT) - G(base_pts[-1 if sinal > 0 else 0][0], Z_BOT)).normalized()
        ps_ = [c_corpo.v[k] for k in lin]
        tampa = [c_corpo.vert(p, E) for p in ps_]
        for q in range(1, len(tampa) - 1): c_corpo.face([tampa[0], tampa[q], tampa[q + 1]])

    # ------------------------------------------------ junta tudo nas malhas do carro
    for c, alvo in ((c_corpo, corpo), (c_escuro, escuro)):
        me, nn = c.malha('para_choque'); juntar(alvo, me, True, nn)
    for nome_m, c in c_extra.items():
        me, nn = c.malha('para_choque'); juntar(P[nome_m], me, True, nn)
    me, nn = ci.malha('intercooler')
    mat = bpy.data.materials.new('intercooler'); mat.use_nodes = True
    b = mat.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (0.30, 0.30, 0.31, 1); b.inputs['Metallic'].default_value = 0.7
    b.inputs['Roughness'].default_value = 0.55; mat.diffuse_color = (0.25, 0.25, 0.26, 1)
    me.materials.append(mat)
    for f in me.polygons: f.use_smooth = True
    me.normals_split_custom_set(nn)
    o = bpy.data.objects.new('Material.016', me); bpy.context.scene.collection.objects.link(o); P['Material.016'] = o
    print('para-choque novo:', len(c_corpo.f), 'faces na cor do carro,', len(c_escuro.f), 'pretas,', len(ci.f), 'no intercooler')

para_choque()

# ---------------------------------------------------------------- capo Z-Tune: tomada de ar com 4 laminas
# Como o capo do Z-Tune: um bloco largo (quase ate os vincos do capo) e baixo. Na frente, um "nariz" liso e comprido que
# sobe do capo; depois 4 aberturas finas viradas para a frente (o ar entra por elas), cada uma na frente de uma lamina.
# As laminas sao mais retas que o capo (a borda da frente fica alta e a de tras desce ate a abertura seguinte), entao o
# bloco nao cresce para tras; atras, a ultima placa desce suave ate o capo, sem parede. Em planta, as aberturas curvam
# para a frente no meio. Nas laterais tudo desce ate o capo com um filete (dali aparecem os triangulos escuros).
def capo():
    corpo, escuro = P['Material.001'], P['Material.003']
    bvh = BVHTree.FromObject(corpo, bpy.context.evaluated_depsgraph_get())
    X_NARIZ, X_TRAS = 1.80, 1.12                    # onde o bloco comeca a subir (frente) e onde termina (atras)
    FENDAS = [1.59, 1.48, 1.38, 1.28]               # aberturas, da frente para tras
    BAIXO, ALTO = 0.010, 0.030                      # altura (sobre o capo) na frente de cada abertura e na borda da lamina
    CURVA, FIL, BORDA, PAREDE = 0.012, 0.028, 0.016, 0.0045   # curva em planta, filete de fora, borda lateral, parede de dentro
    def meia(x):                                    # meia largura: quase reta, abrindo um pouco no nariz
        return 0.355 + 0.012 * ss(X_TRAS, X_NARIZ, x) + 0.030 * ss(FENDAS[0] + 0.05, X_NARIZ + 0.01, x)
    # colunas pela distancia ate a beira do bloco: filete, borda, parede de dentro, e o miolo ate o meio
    D_FIL = [0.0, 0.003, 0.007, 0.012, 0.017, 0.022, FIL]
    D_BORDA = [FIL + BORDA * 0.5, FIL + BORDA]
    D_PAREDE = [FIL + BORDA + PAREDE * k / 3 for k in (1, 2, 3)]
    D0, NM = FIL + BORDA + PAREDE, 22
    def colunas(s):
        ds = D_FIL + D_BORDA + D_PAREDE + [D0 + (meia(s) - D0) * k / NM for k in range(1, NM + 1)]
        return [(-1, d) for d in ds] + [(1, d) for d in reversed(ds[:-1])]
    def ponto(s, lado_, d, h):
        m = meia(s); y = lado_ * (m - d); x = s + CURVA * (1 - (y / m) ** 2)
        hit = bvh.ray_cast((x, y, 2.5), (0, 0, -1)); assert hit[0] is not None, (x, y)
        return Vector((x, y, hit[0].z + h - 0.002))
    def coss(a, b, t): return a + (b - a) * (0.5 - 0.5 * math.cos(math.pi * t))
    def lamina(t): return BAIXO + (ALTO - BAIXO) * (1 - t) + 0.004 * math.sin(math.pi * t)
    # perfis (s, altura) de cada pedaco: o nariz (sobe arredondado do capo e depois e uma lamina comprida),
    # as laminas (borda da frente arredondada, descem ate a proxima abertura) e a placa de tras (desce ate o capo)
    pecas = [[(X_NARIZ - (X_NARIZ - FENDAS[0]) * t, coss(0.0, 1.0, min(1.0, t / 0.15)) * lamina(t)) for t in (i / 24 for i in range(25))]]
    for a, b in zip(FENDAS, FENDAS[1:]):
        pecas.append([(a - (a - b) * t, lamina(t) - 0.004 * (1 - min(1.0, t / 0.10)) ** 2)
                      for t in (0.0, 0.02, 0.05, 0.10, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 1.0)])
    r = FENDAS[-1] - 0.014
    pecas.append([(FENDAS[-1], ALTO - 0.004), (FENDAS[-1] - 0.006, ALTO - 0.0005), (r, ALTO)]
                 + [(r - (r - X_TRAS) * t / 10, coss(ALTO, 0.0, t / 10)) for t in range(1, 11)])
    # a borda lateral fica na altura da lamina mais alta, do pico do nariz ate a placa de tras; por dentro dela, a
    # parede escura mostra o vao de cada lamina (os triangulos que aparecem de lado no carro de verdade)
    s_pico = X_NARIZ - 0.15 * (X_NARIZ - FENDAS[0])
    def altura(s, hs, d):
        wb = ss(FENDAS[-1] - 0.06, FENDAS[-1] - 0.01, s) * (1 - ss(s_pico - 0.01, s_pico + 0.01, s))
        hb = hs + (max(hs, ALTO - 0.001) - hs) * wb
        dentro = ss(FIL + BORDA, D0, d)              # 0 na borda, 1 depois da parede
        return ss(0.0, FIL, d) * (hb + (hs - hb) * dentro), hb - hs
    bm_c, bm_e = bmesh.new(), bmesh.new()
    def quad(bm, ps): bm.faces.new([bm.verts.new(p) for p in ps])
    linhas = []                                      # (s, colunas, pontos, desnivel da borda) de cada linha de cada pedaco
    for perfil in pecas:
        grade = []
        for s, hs in perfil:
            cs = colunas(s); pts, gap = [], []
            for lado_, d in cs:
                h, g = altura(s, hs, d); pts.append(ponto(s, lado_, d, h)); gap.append(g)
            grade.append((cs, pts, gap))
        linhas.append(grade)
        for (ca, pa, ga), (cb, pb, gb) in zip(grade, grade[1:]):
            for j in range(len(ca) - 1):
                parede = all(D_BORDA[-1] - 1e-9 < c[1] < D0 + 1e-9 for c in (ca[j], ca[j + 1]))
                escura = parede and max(ga[j], ga[j + 1], gb[j], gb[j + 1]) > 0.003
                quad(bm_e if escura else bm_c, [pa[j], pa[j + 1], pb[j + 1], pb[j]])
    nc = bm_c.faces[:]
    # degraus de cada abertura: no miolo na cor do carro (de frente parecem um degrau claro), na parede escuros
    degraus_c, degraus_e = [], []
    for k in range(len(FENDAS)):
        (ca, pa, _), (cb, pb, _) = linhas[k][-1], linhas[k + 1][0]
        for j in range(len(ca) - 1):
            if max((pa[i] - pb[i]).length for i in (j, j + 1)) < 1e-5: continue
            na_parede = min(ca[j][1], ca[j + 1][1]) < D0 - 1e-9
            (degraus_e if na_parede else degraus_c).append([pa[j], pa[j + 1], pb[j + 1], pb[j]])
    for f in bm_c.faces: f.normal_update()
    if sum(f.normal.z for f in bm_c.faces) < 0: bmesh.ops.reverse_faces(bm_c, faces=bm_c.faces[:])
    for f in bm_e.faces:
        f.normal_update()
        c = f.calc_center_median()
        if f.normal.y * c.y > 0: f.normal_flip()     # parede de dentro: olha para o meio do bloco
    me = bpy.data.meshes.new('capo_ztune'); bm_c.to_mesh(me); bm_c.free(); juntar(corpo, me, True)
    for lista, alvo, nome in ((degraus_c, corpo, 'capo_degraus'), (degraus_e, escuro, 'capo_aberturas')):
        bm = bmesh.new()
        for ps in lista: quad(bm, ps)
        for f in bm.faces:
            f.normal_update()
            if f.normal.x < 0: f.normal_flip()
        if lista: me = bpy.data.meshes.new(nome); bm.to_mesh(me); juntar(alvo, me, False)
        bm.free()
    me = bpy.data.meshes.new('capo_paredes'); bm_e.to_mesh(me); bm_e.free(); juntar(escuro, me, False)
    print('capo: bloco de', X_TRAS, 'a', X_NARIZ, 'm, meia largura', round(meia(1.5), 3), ',', len(FENDAS), 'aberturas de', ALTO - BAIXO - 0.004, 'm')

capo()

# ---------------------------------------------------------------- mais baixo: a carroceria desce, as rodas ficam onde estao
BAIXA = 0.025
def rebaixar():
    for nome, o in P.items():
        if nome in ('Material.010', 'Material.012'): continue
        o.data.transform(Matrix.Translation((0, 0, -BAIXA)))
    print('carroceria', BAIXA, 'm mais baixa')

rebaixar()

# ---------------------------------------------------------------- exporta
bpy.ops.export_scene.gltf(filepath=SAI, export_format='GLB', export_cameras=False, export_lights=False, export_apply=True, export_yup=True)
print('salvo', SAI)
