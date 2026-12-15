#!/usr/bin/env bash
# Entschlüsselt eine Sicherung und packt sie im Zielordner aus (Standard: aktueller Ordner).
#   scripts/sicherung-entschluesseln.sh <datei.tar.gz.enc> [zielordner]
# Fragt nach dem Passwort, wenn BACKUP_PASSWORD nicht gesetzt ist.
set -euo pipefail
if [ -z "${BACKUP_PASSWORD:-}" ]; then read -rsp "Passwort der Sicherung: " BACKUP_PASSWORD; echo; export BACKUP_PASSWORD; fi
mkdir -p "${2:-.}"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSWORD -in "$1" | tar xzf - -C "${2:-.}"
echo "Ausgepackt nach ${2:-.}"
