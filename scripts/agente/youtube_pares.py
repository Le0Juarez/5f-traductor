"""Agente del motor · paso 1: baja subtítulos de prédicas que existen en los dos idiomas.

Fuente: el canal oficial "Kathryn Krick en Español" (versiones dobladas) y, para cada
video que en la descripción enlaza el mensaje original en inglés, ese original.
Guarda en corpus/raw/<id_es>.json los subtítulos de los dos con sus tiempos.
Los ya procesados se anotan en data/iglesia/procesados.json y no se vuelven a bajar.

Uso: python scripts/agente/youtube_pares.py [máx_videos]
"""
import json, os, re, subprocess, sys, glob

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = os.path.join(ROOT, 'corpus', 'raw')
STATE = os.path.join(ROOT, 'data', 'iglesia', 'procesados.json')
CANALES_ES = ['https://www.youtube.com/channel/UC0SwCHpioPBLlBPbQPiE4rw/videos']
MAX = int(sys.argv[1]) if len(sys.argv) > 1 else 15
YT = ['yt-dlp', '--no-warnings', '--quiet', '--ignore-no-formats-error', '--sleep-requests', '1']

os.makedirs(RAW, exist_ok=True)
state = json.load(open(STATE)) if os.path.exists(STATE) else {'hechos': {}}

def run_json(args):
    r = subprocess.run(YT + ['-J'] + args, capture_output=True, text=True, timeout=300)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip()[-300:])
    return json.loads(r.stdout)

def cues(video_id, langs):
    """Baja el json3 del primer idioma que exista (manual antes que automático)."""
    tmp = os.path.join(RAW, '_tmp')
    os.makedirs(tmp, exist_ok=True)
    for f in glob.glob(os.path.join(tmp, '*')):
        os.remove(f)
    subprocess.run(YT + ['--skip-download', '--write-subs', '--write-auto-subs', '--sub-langs', ','.join(langs),
                         '--sub-format', 'json3', '-o', os.path.join(tmp, '%(id)s.%(ext)s'),
                         f'https://www.youtube.com/watch?v={video_id}'], capture_output=True, text=True, timeout=300)
    files = glob.glob(os.path.join(tmp, f'{video_id}.*.json3'))
    if not files:
        return None
    files.sort(key=lambda f: next((i for i, l in enumerate(langs) if f.endswith(f'.{l}.json3')), 99))
    data = json.load(open(files[0], encoding='utf-8'))
    out = []
    for ev in data.get('events', []):
        text = ''.join(s.get('utf8', '') for s in ev.get('segs', []) or []).replace('\n', ' ').strip()
        if not text or text.startswith('['):
            continue
        t0 = ev.get('tStartMs', 0) / 1000
        out.append([round(t0, 2), round(t0 + ev.get('dDurationMs', 0) / 1000, 2), text])
    return out

def enlace_ingles(desc):
    for m in re.finditer(r'(?:youtube\.com/watch\?v=|youtu\.be/)([A-Za-z0-9_-]{11})', desc or ''):
        return m.group(1)
    return None

nuevos = 0
revisados = 0
# Los marcados antes sin original se revisan de nuevo (la primera corrida pudo fallar).
state['hechos'] = {k: v for k, v in state['hechos'].items() if v == 'ok'}
for canal in CANALES_ES:
    lista = run_json(['--flat-playlist', canal])
    for e in lista.get('entries', []):
        if nuevos >= MAX:
            break
        vid = e.get('id')
        if not vid or vid in state['hechos']:
            continue
        try:
            info = run_json(['--skip-download', f'https://www.youtube.com/watch?v={vid}'])
            desc = info.get('description') or ''
            if revisados < 5:
                print(f'· {vid}: descripción {len(desc)} letras, subtítulos auto {sorted((info.get("automatic_captions") or {}).keys())[:6]}, manuales {sorted((info.get("subtitles") or {}).keys())[:6]}')
            revisados += 1
            if not desc:
                print(f'✗ {vid}: YouTube no devolvió la descripción (reintento otro día)')
                continue
            en_id = enlace_ingles(desc)
            if not en_id:
                state['hechos'][vid] = 'sin original en inglés'
                continue
            es = cues(vid, ['es', 'es-419', 'es-orig', 'es-ES'])
            en = cues(en_id, ['en', 'en-US', 'en-orig'])
            if not es or not en:
                state['hechos'][vid] = 'sin subtítulos'
                continue
            json.dump({'es': {'id': vid, 'titulo': info.get('title'), 'dur': info.get('duration'), 'cues': es},
                       'en': {'id': en_id, 'cues': en}},
                      open(os.path.join(RAW, f'{vid}.json'), 'w', encoding='utf-8'), ensure_ascii=False)
            state['hechos'][vid] = 'ok'
            nuevos += 1
            print(f'✓ {vid} ↔ {en_id}: {len(es)} / {len(en)} subtítulos — {info.get("title")}')
        except Exception as ex:  # un video que falla no frena al resto
            print(f'✗ {vid}: {ex}')
            if 'Sign in' in str(ex) or 'bot' in str(ex):
                print('YouTube pidió verificación: corto acá y sigo mañana.')
                break

json.dump(state, open(STATE, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f'Nuevos pares: {nuevos}')
