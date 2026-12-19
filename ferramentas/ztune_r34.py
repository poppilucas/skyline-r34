# Transforma o R34 GT-R (Lexyc16, CC BY 4.0) no Nismo Z-Tune, no Blender:
#   - para-lamas dianteiros e traseiros mais largos (a lataria em volta das rodas vai para fora, sumindo antes das portas);
#   - rodas Nismo LM GT4 pretas (5 raios concavos com uma quina no meio, aro com degrau), um pouco mais para fora,
#     acompanhando os para-lamas, com o aro um pouco maior e o pneu mais baixo (o diametro de fora e o mesmo);
#   - capo com a tomada de ar do Z-Tune: nariz liso e 4 laminas com as aberturas viradas para tras;
#   - dutos verticais com 2 aletas nos cantos do para-choque, na frente das rodas;
#   - o labio embaixo do para-choque da frente na cor do carro (era preto);
#   - a carroceria 25 mm mais baixa (as rodas ficam no lugar).
# A cor prata do Z-Tune e um preset da pintura do site (js/pintura.js), nao vem do modelo.
# Entrada: o modelo ja em metros e sem compressao (node prepara_r34.mjs original.glb base.glb --cru).
# Uso: blender -b --python ztune_r34.py -- base.glb saida.glb   (testado no Blender 5.3)
# Depois: comprime_r34.mjs -> ao_r34.mjs -> texturas_r34.mjs (como o modelo original), depois assinar_glb.mjs com modelo/nevoa_ztune.json, saida em modelo/nevoa_ztune.glb.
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
# Medidas tiradas de fotos do carro de verdade (uma camera ajustada a uma foto de frente, com o capo do modelo projetado
# nela). Um bloco na frente do capo: comeca ~16 cm atras da borda da frente e termina a ~36 cm do para-brisa.
#   - na frente, um "nariz": uma rampa lisa que sobe do capo, com os cantos arredondados (o ponto mais alto do bloco);
#   - atras dele, 4 laminas a cada 10,4 cm. Cada lamina comeca baixa na frente e sobe ate a borda lateral atras; ali ela
#     termina num degrau com a abertura virada para tras (para o para-brisa). De frente quase nao se ve as aberturas;
#   - dos lados, uma borda que desce do nariz para tras e vira duas aletas que somem no capo depois da ultima lamina.
#     Entre a borda e cada lamina fica uma parede em triangulo (alta na frente da lamina, sumindo atras);
#   - por fora, a borda desce ate o capo num chanfro arredondado (mais largo onde o bloco e mais alto).
# As alturas sao medidas a partir do capo original (o bloco acompanha a curva dele).
def capo():
    corpo, escuro = P['Material.001'], P['Material.003']
    bvh = BVHTree.FromObject(corpo, bpy.context.evaluated_depsgraph_get())
    YC = 0.007                                      # meio do carro em y
    XF, X1, PASSO, N, X_FIM = 1.985, 1.885, 0.104, 4, 1.355   # frente do nariz, fim do nariz, passo, laminas, fim das aletas
    TRAS = [X1 - PASSO * (k + 1) for k in range(N)] # borda de tras de cada lamina
    W_IN, TOPO = 0.268, 0.007                       # meia largura das laminas; topo da borda lateral
    H0, H4, QUEDA, LABIO = 0.055, 0.030, 0.031, 0.005   # nariz, borda na ultima lamina, degrau, borda arredondada
    def R(x):                                       # altura da borda lateral (no nariz, a altura do nariz)
        if x >= X1: return H0
        if x >= TRAS[-1]: return H0 + (H4 - H0) * (X1 - x) / (X1 - TRAS[-1])
        return H4 * max(0.0, (x - X_FIM) / (TRAS[-1] - X_FIM)) ** 1.3
    def C(x): return 0.012 + 0.75 * R(x)            # largura do chanfro de fora
    # o nariz e uma rampa lisa do capo ate o topo (o comprimento todo do nariz), com os cantos arredondados em planta:
    # em x a rampa e esticada para o comprimento do nariz (XF - X1); dos lados e o chanfro C
    C0 = C(XF); WB0 = W_IN + TOPO + C0              # largura do chanfro e meia largura da base no nariz
    def xe(x): return XF - (XF - x) * C0 / (XF - X1)  # x "esticado": a rampa da frente fica do tamanho do chanfro
    def dentro(x, y):                               # distancia ate a beira da base (retangulo de cantos arredondados)
        qx, qy = xe(x) - (XF - C0), abs(y) - (WB0 - C0)
        return -(math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - C0)
    def meia_base(x):                               # meia largura da base nessa linha (no nariz, com os cantos)
        if x <= X1: return W_IN + TOPO + C(x)
        dx = xe(x) - (XF - C0)
        return WB0 if dx <= 0 else WB0 - C0 + math.sqrt(max(0.0, C0 * C0 - dx * dx))
    def ponto(x, y, h):
        hit = bvh.ray_cast((x, YC + y, 2.5), (0, 0, -1)); assert hit[0] is not None, (x, y)
        return Vector((x, YC + y, hit[0].z + h - 0.002))
    DS = [0.0, 0.065, 0.15, 0.26, 0.39, 0.54, 0.72, 0.89, 1.0]       # colunas do chanfro (fracao da largura)
    NM = 24                                         # colunas do miolo
    def colunas_lado(x, c=None):                    # do lado de fora ate a beira de dentro da borda
        c = C(x) if c is None else c; wb = meia_base(x)
        return [wb - c * f for f in DS] + [wb - c - TOPO * 0.55, wb - c - TOPO]
    def miolo(w): return [-w + 2 * w * j / NM for j in range(NM + 1)]   # colunas do miolo, de -w a +w
    bm_c, bm_e = bmesh.new(), bmesh.new()
    def faixa(bm, linhas, fecha_z=True):            # liga linhas de pontos com quads
        for a, b in zip(linhas, linhas[1:]):
            for j in range(len(a) - 1):
                f = bm.faces.new([bm.verts.new(a[j]), bm.verts.new(a[j + 1]), bm.verts.new(b[j + 1]), bm.verts.new(b[j])])
    # nariz: linhas de x constante, da frente (base) ate o fim do nariz; altura pela distancia ate a beira
    xs = [XF - (XF - X1) * f for f in (0, .015, .04, .075, .12, .175, .24, .31, .39, .47, .55, .63, .71, .79, .86, .92, .97, 1)]
    nariz = []
    for x in xs:
        lado = colunas_lado(x, C(XF))
        ys = [-y for y in lado] + miolo(lado[-1])[1:-1] + list(reversed(lado))
        linha = []
        for y in ys:
            d = dentro(x, y); linha.append(ponto(x, y, H0 * ss(0.0, C(XF), d)))
        nariz.append(linha)
    faixa(bm_c, nariz)
    # laminas
    def lamina_h(k, x):                             # altura da lamina k em x
        xf = X1 if k == 0 else TRAS[k - 1]; xr = TRAS[k]
        t = (xf - x) / (xf - xr); h0, h1 = R(xf) - QUEDA, R(xr)
        h = h0 + (h1 - h0) * t + 0.003 * math.sin(math.pi * t)
        u = x - xr
        if u < 0.012: h -= LABIO * (1 - u / 0.012) ** 2
        return h
    ts = (0.0, 0.03, 0.1, 0.2, 0.32, 0.45, 0.58, 0.7, 0.79, 0.86)
    laminas = []
    for k in range(N):
        xf = X1 if k == 0 else TRAS[k - 1]; xr = TRAS[k]
        xs_k = [xf - (xf - xr) * t for t in ts] + [xr + 0.012 * (1 - v) for v in (0.2, 0.4, 0.6, 0.8, 0.9, 1.0)]
        grade = [[ponto(x, y, lamina_h(k, x)) for y in miolo(W_IN)] for x in xs_k]
        faixa(bm_c, grade); laminas.append((xs_k, grade))
    # bordas laterais (chanfro + topo) do fim do nariz ate o fim das aletas, e as paredes de dentro (os triangulos)
    xs_lado = sorted({x for xs_k, _ in laminas for x in xs_k} | {X1}
                     | {TRAS[-1] - (TRAS[-1] - X_FIM) * v / 8 for v in range(1, 9)}, reverse=True)
    for s in (1, -1):
        faixa(bm_c, [[ponto(x, s * y, R(x) * ss(0.0, C(x), meia_base(x) - y)) for y in colunas_lado(x)] for x in xs_lado])
        for k, (xs_k, grade) in enumerate(laminas):          # parede: do fim da lamina ate a borda
            j = NM if s == 1 else 0
            faixa(bm_c, [[grade[i][j], ponto(x, s * W_IN, R(x))] for i, x in enumerate(xs_k)])
        cauda = [x for x in xs_lado if x <= TRAS[-1] + 1e-9]   # atras da ultima lamina a parede desce ate o capo
        faixa(bm_c, [[ponto(x, s * W_IN, 0.0), ponto(x, s * W_IN, R(x))] for x in cauda])
    # aberturas (escuras, viradas para tras): do fim do nariz / de cada lamina ate a frente da seguinte (ou o capo)
    n_lado = len(DS) + 1                            # no nariz, a coluna em -W_IN
    for k in range(N):
        cima = nariz[-1][n_lado:n_lado + NM + 1] if k == 0 else laminas[k - 1][1][-1]
        faixa(bm_e, [cima, laminas[k][1][0]])
    faixa(bm_e, [laminas[-1][1][-1], [ponto(TRAS[-1], y, 0.0) for y in miolo(W_IN)]])
    # normais: em cima para cima, paredes de dentro para o meio, aberturas para tras; quinas vivas acima de 40 graus
    bmesh.ops.remove_doubles(bm_c, verts=bm_c.verts[:], dist=1e-6)
    for f in bm_c.faces:
        f.normal_update(); c = f.calc_center_median()
        if abs(f.normal.z) > 0.3: ruim = f.normal.z < 0
        else: ruim = f.normal.y * (c.y - YC) > 0
        if ruim: f.normal_flip()
    bmesh.ops.remove_doubles(bm_e, verts=bm_e.verts[:], dist=1e-6)
    for f in bm_e.faces:
        f.normal_update()
        if f.normal.x > 0: f.normal_flip()
    for bm in (bm_c, bm_e):
        for e in bm.edges:
            if len(e.link_faces) != 2 or e.calc_face_angle(0) > math.radians(40): e.smooth = False
    me = bpy.data.meshes.new('capo_ztune'); bm_c.to_mesh(me); bm_c.free(); juntar(corpo, me, True)
    me = bpy.data.meshes.new('capo_aberturas'); bm_e.to_mesh(me); bm_e.free(); juntar(escuro, me, True)
    print('capo: bloco de', X_FIM, 'a', XF, 'm, laminas com', 2 * W_IN, 'm de largura,', N, 'aberturas viradas para tras')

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
