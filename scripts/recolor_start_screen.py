"""시작 화면 그림 속 꿈돌이를 앱의 살구색 꿈돌이와 같은 색으로 바꾸고 용량을 줄입니다.

검은 테두리 안쪽만 색을 채우듯 따라가며 바꾸므로 배경·글자의 노란색은 그대로입니다.
실행:  python3 scripts/recolor_start_screen.py <원본 PNG> <결과 PNG>      (Pillow 필요)
"""
import colorsys
import sys

from PIL import Image

# 얼굴·귀·몸·팔·다리의 안쪽 한 점입니다. (원본 941x1672 기준)
SEEDS = [(520, 1000), (290, 1010), (716, 1016), (735, 1040), (705, 1070), (725, 1070), (340, 1240), (480, 1380), (610, 1270), (330, 1330), (540, 1420), (420, 1080)]
RAMP = [(0.45, (226, 126, 82)), (0.7, (250, 164, 104)), (0.88, (255, 192, 130)), (1.0, (255, 212, 160))]


def is_gold(color):
    h, s, v = colorsys.rgb_to_hsv(*(c / 255 for c in color))
    return 0.05 < h < 0.17 and s > 0.4 and v > 0.45


def to_peach(color):
    # 원본의 노랑은 밝을수록 초록 값이 커서, 그 값으로 네 단계 살구색을 고릅니다.
    level = 0.3 * color[0] / 255 + 0.7 * min(1, color[1] / 200)
    previous = RAMP[0]
    for step in RAMP:
        if level <= step[0]:
            span = max(0.001, step[0] - previous[0])
            mix = max(0, min(1, (level - previous[0]) / span))
            return tuple(round(a + (b - a) * mix) for a, b in zip(previous[1], step[1]))
        previous = step
    return RAMP[-1][1]


image = Image.open(sys.argv[1]).convert("RGB")
px, (width, height), seen, stack = image.load(), image.size, set(), []
for seed in SEEDS:
    if is_gold(px[seed]):
        stack.append(seed)
while stack:
    x, y = stack.pop()
    if (x, y) in seen or not (260 < x < 756 and 880 < y < 1520) or not is_gold(px[x, y]):
        continue
    seen.add((x, y))
    stack += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
for spot in seen:
    px[spot] = to_peach(px[spot])
image.quantize(200, dither=Image.Dither.NONE).save(sys.argv[2], optimize=True)
print(len(seen), "dots")
