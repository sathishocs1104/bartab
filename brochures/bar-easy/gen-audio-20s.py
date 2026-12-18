import math, struct, wave
from pathlib import Path

SR = 44100
DUR = 20.0
N = int(SR * DUR)

# Warm luxury Dmaj9 ambient pad + scene-transition chimes
pad_freqs = [146.83, 220.00, 277.18, 329.63, 369.99]
chimes = [
    (0.05, 587.33),   # D5
    (2.25, 659.25),   # E5
    (4.45, 739.99),   # F#5
    (6.75, 880.00),   # A5
    (9.35, 987.77),   # B5
    (11.75, 1174.66), # D6
    (14.35, 1318.51), # E6
    (17.00, 1479.98), # F#6 (finale)
]

out_path = Path('/tmp/smartsip_20s_audio.wav')
buf = bytearray()

for i in range(N):
    t = i / SR
    env = min(1.0, t / 0.5) * min(1.0, max(0.0, (DUR - t) / 1.2))
    lfo = 0.85 + 0.15 * math.sin(2 * math.pi * 0.25 * t)
    pad = 0.0
    for idx, f in enumerate(pad_freqs):
        detune = 1.0 + (idx - 2) * 0.0012
        pad += math.sin(2 * math.pi * f * detune * t) * (0.14 / len(pad_freqs))
        pad += math.sin(2 * math.pi * (f * 2.0) * t) * (0.025 / len(pad_freqs))
    pad *= lfo

    chime = 0.0
    for ct, cf in chimes:
        dt = t - ct
        if 0.0 <= dt < 1.3:
            c_env = math.exp(-dt * 4.2) * (1.0 - math.exp(-dt * 80.0))
            chime += (math.sin(2 * math.pi * cf * dt) + 0.3 * math.sin(2 * math.pi * cf * 2.0 * dt)) * c_env * 0.065

    sample = max(-0.95, min(0.95, (pad + chime) * env))
    val = int(sample * 32767)
    buf.extend(struct.pack('<hh', val, val))

with wave.open(str(out_path), 'wb') as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    wf.writeframes(buf)

print('Generated', out_path)
