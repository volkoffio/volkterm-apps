# Prints what the page needs to choose a build and to say which models fit: NAME=VALUE lines.
echo "os=$(uname -s)"
if [ "$(uname -s)" = Darwin ]; then
  # an Intel shell on Apple silicon says x86_64
  [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ] && echo arch=arm64 || echo "arch=$(uname -m)"
  echo "memory=$(sysctl -n hw.memsize)"
else
  echo "arch=$(uname -m)"
  echo "memory=$(($(awk '/^MemTotal/ {print $2}' /proc/meminfo) * 1024))"
fi
echo "free=$(($(df -Pk "$1" | awk 'NR==2 {print $4}') * 1024))"
