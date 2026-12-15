#!/usr/bin/env bash
# Packt einen Sicherungsordner und verschlüsselt ihn mit BACKUP_PASSWORD (AES-256, PBKDF2).
#   BACKUP_PASSWORD=… scripts/sicherung-verschluesseln.sh <ordner> <datei.tar.gz.enc>
set -euo pipefail
: "${BACKUP_PASSWORD:?BACKUP_PASSWORD fehlt}"
tar czf - -C "$(dirname "$1")" "$(basename "$1")" \
  | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSWORD -out "$2"
