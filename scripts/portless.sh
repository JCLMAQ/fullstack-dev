#!/usr/bin/env bash
set -euo pipefail

action=${1:?}
target=${2:?}
export NX_DAEMON=false

case "$target" in
  all) services=(backend frontend admin) ;;
  backend|frontend|admin) services=("$target") ;;
  *) exit 2 ;;
esac

service_config() {
  case "$1" in
    backend) name=api.dev; port=3000; args=(nest-app --watch) ;;
    frontend) name=dev; port=4000; args=(frontend/app-jcm --host=127.0.0.1 --port=4000) ;;
    admin) name=admin.dev; port=4001; args=(frontend/app-admin --host=127.0.0.1 --port=4001) ;;
  esac
}

start_service() {
  service_config "$1"
  if [[ "$1" == backend ]]; then
    export API_FRONTEND_URL="$PORTLESS_FRONTEND_URL"
  fi
  exec portless run --name "$name" --app-port "$port" --force --no-stdin \
    pnpm nx serve "${args[@]}"
}

case "$action" in
  start)
    portless proxy start
    PORTLESS_BACKEND_URL=$(portless get api.dev)
    PORTLESS_FRONTEND_URL=$(portless get dev)
    export PORTLESS_BACKEND_URL PORTLESS_FRONTEND_URL
    if [[ "$target" != backend ]]; then
      pnpm run configangular -- --environment=dev
    fi
    pnpm run configproxy
    if [[ "$target" != all ]]; then
      start_service "$target"
    fi
    # Keep all three processes in this shell so wait and Ctrl+C cover the group.
    trap 'jobs -pr | while read -r pid; do kill "$pid" 2>/dev/null || true; done' EXIT
    trap 'exit 130' INT TERM
    for service in "${services[@]}"; do
      start_service "$service" &
    done
    wait
    ;;
  stop)
    for service in "${services[@]}"; do
      service_config "$service"
      # Only stop Portless wrappers for these routes, leaving direct Nx servers alone.
      pkill -f "[p]ortless/dist/cli[.]js run --name ${name//./[.]} --app-port $port " || true
    done
    portless prune
    ;;
  status)
    portless list
    result=0
    for service in "${services[@]}"; do
      service_config "$service"
      url=$(portless get "$name")
      if [[ "$service" == backend ]]; then
        url="${url%/}/${API_BACKEND_PREFIX:-api}"
      fi
      echo "$url"
      code=$(curl -ksSI -o /dev/null -w '%{http_code}' --max-time 5 \
        --retry 3 --retry-delay 1 --retry-all-errors "$url") || result=1
      echo "HTTP $code"
      if [[ "$service" == backend && "$code" == 401 ]]; then continue; fi
      [[ "$code" == [23]?? ]] || result=1
    done
    exit "$result"
    ;;
  *) exit 2 ;;
esac
