import re, glob, sys
ROOT = sys.argv[1]
src = ''.join(open(f, encoding='utf-8').read() for f in glob.glob(ROOT + '/src/**/*.tsx', recursive=True) + glob.glob(ROOT + '/src/**/*.ts', recursive=True) + [ROOT + '/index.html'])

# hex -> token per utility kind; light-side and dark-side maps
L = {  # used without dark: prefix
 'FBFBFA': {'*': 'bg'}, 'F8FAFD': {'*': 'accent-soft'},
 'F7F7F5': {'*': 'subtle'}, 'F3F3F1': {'*': 'hover'}, 'F1F1EF': {'*': 'hover'}, 'EFEFED': {'*': 'hover'},
 'E9E9E7': {'bg': 'active', '*': 'border'}, 'E3E2E0': {'bg': 'active', '*': 'border'}, 'E3E3E3': {'bg': 'active', '*': 'border'},
 '37352F': {'bg': 'accent', '*': 'text'},
 '787774': {'bg': 'muted', '*': 'muted'}, '9B9A97': {'*': 'faint'}, 'A3A29E': {'*': 'faint'},
 '6EB5FF': {'*': 'accent-ink'}, '2383E2': {'text': 'accent-ink', '*': 'accent'}, '1B6EC2': {'text': 'accent-ink', '*': 'accent-hover'}, '529CCA': {'*': 'accent-ink'},
 'E7F3F8': {'*': 'accent-soft'}, 'EBF4FC': {'*': 'accent-soft'}, 'D3E7F2': {'*': 'accent-line'},
 'FFFFFF': {'bg': 'card'},
 # Google tarzı nötrler/vurgular (Gmail, Asistan, Antrenman bileşenleri)
 '1A73E8': {'text': 'accent-ink', '*': 'accent'}, 'E8F0FE': {'*': 'accent-soft'}, 'D2E3FC': {'*': 'accent-line'},
 'F8F9FA': {'*': 'subtle'}, 'F1F3F4': {'*': 'hover'}, 'F0F4F9': {'*': 'hover'},
 'E8EAED': {'bg': 'active', '*': 'border'}, 'DADCE0': {'bg': 'active', '*': 'border'}, 'E0E0E0': {'bg': 'active', '*': 'border'},
 '202124': {'bg': 'accent', '*': 'text'}, '5F6368': {'*': 'muted'}, '80868B': {'*': 'faint'}, '9AA0A6': {'*': 'faint'},
}
D = {  # used with dark: prefix
 '191919': {'text': 'on-accent', '*': 'bg'}, '131314': {'*': 'bg'},
 '202020': {'*': 'panel-solid'}, '20201F': {'*': 'panel'}, '1F1F1F': {'*': 'panel'}, '1F1F20': {'*': 'panel'}, '222221': {'*': 'panel'},
 '262625': {'*': 'subtle'}, '2A2A28': {'*': 'subtle'},
 '2C2C2B': {'*': 'hover'}, '323230': {'*': 'hover'},
 '333332': {'bg': 'active', '*': 'border'}, '2F2F2F': {'bg': 'active', '*': 'border'}, '3D3D3B': {'bg': 'active', '*': 'border-strong'},
 'EDEDEC': {'bg': 'accent', '*': 'text'},
 'E3E3E3': {'*': 'text'}, '9B9A97': {'*': 'muted'}, 'A3A29E': {'*': 'muted'}, '787774': {'*': 'muted'},
 '6EB5FF': {'*': 'accent-ink'}, '2383E2': {'text': 'accent-ink', '*': 'accent'},
 '8AB4F8': {'bg': 'accent', '*': 'accent-ink'}, 'A8C7FA': {'bg': 'accent', '*': 'accent-ink'}, '1A73E8': {'text': 'accent-ink', '*': 'accent'},
 '121212': {'*': 'bg'}, '1E1E1E': {'*': 'panel'}, '202124': {'*': 'panel'}, '2C2C2E': {'*': 'hover'}, '3C3C3E': {'bg': 'active', '*': 'border-strong'},
 'E8EAED': {'*': 'text'}, '9AA0A6': {'*': 'muted'}, '80868B': {'*': 'muted'},
 '1E3240': {'*': 'accent-soft'}, '1D2D3C': {'*': 'accent-soft'}, '1C2C38': {'*': 'accent-soft'}, '2C485C': {'*': 'accent-line'},
}
KIND = {'bg': 'background-color', 'text': 'color', 'border': 'border-color', 'ring': '--tw-ring-color',
        'divide': 'border-color', 'placeholder': 'color', 'ring-offset': '--tw-ring-offset-color',
        'outline': 'outline-color', 'fill': 'fill', 'stroke': 'stroke', 'from': '--tw-gradient-from', 'to': '--tw-gradient-to', 'caret': 'caret-color'}
PSEUDO = {'hover': ':hover', 'focus': ':focus', 'focus-visible': ':focus-visible', 'focus-within': ':focus-within', 'active': ':active', 'disabled': ':disabled'}

def esc(c): return re.sub(r'([^a-zA-Z0-9_-])', r'\\\1', c)

pat = re.compile(r'(?<![\w-])((?:[a-z-]+:)*)(bg|text|border(?:-[trblxy])?|ring-offset|ring|divide(?:-[xy])?|placeholder|outline|fill|stroke|from|to|caret)-\[#([0-9A-Fa-f]{6})\](?:/(\d+))?')
classes = set()
for m in pat.finditer(src):
    classes.add((m.group(0), m.group(1), m.group(2), m.group(3).upper(), m.group(4)))
# bg-white variants
for m in re.finditer(r'(?<![\w-])((?:[a-z-]+:)*)bg-white(?![\w/-])', src):
    classes.add((m.group(0), m.group(1), 'bg', 'FFFFFF', None))

rules = {}
skipped = set()
for full, prefix, util, hexv, op in sorted(classes):
    variants = [p for p in prefix.split(':') if p]
    is_dark = 'dark' in variants
    table = D if is_dark else L
    kind = 'border' if util.startswith('border') else ('divide' if util.startswith('divide') else util)
    ent = table.get(hexv)
    if not ent: skipped.add(full); continue
    tok = ent.get(kind if kind in ('bg', 'text') else kind, ent.get('*'))
    if kind not in ('bg', 'text') and kind in ent: tok = ent[kind]
    if not tok: skipped.add(full); continue
    prop = KIND['border' if kind == 'border' else kind]
    if util.startswith('border-') and util != 'border':
        side = {'t': 'top', 'r': 'right', 'b': 'bottom', 'l': 'left'}.get(util[-1])
        prop = f'border-{side}-color' if side else 'border-color'
    val = f'var(--zx-{tok})'
    if op: val = f'color-mix(in srgb, var(--zx-{tok}) {op}%, transparent)'
    sel_root = 'html.dark[data-zx-theme]' if is_dark else 'html[data-zx-theme]'
    pseudo = ''.join(PSEUDO.get(v, '') for v in variants)
    unknown = [v for v in variants if v not in PSEUDO and v not in ('dark', 'placeholder', 'group-hover', 'selection')]
    if unknown or 'selection' in variants: skipped.add(full); continue
    sel = f'{sel_root} .{esc(full)}{pseudo}'
    if 'group-hover' in variants: sel = f'{sel_root} .group:hover .{esc(full)}'
    if kind == 'placeholder' or 'placeholder' in variants: sel += '::placeholder'; prop = 'color'
    if kind == 'divide': sel += ' > :not(:last-child)'
    rules.setdefault((sel_root, sel), (prop, val))

out = ['/* ======================================================================',
       '   Zihinex tema katmanı — OTOMATİK ÜRETİLDİ.',
       '   Bileşenlerdeki sabit Notion renk sınıflarını --zx-* değişkenlerine bağlar.',
       '   Yalnızca <html data-zx-theme="..."> varken etkindir; klasik temalara dokunmaz.',
       '   ====================================================================== */', '']
out.append('/* --- Açık taraf sınıfları (her temada geçerli) --- */')
for (root, sel), (prop, val) in rules.items():
    if root == 'html[data-zx-theme]': out.append(f'{sel} {{ {prop}: {val}; }}')
out.append('\n/* --- Koyu taraf sınıfları (yalnızca koyu temalarda; daha yüksek özgüllük) --- */')
for (root, sel), (prop, val) in rules.items():
    if root != 'html[data-zx-theme]': out.append(f'{sel} {{ {prop}: {val}; }}')
out.append(open(sys.argv[3], encoding='utf-8').read())
open(sys.argv[2], 'w', encoding='utf-8').write('\n'.join(out) + '\n')
print('rules', len(rules), 'skipped', len(skipped))
print(sorted(skipped)[:400])
