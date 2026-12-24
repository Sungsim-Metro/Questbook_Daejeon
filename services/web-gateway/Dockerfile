# Questbook web-gateway 컨테이너 이미지. 표준 라이브러리만 사용한다.
# 저장소의 앱 코드는 주석까지 그대로 두고, 내보낼 때만 파일마다 줄인다. 파일 이름과 나눔은 바뀌지 않는다.
FROM node:22-slim AS web

WORKDIR /web
RUN npm install --no-save --no-audit --no-fund esbuild@0.25.12
COPY apps/user-web/public ./apps/user-web/public
COPY apps/user-web/src ./apps/user-web/src
RUN npx esbuild $(find apps/user-web -name '*.js' -o -name '*.css') \
    --minify --sourcemap --charset=utf8 --log-level=warning --allow-overwrite --outbase=. --outdir=.

FROM python:3.11-slim

WORKDIR /app

# gateway.py는 REPOSITORY_ROOT(/app) 기준으로 apps/user-web 정적 파일을 찾는다.
COPY services/web-gateway/gateway.py /app/services/web-gateway/gateway.py
COPY --from=web /web/apps/user-web/public /app/apps/user-web/public
COPY --from=web /web/apps/user-web/src /app/apps/user-web/src

EXPOSE 8000
CMD ["python", "/app/services/web-gateway/gateway.py"]
