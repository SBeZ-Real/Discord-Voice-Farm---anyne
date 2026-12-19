"use strict";

function activityLabel() {
    if (this.farmGames.length === 0) return this.acc.farmGameTime ? "Đang chọn game..." : "Tắt game";
    const first = this.farmGames[0].name;
    const extra = this.farmGames.length > 1 ? ` +${this.farmGames.length - 1}` : "";
    return `${first}${extra} (${(this.farmMinutes / 60).toFixed(1)}h)`;
}

function statusLine() {
    const user = this.username ? `@${this.username}` : "?";
    if (this.paused) {
        const left = this.resumeAt ? ` (${Math.max(1, Math.ceil((this.resumeAt - Date.now()) / 60000))}p)` : "";
        return `${this.tag} (${user}) | PAUSE${left}`;
    }
    if (this.authFailed) return `${this.tag} | LỖI TOKEN`;
    const v = this.stopped ? "OFF" : (this.inVoice ? (this.streaming ? "Voice+LIVE" : "Voice") : "Chờ voice");
    const eye = this.watchedStreamKey ? " +Eye" : "";
    return `${this.tag} (${user}) | ${v}${eye} | ${this.activityLabel()}`;
}

const sample = { tag: "Acc1", username: "demo", acc: { farmGameTime: false }, farmGames: [], farmMinutes: 0, activityLabel };
const cases = [
    [{ paused: true, authFailed: true }, "Acc1 (@demo) | PAUSE"],
    [{ authFailed: true }, "Acc1 | LỖI TOKEN"],
    [{ stopped: true }, "Acc1 (@demo) | OFF | Tắt game"],
    [{ streaming: true }, "Acc1 (@demo) | Chờ voice | Tắt game"],
    [{ username: null, inVoice: true }, "Acc1 (?) | Voice | Tắt game"],
    [{ inVoice: true, streaming: true, farmGames: [{ name: "Minecraft" }, { name: "Portal" }], farmMinutes: 90 }, "Acc1 (@demo) | Voice+LIVE | Minecraft +1 (1.5h)"]
];
for (const [state, expected] of cases) {
    const line = statusLine.call({ ...sample, ...state });
    if (line !== expected) throw new Error(line);
    console.log(line);
}
