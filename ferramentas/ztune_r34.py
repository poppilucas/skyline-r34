# Transforma o R34 GT-R (Lexyc16, CC BY 4.0) no Nismo Z-Tune, no Blender:
#   - para-lamas dianteiros e traseiros mais largos (a lataria em volta das rodas vai para fora, sumindo antes das portas);
#   - rodas Nismo LM GT4 pretas (5 raios concavos com uma quina no meio, aro com degrau), um pouco mais para fora,
#     acompanhando os para-lamas, com o aro um pouco maior e o pneu mais baixo (o diametro de fora e o mesmo);
#   - capo com a tomada de ar larga e baixa, com 4 laminas (aberturas viradas para a frente);
#   - dutos verticais com 2 aletas nos cantos do para-choque, na frente das rodas;
#   - o labio embaixo do para-choque da frente na cor do carro (era preto);
#   - a carroceria 25 mm mais baixa (as rodas ficam no lugar).
# A cor prata do Z-Tune e um preset da pintura do site (js/pintura.js), nao vem do modelo.
# Entrada: o modelo ja em metros e sem compressao (node prepara_r34.mjs original.glb base.glb --cru).
# Uso: blender -b --python ztune_r34.py -- base.glb saida.glb   (testado no Blender 5.3)
# Depois: comprime_r34.mjs -> ao_r34.mjs -> texturas_r34.mjs (como o modelo original), saida em modelo/r34_ztune.glb.
# Coordenadas no Blender: frente = +X, cima = +Z, largura = Y; origem no chao, entre os eixos.
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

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
ARO = 1.055                        # aro um pouco maior (o original e 18"): o pneu fica mais baixo, o diametro de fora e o mesmo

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

# ---------------------------------------------------------------- pneus: para fora junto, e mais baixos (aro maior)
# O diametro de fora do pneu fica igual; o talao (onde encosta no aro) cresce na proporcao do aro (ARO), entao a lateral
# do pneu fica mais baixa. Tudo abaixo de R_FIXO (a banda de rodagem fica) e puxado para fora em r.
R_FIXO, TALAO = 0.318, 0.209
def pneus():
    me = P['Material.010'].data; cn = normais(me)
    f = (R_FIXO - TALAO * ARO) / (R_FIXO - TALAO)
    r_de = []
    for v in me.vertices:
        v.co.y += math.copysign(RODA_FORA, v.co.y)
        cx = math.copysign(EIXO, v.co.x); dx, dz = v.co.x - cx, v.co.z - ZC; r = math.hypot(dx, dz)
        r2 = R_FIXO - (R_FIXO - r) * f if r < R_FIXO else r
        if r2 != r: v.co.x, v.co.z = cx + dx * r2 / r, ZC + dz * r2 / r
        r_de.append((r, r2, dx / r, dz / r))
    novas = []      # normais: n' = J^-T n (em r a escala e f, em volta e r2/r)
    for li, l in enumerate(me.loops):
        r, r2, ex, ez = r_de[l.vertex_index]; n = cn[li]
        if r2 == r: novas.append(n); continue
        nr = n.x * ex + n.z * ez; nt = -n.x * ez + n.z * ex
        nr, nt = nr / f, nt * r / r2
        novas.append(Vector((nr * ex - nt * ez, n.y, nr * ez + nt * ex)).normalized())
    me.normals_split_custom_set(novas)
    print('pneus: talao de', TALAO, 'para', round(TALAO * ARO, 4), 'm (lateral', round(1 - f, 3) * 100, '% mais baixa)')

pneus()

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
    """uma roda com o centro na origem e a face para +Y (y = 0 e o plano da borda do aro), como a Nismo LM GT4:
    5 raios concavos, finos no cubo e abrindo no aro, com uma quina no meio (metade pega a luz, metade fica escura),
    e o aro com degrau (a borda fina por fora e um anel mais fundo onde os raios terminam)"""
    bm = bmesh.new(); K = ARO
    # aro: tambor por dentro do pneu, o anel do degrau, a parede do degrau e a borda arredondada que aparece
    n = 72; aro = torno(bm, [(0.2075 * K, -0.20), (0.2075 * K, -0.019), (0.2088 * K, -0.0140), (0.2125 * K, -0.0128),
                            (0.2150 * K, -0.0115), (0.2162 * K, -0.0055), (0.2190 * K, -0.0022), (0.2290 * K, -0.0012),
                            (0.2345 * K, -0.003), (0.236 * K, -0.010), (0.236 * K, -0.030)], n)
    orientar(bm, aro, n * 3 + 5, (0, 1, 0))
    # cubo no fundo da concavidade, com a tampa no centro
    n = 48; cubo = torno(bm, [(0.0, -0.045), (0.024, -0.045), (0.028, -0.048), (0.031, -0.054), (0.036, -0.058),
                             (0.078, -0.061), (0.083, -0.066), (0.083, -0.10)], n)
    orientar(bm, cubo, n * 3 + 3, (0, 1, 0))
    # disco de freio (aparece entre os raios)
    n = 64; disco = torno(bm, [(0.095, -0.115), (0.185 * K, -0.115), (0.185 * K, -0.15)], n)
    orientar(bm, disco, 5, (0, 1, 0))
    # 5 porcas entre os raios
    for k in range(5):
        a = 2 * math.pi * k / 5 + math.pi / 2 + math.pi / 5
        m = Matrix.Translation((0.0572 * math.cos(a), -0.050, 0.0572 * math.sin(a))) @ Matrix.Rotation(-math.pi / 2, 4, 'X')
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.0095, radius2=0.0095, depth=0.024, matrix=m)
    # 5 raios: concavos (fundos no cubo), meia largura de 32 mm no cubo abrindo ate ~55 mm onde encostam no degrau do aro;
    # a frente tem uma quina viva no meio (duas faces inclinadas) e as bordas arredondadas
    r0, r1, nr, nt = 0.062, 0.2135 * K, 14, 10
    for k in range(5):
        th = 2 * math.pi * k / 5 + math.pi / 2
        c, s = math.cos(th), math.sin(th)
        frente, tras = [], []
        for i in range(nr + 1):
            u = i / nr; r = r0 + (r1 - r0) * u
            w = 0.032 + 0.010 * u + 0.013 * ss(0.74, 1.0, u)
            df = -0.016 - 0.044 * (1 - u) ** 1.6
            quina = min(0.010, 0.30 * w)
            lf, lt = [], []
            for j in range(nt + 1):
                q = -1 + 2 * j / nt
                for lista, t, d in ((lf, q * w, df + quina * (1 - abs(q)) - 0.005 * abs(q) ** 6), (lt, q * w * 0.94, df - 0.030)):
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
        meio = nt // 2                                  # a quina do meio fica viva (nao suaviza)
        for i in range(nr):
            e = bm.edges.get((frente[i][meio], frente[i + 1][meio]))
            if e: e.smooth = False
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
    b.inputs['Base Color'].default_value = (0.13, 0.13, 0.135, 1)  # preto brilhante: reflete o ambiente o bastante para os raios,
    b.inputs['Metallic'].default_value = 0.9                        # a quina e o degrau do aro aparecerem na cena noturna
    b.inputs['Roughness'].default_value = 0.26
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

# ---------------------------------------------------------------- faixa embaixo do para-choque da frente na cor do carro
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

def labio_na_cor():
    """o labio preto embaixo do para-choque da frente (pecas do acabamento preto abaixo de z 0.235) vai para a lataria"""
    corpo, total = P['Material.001'], 0
    for nome in ('Material.002', 'Material.003'):
        me = P[nome].data; cn = normais(me); sel = set()
        for fs in ilhas_de(me):
            vs = {vi for fi in fs for vi in me.polygons[fi].vertices}
            if min(me.vertices[i].co.x for i in vs) > 1.6 and max(me.vertices[i].co.z for i in vs) < 0.235: sel.update(fs)
        if not sel: continue
        mapa, verts, faces, nn = {}, [], [], []     # malha nova com essas faces, levando as normais de cada canto
        for fi in sorted(sel):
            f = []
            for li in me.polygons[fi].loop_indices:
                vi = me.loops[li].vertex_index
                if vi not in mapa: mapa[vi] = len(verts); verts.append(me.vertices[vi].co.copy())
                f.append(mapa[vi]); nn.append(cn[li])
            faces.append(f)
        novo = bpy.data.meshes.new('labio'); novo.from_pydata(verts, [], faces); novo.update()
        resto = [cn[li] for p in me.polygons if p.index not in sel for li in p.loop_indices]
        bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in sel], context='FACES'); bm.to_mesh(me); bm.free()
        assert len(me.loops) == len(resto); me.normals_split_custom_set(resto)
        juntar(corpo, novo, True, nn); total += len(sel)
    print('labio na cor do carro:', total, 'faces')

labio_na_cor()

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

# ---------------------------------------------------------------- dutos verticais nos cantos do para-choque (na frente das rodas)
def dutos():
    corpo, escuro = P['Material.001'], P['Material.003']
    bvh = BVHTree.FromObject(corpo, bpy.context.evaluated_depsgraph_get())
    Z0, Z1, XT0, XF0, TOMBA, NZ, NX = 0.265, 0.475, 1.795, 1.885, 0.035, 16, 8
    bm_p, bm_a = bmesh.new(), bmesh.new()
    for s in (1, -1):
        def sup(x, z):
            hit = bvh.ray_cast((x, s * 1.5, z), (0, -s, 0))
            assert hit[0] is not None, (x, z)
            n = hit[1] if hit[1].y * s > 0 else -hit[1]
            return hit[0], n
        def contorno(i, j):   # i: altura (0..NZ), j: largura (0..NX); estreita nas pontas, inclinado para tras no alto
            t = i / NZ; z = Z0 + (Z1 - Z0) * t
            larg = (XF0 - XT0) * (1 - (2 * t - 1) ** 8) ** 0.25
            x0 = XT0 - TOMBA * t
            return x0 + larg * j / NX, z
        grade = []
        for i in range(NZ + 1):
            linha = []
            for j in range(NX + 1):
                x, z = contorno(i, j); p, n = sup(x, z); linha.append(bm_p.verts.new(p + n * 0.0015))
            grade.append(linha)
        for i in range(NZ):
            for j in range(NX):
                f = bm_p.faces.new([grade[i][j], grade[i][j + 1], grade[i + 1][j + 1], grade[i + 1][j]])
        # 2 aletas verticais na cor do carro
        for jf in (NX // 3, 2 * NX // 3):
            base, topo = [], []
            for i in range(1, NZ):
                x, z = contorno(i, jf); p, n = sup(x, z)
                tx = Vector((1, 0, 0)) * 0.003
                base.append((p - tx, p + tx)); topo.append((p - tx + n * 0.014, p + tx + n * 0.014))
            vs = [[bm_a.verts.new(v) for v in (b[0], t[0], t[1], b[1])] for b, t in zip(base, topo)]
            for a1, a2 in zip(vs, vs[1:]):
                for k in range(3): bm_a.faces.new([a1[k], a1[k + 1], a2[k + 1], a2[k]])
    for bm, alvo, suave in ((bm_p, escuro, False), (bm_a, corpo, False)):
        for f in bm.faces:
            f.normal_update()
            c = f.calc_center_median()
            if f.normal.y * c.y < 0 and abs(f.normal.y) > 0.3: f.normal_flip()
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces) if bm is bm_a else None
        me = bpy.data.meshes.new('duto'); bm.to_mesh(me); bm.free(); juntar(alvo, me, suave)
    print('dutos nos cantos do para-choque')

dutos()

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
