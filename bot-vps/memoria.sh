#!/bin/sh
# Memória da VPS: rode antes e depois de ligar o robô e compare.
#   sh bot-vps/memoria.sh antes      (grava a foto)
#   sh bot-vps/memoria.sh depois     (grava e mostra a diferença para "antes")
#   sh bot-vps/memoria.sh            (só mostra agora)
set -e
dir="$(dirname "$0")/.memoria"; mkdir -p "$dir"
usada=$(free -m | awk '/^Mem:/{print $3}'); total=$(free -m | awk '/^Mem:/{print $2}'); livre=$(free -m | awk '/^Mem:/{print $7}')
echo "VPS: ${usada} MB usados de ${total} MB (disponível: ${livre} MB)"
docker stats --no-stream --format '  {{.Name}}: {{.MemUsage}} · CPU {{.CPUPerc}}' 2>/dev/null | grep -i superflow || echo "  (robô não está rodando)"
[ -z "$1" ] && exit 0
echo "$usada" > "$dir/$1"
if [ "$1" != "antes" ] && [ -f "$dir/antes" ]; then
  echo "Diferença desde 'antes': $(( usada - $(cat "$dir/antes") )) MB"
fi
