# Acrescenta secao 11 ao Guia de Entrevista (apenas insercao; nao altera texto existente).
# Cobre a resiliencia de embeddings implementada em 03/12/2026
# (spec/SPEC-resiliencia-embeddings.md): fila de chaves Gemini com reserva.
# Tambem corrige os rodapes "Page N of M" para "of 8" (estavam "of 6"/"of 7").
# Estilo replicado da pagina 10 (secao de latencia): banda slate no titulo,
# tabela navy/slate, helv/hebo (Latin-1).
import os
import fitz

PDF = r'C:\Users\caue\Downloads\Guia Técnico de Entrevista — Projeto Kora & Agente Nori.pdf'
TMP = PDF + '.tmp'

NAVY = (0.0588, 0.0902, 0.1647)      # 0f172a
ORANGE = (0.9176, 0.3451, 0.0471)   # ea580c
BODY = (0.1176, 0.1608, 0.2314)      # 1e293b
GRAY = (0.3922, 0.4549, 0.5451)      # 64748b
WHITE = (1, 1, 1)
SLATE = (0.9451, 0.9608, 0.9765)      # f1f5f9
LINE = (0.6999, 0.75, 0.85)           # rodape

X0, X1 = 51.0, 544.5
COL1_X, COL2_X, COL1_W, COL2_W = 58.0, 186.0, 118.0, 352.0
TOTAL = 8

doc = fitz.open(PDF)

# ---------- 1) corrige rodapes: ultimo digito apos "of" -> "8" ----------
for pno in range(doc.page_count - 1):  # todas menos a nova
    page = doc[pno]
    rd = page.get_text('rawdict')
    alvo = None
    for b in rd['blocks']:
        for l in b.get('lines', []):
            if l['bbox'][1] < 780:
                continue
            chars = []
            for s in l['spans']:
                chars.extend(s.get('chars', []))
            chars.sort(key=lambda c: c['bbox'][0])
            txt = ''.join(c['c'] for c in chars)
            i = txt.rfind(' of ')
            if i < 0 or 'Page' not in txt[:i]:
                continue
            resto = txt[i + 4:]
            digitos = [c for c in chars if c['c'].isdigit()]
            # so vale se o ultimo digito estiver depois do "of"
            if digitos:
                ultimo = digitos[-1]
                if ultimo['c'] != str(TOTAL):
                    alvo = ultimo
    if alvo is None:
        print(f'pagina {pno+1}: rodape ja ok ou nao achado')
        continue
    r = fitz.Rect(alvo['bbox'])
    page.add_redact_annot(r + (-0.6, -0.6, 0.6, 0.6))
    page.apply_redactions()
    page.insert_text(fitz.Point(alvo['origin']), str(TOTAL),
                     fontname='helv', fontsize=8.5, color=GRAY)
    print(f'pagina {pno+1}: rodape -> of {TOTAL}')

# ---------- 2) nova pagina ----------
if doc.page_count == TOTAL:
    doc.delete_page(TOTAL - 1)
page = doc.new_page(width=595, height=842)

def wrap_lines(text, width, font, size):
    lines, cur = [], ''
    for word in text.split(' '):
        t = (cur + ' ' + word).strip()
        if fitz.get_text_length(t, font, size) <= width:
            cur = t
        else:
            if cur:
                lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines

def text_height(text, width, font, size):
    return len(wrap_lines(text, width, font, size))

# banda do titulo
page.draw_rect(fitz.Rect(X0, 61, X1, 85), color=None, fill=SLATE)
page.insert_text(fitz.Point(57, 78), '11 Resiliencia: chave reserva de embeddings',
                 fontname='hebo', fontsize=12, color=ORANGE)

page.insert_textbox(fitz.Rect(57, 93, 538, 165),
    'A cota diaria de embeddings do Gemini free tier e POR PROJETO GCP: estourou, a busca '
    'hibrida degrada para lexical e a Nori responde sem o contexto semantico das politicas. '
    'O problema se repetiu 3x numa semana - a solucao foi redundancia de cota, nao de codigo.',
    fontname='helv', fontsize=10, color=BODY)

# cabecalho da tabela
HY = 185
page.draw_rect(fitz.Rect(X0, HY, X1, HY + 21), color=None, fill=NAVY)
page.insert_text(fitz.Point(58, HY + 14), 'CONCEITO', fontname='hebo', fontsize=8.8, color=WHITE)
page.insert_text(fitz.Point(COL2_X, HY + 14), 'O QUE ACONTECE POR DENTRO & POR QUE IMPORTA',
                 fontname='hebo', fontsize=8.8, color=WHITE)

rows = [
    ('Cota e por projeto, nao por chave',
     'Duas API keys no MESMO projeto GCP dividem a mesma cota de 1000 embeddings/dia - criar '
     'outra key ali nao resolve nada. A saida foi gerar a chave reserva no AI Studio '
     'escolhendo "novo projeto": cada projeto tem cota propria e o limite dobrou para '
     '~2000/dia.'),
    ('Fila de chaves no embedTexts',
     'GEMINI_EMBEDDING_API_KEY e tentada primeiro; em qualquer falha (429, timeout, erro '
     'HTTP) a chamada repete com GEMINI_API_KEY como reserva. O modelo nao muda '
     '(gemini-embedding-001, 1536 dims), entao os vetores seguem comparaveis com o indice '
     'pgvector. Provider de embedding de terceiros foi descartado: vetor de modelo '
     'diferente nao e comparavel e degradaria a busca em silencio - pior que o lexical.'),
    ('Episodio real',
     'Depois do fix, a busca hibrida voltou a rodar em producao (buscar_politica responde '
     'modo "hibrido" com os trechos certos de politica) sem troca de modelo nem reindexacao. '
     'Se as duas chaves estourarem, o comportamento e o de antes: degrada para lexical - '
     'que desde 02/12 tambem sobrevive a pontuacao na consulta.'),
]

LH = 11.5  # leading entre linhas a 9.2pt
y = HY + 21
for i, (conceito, descricao) in enumerate(rows):
    lc = wrap_lines(conceito, COL1_W, 'hebo', 9.2)
    ld = wrap_lines(descricao, COL2_W, 'helv', 9.2)
    rh = max(len(lc), len(ld)) * LH + 16
    if i % 2 == 1:
        page.draw_rect(fitz.Rect(X0, y, X1, y + rh), color=None, fill=SLATE)
    # insert_textbox e tudo-ou-nada: texto que nao cabe some inteiro.
    # Por isso cada linha e escrita na mao com insert_text.
    ty = y + 8 + 9.2
    for ln in lc:
        page.insert_text(fitz.Point(COL1_X, ty), ln, fontname='hebo', fontsize=9.2, color=BODY)
        ty += LH
    ty = y + 8 + 9.2
    for ln in ld:
        page.insert_text(fitz.Point(COL2_X, ty), ln, fontname='helv', fontsize=9.2, color=BODY)
        ty += LH
    y += rh

# caixa DICA DE OURO
dica_y = y + 16
page.draw_rect(fitz.Rect(X0, dica_y, X1, dica_y + 80), color=None, fill=SLATE)
page.insert_text(fitz.Point(57, dica_y + 16), 'DICA DE OURO:', fontname='hebo', fontsize=9.2, color=BODY)
page.insert_textbox(fitz.Rect(57, dica_y + 26, 538, dica_y + 76),
    'Se perguntarem "como o sistema se recupera de cota esgotada?", responda em camadas: '
    '1) failover de MODELO (12 slots com cotas proprias no Postgres); 2) chave reserva de '
    'EMBEDDING (mesmo modelo, outro projeto GCP - vetores compativeis); 3) degradacao '
    'LEXICAL por palavra-chave. Cada camada so entra quando a anterior falha.',
    fontname='helv', fontsize=9.0, color=BODY)

# rodape
page.draw_line(fitz.Point(X0, 785), fitz.Point(X1, 785), color=LINE, width=0.8)
page.insert_text(fitz.Point(51, 800), 'Guia de Estudo  Projeto Kora & Agente Nori  Arquitetura GenAI',
                 fontname='helv', fontsize=8.5, color=GRAY)
page.insert_text(fitz.Point(500, 800), f'Page {TOTAL} of {TOTAL}',
                 fontname='helv', fontsize=8.5, color=GRAY)

doc.save(TMP)
os.replace(TMP, PDF)
print('salvo:', doc.page_count, 'paginas')
