#!/bin/zsh
cd "$(dirname "$0")" || exit 1
for bin in "$(command -v node)" "$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node" "/Applications/Codex.app/Contents/Resources/node" "/Applications/ChatGPT.app/Contents/Resources/node" "/opt/homebrew/bin/node" "/usr/local/bin/node"; do
  if [[ -n "$bin" && -x "$bin" ]]; then
    "$bin" setup.cjs student
    result=$?
    read -r "?按回车结束"
    exit "$result"
  fi
done
echo '找不到 Node，请让 Codex 按 README.md 的文件复制方式部署。'
read -r "?按回车结束"
exit 1
