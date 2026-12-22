"""나눠 찍은 장면을 앱이 쓰는 층으로 자릅니다: 하늘이 뚫린 전경(back), 앞쪽 나무(front), 구름(clouds)."""
import colorsys
import sys
from collections import deque
from PIL import Image
# 앞쪽 나무가 서 있는 가로 구간입니다. 밤 불빛의 미세한 차이가 섞이지 않게 좁혀 둡니다.
TREES = ((0, 40), (200, 270), (312, 336), (354, 400))


def drop_specks(image):
    """나무가 아닌 자잘한 점을 지웁니다."""
    px, (w, h), seen = image.load(), image.size, set()
    for start in ((x, y) for y in range(h) for x in range(w)):
        if start in seen or not px[start][3]:
            continue
        group, queue = [], deque([start])
        seen.add(start)
        while queue:
            x, y = queue.popleft()
            group.append((x, y))
            for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= n[0] < w and 0 <= n[1] < h and n not in seen and px[n][3]:
                    seen.add(n)
                    queue.append(n)
        if len(group) < 60:
            for p in group:
                px[p] = (0, 0, 0, 0)


# 시간대별로 섞을 색과 비율입니다. 화면의 파스텔 색과 맞춥니다.
TINT = {"day": ((255, 250, 255), 0.30), "sunset": ((255, 232, 240), 0.42), "night": ((150, 140, 214), 0.32)}


def pastel(image, t):
    """엔진이 계산한 빛은 그대로 두고, 색만 밝고 맑은 파스텔로 옮깁니다."""
    tint, amount = TINT[t]
    seen, px = {}, image.load()
    for y in range(image.height):
        for x in range(image.width):
            c = px[x, y]
            if not c[3]:
                continue
            if c not in seen:
                h, s, v = colorsys.rgb_to_hsv(*(n / 255 for n in c[:3]))
                if t == "sunset" and 0.07 < h < 0.2 and v < 0.62:
                    h, s = 0.33, s * 0.55  # 노을에 갈색이 된 풀과 나무를 연두로 돌립니다.
                elif t == "sunset" and v < 0.75:
                    h, s = (0.9 if h < 0.07 or h > 0.8 else h), s * 0.8
                elif 0.2 < h < 0.42:
                    h += (0.4 - h) * 0.45  # 누런 풀색을 민트로 옮깁니다.
                elif 0.07 < h < 0.2:
                    h -= (h - 0.06) * 0.35  # 누런 벽은 살구색으로 옮깁니다.
                lit = colorsys.hsv_to_rgb(h % 1, min(1, s * 1.05), v ** 0.72)
                seen[c] = tuple(round(n * 255 * (1 - amount) + m * amount) for n, m in zip(lit, tint)) + (255,)
            px[x, y] = seen[c]
    return image


src, out = sys.argv[1], sys.argv[2]
for t in ("day", "sunset", "night"):
    plain, sky, cloud, bare = (Image.open(f"{src}/{t}-{p}.png").convert("RGBA") for p in ("plain", "sky", "cloud", "bare"))
    W, H = plain.size
    P, S, C, B = (i.load() for i in (plain, sky, cloud, bare))
    key = S[W // 2, 1]
    back, front, puffs = bare.copy(), Image.new("RGBA", (W, H)), Image.new("RGBA", (W, H))
    bk, fr, pf = back.load(), front.load(), puffs.load()
    for y in range(H):
        for x in range(W):
            if y < 88 and S[x, y] == key:
                bk[x, y] = (0, 0, 0, 0)
                if C[x, y] != key:
                    pf[x, y] = C[x, y]
            if 80 < y < 112 and any(a <= x < b for a, b in TREES) and P[x, y] != B[x, y]:
                fr[x, y] = P[x, y]
    drop_specks(front)
    # 구름을 하나씩 떼어 한 줄로 붙입니다.
    boxes = [(0, 60), (80, 160), (180, 235), (300, 360)]
    crops = [c.crop(c.getbbox()) for c in (puffs.crop((a, 0, b, 60)) for a, b in boxes)]
    strip = Image.new("RGBA", (64 * len(crops), 20))
    for i, c in enumerate(crops):
        strip.paste(c, (64 * i, 20 - c.height))
    for name, image in (("back", back), ("front", front.crop((0, 80, W, 112))), ("clouds", strip)):
        pastel(image, t).save(f"{out}/daejeon-{t}-{name}.png", optimize=True)
