#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "$ROOT_DIR"

echo "=================================================="
echo "  Discord Voice Farm v2.1 - Cai dat Linux / VPS"
echo "=================================================="

SUDO=""
if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then
    SUDO="sudo"
fi

get_node_major() {
    if command -v node >/dev/null 2>&1; then
        node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0
    else
        echo 0
    fi
}

install_node() {
    if command -v apt-get >/dev/null 2>&1; then
        echo "[INFO] Phat hien apt-get (Debian/Ubuntu). Dang cai Node.js 20 LTS..."
        $SUDO apt-get update -y
        $SUDO apt-get install -y curl ca-certificates
        curl -fsSL https://deb.nodesource.com/setup_20.x | $SUDO -E bash -
        $SUDO apt-get install -y nodejs
    elif command -v dnf >/dev/null 2>&1; then
        echo "[INFO] Phat hien dnf (Fedora/RHEL/Rocky). Dang cai Node.js 20 LTS..."
        $SUDO dnf install -y curl ca-certificates
        curl -fsSL https://rpm.nodesource.com/setup_20.x | $SUDO bash -
        $SUDO dnf install -y nodejs
    elif command -v pacman >/dev/null 2>&1; then
        echo "[INFO] Phat hien pacman (Arch). Dang cai nodejs va npm..."
        $SUDO pacman -Sy --noconfirm nodejs npm
    else
        echo "[LOI] Khong nhan dien duoc trinh quan ly goi (apt/dnf/pacman)."
        echo "      Vui long cai thu cong Node.js >= 18 LTS tu https://nodejs.org/"
        exit 1
    fi
}

NODE_MAJOR="$(get_node_major)"
if [ "$NODE_MAJOR" -lt 18 ]; then
    echo "[INFO] Node.js hien tai (${NODE_MAJOR}.x) chua dat >= 18. Bat dau cai dat..."
    install_node
    NODE_MAJOR="$(get_node_major)"
    if [ "$NODE_MAJOR" -lt 18 ]; then
        echo "[LOI] Sau khi cai van chua co Node.js >= 18. Vui long kiem tra lai."
        exit 1
    fi
fi

echo "[OK] Node.js $(node -v)"

if [ ! -d "node_modules/ws" ]; then
    echo "[INFO] Dang cai thu vien (npm install --no-audit --no-fund)..."
    npm install --no-audit --no-fund
else
    echo "[OK] Thu vien ws da san sang."
fi

DEFAULT_PORT="25885"
if [ -f "accounts.json" ]; then
    PARSED_PORT="$(node -p "try{const c=require('./accounts.json');const p=Number(c&&c.web&&c.web.port);p>=1&&p<=65535?p:25885}catch{25885}" 2>/dev/null || echo 25885)"
    DEFAULT_PORT="${PARSED_PORT:-25885}"
fi

echo ""
echo "Chon che do chay:"
echo "  1) Chay ngay Desktop (tu mo trinh duyet neu co DISPLAY/WAYLAND_DISPLAY)"
echo "  2) Cai chay nen bang PM2 (khuyen dung cho VPS 24/7)"
echo "  3) Tao systemd service chay nen tu dong khoi dong cung he thong"
echo ""
read -r -p "Nhap lua chon [1-3] (mac dinh 1): " CHOICE
CHOICE="${CHOICE:-1}"

ask_bind_and_ufw() {
    BIND_HOST="127.0.0.1"
    APP_PORT="$DEFAULT_PORT"
    read -r -p "Port Web Panel (mac dinh ${DEFAULT_PORT}): " INPUT_PORT
    if [ -n "${INPUT_PORT:-}" ]; then
        if [[ "$INPUT_PORT" =~ ^[0-9]+$ ]] && [ "$INPUT_PORT" -ge 1 ] && [ "$INPUT_PORT" -le 65535 ]; then
            APP_PORT="$INPUT_PORT"
        else
            echo "[CANH BAO] Port khong hop le (${INPUT_PORT}), giu mac dinh ${DEFAULT_PORT}."
            APP_PORT="$DEFAULT_PORT"
        fi
    fi
    read -r -p "Ban co muon mo Web Panel ra mang ngoai (bind 0.0.0.0)? Mac dinh an toan la 127.0.0.1 [y/N]: " BIND_PUB
    case "${BIND_PUB:-n}" in
        [yY]|[yY][eE][sS])
            BIND_HOST="0.0.0.0"
            echo "[CANH BAO] Khi bind 0.0.0.0, hay xem ma setupCode tren console de doi mat khau lan dau."
            if command -v ufw >/dev/null 2>&1; then
                read -r -p "Cho phep port ${APP_PORT}/tcp qua tuong lua UFW? [y/N]: " ALLOW_UFW
                case "${ALLOW_UFW:-n}" in
                    [yY]|[yY][eE][sS])
                        $SUDO ufw allow "${APP_PORT}/tcp"
                        echo "[OK] Da them rule UFW allow ${APP_PORT}/tcp."
                        ;;
                    *)
                        echo "[INFO] Khong thay doi UFW."
                        ;;
                esac
            fi
            ;;
        *)
            BIND_HOST="127.0.0.1"
            echo "[OK] Giu bind an toan 127.0.0.1 (co the truy cap tu xa bang SSH tunnel)."
            ;;
    esac
}

case "$CHOICE" in
    1)
        echo "[INFO] Khoi dong che do Desktop..."
        exec node platforms/linux.js
        ;;
    2)
        ask_bind_and_ufw
        if ! command -v pm2 >/dev/null 2>&1; then
            echo "[INFO] Dang cai dat PM2 toan cuc..."
            $SUDO npm install -g pm2
        fi
        LOG_PATH="${ROOT_DIR}/voice-farm.log"
        echo "[INFO] Dang khoi dong bang PM2..."
        pm2 delete discord-voice-farm >/dev/null 2>&1 || true
        pm2 start "${ROOT_DIR}/platforms/linux.js" --name discord-voice-farm --cwd "$ROOT_DIR" -- --headless --host="${BIND_HOST}" --port="${APP_PORT}" --log-file="${LOG_PATH}"
        pm2 save
        echo "[OK] Da chay nen bang PM2! Cac lenh huu ich:"
        echo "     pm2 logs discord-voice-farm"
        echo "     pm2 restart discord-voice-farm"
        echo "     pm2 startup   (de tu chay khi reboot VPS)"
        if [ "$BIND_HOST" = "127.0.0.1" ]; then
            echo "     SSH tunnel: ssh -L ${APP_PORT}:127.0.0.1:${APP_PORT} ${USER:-user}@<vps>"
        fi
        ;;
    3)
        ask_bind_and_ufw
        NODE_BIN="$(command -v node)"
        LOG_PATH="${ROOT_DIR}/voice-farm.log"
        RUN_USER="$(id -un)"
        SERVICE_NAME="discord-voice-farm"

        if [ "$(id -u)" -eq 0 ] || [ -n "$SUDO" ]; then
            SERVICE_FILE="/etc/systemd/system/${SERVICE_NAME}.service"
            echo "[INFO] Dang tao ${SERVICE_FILE}..."
            $SUDO tee "$SERVICE_FILE" >/dev/null <<EOF
[Unit]
Description=Discord Voice Farm v2.1
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${RUN_USER}
WorkingDirectory=${ROOT_DIR}
ExecStart="${NODE_BIN}" "${ROOT_DIR}/platforms/linux.js" --headless --host=${BIND_HOST} --port=${APP_PORT} --log-file="${LOG_PATH}"
Restart=always
RestartSec=5
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF
            $SUDO systemctl daemon-reload
            $SUDO systemctl enable --now "${SERVICE_NAME}.service"
            echo "[OK] Da kich hoat systemd service: ${SERVICE_NAME}"
            echo "     sudo systemctl status ${SERVICE_NAME}"
            echo "     journalctl -u ${SERVICE_NAME} -f"
        else
            USER_DIR="${HOME}/.config/systemd/user"
            SERVICE_FILE="${USER_DIR}/${SERVICE_NAME}.service"
            mkdir -p "$USER_DIR"
            cat >"$SERVICE_FILE" <<EOF
[Unit]
Description=Discord Voice Farm v2.1
After=network-online.target

[Service]
Type=simple
WorkingDirectory=${ROOT_DIR}
ExecStart="${NODE_BIN}" "${ROOT_DIR}/platforms/linux.js" --headless --host=${BIND_HOST} --port=${APP_PORT} --log-file="${LOG_PATH}"
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
EOF
            systemctl --user daemon-reload
            systemctl --user enable --now "${SERVICE_NAME}.service"
            echo "[OK] Da kich hoat user systemd service: ${SERVICE_NAME}"
            echo "     systemctl --user status ${SERVICE_NAME}"
        fi
        if [ "$BIND_HOST" = "127.0.0.1" ]; then
            echo "     SSH tunnel: ssh -L ${APP_PORT}:127.0.0.1:${APP_PORT} ${RUN_USER}@<vps>"
        fi
        ;;
    *)
        echo "[LOI] Lua chon khong hop le: ${CHOICE}"
        exit 1
        ;;
esac
