#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "$ROOT_DIR"

echo "============================================"
echo "  Discord Voice Farm v2.1 - Android Termux"
echo "============================================"

need_node_install=0
if command -v node >/dev/null 2>&1; then
    NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
    if [ "${NODE_MAJOR:-0}" -lt 18 ]; then
        echo "[CANH BAO] Node.js hien tai (${NODE_MAJOR}.x) cu hon 18. Se cai ban moi hon."
        need_node_install=1
    fi
else
    need_node_install=1
fi

if [ "$need_node_install" -eq 1 ]; then
    if command -v pkg >/dev/null 2>&1; then
        echo "[INFO] Dang cap nhat pkg va cai Node.js LTS..."
        pkg update -y
        if ! pkg install -y nodejs-lts; then
            echo "[INFO] Thu fallback sang goi nodejs..."
            pkg install -y nodejs
        fi
    else
        echo "[LOI] Khong tim thay lenh pkg. Script nay danh cho Android Termux."
        exit 1
    fi
fi

echo "[OK] Node.js $(node -v)"

if ! command -v termux-wake-lock >/dev/null 2>&1 || ! command -v termux-open-url >/dev/null 2>&1; then
    echo "[GOI Y] Cai them 'termux-api' de tu dong bat wake-lock va mo trinh duyet dien thoai."
    echo "        (Luu y: cung nen cai app Termux:API tu F-Droid neu dung wake-lock/open-url.)"
    if [ -t 0 ] && command -v pkg >/dev/null 2>&1; then
        read -r -p "Cai termux-api ngay? [y/N]: " INSTALL_API
        case "${INSTALL_API:-n}" in
            [yY]|[yY][eE][sS])
                pkg install -y termux-api || echo "[CANH BAO] Khong cai duoc termux-api, bo qua."
                ;;
            *)
                echo "[INFO] Bo qua termux-api."
                ;;
        esac
    fi
fi

if [ ! -d "node_modules/ws" ]; then
    echo "[INFO] Chua co thu vien ws. Dang chay npm install --no-audit --no-fund..."
    npm install --no-audit --no-fund
fi

echo "[INFO] Khoi dong Discord Voice Farm cho Termux..."
exec node platforms/termux.js "$@"
