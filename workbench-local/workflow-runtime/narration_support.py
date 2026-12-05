"""Shared Piper narration helpers used by the distributable workbench workflow."""

import wave

from piper import SynthesisConfig


def spoken_parts(text, limit):
    words = text.split()
    lines = []
    line = ""
    for word in words:
        if line and len(line) + len(word) + 1 > limit:
            lines.append(line)
            line = word
        else:
            line = f"{line} {word}".strip()
    if line:
        lines.append(line)
    return lines


def synthesize(voice, sentences, destination, portrait):
    rate = voice.config.sample_rate
    config = SynthesisConfig(length_scale=1.03, noise_scale=0.5, noise_w_scale=0.333)
    cursor = 0
    cues = []
    starts = []
    with wave.open(str(destination), "wb") as output:
        output.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        for sentence in sentences:
            chunks = list(voice.synthesize(sentence, syn_config=config))
            data = b"".join(chunk.audio_int16_bytes for chunk in chunks)
            if len(data) < rate // 2:
                raise ValueError(f"Piper returned insufficient speech for {sentence!r}")
            start = cursor / rate
            starts.append(start)
            cursor += len(data) // 2
            end = cursor / rate
            output.writeframesraw(data)
            display = spoken_parts(sentence, 35 if portrait else 60)
            total = sum(len(line) for line in display)
            start_of_line = start
            passed = 0
            for line in display:
                passed += len(line)
                stop = start + (end - start) * (passed / total)
                cues.append([start_of_line, stop, line])
                start_of_line = stop
            gap = round(rate * .11)
            output.writeframesraw(b"\x00\x00" * gap)
            cursor += gap
    return cues, starts
