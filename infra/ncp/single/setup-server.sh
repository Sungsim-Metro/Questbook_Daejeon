#!/bin/bash
# 새 Ubuntu 서버에서 Questbook을 띄운다. 저장소 루트에서 실행: sudo bash infra/ncp/single/setup-server.sh
# 다시 실행해도 기존 .env 값과 DB 데이터는 유지된다.
set -euo pipefail
cd "$(dirname "$0")/../../.."

if ! docker compose version >/dev/null 2>&1; then
  echo "Docker를 설치합니다."
  curl -fsSL https://get.docker.com | sh
fi

if [ ! -f .env ]; then
  install -m 600 infra/ncp/single/env.example .env
  echo ".env를 만들었습니다. 키를 채운 뒤 이 스크립트를 다시 실행하세요: nano .env"
  exit 0
fi
chmod 600 .env

# 비어 있는 비밀 값만 새로 만든다. DB 비밀번호는 URL에 들어가므로 16진수만 쓴다.
for name in QUESTBOOK_JWT_SECRET QUESTBOOK_POSTGRES_PASSWORD; do
  if grep -q "^${name}=$" .env; then
    sed -i "s|^${name}=$|${name}=$(openssl rand -hex 32)|" .env
  fi
done

for name in NAVER_MAPS_API_KEY_ID NAVER_MAPS_API_KEY TOURAPI_SERVICE_KEY; do
  if ! grep -Eq "^${name}=.+" .env; then
    echo "주의: .env의 ${name} 값이 비어 있습니다. 지도나 실제 관광지 데이터가 나오지 않습니다."
  fi
done

mkdir -p backups
chmod 700 backups
# 사용자 데이터가 든 백업이 Git에 올라가지 않게 한다.
echo '*' > backups/.gitignore
compose=(docker compose -f docker-compose.yaml -f docker-compose.single.yaml)
"${compose[@]}" up -d --build
"${compose[@]}" ps

for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:8000/api/health >/dev/null 2>&1; then
    echo "서버 안에서 웹과 API가 응답합니다. 이제 https 주소로 접속해 보세요."
    exit 0
  fi
  sleep 2
done
echo "응답이 없습니다. 확인: docker compose -f docker-compose.yaml -f docker-compose.single.yaml logs --tail=100 app web" >&2
exit 1
