#!/bin/zsh
cd "$(dirname "$0")" || exit 1

for bin in \
  "$(command -v node 2>/dev/null)" \
  "$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node" \
  "/Applications/Codex.app/Contents/Resources/node" \
  "/Applications/ChatGPT.app/Contents/Resources/node" \
  "/opt/homebrew/bin/node" \
  "/usr/local/bin/node"; do
  if [[ -n "$bin" && -x "$bin" ]]; then
    echo "使用 Node: $bin"
    "$bin" core/server.cjs
    result=$?
    read -r "?服务已停止，按回车关闭窗口"
    exit "$result"
  fi
done

echo "未找到 Node.js 运行环境。请把本目录交给 Codex 或参考 INSTALL.md 安装 Node.js。"
read -r "?按回车关闭窗口"
exit 1
