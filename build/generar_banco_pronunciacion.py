#!/usr/bin/env python3
"""
GENERADOR DEL BANCO DE PRONUNCIACIÓN HUMANIZADO — ENGLISH AURORA
================================================================
Extrae y deduplica las palabras de cada lección (vocabulario + listening.gaps
+ listening.guion), sintetiza cada palabra con el paradigma de voz humanizada
(edge-tts JennyNeural, cadencia clara con micro-pausas y cierre limpio de
consonantes finales), y empaqueta todo en Audio Sprites MP3 por nivel en
Python puro (sin ffmpeg) + datos/banco-pronunciacion.json.

Uso:
  python build/generar_banco_pronunciacion.py --piloto
  python build/generar_banco_pronunciacion.py --temas a1-to-be-nationalities-01 b1-conditionals-0-1-2-01
  python build/generar_banco_pronunciacion.py --nivel A1
  python build/generar_banco_pronunciacion.py --all
"""
import argparse
import asyncio
import json
import pathlib
import re
import ssl
import sys

# SSL tolerance matching existing repo scripts
_ssl_ctx = ssl.create_default_context()
_ssl_ctx.check_hostname = False
_ssl_ctx.verify_mode = ssl.CERT_NONE

import edge_tts

ROOT = pathlib.Path(__file__).resolve().parent.parent
CONTENIDO_DIR = ROOT / "contenido"
AUDIO_BANK_DIR = ROOT / "audio" / "banco-pronunciacion"
MANIFEST_PATH = ROOT / "datos" / "banco-pronunciacion.json"

PILOT_TOPICS = [
    "a1-to-be-nationalities-01",
    "b1-conditionals-0-1-2-01",
    "c1-inversion-01",
]

# Essential minimal-pair contrast words (ensures BOTH sides of every minimal pair have humanized audio)
MINIMAL_PAIR_WORDS = [
    "sheep", "ship", "rich", "reach", "live", "leave", "seen", "sin", "seat", "sit", "cheap", "chip",
    "cool", "cook", "full", "fool", "pull", "pool",
    "cat", "cut", "bat", "but", "hat", "hot", "bad", "bed",
    "boat", "bought", "coat", "caught", "not", "note",
    "think", "sink", "three", "tree", "thank", "tank",
    "they", "day", "this", "these", "there", "dare",
    "very", "berry", "vine", "fine", "vest", "best",
    "at", "heat", "eat", "heart", "art",
    "jet", "yet", "joke", "yolk",
    "share", "chair", "wash", "watch", "cash", "catch",
    "stay", "state", "spain", "school", "speak", "study",
    "work", "walk", "word", "ward", "bird", "board",
]

# Humanized voice paradigm (aligned with generar_audio_aurora_humanizado.py)
VOICE_DEFAULT = "en-US-JennyNeural"
RATE_WORD = "-8%"       # clear pedagogical articulation without sounding robotic
PITCH_WORD = "+0Hz"

# MPEG-2 Layer 3 (24 kHz, 48 kbps CBR mono) emitted by edge-tts
BR_V2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
SR_V2 = [22050, 24000, 16000, 0]
SAMPLES_PER_FRAME_V2 = 576

WORD_RE = re.compile(r"[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF]+(?:'[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF]+)?")

# Curated IPA + Spanish-speaker phonetic notes for high-value & pilot vocabulary
CURATED_PHONETICS = {
    # A1 Nationalities & To Be
    "colombia":       ("/kəˈlʌm.bi.ə/", "Acento en LOM; primera sílaba relajada con schwa /ə/."),
    "colombian":      ("/kəˈlʌm.bi.ən/", "La sílaba final se reduce a /ən/, sin marcar una 'a' fuerte."),
    "united":         ("/juˈnaɪ.tɪd/", "Empieza con sonido /ju/ ('yu'), no 'u'."),
    "kingdom":        ("/ˈkɪŋ.dəm/", "La 'i' es corta /ɪ/ y la final se reduce a /dəm/."),
    "british":        ("/ˈbrɪt.ɪʃ/", "Dos /ɪ/ cortas y relajadas; 'sh' suave /ʃ/."),
    "japan":          ("/dʒəˈpæn/", "La J suena /dʒ/ (como 'y' fuerte), nunca como J española."),
    "japanese":       ("/ˌdʒæp.əˈniːz/", "Acento al final (-NESE) con /iː/ larga y /z/ vibrante."),
    "brazil":         ("/brəˈzɪl/", "La Z vibra como abeja /z/; acento en la segunda sílaba."),
    "brazilian":      ("/brəˈzɪl.jən/", "Z vibrante /z/ y terminación rápida /jən/."),
    "mexico":         ("/ˈmek.sɪ.koʊ/", "La X suena /ks/ ('meksico'), no como J."),
    "mexican":        ("/ˈmek.sɪ.kən/", "X como /ks/; terminación relajada /kən/."),
    "france":         ("/fræns/", "Una sola sílaba; vocal /æ/ abierta entre 'a' y 'e'."),
    "french":         ("/frentʃ/", "Cierra con /tʃ/ clara ('ch')."),
    "italy":          ("/ˈɪt.əl.i/", "Acento fuerte en la primera sílaba; /ɪ/ corta."),
    "italian":        ("/ɪˈtæl.jən/", "Acento en TAL; vocal /æ/ abierta."),
    "states":         ("/steɪts/", "S líquida: empieza directo en /s/, nunca 'estates'."),
    "american":       ("/əˈmer.ɪ.kən/", "Empieza con schwa /ə/; R retrofleja suave, sin vibrar."),
    "germany":        ("/ˈdʒɜːr.mə.ni/", "La G suena /dʒ/, y 'er' es /ɜːr/ central."),
    "german":         ("/ˈdʒɜːr.mən/", "G como /dʒ/; final reducido /mən/."),
    "spain":          ("/speɪn/", "S líquida: empieza directo en /s/, sin 'e' delante."),
    "spanish":        ("/ˈspæn.ɪʃ/", "Sin 'e' inicial ('span-ish', no 'espanish')."),
    "china":          ("/ˈtʃaɪ.nə/", "Diptongo /aɪ/ + schwa final /ə/."),
    "chinese":        ("/ˌtʃaɪˈniːz/", "Acento final (-NESE) con /iː/ larga y /z/ vibrante."),
    "argentina":      ("/ˌɑːr.dʒənˈtiː.nə/", "La G suena /dʒ/ (no J española)."),
    "argentinian":    ("/ˌɑːr.dʒənˈtɪn.i.ən/", "G como /dʒ/; acento en TIN."),
    "canada":         ("/ˈkæn.ə.də/", "Solo la primera sílaba lleva fuerza; las otras son schwa /ə/."),
    "canadian":       ("/kəˈneɪ.di.ən/", "Acento en NEI con diptongo /eɪ/."),
    "australia":      ("/ɔːˈstreɪ.li.ə/", "Diptongo /eɪ/ en STREI."),
    "australian":     ("/ɔːˈstreɪ.li.ən/", "Terminación ligera /li.ən/."),
    "designer":       ("/dɪˈzaɪ.nər/", "La S entre vocales suena /z/ vibrante; G muda."),
    "hostel":         ("/ˈhɑːs.təl/", "H aspirada (soplo suave /h/), nunca muda."),
    "hello":          ("/həˈloʊ/", "H aspirada /h/ y terminación con diptongo /oʊ/."),
    "where":          ("/wer/", "La H es muda; en wh-question la entonación BAJA ↘."),
    "exchange":       ("/ɪksˈtʃeɪndʒ/", "Empieza en /ɪks/, no 'ex' con e abierta; cierra en /dʒ/."),
    "student":        ("/ˈstuː.dənt/", "S líquida: empieza directo en /s/, nunca 'estudent'."),
    "really":         ("/ˈrɪə.li/", "R inglesa suave (la lengua no toca el paladar)."),
    "friendly":       ("/ˈfrend.li/", "La 'i' no suena: se pronuncia 'frend-li'."),
    "actually":       ("/ˈæk.tʃu.ə.li/", "La T+U suena /tʃ/ ('ak-chu-ali')."),
    "different":      ("/ˈdɪf.rənt/", "En habla natural suele reducirse a 2 sílabas: 'dif-rent'."),
    # B1 Conditionals
    "lottery":        ("/ˈlɑːt.ər.i/", "Acento en la primera sílaba; la T entre vocales suena suave (flap)."),
    "studio":         ("/ˈstuː.di.oʊ/", "S líquida: empieza en /s/, nunca 'estudio'."),
    "boat":           ("/boʊt/", "Diptongo /oʊ/ (como 'bou-t') + T final nítida."),
    "kitchen":        ("/ˈkɪtʃ.ən/", "Vocal /ɪ/ corta (no /iː/ larga) y final /ən/."),
    "would":          ("/wʊd/", "La L es completamente muda; vocal /ʊ/ corta y relajada."),
    "wouldn't":       ("/ˈwʊd.ənt/", "L muda; la T final suele soltarse suave."),
    "won":            ("/wʌn/", "Suena idéntico a 'one' /wʌn/, no como 'on'."),
    "tomorrow":       ("/təˈmɑː.roʊ/", "Primera sílaba reducida /tə/; cierra en diptongo /oʊ/."),
    "anything":       ("/ˈen.i.θɪŋ/", "TH sorda /θ/: punta de la lengua entre los dientes."),
    "think":          ("/θɪŋk/", "TH /θ/ interdental + /ɪ/ corta; evita decir 'tink' o 'sink'."),
    "bigger":         ("/ˈbɪɡ.ər/", "/ɪ/ corta; en inglés americano la R final se colorea /ər/."),
    "change":         ("/tʃeɪndʒ/", "Empieza en /tʃ/ y cierra en /dʒ/ vibrante."),
    "stay":           ("/steɪ/", "S líquida sin 'e' delante + diptongo /eɪ/."),
    "cook":           ("/kʊk/", "Vocal /ʊ/ corta, distinta a la /uː/ larga de 'cool'."),
    "people":         ("/ˈpiː.pəl/", "Vocal /iː/ larga + L oscura final /əl/."),
    "rich":           ("/rɪtʃ/", "/ɪ/ corta (contrasta con 'reach' /riːtʃ/)."),
    "own":            ("/oʊn/", "Diptongo /oʊ/ bien redondeado."),
    "first":          ("/fɜːrst/", "Vocal central /ɜːr/; la 'i' nunca suena como 'i' española."),
    "here":           ("/hɪr/", "H aspirada /h/ clara al principio."),
    "maybe":          ("/ˈmeɪ.bi/", "Diptongo /eɪ/ en la primera sílaba."),
    "needs":          ("/niːdz/", "Vocal /iː/ larga y S final vibrante /z/ tras /d/."),
    "buy":            ("/baɪ/", "Diptongo /aɪ/; la U es muda."),
    "rains":          ("/reɪnz/", "Diptongo /eɪ/ + S final vibrante /z/."),
    "what":           ("/wʌt/", "La H es muda; vocal central /ʌ/."),
    # C1 Inversion
    "never":          ("/ˈnev.ər/", "V labiodental /v/ (dientes sobre labio inferior), distinta de B."),
    "rarely":         ("/ˈrer.li/", "Dos R suaves inglesas sin vibrar la punta de la lengua."),
    "seldom":         ("/ˈsel.dəm/", "Segunda sílaba reducida a /dəm/."),
    "scarcely":       ("/ˈskers.li/", "S líquida /sk/ sin 'e' inicial."),
    "hardly":         ("/ˈhɑːrd.li/", "H aspirada /h/ al inicio; acento fuerte en HARD."),
    "barely":         ("/ˈber.li/", "Vocal /er/ abierta; evita pronunciar la 'e' muda intermedia."),
    "only":           ("/ˈoʊn.li/", "Empieza con diptongo /oʊ/."),
    "little":         ("/ˈlɪt.əl/", "/ɪ/ corta + T suave (flap) + L oscura final."),
    "not":            ("/nɑːt/", "Vocal abierta /ɑː/; T final articulada."),
    "until":          ("/ənˈtɪl/", "Primera sílaba reducida /ən/; acento en TIL."),
    "seen":           ("/siːn/", "Vocal /iː/ larga (contrasta con 'sin' /sɪn/)."),
    "heard":          ("/hɜːrd/", "H aspirada /h/ + vocal central /ɜːr/ (no 'jiard')."),
    "realize":        ("/ˈriː.ə.laɪz/", "Tres sílabas; Z final vibrante /z/."),
    "realized":       ("/ˈriː.ə.laɪzd/", "Terminación -ed suena /d/ (nunca añade sílaba extra)."),
    "arrived":        ("/əˈraɪvd/", "V labiodental + -ed como /d/, sin decir 'arrived-ed'."),
    "beautiful":      ("/ˈbjuː.tɪ.fəl/", "Empieza en /bjuː/ ('biú-ti-fol')."),
    "such":           ("/sʌtʃ/", "Vocal /ʌ/ corta y abierta + /tʃ/."),
    "speech":         ("/spiːtʃ/", "S líquida sin 'e' delante + /iː/ larga."),
    "audience":       ("/ˈɔː.di.əns/", "Acento en AU /ɔː/; final suave /əns/."),
    "silence":        ("/ˈsaɪ.ləns/", "Diptongo /aɪ/ en SI + schwa /ləns/."),
    "before":         ("/bɪˈfɔːr/", "Acento en FORE; primera sílaba reducida /bɪ/."),
    "moment":         ("/ˈmoʊ.mənt/", "Diptongo /oʊ/ en MO; final reducido /mənt/."),
    "understand":     ("/ˌʌn.dərˈstænd/", "Acento en STAND; vocal /æ/ abierta."),
    "under":          ("/ˈʌn.dər/", "Vocal /ʌ/ relajada (no 'u' española)."),
    "circumstances":  ("/ˈsɜːr.kəm.stæn.sɪz/", "Acento en CIR /sɜːr/; -ces final suena /sɪz/."),
    "no":             ("/noʊ/", "Diptongo /oʊ/ con labios redondeados al final."),
    "account":        ("/əˈkaʊnt/", "Empieza con schwa /ə/; diptongo /aʊ/ en COUNT."),
    "sooner":         ("/ˈsuː.nər/", "Vocal /uː/ larga; final /ər/."),
    "than":           ("/ðæn/", "TH sonora /ð/ (vibra la garganta con lengua entre dientes)."),
    "the":            ("/ðə/", "Forma débil /ðə/ ante consonante, /ðiː/ ante vocal; TH sonora."),
    "this":           ("/ðɪs/", "TH sonora /ð/ + /ɪ/ corta (contrasta con 'these' /ðiːz/)."),
    "that":           ("/ðæt/", "TH sonora /ð/ + vocal /æ/ abierta."),
    "they":           ("/ðeɪ/", "TH sonora /ð/ + diptongo /eɪ/."),
    "have":           ("/hæv/", "H aspirada /h/ + V labiodental /v/."),
    "has":            ("/hæz/", "H aspirada /h/ + S final vibrante /z/."),
    "had":            ("/hæd/", "H aspirada /h/ + vocal /æ/ abierta."),
    "she":            ("/ʃiː/", "SH /ʃ/ suave (como pedir silencio) + /iː/ larga."),
    "he":             ("/hiː/", "H aspirada /h/ + /iː/ larga."),
    "you":            ("/juː/", "Empieza en /j/ suave ('yu')."),
    "we":             ("/wiː/", "Labios redondeados en /w/ + /iː/ larga."),
    "from":           ("/frʌm/", "En habla rápida se reduce a /frəm/ (weak form)."),
    "with":           ("/wɪð/", "Vocal /ɪ/ corta + TH interdental al cierre."),
    "about":          ("/əˈbaʊt/", "Empieza con schwa /ə/; diptongo /aʊ/."),
    "because":        ("/bɪˈkɔːz/", "Acento en CAUSE; final /z/ vibrante."),
    "would":          ("/wʊd/", "L muda; /ʊ/ corta y relajada."),
    "could":          ("/kʊd/", "L muda; rima exacta con 'would' y 'should'."),
    "should":         ("/ʃʊd/", "SH suave + L muda."),
    "know":           ("/noʊ/", "K muda; suena idéntico a 'no' /noʊ/."),
    "knew":           ("/nuː/", "K muda; vocal /uː/ larga."),
}


def infer_spanish_trap(word: str):
    """Rule-based phonetic tip for Spanish speakers when word is not in CURATED_PHONETICS."""
    w = word.lower()
    if w.startswith(("st", "sp", "sc", "sk", "sm", "sn", "sl", "sw")):
        return ("S líquida", f"Empieza directo en /s/ sin añadir 'e' delante ({word}, no 'e{word}').")
    if "th" in w:
        return ("TH /θ–ð/", "Coloca la punta de la lengua suavemente entre los dientes para 'th'.")
    if w.startswith("h") and w not in ("hour", "honest", "honor", "honour", "heir"):
        return ("H aspirada /h/", "La H suena como un soplo suave de aire, nunca muda ni fuerte como J.")
    if "v" in w:
        return ("V /v/", "Roza los dientes superiores con el labio inferior para distinguir /v/ de /b/.")
    if "sh" in w:
        return ("SH /ʃ/", "Sonido continuo y suave (como pedir silencio), sin golpe inicial de 'ch'.")
    if w.startswith("j") or w.endswith("ge"):
        return ("J /dʒ/", "Sonido vibrante /dʒ/ (como 'y' enfática), nunca como la J española.")
    if w.endswith("ed") and len(w) > 3:
        if w[-3] in ("t", "d"):
            return ("-ed /ɪd/", "Tras T o D sí se añade sílaba extra: /ɪd/.")
        if w[-3] in ("p", "k", "f", "s", "x", "c") or w.endswith(("shed", "ched")):
            return ("-ed /t/", "La terminación -ed suena como una /t/ seca, sin sílaba extra.")
        return ("-ed /d/", "La terminación -ed suena como una /d/ suave, sin añadir sílaba extra.")
    if w.endswith("tion") or w.endswith("sion"):
        return ("-tion /ʃən/", "Terminación reducida con schwa: /ʃən/ (no 'ción').")
    if w.startswith("r"):
        return ("R inglesa /ɹ/", "Enrolla ligeramente la lengua hacia atrás sin tocar el paladar.")
    if "oo" in w:
        return ("OO /uː–ʊ/", "Revisa si la vocal es larga /uː/ (food) o corta relajada /ʊ/ (good).")
    return ("Ritmo y acento", "Escucha el modelo a 1× y 0.75× imitando qué sílaba lleva más fuerza.")


def extract_lesson_words(lesson_data: dict):
    """
    Extracts ordered, deduplicated words from a lesson JSON, tagging whether
    each word comes from vocabulary, listening gaps, or the listening script.
    """
    seen = {}

    def add_words(text: str, source: str):
        if not text:
            return
        for m in WORD_RE.findall(text):
            w = m.lower().strip("'")
            if not w or len(w) == 1 and w not in ("a", "i"):
                continue
            if w not in seen:
                seen[w] = {"display": m, "sources": [source]}
            elif source not in seen[w]["sources"]:
                seen[w]["sources"].append(source)

    # 1. Listening gaps (highest priority for listening-phonetics bridge)
    fases = lesson_data.get("fases") or {}
    listening = fases.get("listening") or {}
    for g in listening.get("gaps") or []:
        add_words(g, "gap")

    # 2. Vocabulary items
    for v in lesson_data.get("vocabulario") or []:
        if isinstance(v, dict):
            for key in ("pais", "nacionalidad", "palabra"):
                if v.get(key):
                    add_words(v[key], "vocab")

    # 3. Every word in the listening dialogue script
    for line in listening.get("guion") or []:
        txt = line.split(":", 1)[1] if ":" in line else line
        add_words(txt, "listening")

    return seen


def extract_mp3_frames(raw: bytes):
    """
    Extracts clean MPEG-2 Layer 3 CBR frames (24kHz 48kbps) from edge-tts output,
    returning (concatenated_frame_bytes, frame_count, duration_seconds).
    """
    out = bytearray()
    i = 0
    n = len(raw)
    frames = 0
    sr = 24000
    while i + 4 <= n:
        if raw[i] == 0xFF and (raw[i + 1] & 0xE0) == 0xE0:
            ver = (raw[i + 1] >> 3) & 3
            lay = (raw[i + 1] >> 1) & 3
            bri = (raw[i + 2] >> 4) & 0xF
            sri = (raw[i + 2] >> 2) & 3
            pad = (raw[i + 2] >> 1) & 1
            if ver == 2 and lay == 1 and BR_V2[bri] and SR_V2[sri]:
                fsize = (72 * BR_V2[bri] * 1000) // SR_V2[sri] + pad
                if i + fsize <= n:
                    out.extend(raw[i : i + fsize])
                    sr = SR_V2[sri]
                    frames += 1
                    i += fsize
                    continue
        i += 1
    dur = (frames * SAMPLES_PER_FRAME_V2) / float(sr) if frames else 0.0
    return bytes(out), frames, dur


async def synthesize_word(word: str, sem: asyncio.Semaphore, retries: int = 3):
    """Synthesizes a single word with humanized JennyNeural prosody."""
    # Single-word articulation prompt: adding a trailing period ensures natural falling cadence
    prompt = word + "."
    last_err = None
    for attempt in range(retries):
        async with sem:
            try:
                comm = edge_tts.Communicate(
                    prompt,
                    VOICE_DEFAULT,
                    rate=RATE_WORD,
                    pitch=PITCH_WORD,
                )
                buf = bytearray()
                speech_offset = None
                speech_dur = None
                async for chunk in comm.stream():
                    ctype = chunk.get("type")
                    if ctype == "audio":
                        buf.extend(chunk["data"])
                    elif ctype == "SentenceBoundary" and speech_offset is None:
                        speech_offset = chunk.get("offset", 0) / 1e7
                        speech_dur = chunk.get("duration", 0) / 1e7
                frames_bytes, n_frames, total_dur = extract_mp3_frames(bytes(buf))
                if n_frames > 0:
                    return {
                        "word": word,
                        "bytes": frames_bytes,
                        "frames": n_frames,
                        "dur": total_dur,
                        "speech_offset": speech_offset,
                        "speech_dur": speech_dur,
                    }
            except Exception as exc:
                last_err = exc
                await asyncio.sleep(0.6 * (attempt + 1))
    raise RuntimeError(f"Failed synthesizing '{word}': {last_err}")


def find_lesson_files(args):
    all_files = sorted(CONTENIDO_DIR.rglob("*.json"))
    if args.piloto:
        want = set(PILOT_TOPICS)
        return [f for f in all_files if f.stem in want]
    if args.temas:
        want = set(args.temas)
        return [f for f in all_files if f.stem in want]
    if args.nivel:
        lvl = args.nivel.upper()
        return [f for f in all_files if f.parent.name.upper() == lvl]
    if args.all:
        return all_files
    return [f for f in all_files if f.stem in set(PILOT_TOPICS)]


async def pack_words_into_sprite(words_to_synth, sprite_name, manifest, sem):
    """Synthesizes words_to_synth and packs them into audio/banco-pronunciacion/{sprite_name}.mp3."""
    if not words_to_synth:
        return
    print(f"Sintetizando {len(words_to_synth)} palabras nuevas -> sprite '{sprite_name}.mp3'...", flush=True)
    tasks = [synthesize_word(w, sem) for w in words_to_synth]
    results = await asyncio.gather(*tasks)

    sprite_rel = f"audio/banco-pronunciacion/{sprite_name}.mp3"
    sprite_path = ROOT / sprite_rel
    sprite_buf = bytearray()
    cursor_s = 0.0

    pad_frame = results[0]["bytes"][-144:] if results and len(results[0]["bytes"]) >= 144 else b""
    pad_bytes = pad_frame * 2
    pad_dur = (2 * SAMPLES_PER_FRAME_V2) / 24000.0 if pad_bytes else 0.0

    for res in results:
        w = res["word"]
        raw_frames = res["bytes"]
        n_frames = res["frames"]

        if res["speech_offset"] is not None and res["speech_dur"] is not None:
            end_speech = res["speech_offset"] + res["speech_dur"] + 0.144
            keep_frames = min(n_frames, max(12, int(end_speech / 0.024) + 1))
            raw_frames = raw_frames[: keep_frames * 144]
            clip_dur = (keep_frames * SAMPLES_PER_FRAME_V2) / 24000.0
        else:
            clip_dur = res["dur"]

        start_s = round(cursor_s, 4)
        end_s = round(cursor_s + clip_dur, 4)
        sprite_buf.extend(raw_frames)
        cursor_s += clip_dur

        if pad_bytes:
            sprite_buf.extend(pad_bytes)
            cursor_s += pad_dur

        curated = CURATED_PHONETICS.get(w)
        if curated:
            ipa, tip = curated
            trap_tag = "Guía fonética"
        else:
            ipa = ""
            trap_tag, tip = infer_spanish_trap(w)

        manifest["words"][w] = {
            "sprite": sprite_name,
            "start": start_s,
            "end": end_s,
            "ipa": ipa,
            "tag": trap_tag,
            "tip": tip,
        }

    sprite_path.write_bytes(bytes(sprite_buf))
    manifest["sprites"][sprite_name] = {
        "file": sprite_rel,
        "duration": round(cursor_s, 3),
        "bytes": len(sprite_buf),
        "word_count": len(results),
    }
    print(f"Sprite creado: {sprite_rel} ({len(sprite_buf):,} bytes, {cursor_s:.1f}s, {len(results)} palabras)", flush=True)


async def build_all_levels():
    """Builds deduplicated A1..C1 sprites + minimal-pairs sprite covering all 89 English lessons."""
    AUDIO_BANK_DIR.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)

    manifest = {
        "meta": {
            "version": "2.0.0",
            "voice": VOICE_DEFAULT,
            "rate": RATE_WORD,
            "paradigm": "humanized-word-sprite-cefr-v2",
        },
        "sprites": {},
        "lessons": {},
        "words": {},
    }

    sem = asyncio.Semaphore(8)
    for lvl in ["A1", "A2", "B1", "B2", "C1"]:
        lvl_dir = CONTENIDO_DIR / lvl
        if not lvl_dir.exists():
            continue
        files = sorted(lvl_dir.glob("*.json"))
        new_words = set()
        for f in files:
            data = json.loads(f.read_text(encoding="utf-8"))
            tid = data.get("id", f.stem)
            extracted = extract_lesson_words(data)
            manifest["lessons"][tid] = {
                "nivel": data.get("nivel", lvl),
                "tema": data.get("tema", tid),
                "words": list(extracted.keys()),
                "gaps": [w for w, info in extracted.items() if "gap" in info["sources"]],
                "vocab": [w for w, info in extracted.items() if "vocab" in info["sources"]],
            }
            for w in extracted:
                if w not in manifest["words"]:
                    new_words.add(w)
        await pack_words_into_sprite(sorted(new_words), lvl, manifest, sem)

    # Extra minimal-pair contrast words not already covered in A1-C1
    extra_pairs = sorted({w.lower() for w in MINIMAL_PAIR_WORDS if w.lower() not in manifest["words"]})
    if extra_pairs:
        await pack_words_into_sprite(extra_pairs, "pares", manifest, sem)

    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Manifiesto completo A1-C1 guardado: {MANIFEST_PATH} ({len(manifest['lessons'])} lecciones, {len(manifest['words'])} palabras únicas)", flush=True)


async def build_bank(lesson_files, sprite_name="piloto"):
    AUDIO_BANK_DIR.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)

    manifest = {
        "meta": {
            "version": "1.0.0",
            "voice": VOICE_DEFAULT,
            "rate": RATE_WORD,
            "paradigm": "humanized-word-sprite-v1",
        },
        "sprites": {},
        "lessons": {},
        "words": {},
    }
    if MANIFEST_PATH.exists():
        try:
            existing = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
            if isinstance(existing, dict) and "words" in existing:
                manifest = existing
        except Exception:
            pass

    all_words = {}
    lesson_word_lists = {}
    for f in lesson_files:
        data = json.loads(f.read_text(encoding="utf-8"))
        tid = data.get("id", f.stem)
        extracted = extract_lesson_words(data)
        lesson_word_lists[tid] = {
            "nivel": data.get("nivel", "A1"),
            "tema": data.get("tema", tid),
            "words": list(extracted.keys()),
            "gaps": [w for w, info in extracted.items() if "gap" in info["sources"]],
            "vocab": [w for w, info in extracted.items() if "vocab" in info["sources"]],
        }
        for w, info in extracted.items():
            if w not in all_words:
                all_words[w] = info

    sem = asyncio.Semaphore(8)
    await pack_words_into_sprite(sorted(all_words.keys()), sprite_name, manifest, sem)

    for tid, linfo in lesson_word_lists.items():
        manifest["lessons"][tid] = linfo

    MANIFEST_PATH.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"Manifiesto actualizado: {MANIFEST_PATH} ({len(manifest['words'])} palabras totales)")


def main():
    parser = argparse.ArgumentParser(description="Generador del banco de pronunciación humanizado")
    parser.add_argument("--piloto", action="store_true", help="Generar piloto de 3 lecciones (A1, B1, C1)")
    parser.add_argument("--temas", nargs="+", help="IDs de temas específicos")
    parser.add_argument("--nivel", help="Generar un nivel CEFR completo (A1, A2, B1, B2, C1)")
    parser.add_argument("--all", action="store_true", help="Generar todos los niveles A1-C1 en sprites por nivel + pares mínimos")
    parser.add_argument("--sprite", default=None, help="Nombre del archivo sprite (default: piloto o nivel)")
    args = parser.parse_args()

    if args.all:
        asyncio.run(build_all_levels())
        return

    files = find_lesson_files(args)
    if not files:
        print("No se encontraron lecciones para los criterios indicados.", file=sys.stderr)
        sys.exit(1)

    sprite_name = args.sprite or (args.nivel.upper() if args.nivel else "piloto")
    asyncio.run(build_bank(files, sprite_name=sprite_name))


if __name__ == "__main__":
    main()
