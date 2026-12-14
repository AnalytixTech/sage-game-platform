"""Make the SageGames sound pack: short WAV files drawn from simple tones, no recordings.

Run from the repo root: python3 tools/sounds/make-sounds.py
Writes packages/react-native/sounds/*.wav (mono, 22050 Hz, 16-bit). The tones match the ones
webSoundFeedback plays in the browser, so the games sound the same on web and phone.
"""
import math
import os
import struct
import wave

RATE = 22050
OUT = os.path.join('packages', 'react-native', 'sounds')

# name: [(frequency Hz, start s, length s, wave, end frequency or None)]
SOUNDS = {
    'tap': [(880, 0, 0.04, 'sine', None)],
    'success': [(660, 0, 0.08, 'sine', None), (990, 0.07, 0.12, 'sine', None)],
    'warning': [(330, 0, 0.12, 'sine', None)],
    'error': [(220, 0, 0.09, 'square', None), (180, 0.09, 0.12, 'square', None)],
    'celebrate': [(523, 0, 0.1, 'sine', None), (659, 0.09, 0.1, 'sine', None), (784, 0.18, 0.1, 'sine', None), (1047, 0.27, 0.2, 'sine', None)],
    'sow': [(1400, 0, 0.025, 'triangle', 900), (1250, 0.06, 0.025, 'triangle', 800), (1500, 0.12, 0.025, 'triangle', 950)],
    'move': [(520, 0, 0.06, 'triangle', 380)],
    'capture': [(740, 0, 0.07, 'triangle', None), (494, 0.07, 0.12, 'triangle', 420)],
    'crown': [(523, 0, 0.09, 'sine', None), (784, 0.08, 0.09, 'sine', None), (1047, 0.16, 0.22, 'sine', None)],
    'card': [(2200, 0, 0.03, 'triangle', 1200)],
    'deal': [(2000, 0, 0.025, 'triangle', 1100), (2000, 0.07, 0.025, 'triangle', 1100)],
}


def wave_at(kind, phase):
    x = phase % 1.0
    if kind == 'square':
        return 0.4 if x < 0.5 else -0.4
    if kind == 'triangle':
        return 4 * abs(x - 0.5) - 1
    return math.sin(2 * math.pi * x)


def render(tones):
    total = max(start + length for _, start, length, _, _ in tones) + 0.03
    samples = [0.0] * int(total * RATE)
    for freq, start, length, kind, to in tones:
        n = int(length * RATE)
        first = int(start * RATE)
        phase = 0.0
        for i in range(n):
            t = i / n
            f = freq * ((to / freq) ** t) if to else freq
            phase += f / RATE
            env = min(1.0, i / (0.003 * RATE)) * (0.0001 ** t)  # quick attack, exponential fade
            if first + i < len(samples):
                samples[first + i] += 0.6 * env * wave_at(kind, phase)
    return samples


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, tones in SOUNDS.items():
        data = render(tones)
        with wave.open(os.path.join(OUT, f'{name}.wav'), 'wb') as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(RATE)
            w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, s)) * 32767)) for s in data))


if __name__ == '__main__':
    main()
