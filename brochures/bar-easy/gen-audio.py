import math, struct, wave
from pathlib import Path

SR = 44100
DUR = 15.0
N = int(SR * DUR)

# Warm luxury Dmaj9 ambient pad + subtle scene-change chimes
# Frequencies: D3=146.83, A3=220.00, C#4=277.18, E4=329.63, F#4=369.99, A4=440.00
pad_freqs = [146.83, 220.00, 277.18, 329.63, 369.99]
chimes = [
    (0.05, 587.33),  # D5
    (2.60, 659.25),  # E5
    (5.60, 739.99),  # F#5
    (8.60, 880.00),  # A5
    (11.40, 987.77), # B5
    (13.60, 1174.66) # D6
]

out_path = Path('/tmp/unwind_audio.wav')
buf = bytearray()

for i in range(N):
    t = i / SR
    # Master envelope: 0.6s fade in, 1.2s fade out
    env = min(1.0, t / 0.6) * min(1.0, max(0.0, (DUR - t) / 1.2))
    # Warm pad with gentle breathing LFO
    lfo = 0.85 + 0.15 * math.sin(2 * math.pi * 0.25 * t)
    pad = 0.0
    for idx, f in enumerate(pad_freqs):
        detune = 1.0 + (idx - 2) * 0.0012
        pad += math.sin(2 * math.pi * f * detune * t) * (0.14 / len(pad_freqs))
        pad += math.sin(2 * math.pi * (f * 2.0) * t) * (0.025 / len(pad_freqs))
    pad *= lfo

    # Subtle crystalline chimes at scene transitions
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
