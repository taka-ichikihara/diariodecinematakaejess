#!/usr/bin/env bash
# Netlify roda este script antes de cada build.
# Saída 0 = pula o build; saída 1 = faz o build.
# Commits que só mexem em dados/ (notas salvas pelo site) não precisam refazer o site.

# Primeiro deploy ou sem histórico: sempre faz o build.
if [ -z "$CACHED_COMMIT_REF" ] || [ "$CACHED_COMMIT_REF" = "$COMMIT_REF" ]; then
  exit 1
fi

if git diff --quiet "$CACHED_COMMIT_REF" "$COMMIT_REF" -- . ':(exclude)dados'; then
  echo "Só mudou o banco (dados/): build pulado."
  exit 0
fi
exit 1
