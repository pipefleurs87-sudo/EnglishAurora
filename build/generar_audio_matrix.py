#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Generates humanized MP3 clips for the Interactive Greeting Combination Matrix
(`fases.inicio.matriz_combinaciones`) in a lesson JSON.

Output:
    audio/{tema_id}/matrix/you_{slug}.mp3     (Speaker A: Sofia, en-US-AvaNeural)
    audio/{tema_id}/matrix/friend_{slug}.mp3  (Speaker B: Ben, en-GB-RyanNeural, mood-aware prosody)
"""

import argparse
import asyncio
import json
import pathlib
import re
import ssl

ssl_ctx = ssl.create_default_context()
ssl_ctx.check_hostname = False
ssl_ctx.verify_mode = ssl.CERT_NONE

import edge_tts
import edge_tts.communicate
edge_tts.communicate._SSL_CTX = ssl_ctx

ROOT = pathlib.Path(__file__).resolve().parent.parent
CONTENIDO = ROOT / "contenido"
AUDIO = ROOT / "audio"

VOICE_YOU = "en-US-AvaNeural"
VOICE_FRIEND = "en-GB-RyanNeural"


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def build_line_a(g_text: str, q_text: str) -> str:
    g_clean = re.sub(r"[!.,?]+$", "", g_text).strip()
    q_clean = q_text[0].lower() + q_text[1:] if q_text else ""
    return f"{g_clean}, {q_clean}"


def build_line_b(a_text: str, b_text: str) -> str:
    a_clean = re.sub(r"[!.,?]+$", "", a_text).strip()
    return f"{a_clean}! {b_text}"


def speak_text_b(a_text: str, b_text: str, registro: str) -> str:
    """Use natural punctuation for speech so negative replies don't sound falsely excited."""
    a_clean = re.sub(r"[!.,?]+$", "", a_text).strip()
    if registro == "negative":
        return f"{a_clean}... {b_text}"
    if registro == "neutral":
        return f"{a_clean}. {b_text}"
    return f"{a_clean}! {b_text}"


def prosody_for_you(g_reg: str, q_reg: str):
    if g_reg == "formal" and q_reg == "formal":
        return "-3%", "+0Hz"
    if q_reg == "slang":
        return "+0%", "+2Hz"
    return "-2%", "+1Hz"


def prosody_for_friend(a_reg: str):
    if a_reg == "positive":
        return "-2%", "+2Hz"
    if a_reg == "negative":
        return "-9%", "-3Hz"
    return "-5%", "+0Hz"


async def synth_one(sem, text: str, voice: str, rate: str, pitch: str, out_path: pathlib.Path, force: bool):
    if out_path.exists() and out_path.stat().st_size > 1000 and not force:
        return "skip"
    async with sem:
        for attempt in range(3):
            try:
                comm = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch=pitch)
                await comm.save(str(out_path))
                if out_path.exists() and out_path.stat().st_size > 1000:
                    return "ok"
            except Exception as exc:
                if attempt == 2:
                    raise exc
                await asyncio.sleep(0.8 * (attempt + 1))
    return "err"


async def run(tema_id: str, force: bool):
    matches = list(CONTENIDO.rglob(f"{tema_id}.json"))
    if not matches:
        raise FileNotFoundError(f"Could not find {tema_id}.json in {CONTENIDO}")
    data = json.loads(matches[0].read_text(encoding="utf-8"))
    M = data.get("fases", {}).get("inicio", {}).get("matriz_combinaciones")
    if not M:
        raise ValueError(f"No matriz_combinaciones found in {tema_id}.json")

    out_dir = AUDIO / tema_id / "matrix"
    out_dir.mkdir(parents=True, exist_ok=True)

    saludos = M.get("saludos", [])
    preguntas = M.get("preguntas", [])
    respuestas = M.get("respuestas", [])
    rebotes = M.get("rebotes", [])

    sem = asyncio.Semaphore(6)
    tasks = []

    for g in saludos:
        for q in preguntas:
            line_a = build_line_a(g["texto"], q["texto"])
            fname = f"you_{slugify(line_a)}.mp3"
            rate, pitch = prosody_for_you(g.get("registro", ""), q.get("registro", ""))
            tasks.append(synth_one(sem, line_a, VOICE_YOU, rate, pitch, out_dir / fname, force))

    for a in respuestas:
        for b in rebotes:
            line_b_key = build_line_b(a["texto"], b["texto"])
            spoken_b = speak_text_b(a["texto"], b["texto"], a.get("registro", ""))
            fname = f"friend_{slugify(line_b_key)}.mp3"
            rate, pitch = prosody_for_friend(a.get("registro", ""))
            tasks.append(synth_one(sem, spoken_b, VOICE_FRIEND, rate, pitch, out_dir / fname, force))

    results = await asyncio.gather(*tasks)
    ok = results.count("ok")
    skip = results.count("skip")
    print(f"Generated {ok} clips, skipped {skip}, total {len(results)} in {out_dir}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--tema", default="a1-greetings-and-farewells-01")
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    asyncio.run(run(args.tema, args.force))
