"""Convierte los subtítulos .srt en un .ass para quemarlos en el vídeo vertical (1080×1920).

uso (desde advertising-production/):  python3 -I animacion/subtitulos-ass.py
Escribe animacion/subtitulos-9x16.ass: Inter en negrita, blanco sobre caja oscura, centrados abajo
(justo debajo de los textos grandes del anuncio, que acaban en y = 1480).
"""
from pathlib import Path

SRT = Path('10-final-delivery/KROO-anuncio-90s.srt')
ASS = Path('animacion/subtitulos-9x16.ass')


def ts(x):
    h, m, s = x.split(':')
    s, ms = s.split(',')
    t = int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000
    return f"{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}"


out = ['[Script Info]', 'ScriptType: v4.00+', 'PlayResX: 1080', 'PlayResY: 1920', 'WrapStyle: 0', 'ScaledBorderAndShadow: yes', '',
       '[V4+ Styles]',
       'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, '
       'ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
       'Style: Sub,Inter,44,&H00FFFFFF,&H00FFFFFF,&H33140F0B,&H00000000,-1,0,0,0,100,100,0,0,3,12,0,2,110,110,300,1', '',
       '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text']
bloques = SRT.read_text(encoding='utf-8').strip().split('\n\n')
for b in bloques:
    lineas = b.split('\n')
    a, z = lineas[1].split(' --> ')
    texto = '\\N'.join(lineas[2:])
    out.append(f'Dialogue: 0,{ts(a)},{ts(z)},Sub,,0,0,0,,{texto}')
ASS.write_text('\n'.join(out) + '\n', encoding='utf-8')
print(f'{ASS}: {len(bloques)} frases')
