import math
import random
import struct
import wave
from pathlib import Path

SR = 44100
DUR = 90.0
N = int(SR * DUR)

out_path = Path('/tmp/smartsip_90s_audio.wav')
buf = bytearray()

# Chimes & UI notification triggers (time_sec, freq_hz, amp)
chimes = [
    (0.2, 440.0, 0.04),
    (5.5, 349.23, 0.05),     # Tension bill reveal
    (12.2, 293.66, 0.05),    # Challenge start
    (25.0, 587.33, 0.08),    # Smart solution transition
    (33.5, 880.00, 0.09),    # Dispute #402 resolved
    (40.0, 587.33, 0.06),    # Step 1: Waiter Tables
    (43.0, 659.25, 0.06),    # Step 2: Waiter Order
    (46.0, 739.99, 0.06),    # Step 3: Waiter QR
    (49.0, 880.00, 0.08),    # Step 4: Customer Confirms
    (52.0, 987.77, 0.06),    # Bill Verification
    (59.5, 1174.66, 0.08),   # Customer Smile
    (65.0, 1318.51, 0.07),   # Transformation
    (80.0, 1174.66, 0.07),   # Exterior
    (84.0, 1479.98, 0.09),   # Corporate Closing Finale
]

# Chord frequencies: D minor tension (0-25s) -> Dmaj9 uplifting (25-90s)
minor_pad = [73.42, 146.83, 174.61, 220.00, 261.63]
major_pad = [73.42, 146.83, 220.00, 277.18, 329.63, 369.99]
arp_notes = [293.66, 369.99, 440.00, 554.37, 659.25, 554.37, 440.00, 369.99]

rng = random.Random(42)

for i in range(N):
    t = i / SR
    master_env = min(1.0, t / 0.6) * min(1.0, max(0.0, (DUR - t) / 1.8))

    # Crossfade tension -> upbeat corporate electronic around 24.5s - 26.0s
    tech_blend = max(0.0, min(1.0, (t - 24.5) / 1.5))

    # Pad layer
    pad = 0.0
    if tech_blend < 1.0:
        p_min = sum(math.sin(2 * math.pi * f * t) for f in minor_pad) / len(minor_pad)
        pad += p_min * (1.0 - tech_blend) * 0.16
    if tech_blend > 0.0:
        lfo = 0.88 + 0.12 * math.sin(2 * math.pi * 0.3 * t)
        p_maj = sum(math.sin(2 * math.pi * f * t) for f in major_pad) / len(major_pad)
        pad += p_maj * tech_blend * lfo * 0.16

    # Tension heartbeat pulse (0 - 25s)
    tension_pulse = 0.0
    if t < 25.0:
        beat_t = t % 0.85
        if beat_t < 0.18:
            tension_pulse = math.sin(2 * math.pi * 55.0 * beat_t) * math.exp(-beat_t * 22.0) * 0.18 * (1.0 - tech_blend)

    # Upbeat corporate electronic pulse (25s - 84s)
    elec_beat = 0.0
    if 25.0 <= t < 84.5:
        fade_beat = min(1.0, (t - 25.0) / 1.0) * min(1.0, (84.5 - t) / 1.5)
        beat_period = 60.0 / 116.0  # 116 BPM
        bt = (t - 25.0) % beat_period
        # Soft kick
        if bt < 0.15:
            f_kick = 110.0 * math.exp(-bt * 24.0) + 48.0
            elec_beat += math.sin(2 * math.pi * f_kick * bt) * math.exp(-bt * 16.0) * 0.16
        # Crisp off-beat hi-hat
        ht = (t - 25.0 + beat_period * 0.5) % beat_period
        if ht < 0.04:
            elec_beat += (rng.random() * 2.0 - 1.0) * math.exp(-ht * 90.0) * 0.03
        # Pluck arpeggio on 8th notes (stronger in Scenes 4 & 5: 40-80s)
        step_period = beat_period * 0.5
        step_idx = int((t - 25.0) / step_period) % len(arp_notes)
        st = (t - 25.0) % step_period
        arp_amp = 0.04 if t < 40.0 else 0.075
        if st < 0.22:
            af = arp_notes[step_idx]
            elec_beat += math.sin(2 * math.pi * af * st) * math.exp(-st * 12.0) * arp_amp
        elec_beat *= fade_beat

    # Digital chimes & transition accents
    chime = 0.0
    for ct, cf, camp in chimes:
        dt = t - ct
        if 0.0 <= dt < 1.4:
            c_env = math.exp(-dt * 4.0) * (1.0 - math.exp(-dt * 90.0))
            chime += (math.sin(2 * math.pi * cf * dt) + 0.25 * math.sin(2 * math.pi * cf * 2.0 * dt)) * c_env * camp

    sample = max(-0.95, min(0.95, (pad + tension_pulse + elec_beat + chime) * master_env))
    val = int(sample * 32767)
    buf.extend(struct.pack('<hh', val, val))

with wave.open(str(out_path), 'wb') as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    wf.writeframes(buf)

print('Generated 90s soundtrack:', out_path)
