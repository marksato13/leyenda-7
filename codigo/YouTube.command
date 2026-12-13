#!/bin/sh
cd "$(dirname "$0")" || exit 1
command -v python3 >/dev/null || { echo "Instala Python 3 para la opcion YouTube"; exit 1; }
python3 abrir_estudio.py