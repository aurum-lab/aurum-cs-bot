#!/bin/bash

# Aurum CS Bot - Start Script
# Menjalankan Bot (AI Tokenobral optional, tanpa install lokal)

set -e

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${GREEN}🍞 Starting Aurum CS Bot...${NC}"
echo ""

# AI memakai Tokenobral (API online) — tidak ada yang perlu diinstall
# atau dijalankan secara lokal. Kalau API key belum diisi di config.js,
# bot jalan tanpa AI (mode simple).
if grep -q "apiKey: ''" config.js 2>/dev/null || ! grep -q "tokenobral:" config.js 2>/dev/null; then
    echo -e "${YELLOW}ℹ️  AI Tokenobral belum dikonfigurasi — bot jalan mode simple${NC}"
    echo -e "${YELLOW}   Aktifkan AI: beli API key di https://tokenobral.my.id lalu jalankan 'npm run config'${NC}"
fi

echo ""
echo -e "${GREEN}Starting WhatsApp Bot...${NC}"
echo "Scan QR Code dengan WhatsApp:"
echo "  WhatsApp > Settings > Linked Devices > Link a Device"
echo ""

# Run the bot
node index.js
