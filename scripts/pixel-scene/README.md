# 대전 배경 장면

`apps/user-web/public/assets/scene/daejeon-{day,sunset,night}-{back,front,clouds}.png` 의 원본이다.
[xikhar/pixelcore](https://github.com/xikhar/pixelcore)(MIT, 0.3.0) 엔진이 엑스포다리·한빛탑·갑천·대전역 쌍둥이 빌딩·국립중앙과학관을 그리고 빛을 계산한다.
앱에는 결과 PNG 만 들어가며 엔진은 포함하지 않는다. 화면에서 움직이는 부분은 `apps/user-web/src/pixel-world.js` 가 그린다.

- `brief.mjs`: 건물·다리·탑의 위치와 시간대별 색·빛. 건물 위치를 바꾸면 `pixel-world.js` 의 `BUILDINGS` 도 맞춘다.
- `main.js`: 구름, 창문, 나무, 강물 반사
- `split.py`: 나눠 찍은 장면을 하늘이 뚫린 전경, 앞쪽 나무, 구름으로 자른다.

## 다시 만들기

Node 22 이상과 Chrome, Python Pillow 가 필요하다.

```sh
npx skills add xikhar/pixelcore
S=<설치된 pixelcore 스킬 폴더>
OUT=$PWD/apps/user-web/public/assets/scene
node $S/scripts/new-project.mjs work --kind still --size 400x120
cp scripts/pixel-scene/{brief.mjs,main.js,split.py} work/ && cd work && mkdir -p shots
export PX_PORT=8503 && node $S/scripts/serve.mjs --port $PX_PORT --detach
for t in day sunset night; do
  node brief.mjs $t
  node $S/scripts/refkit.mjs plan --brief $t.brief.json --out $t.plan.json
  for p in plain sky cloud bare; do
    node $S/scripts/shot.mjs "index.html?when=$t&part=$p" --out shots/$t-$p.png --t 0
  done
done
python3 split.py shots $OUT
```

화면에서는 2배로만 확대한다. 정수배가 아니면 도트가 고르지 않게 보인다.
