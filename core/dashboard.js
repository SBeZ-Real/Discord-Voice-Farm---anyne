"use strict";

const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="theme-color" content="#0e1015">
<title>Discord Voice Farm Panel</title>
<style>
:root{
  --bg:#0e1015;
  --surface:#161922;
  --surface2:#1d212d;
  --surface3:#232837;
  --border:#282d3e;
  --border-hi:#363d54;
  --text:#eef1f6;
  --muted:#8e96aa;
  --accent:#5865f2;
  --accent-h:#4752c4;
  --cyan:#00a8fc;
  --ok:#23a559;
  --ok-h:#1d8d4b;
  --warn:#f0b232;
  --err:#da373c;
  --err-h:#b92c30;
  --live:#a86cf0;
  --font:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
  --mono:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,"Liberation Mono","Courier New",monospace;
  --r-sm:6px;
  --r-md:8px;
  --r-lg:10px;
  --sidebar-w:220px;
  --bottom-h:60px;
  --topbar-h:52px;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;background:var(--bg);color:var(--text);font-family:var(--font);font-size:14px;line-height:1.45;-webkit-font-smoothing:antialiased}
body{min-height:100vh;overflow-x:hidden}
.mono{font-family:var(--mono);font-variant-numeric:tabular-nums}
.hide{display:none !important}
.muted{color:var(--muted)}
.small{font-size:12px}
.xs{font-size:11px}

/* Form controls & buttons */
input,select,textarea{
  background:var(--bg);
  color:var(--text);
  border:1px solid var(--border);
  border-radius:var(--r-sm);
  padding:8px 10px;
  font-family:var(--font);
  font-size:13px;
  line-height:1.4;
  outline:none;
  width:100%;
  transition:border-color .12s ease;
}
input.mono,textarea.mono,select.mono{font-family:var(--mono)}
input::placeholder,textarea::placeholder{color:#5e667b}
input:focus,select:focus,textarea:focus{border-color:var(--accent)}
input:focus-visible,select:focus-visible,textarea:focus-visible,button:focus-visible{
  outline:2px solid var(--accent);
  outline-offset:1px;
}
textarea{resize:vertical;min-height:72px}

button{
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:6px;
  background:var(--accent);
  color:#fff;
  border:1px solid transparent;
  border-radius:var(--r-sm);
  padding:8px 12px;
  font-family:var(--font);
  font-size:13px;
  font-weight:600;
  line-height:1.2;
  cursor:pointer;
  white-space:nowrap;
  transition:background-color .12s ease,border-color .12s ease,opacity .12s ease;
}
button:hover{background:var(--accent-h)}
button:disabled{opacity:.55;cursor:not-allowed}
button svg{width:15px;height:15px;flex-shrink:0}
button.sec{background:var(--surface2);border-color:var(--border);color:var(--text)}
button.sec:hover{background:var(--surface3);border-color:var(--border-hi)}
button.ghost{background:transparent;border-color:transparent;color:var(--muted)}
button.ghost:hover{background:var(--surface2);color:var(--text)}
button.ok{background:var(--ok);color:#fff}
button.ok:hover{background:var(--ok-h)}
button.warn{background:rgba(240,178,50,.15);border-color:rgba(240,178,50,.35);color:#f5c556}
button.warn:hover{background:rgba(240,178,50,.24)}
button.err{background:rgba(218,55,60,.15);border-color:rgba(218,55,60,.35);color:#ff7e82}
button.err:hover{background:var(--err);border-color:var(--err);color:#fff}
button.err-solid{background:var(--err);color:#fff}
button.err-solid:hover{background:var(--err-h)}
button.sm{padding:5px 9px;font-size:12px;border-radius:5px}
button.sm svg{width:13px;height:13px}
button.icon-btn{padding:6px;width:30px;height:30px}

.pw-wrap{position:relative;display:flex;align-items:center}
.pw-wrap input{padding-right:38px}
.pw-eye{
  position:absolute;right:4px;top:50%;transform:translateY(-50%);
  background:transparent;border:none;color:var(--muted);
  width:28px;height:28px;padding:0;border-radius:4px;
}
.pw-eye:hover{background:var(--surface2);color:var(--text)}

.switch{
  display:inline-flex;align-items:center;gap:8px;
  font-size:13px;color:var(--text);cursor:pointer;user-select:none;
}
.switch input{
  position:relative;appearance:none;-webkit-appearance:none;
  width:34px;height:19px;margin:0;padding:0;flex-shrink:0;
  background:var(--surface3);border:1px solid var(--border-hi);
  border-radius:99px;cursor:pointer;transition:background-color .14s ease,border-color .14s ease;
}
.switch input::after{
  content:"";position:absolute;top:2px;left:2px;width:13px;height:13px;
  border-radius:50%;background:var(--muted);transition:transform .14s ease,background-color .14s ease;
}
.switch input:checked{background:var(--accent);border-color:var(--accent)}
.switch input:checked::after{transform:translateX(15px);background:#fff}

/* Auth / Setup Screens */
.auth-screen{
  min-height:100vh;display:flex;align-items:center;justify-content:center;
  padding:20px 14px;background:var(--bg);
}
.auth-card{
  width:100%;max-width:440px;background:var(--surface);
  border:1px solid var(--border);border-radius:var(--r-lg);padding:24px;
}
.auth-head{display:flex;align-items:center;gap:12px;margin-bottom:16px}
.brand-mark{
  width:34px;height:34px;border-radius:var(--r-md);
  background:var(--accent);color:#fff;
  display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;
}
.brand-mark svg{width:19px;height:19px}
.auth-head h1{margin:0;font-size:18px;font-weight:700;letter-spacing:-.2px}
.auth-meta{
  display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px;
  padding:8px 10px;background:var(--bg);border:1px solid var(--border);border-radius:var(--r-sm);
  font-size:11px;color:var(--muted);
}
.auth-note{
  padding:10px 12px;border-radius:var(--r-sm);font-size:12px;margin-bottom:14px;
  background:rgba(0,168,252,.08);border:1px solid rgba(0,168,252,.25);color:#7fd2ff;
}
.auth-note.warn{background:rgba(240,178,50,.08);border-color:rgba(240,178,50,.3);color:#f5c556}
.auth-err{
  padding:9px 11px;border-radius:var(--r-sm);font-size:12px;margin-bottom:12px;
  background:rgba(218,55,60,.12);border:1px solid rgba(218,55,60,.35);color:#ff8a8e;
}
.auth-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:14px;padding-top:12px;border-top:1px solid var(--border)}

/* Shell layout (mobile-first) */
.app-shell{display:flex;min-height:100vh}
.sidebar{display:none}
.mobile-bar{
  position:fixed;top:0;left:0;right:0;height:var(--topbar-h);z-index:30;
  background:var(--surface);border-bottom:1px solid var(--border);
  display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 12px;
}
.mobile-brand{display:flex;align-items:center;gap:8px;min-width:0}
.mobile-brand .brand-mark{width:28px;height:28px;border-radius:6px}
.mobile-brand .brand-mark svg{width:16px;height:16px}
.mobile-title{font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mobile-actions{display:flex;align-items:center;gap:6px;flex-shrink:0}
.conn-dot{width:8px;height:8px;border-radius:50%;background:var(--err);flex-shrink:0}
.conn-dot.on{background:var(--ok)}
.conn-dot.warn{background:var(--warn)}

.bottom-nav{
  position:fixed;bottom:0;left:0;right:0;z-index:30;
  height:calc(var(--bottom-h) + env(safe-area-inset-bottom,0px));
  padding-bottom:env(safe-area-inset-bottom,0px);
  background:var(--surface);border-top:1px solid var(--border);
  display:grid;grid-template-columns:repeat(5,1fr);
}
.bnav-btn{
  flex-direction:column;gap:3px;padding:6px 2px;border-radius:0;
  background:transparent;color:var(--muted);font-size:10px;font-weight:600;border:none;
  border-top:2px solid transparent;
}
.bnav-btn:hover{background:var(--surface2);color:var(--text)}
.bnav-btn.active{color:var(--text);border-top-color:var(--accent);background:rgba(88,101,242,.08)}
.bnav-btn svg{width:18px;height:18px}

.main-area{
  flex:1;min-width:0;
  padding:calc(var(--topbar-h) + 14px) 12px calc(var(--bottom-h) + env(safe-area-inset-bottom,0px) + 18px);
}
.page-wrap{max-width:1180px;margin:0 auto}

@media(min-width:840px){
  .mobile-bar,.bottom-nav{display:none}
  .sidebar{
    display:flex;flex-direction:column;width:var(--sidebar-w);flex-shrink:0;
    position:fixed;top:0;left:0;bottom:0;z-index:30;
    background:var(--surface);border-right:1px solid var(--border);
  }
  .sb-head{
    padding:14px 14px 12px;border-bottom:1px solid var(--border);
    display:flex;align-items:center;gap:10px;
  }
  .sb-head-txt{min-width:0}
  .sb-title{font-size:14px;font-weight:700;letter-spacing:-.1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .sb-ver{font-size:11px;color:var(--muted);font-family:var(--mono)}
  .sb-status{
    margin:10px 10px 4px;padding:7px 9px;border-radius:var(--r-sm);
    background:var(--bg);border:1px solid var(--border);
    display:flex;align-items:center;gap:7px;font-size:11px;color:var(--muted);
  }
  .sb-status span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .sb-nav{flex:1;padding:8px;display:flex;flex-direction:column;gap:2px;overflow-y:auto}
  .nav-btn{
    width:100%;justify-content:flex-start;gap:9px;padding:8px 10px;
    background:transparent;color:var(--muted);font-size:13px;font-weight:600;
    border-radius:var(--r-sm);border:1px solid transparent;
  }
  .nav-btn:hover{background:var(--surface2);color:var(--text)}
  .nav-btn.active{background:rgba(88,101,242,.15);border-color:rgba(88,101,242,.3);color:#fff}
  .nav-btn.active svg{color:#9aa3ff}
  .nav-count{
    margin-left:auto;font-family:var(--mono);font-size:10px;font-weight:700;
    padding:1px 6px;border-radius:99px;background:var(--surface2);color:var(--muted);
  }
  .nav-count.err{background:rgba(218,55,60,.2);color:#ff8a8e}
  .nav-count.ok{background:rgba(35,165,89,.18);color:#5ee394}
  .sb-foot{
    padding:10px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:6px;
  }
  .sb-host{font-size:11px;color:var(--muted);font-family:var(--mono);padding:0 4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .main-area{
    margin-left:var(--sidebar-w);
    padding:20px 24px 32px;
  }
}

/* Page header */
.page-head{
  display:flex;align-items:flex-start;justify-content:space-between;
  gap:12px;flex-wrap:wrap;margin-bottom:16px;
}
.page-head h1{margin:0;font-size:20px;font-weight:700;letter-spacing:-.2px}
.page-sub{font-size:12px;color:var(--muted);margin-top:2px}
.head-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}

/* Cards & Grids */
.card{
  background:var(--surface);border:1px solid var(--border);
  border-radius:var(--r-md);padding:14px 16px;margin-bottom:14px;
}
.card-h{
  display:flex;align-items:center;justify-content:space-between;
  gap:10px;flex-wrap:wrap;margin-bottom:12px;
}
.card-h h2{margin:0;font-size:14px;font-weight:700}
.grid2{display:grid;grid-template-columns:1fr;gap:14px}
@media(min-width:900px){.grid2{grid-template-columns:repeat(2,minmax(0,1fr))}}
.grid-ov{display:grid;grid-template-columns:1fr;gap:14px}
@media(min-width:960px){.grid-ov{grid-template-columns:1.1fr 1fr}}

/* Stat cards */
.stat-grid{
  display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:14px;
}
@media(min-width:640px){.stat-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
.stat-card{
  background:var(--surface);border:1px solid var(--border);
  border-radius:var(--r-md);padding:12px 14px;
  display:flex;flex-direction:column;gap:4px;min-width:0;
}
.stat-k{
  font-size:11px;font-weight:600;color:var(--muted);
  text-transform:uppercase;letter-spacing:.35px;
  display:flex;align-items:center;justify-content:space-between;gap:6px;
}
.stat-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0;background:var(--muted)}
.stat-dot.accent{background:var(--accent)}
.stat-dot.ok{background:var(--ok)}
.stat-dot.live{background:var(--live)}
.stat-dot.cyan{background:var(--cyan)}
.stat-dot.warn{background:var(--warn)}
.stat-dot.err{background:var(--err)}
.stat-v{
  font-family:var(--mono);font-size:21px;font-weight:700;line-height:1.2;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.stat-v.sm{font-size:15px;padding-top:3px}
.stat-hint{font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

/* Badges */
.badge{
  display:inline-flex;align-items:center;gap:4px;
  padding:2px 6px;border-radius:4px;
  font-family:var(--mono);font-size:10px;font-weight:700;
  letter-spacing:.25px;border:1px solid transparent;line-height:1.3;
}
.b-ok{background:rgba(35,165,89,.14);color:#4ee08a;border-color:rgba(35,165,89,.32)}
.b-live{background:rgba(168,108,240,.14);color:#c99eff;border-color:rgba(168,108,240,.34)}
.b-eye{background:rgba(0,168,252,.13);color:#5cd0ff;border-color:rgba(0,168,252,.32)}
.b-warn{background:rgba(240,178,50,.13);color:#f5c556;border-color:rgba(240,178,50,.32)}
.b-err{background:rgba(218,55,60,.15);color:#ff8589;border-color:rgba(218,55,60,.36)}
.b-muted{background:var(--surface2);color:var(--muted);border-color:var(--border)}
.b-proxy{background:rgba(88,101,242,.13);color:#a4adff;border-color:rgba(88,101,242,.3)}

/* Quick actions & summary */
.qa-row{display:flex;flex-wrap:wrap;gap:8px}
.mini-list{display:flex;flex-direction:column;gap:6px}
.mini-row{
  display:flex;align-items:center;justify-content:space-between;gap:8px;
  padding:8px 10px;background:var(--surface2);border:1px solid var(--border);
  border-radius:var(--r-sm);font-size:12px;
}
.mini-row-l{display:flex;align-items:center;gap:8px;min-width:0}
.mini-row-name{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sum-pills{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:10px}
@media(min-width:520px){.sum-pills{grid-template-columns:repeat(4,minmax(0,1fr))}}
.sum-pill{
  padding:8px 10px;border-radius:var(--r-sm);background:var(--bg);
  border:1px solid var(--border);cursor:pointer;text-align:left;
  display:flex;flex-direction:column;gap:2px;color:var(--text);
}
.sum-pill:hover{border-color:var(--border-hi);background:var(--surface2)}
.sum-pill .mono{font-size:16px;font-weight:700}

/* Accounts toolbar */
.toolbar{
  display:flex;flex-direction:column;gap:10px;margin-bottom:12px;
  background:var(--surface);border:1px solid var(--border);border-radius:var(--r-md);padding:12px;
}
.tb-top{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.search-wrap{position:relative;flex:1;min-width:190px}
.search-wrap svg{position:absolute;left:10px;top:50%;transform:translateY(-50%);width:14px;height:14px;color:var(--muted);pointer-events:none}
.search-wrap input{padding-left:32px}
.tb-bot{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.chip-row{display:flex;gap:6px;flex-wrap:wrap}
.chip{
  padding:5px 10px;border-radius:99px;font-size:12px;font-weight:600;
  background:var(--bg);border:1px solid var(--border);color:var(--muted);
}
.chip:hover{color:var(--text);border-color:var(--border-hi);background:var(--surface2)}
.chip.active{background:rgba(88,101,242,.16);border-color:var(--accent);color:#fff}
.chip .mono{font-size:11px;opacity:.85;margin-left:2px}
.seg{
  display:inline-flex;background:var(--bg);border:1px solid var(--border);
  border-radius:var(--r-sm);padding:2px;gap:2px;
}
.seg button{
  background:transparent;border:none;color:var(--muted);
  padding:5px 8px;font-size:12px;border-radius:4px;
}
.seg button:hover{color:var(--text);background:var(--surface2)}
.seg button.active{background:var(--surface3);color:#fff}

/* Account views */
.acc-list{display:flex;flex-direction:column;gap:8px}
.acc-row{
  background:var(--surface);border:1px solid var(--border);border-radius:var(--r-md);
  padding:12px 14px;display:flex;justify-content:space-between;align-items:flex-start;
  gap:12px;flex-wrap:wrap;
}
.acc-row:hover{border-color:var(--border-hi)}
.acc-row.is-err{border-left:3px solid var(--err)}
.acc-row.is-voice{border-left:3px solid var(--ok)}
.acc-row.is-pause{border-left:3px solid var(--warn)}
.acc-row.is-off{border-left:3px solid var(--border-hi)}
.acc-main{min-width:0;flex:1 1 260px}
.acc-title{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px}
.acc-name{font-weight:700;font-size:14px}
.acc-meta{font-size:12px;color:var(--muted);display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center}
.acc-acts{display:flex;flex-wrap:wrap;gap:5px;align-items:center}

.acc-grid{
  display:grid;grid-template-columns:1fr;gap:10px;
}
@media(min-width:600px){.acc-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:1100px){.acc-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
.acc-card{
  background:var(--surface);border:1px solid var(--border);border-radius:var(--r-md);
  padding:12px 14px;display:flex;flex-direction:column;gap:10px;min-width:0;
}
.acc-card:hover{border-color:var(--border-hi)}
.acc-card.is-err{border-top:2px solid var(--err)}
.acc-card.is-voice{border-top:2px solid var(--ok)}
.acc-card.is-pause{border-top:2px solid var(--warn)}
.acc-card.is-off{border-top:2px solid var(--border-hi)}
.acc-kv{
  display:grid;grid-template-columns:auto 1fr;gap:3px 10px;
  font-size:11px;background:var(--bg);border:1px solid var(--border);
  border-radius:var(--r-sm);padding:7px 9px;
}
.acc-kv dt{color:var(--muted)}
.acc-kv dd{margin:0;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.acc-card .acc-acts{margin-top:auto;padding-top:8px;border-top:1px solid var(--border)}

.table-wrap{
  background:var(--surface);border:1px solid var(--border);border-radius:var(--r-md);
  overflow-x:auto;
}
table.acc-tbl{width:100%;border-collapse:collapse;font-size:12px;min-width:740px}
table.acc-tbl th{
  text-align:left;padding:9px 10px;font-size:11px;font-weight:600;
  color:var(--muted);text-transform:uppercase;letter-spacing:.3px;
  border-bottom:1px solid var(--border);background:var(--surface2);white-space:nowrap;
}
table.acc-tbl td{
  padding:8px 10px;border-bottom:1px solid rgba(40,45,62,.6);vertical-align:middle;
}
table.acc-tbl tr:last-child td{border-bottom:none}
table.acc-tbl tbody tr:hover{background:rgba(255,255,255,.02)}
.tbl-acts{display:flex;gap:4px;align-items:center;justify-content:flex-end;white-space:nowrap}

.empty-box{
  background:var(--surface);border:1px dashed var(--border-hi);border-radius:var(--r-md);
  padding:28px 16px;text-align:center;color:var(--muted);font-size:13px;
}

/* Forms */
.field{margin-bottom:10px}
.field:last-child{margin-bottom:0}
.field label{
  display:flex;align-items:center;justify-content:space-between;gap:6px;
  font-size:11px;font-weight:600;color:var(--muted);margin-bottom:4px;
}
.field .hint{font-size:11px;color:var(--muted);margin-top:3px}
.fgrid2{display:grid;grid-template-columns:1fr;gap:10px}
@media(min-width:560px){.fgrid2{grid-template-columns:repeat(2,minmax(0,1fr))}}
.fgrid3{display:grid;grid-template-columns:1fr;gap:10px}
@media(min-width:560px){.fgrid3{grid-template-columns:repeat(3,minmax(0,1fr))}}
.switch-grid{
  display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 12px;
  padding:10px 12px;background:var(--bg);border:1px solid var(--border);border-radius:var(--r-sm);
}
@media(min-width:560px){.switch-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
.proxy-row{display:flex;gap:6px;align-items:center}
.proxy-row input{flex:1;min-width:0}
.proxy-res{
  margin-top:6px;padding:7px 10px;border-radius:var(--r-sm);font-size:12px;font-family:var(--mono);
  background:var(--bg);border:1px solid var(--border);
}
.proxy-res.ok{border-color:rgba(35,165,89,.4);color:#5ee394;background:rgba(35,165,89,.08)}
.proxy-res.err{border-color:rgba(218,55,60,.4);color:#ff8a8e;background:rgba(218,55,60,.08)}
.form-foot{
  display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;
  margin-top:12px;padding-top:12px;border-top:1px solid var(--border);
}
.info-dl{display:grid;grid-template-columns:130px 1fr;gap:8px 12px;margin:0;font-size:13px}
.info-dl dt{color:var(--muted);font-size:12px}
.info-dl dd{margin:0;font-family:var(--mono);font-size:12px;word-break:break-all}

/* Logs */
.log-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}
.log-bar .search-wrap{flex:1;min-width:180px}
.log-bar select{width:auto;min-width:130px}
.logbox{
  background:#0a0c10;border:1px solid var(--border);border-radius:var(--r-sm);
  padding:10px 12px;height:460px;overflow-y:auto;
  font-family:var(--mono);font-size:12px;line-height:1.55;
}
.logbox.mini{height:240px;font-size:11.5px}
.log-line{
  display:flex;gap:8px;padding:2px 0;
  border-bottom:1px solid rgba(40,45,62,.35);word-break:break-word;
}
.log-line:last-child{border-bottom:none}
.log-ts{color:#667085;flex-shrink:0}
.log-tag{color:#7da2ff;font-weight:700;flex-shrink:0}
.log-tag.t-err{color:#ff7e82}
.log-tag.t-warn{color:#f5c556}
.log-tag.t-ok{color:#5ee394}
.log-msg{color:#dce2ee;min-width:0}

/* Modals */
.modal-bg{
  position:fixed;inset:0;z-index:60;
  background:rgba(5,7,11,.78);
  display:flex;align-items:center;justify-content:center;
  padding:14px;
}
.modal{
  width:100%;max-width:560px;max-height:90vh;
  background:var(--surface);border:1px solid var(--border-hi);
  border-radius:var(--r-lg);display:flex;flex-direction:column;overflow:hidden;
}
.modal.sm{max-width:400px}
.modal-h{
  display:flex;align-items:center;justify-content:space-between;gap:10px;
  padding:13px 16px;border-bottom:1px solid var(--border);flex-shrink:0;
}
.modal-h h2{margin:0;font-size:15px;font-weight:700}
.modal-b{padding:14px 16px;overflow-y:auto;flex:1}
.modal-f{
  display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;
  padding:12px 16px;border-top:1px solid var(--border);background:var(--surface);flex-shrink:0;
}
.preset-row{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
.modal-err{
  margin-bottom:10px;padding:8px 10px;border-radius:var(--r-sm);font-size:12px;
  background:rgba(218,55,60,.12);border:1px solid rgba(218,55,60,.36);color:#ff8a8e;
}

/* Toasts */
.toast-wrap{
  position:fixed;right:14px;bottom:calc(var(--bottom-h) + env(safe-area-inset-bottom,0px) + 12px);
  z-index:80;display:flex;flex-direction:column;gap:8px;max-width:340px;width:calc(100% - 28px);
  pointer-events:none;
}
@media(min-width:840px){.toast-wrap{bottom:16px;right:18px}}
.toast{
  pointer-events:auto;
  display:flex;align-items:flex-start;justify-content:space-between;gap:10px;
  padding:10px 12px;border-radius:var(--r-md);
  background:var(--surface2);border:1px solid var(--border-hi);
  color:var(--text);font-size:12.5px;
}
.toast.ok{border-left:3px solid var(--ok)}
.toast.err{border-left:3px solid var(--err)}
.toast.warn{border-left:3px solid var(--warn)}
.toast.info{border-left:3px solid var(--cyan)}
.toast-close{background:transparent;border:none;color:var(--muted);padding:0;width:18px;height:18px;font-size:14px;line-height:1}
.toast-close:hover{background:transparent;color:var(--text)}

.dead-pill{
  display:inline-flex;align-items:center;gap:6px;
  padding:4px 9px;border-radius:var(--r-sm);
  font-family:var(--mono);font-size:11.5px;
  background:rgba(0,168,252,.1);border:1px solid rgba(0,168,252,.28);color:#6ad1ff;
}
.dead-pill.off{background:var(--bg);border-color:var(--border);color:var(--muted)}
.divider{height:1px;background:var(--border);margin:12px 0}
.status-dot{display:inline-block;width:7px;height:7px;border-radius:50%;flex-shrink:0}
.st-online{background:var(--ok)}
.st-idle{background:var(--warn)}
.st-dnd{background:var(--err)}
.st-invisible{background:#667085}

@media(prefers-reduced-motion:reduce){
  *{transition:none !important;animation:none !important}
}
</style>
</head>
<body>

<div id="loadingScreen" class="auth-screen">
  <div class="auth-card" style="text-align:center">
    <div class="brand-mark" style="margin:0 auto 12px">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>
    </div>
    <div style="font-weight:700;margin-bottom:4px">Discord Voice Farm</div>
    <div id="loadingMsg" class="small muted">Đang kiểm tra trạng thái server...</div>
    <button id="btnRetryInit" class="sec sm hide" style="margin-top:12px">Thử lại</button>
  </div>
</div>

<!-- First-Run Setup Wizard -->
<div id="setupScreen" class="auth-screen hide">
  <form id="setupForm" class="auth-card" autocomplete="off">
    <div class="auth-head">
      <div class="brand-mark">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>
      </div>
      <div>
        <h1>Thiết lập lần đầu</h1>
        <div class="small muted">Discord Voice Farm Panel</div>
      </div>
    </div>
    <div id="setupMeta" class="auth-meta mono"></div>
    <div id="setupHint" class="auth-note">Đặt mật khẩu quản trị Web Panel (tối thiểu 6 ký tự) để bảo vệ hệ thống.</div>
    <div id="setupErr" class="auth-err hide" role="alert"></div>

    <div id="setupCodeField" class="field hide">
      <label for="suCode">Mã thiết lập (Setup Code)</label>
      <input id="suCode" class="mono" type="text" placeholder="Nhập mã 8 ký tự in trên console server">
      <div class="hint">Kết nối từ xa yêu cầu mã bảo mật một lần từ log khởi động server.</div>
    </div>

    <div class="field">
      <label for="suPass">Mật khẩu mới</label>
      <div class="pw-wrap">
        <input id="suPass" type="password" placeholder="Tối thiểu 6 ký tự" required>
        <button type="button" class="pw-eye" data-toggle-pw="suPass" aria-label="Hiện/ẩn mật khẩu"></button>
      </div>
    </div>
    <div class="field">
      <label for="suPass2">Xác nhận mật khẩu</label>
      <div class="pw-wrap">
        <input id="suPass2" type="password" placeholder="Nhập lại mật khẩu mới" required>
        <button type="button" class="pw-eye" data-toggle-pw="suPass2" aria-label="Hiện/ẩn mật khẩu"></button>
      </div>
    </div>

    <div class="divider"></div>
    <div class="small muted" style="margin-bottom:8px">Cấu hình mặc định (tùy chọn — có thể sửa sau)</div>
    <div class="fgrid2">
      <div class="field">
        <label for="suGuild">Guild ID mặc định</label>
        <input id="suGuild" class="mono" type="text" placeholder="ID server Discord">
      </div>
      <div class="field">
        <label for="suChan">Voice Channel ID</label>
        <input id="suChan" class="mono" type="text" placeholder="ID kênh voice">
      </div>
    </div>

    <div style="margin-top:14px">
      <button type="submit" id="btnSetupSubmit" style="width:100%">Hoàn tất &amp; Vào Panel</button>
    </div>
  </form>
</div>

<!-- Login Screen -->
<div id="loginScreen" class="auth-screen hide">
  <form id="loginForm" class="auth-card">
    <div class="auth-head">
      <div class="brand-mark">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>
      </div>
      <div>
        <h1>Đăng nhập Panel</h1>
        <div class="small muted">Discord Voice Farm</div>
      </div>
    </div>
    <div id="loginMeta" class="auth-meta mono"></div>
    <div id="loginErr" class="auth-err hide" role="alert"></div>

    <div class="field">
      <label for="loginPw">Mật khẩu quản trị</label>
      <div class="pw-wrap">
        <input id="loginPw" type="password" placeholder="Nhập mật khẩu Web Panel" autocomplete="current-password" required>
        <button type="button" class="pw-eye" data-toggle-pw="loginPw" aria-label="Hiện/ẩn mật khẩu"></button>
      </div>
    </div>

    <div class="auth-foot" style="border-top:none;padding-top:4px;margin-top:8px">
      <label class="switch">
        <input id="loginRemember" type="checkbox" checked>
        <span class="small">Ghi nhớ trên trình duyệt này</span>
      </label>
      <button type="submit" id="btnLoginSubmit">Đăng nhập</button>
    </div>
  </form>
</div>

<!-- Main App Shell -->
<div id="appShell" class="app-shell hide">
  <!-- Desktop Sidebar -->
  <aside class="sidebar" aria-label="Điều hướng chính">
    <div class="sb-head">
      <div class="brand-mark">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>
      </div>
      <div class="sb-head-txt">
        <div class="sb-title">Voice Farm</div>
        <div id="sbVer" class="sb-ver">v2.1</div>
      </div>
    </div>
    <div class="sb-status">
      <span id="sbDot" class="conn-dot"></span>
      <span id="sbConnTxt">Chưa kết nối</span>
    </div>
    <nav class="sb-nav" id="sbNav">
      <button type="button" class="nav-btn active" data-view="overview">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>
        <span>Tổng quan</span>
      </button>
      <button type="button" class="nav-btn" data-view="accounts">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
        <span>Tài khoản</span>
        <span id="navAccCnt" class="nav-count">0</span>
      </button>
      <button type="button" class="nav-btn" data-view="automation">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
        <span>Tự động hóa</span>
        <span id="navAutoDot" class="nav-count hide">ON</span>
      </button>
      <button type="button" class="nav-btn" data-view="settings">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>
        <span>Cấu hình</span>
      </button>
      <button type="button" class="nav-btn" data-view="logs">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>
        <span>Nhật ký</span>
        <span id="navLogCnt" class="nav-count">0</span>
      </button>
    </nav>
    <div class="sb-foot">
      <div id="sbHost" class="sb-host">-</div>
      <div style="display:flex;gap:6px">
        <button type="button" id="btnSbRefresh" class="sec sm" style="flex:1">Làm mới</button>
        <button type="button" id="btnSbLogout" class="err sm" title="Đăng xuất">Thoát</button>
      </div>
    </div>
  </aside>

  <!-- Mobile Top Header -->
  <header class="mobile-bar">
    <div class="mobile-brand">
      <div class="brand-mark">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>
      </div>
      <span id="mobDot" class="conn-dot"></span>
      <span id="mobTitle" class="mobile-title">Tổng quan</span>
    </div>
    <div class="mobile-actions">
      <button type="button" id="btnMobRefresh" class="sec sm icon-btn" aria-label="Làm mới dữ liệu" title="Làm mới">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
      </button>
      <button type="button" id="btnMobLogout" class="err sm icon-btn" aria-label="Đăng xuất" title="Đăng xuất">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
      </button>
    </div>
  </header>

  <!-- Main Content -->
  <main class="main-area">
    <div class="page-wrap">

      <!-- VIEW: OVERVIEW -->
      <section id="view-overview" class="view">
        <div class="page-head">
          <div>
            <h1>Tổng quan hệ thống</h1>
            <div id="ovUpdated" class="page-sub mono">Chưa đồng bộ</div>
          </div>
          <div class="head-actions">
            <button type="button" id="btnOvAdd" class="ok sm">+ Thêm acc</button>
          </div>
        </div>

        <div class="stat-grid">
          <div class="stat-card">
            <div class="stat-k"><span>Tổng acc</span><span class="stat-dot accent"></span></div>
            <div id="stTotal" class="stat-v">0</div>
            <div id="stTotalSub" class="stat-hint">0 hoạt động</div>
          </div>
          <div class="stat-card">
            <div class="stat-k"><span>Đang Voice</span><span class="stat-dot ok"></span></div>
            <div id="stVoice" class="stat-v">0</div>
            <div id="stVoiceSub" class="stat-hint">0 đang chờ</div>
          </div>
          <div class="stat-card">
            <div class="stat-k"><span>Đang LIVE</span><span class="stat-dot live"></span></div>
            <div id="stLive" class="stat-v">0</div>
            <div id="stEyeSub" class="stat-hint">0 mắt xem</div>
          </div>
          <div class="stat-card">
            <div class="stat-k"><span>Farm Game</span><span class="stat-dot cyan"></span></div>
            <div id="stFarm" class="stat-v">0</div>
            <div id="stFarmSub" class="stat-hint">0.0h phiên này</div>
          </div>
          <div class="stat-card">
            <div class="stat-k"><span>Kho Game</span><span class="stat-dot"></span></div>
            <div id="stCatalog" class="stat-v">0</div>
            <div class="stat-hint">Ứng dụng khả dụng</div>
          </div>
          <div class="stat-card">
            <div class="stat-k"><span>Dead Chat</span><span id="stDeadDot" class="stat-dot"></span></div>
            <div id="stDead" class="stat-v sm">TẮT</div>
            <div id="stDeadSub" class="stat-hint">0 đợt đã gửi</div>
          </div>
          <div class="stat-card">
            <div class="stat-k"><span>Uptime</span><span class="stat-dot ok"></span></div>
            <div id="stUptime" class="stat-v sm">0s</div>
            <div id="stMsgSub" class="stat-hint">0 tin đã thấy</div>
          </div>
          <div class="stat-card">
            <div class="stat-k"><span>Platform / Host</span><span class="stat-dot accent"></span></div>
            <div id="stPlatform" class="stat-v sm">-</div>
            <div id="stHost" class="stat-hint mono">-</div>
          </div>
        </div>

        <div class="card">
          <div class="card-h">
            <h2>Thao tác nhanh</h2>
          </div>
          <div class="qa-row">
            <button type="button" id="btnQaRoll" class="sec sm">Đổi game tất cả</button>
            <button type="button" id="btnQaResumeAll" class="ok sm">Resume hết</button>
            <button type="button" id="btnQaReload" class="sec sm">Reload config</button>
            <button type="button" id="btnQaAdd" class="sm">+ Thêm acc nhanh</button>
          </div>
        </div>

        <div class="grid-ov">
          <div class="card" style="margin-bottom:0">
            <div class="card-h">
              <h2>Trạng thái tài khoản</h2>
              <button type="button" class="ghost sm" data-goto="accounts">Mở danh sách</button>
            </div>
            <div class="sum-pills">
              <button type="button" class="sum-pill" data-goto-filter="voice">
                <span class="xs muted">Đang Voice</span>
                <span id="sumVoice" class="mono" style="color:#4ee08a">0</span>
              </button>
              <button type="button" class="sum-pill" data-goto-filter="live">
                <span class="xs muted">Đang LIVE</span>
                <span id="sumLive" class="mono" style="color:#c99eff">0</span>
              </button>
              <button type="button" class="sum-pill" data-goto-filter="paused">
                <span class="xs muted">Tạm ngắt</span>
                <span id="sumPause" class="mono" style="color:#f5c556">0</span>
              </button>
              <button type="button" class="sum-pill" data-goto-filter="error">
                <span class="xs muted">Lỗi / Token</span>
                <span id="sumErr" class="mono" style="color:#ff8589">0</span>
              </button>
            </div>
            <div id="ovMiniList" class="mini-list"></div>
          </div>

          <div class="card" style="margin-bottom:0">
            <div class="card-h">
              <h2>Cảnh báo &amp; Log gần đây</h2>
              <button type="button" class="ghost sm" data-goto="logs">Xem tất cả</button>
            </div>
            <div id="ovLogBox" class="logbox mini"></div>
          </div>
        </div>
      </section>

      <!-- VIEW: ACCOUNTS -->
      <section id="view-accounts" class="view hide">
        <div class="page-head">
          <div>
            <h1 id="accPageTitle">Tài khoản (0)</h1>
            <div class="page-sub">Quản lý voice, livestream, game farming và proxy từng acc</div>
          </div>
          <div class="head-actions">
            <button type="button" id="btnAccRoll" class="sec sm">Đổi game</button>
            <button type="button" id="btnAccResumeAll" class="sec sm">Resume hết</button>
            <button type="button" id="btnAccAdd" class="ok sm">+ Thêm tài khoản</button>
          </div>
        </div>

        <div class="toolbar">
          <div class="tb-top">
            <div class="search-wrap">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <input id="accSearch" type="search" placeholder="Tìm theo tên, @username, Guild/Channel ID, proxy, game..." aria-label="Tìm tài khoản">
            </div>
            <div class="seg" role="group" aria-label="Chế độ hiển thị">
              <button type="button" data-view-mode="list" title="Dạng danh sách">List</button>
              <button type="button" data-view-mode="grid" title="Dạng lưới">Grid</button>
              <button type="button" data-view-mode="compact" title="Dạng bảng gọn">Gọn</button>
            </div>
          </div>
          <div class="tb-bot">
            <div class="chip-row" id="accChips">
              <button type="button" class="chip active" data-filter="all">Tất cả <span class="mono" data-fc="all">0</span></button>
              <button type="button" class="chip" data-filter="voice">Voice <span class="mono" data-fc="voice">0</span></button>
              <button type="button" class="chip" data-filter="live">LIVE <span class="mono" data-fc="live">0</span></button>
              <button type="button" class="chip" data-filter="paused">Pause <span class="mono" data-fc="paused">0</span></button>
              <button type="button" class="chip" data-filter="error">Lỗi <span class="mono" data-fc="error">0</span></button>
            </div>
            <div id="accShownInfo" class="xs muted mono">Hiển thị 0</div>
          </div>
        </div>

        <div id="accContainer"></div>
      </section>

      <!-- VIEW: AUTOMATION -->
      <section id="view-automation" class="view hide">
        <div class="page-head">
          <div>
            <h1>Tự động hóa</h1>
            <div class="page-sub">Stream Watcher tự xem LIVE và Dead Chat giữ tương tác server</div>
          </div>
        </div>

        <div class="grid2">
          <form id="watchForm" class="card" style="margin-bottom:0">
            <div class="card-h">
              <h2>Stream Watcher (+Mắt xem)</h2>
              <label class="switch"><input id="wEn" type="checkbox"><span class="small">Bật</span></label>
            </div>
            <div class="field">
              <label for="wUid">User ID người cần theo dõi</label>
              <input id="wUid" class="mono" type="text" placeholder="Nhập User ID Discord (17-22 số)">
              <div class="hint">Khi mục tiêu bật LIVE trong voice, các acc đủ điều kiện sẽ mở xem stream.</div>
            </div>
            <div class="field" style="margin-top:12px">
              <label class="switch">
                <input id="wFol" type="checkbox" checked>
                <span>Tự bay theo phòng voice của người đó</span>
              </label>
            </div>
            <div class="form-foot">
              <span id="wStatusBadge" class="badge b-muted">Đang tắt</span>
              <button type="submit" id="btnSaveWatch">Lưu Watcher</button>
            </div>
          </form>

          <form id="deadForm" class="card" style="margin-bottom:0">
            <div class="card-h">
              <h2>Dead Chat (Gửi đồng loạt)</h2>
              <label class="switch"><input id="dEn" type="checkbox"><span class="small">Bật</span></label>
            </div>
            <div class="field">
              <label for="dChan">Channel ID kênh gửi tin</label>
              <input id="dChan" class="mono" type="text" placeholder="ID hoặc link kênh văn bản">
            </div>
            <div class="field">
              <label for="dMsg">Nội dung tin nhắn</label>
              <textarea id="dMsg" rows="2" placeholder="Sever Dead chat rồi à"></textarea>
            </div>
            <div class="fgrid2">
              <div class="field">
                <label for="dMin">Khoảng cách (phút)</label>
                <input id="dMin" class="mono" type="number" min="1" max="1440" value="30">
              </div>
              <div class="field">
                <label for="dStagger">Stagger gửi (ms)</label>
                <input id="dStagger" class="mono" type="number" min="100" max="5000" step="50" value="350">
              </div>
            </div>
            <div class="field" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px">
              <label class="switch">
                <input id="dIgnoreBots" type="checkbox" checked>
                <span>Bỏ qua tin từ Bot</span>
              </label>
              <span id="dTimerPill" class="dead-pill off">Chưa bật</span>
            </div>
            <div class="form-foot">
              <button type="button" id="btnTestDead" class="warn sm">Test gửi đồng loạt</button>
              <button type="submit" id="btnSaveDead">Lưu Dead Chat</button>
            </div>
          </form>
        </div>
      </section>

      <!-- VIEW: SETTINGS -->
      <section id="view-settings" class="view hide">
        <div class="page-head">
          <div>
            <h1>Cấu hình hệ thống</h1>
            <div class="page-sub">Giá trị mặc định cho tài khoản mới, bảo mật Web Panel và thông tin host</div>
          </div>
        </div>

        <form id="defaultsForm" class="card">
          <div class="card-h">
            <h2>Mặc định toàn cục (defaults)</h2>
            <span class="badge b-muted">Áp dụng khi acc không ghi đè</span>
          </div>
          <div class="fgrid2">
            <div class="field">
              <label for="defGuild">Guild ID mặc định</label>
              <input id="defGuild" class="mono" type="text" placeholder="ID server Discord">
            </div>
            <div class="field">
              <label for="defChan">Voice Channel ID mặc định</label>
              <input id="defChan" class="mono" type="text" placeholder="ID kênh voice">
            </div>
          </div>
          <div class="fgrid3">
            <div class="field">
              <label for="defStatus">Trạng thái (Status)</label>
              <select id="defStatus">
                <option value="online">online — Trực tuyến</option>
                <option value="idle">idle — Chờ (Vắng mặt)</option>
                <option value="dnd">dnd — Không làm phiền</option>
                <option value="invisible">invisible — Ẩn</option>
              </select>
            </div>
            <div class="field">
              <label for="defSlots">Game Slots (1–5)</label>
              <input id="defSlots" class="mono" type="number" min="1" max="5" value="3">
            </div>
            <div class="field">
              <label for="defRotate">Đổi game mỗi (giờ)</label>
              <input id="defRotate" class="mono" type="number" min="1" max="168" value="6">
            </div>
          </div>
          <div class="field">
            <label>Cờ Voice &amp; Farm mặc định</label>
            <div class="switch-grid">
              <label class="switch"><input id="defMute" type="checkbox"><span class="small">Self Mute</span></label>
              <label class="switch"><input id="defDeaf" type="checkbox"><span class="small">Self Deaf</span></label>
              <label class="switch"><input id="defVideo" type="checkbox"><span class="small">Self Video</span></label>
              <label class="switch"><input id="defStream" type="checkbox"><span class="small">Bật LIVE</span></label>
              <label class="switch"><input id="defFarm" type="checkbox"><span class="small">Farm Game</span></label>
            </div>
          </div>
          <div class="form-foot">
            <span id="defDirtyNote" class="xs muted">Đồng bộ với server</span>
            <button type="submit" id="btnSaveDefaults">Lưu mặc định</button>
          </div>
        </form>

        <div class="grid2">
          <form id="pwForm" class="card" style="margin-bottom:0" autocomplete="off">
            <div class="card-h">
              <h2>Đổi mật khẩu Web Panel</h2>
            </div>
            <div id="pwErr" class="auth-err hide" role="alert"></div>
            <div class="field">
              <label for="pwCur">Mật khẩu hiện tại</label>
              <div class="pw-wrap">
                <input id="pwCur" type="password" placeholder="Nhập mật khẩu đang dùng" required>
                <button type="button" class="pw-eye" data-toggle-pw="pwCur" aria-label="Hiện/ẩn mật khẩu"></button>
              </div>
            </div>
            <div class="field">
              <label for="pwNew">Mật khẩu mới (tối thiểu 6 ký tự)</label>
              <div class="pw-wrap">
                <input id="pwNew" type="password" placeholder="Mật khẩu mới" required>
                <button type="button" class="pw-eye" data-toggle-pw="pwNew" aria-label="Hiện/ẩn mật khẩu"></button>
              </div>
            </div>
            <div class="field">
              <label for="pwConf">Xác nhận mật khẩu mới</label>
              <div class="pw-wrap">
                <input id="pwConf" type="password" placeholder="Nhập lại mật khẩu mới" required>
                <button type="button" class="pw-eye" data-toggle-pw="pwConf" aria-label="Hiện/ẩn mật khẩu"></button>
              </div>
            </div>
            <div class="form-foot">
              <span class="xs muted">Tự cập nhật phiên đăng nhập sau khi đổi</span>
              <button type="submit" id="btnSavePw">Đổi mật khẩu</button>
            </div>
          </form>

          <div class="card" style="margin-bottom:0">
            <div class="card-h">
              <h2>Thông tin hệ thống</h2>
              <span id="infoBindBadge" class="badge b-muted">-</span>
            </div>
            <dl class="info-dl">
              <dt>Phiên bản</dt><dd id="infoVersion">-</dd>
              <dt>Platform</dt><dd id="infoPlatform">-</dd>
              <dt>Host : Port</dt><dd id="infoHostPort">-</dd>
              <dt>Chế độ Bind</dt><dd id="infoBindMode">-</dd>
              <dt>Uptime</dt><dd id="infoUptime">-</dd>
              <dt>Kho game</dt><dd id="infoCatalog">-</dd>
              <dt>Dead Chat rounds</dt><dd id="infoRounds">-</dd>
              <dt>Messages seen</dt><dd id="infoMsgs">-</dd>
            </dl>
            <div class="form-foot">
              <button type="button" id="btnInfoReload" class="sec sm">Reload config</button>
              <button type="button" id="btnInfoLogout" class="err sm">Đăng xuất</button>
            </div>
          </div>
        </div>
      </section>

      <!-- VIEW: LOGS -->
      <section id="view-logs" class="view hide">
        <div class="page-head">
          <div>
            <h1>Nhật ký hệ thống</h1>
            <div id="logMeta" class="page-sub mono">0 dòng</div>
          </div>
          <div class="head-actions">
            <button type="button" id="btnLogCopy" class="sec sm">Sao chép</button>
            <button type="button" id="btnLogDownload" class="sec sm">Tải .txt</button>
            <button type="button" id="btnLogRefresh" class="sec sm">Làm mới</button>
          </div>
        </div>

        <div class="card">
          <div class="log-bar">
            <div class="search-wrap">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <input id="logSearch" type="search" placeholder="Lọc nội dung log..." aria-label="Tìm trong nhật ký">
            </div>
            <select id="logTag" aria-label="Lọc theo tag">
              <option value="ALL">Tất cả tag</option>
            </select>
            <label class="switch">
              <input id="logAutoScroll" type="checkbox" checked>
              <span class="small">Auto-scroll</span>
            </label>
          </div>
          <div id="logBox" class="logbox" role="log" aria-live="polite"></div>
        </div>
      </section>

    </div>
  </main>

  <!-- Mobile Bottom Navigation (5 buttons) -->
  <nav class="bottom-nav" id="bottomNav" aria-label="Điều hướng di động">
    <button type="button" class="bnav-btn active" data-view="overview">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>
      <span>Tổng quan</span>
    </button>
    <button type="button" class="bnav-btn" data-view="accounts">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
      <span>Tài khoản</span>
    </button>
    <button type="button" class="bnav-btn" data-view="automation">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
      <span>Tự động</span>
    </button>
    <button type="button" class="bnav-btn" data-view="settings">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>
      <span>Cấu hình</span>
    </button>
    <button type="button" class="bnav-btn" data-view="logs">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>
      <span>Nhật ký</span>
    </button>
  </nav>
</div>

<!-- Account Add / Edit Modal -->
<div id="accModal" class="modal-bg hide" role="dialog" aria-modal="true" aria-labelledby="accModalTitle">
  <form id="accForm" class="modal" autocomplete="off">
    <div class="modal-h">
      <h2 id="accModalTitle">Thêm tài khoản</h2>
      <button type="button" class="ghost sm icon-btn" data-close-modal="accModal" aria-label="Đóng">✕</button>
    </div>
    <div class="modal-b">
      <div id="accModalErr" class="modal-err hide" role="alert"></div>

      <div class="fgrid2">
        <div class="field">
          <label for="mName">Tên tài khoản *</label>
          <input id="mName" type="text" placeholder="vd: Acc1" required>
        </div>
        <div class="field">
          <label for="mStatus">Trạng thái</label>
          <select id="mStatus">
            <option value="online">online</option>
            <option value="idle">idle</option>
            <option value="dnd">dnd</option>
            <option value="invisible">invisible</option>
          </select>
        </div>
      </div>

      <div class="field">
        <label for="mToken">
          <span id="mTokenLabel">Token Discord *</span>
          <span id="mTokenMaskHint" class="mono xs muted hide"></span>
        </label>
        <div class="pw-wrap">
          <input id="mToken" class="mono" type="password" placeholder="Dán token Discord">
          <button type="button" class="pw-eye" data-toggle-pw="mToken" aria-label="Hiện/ẩn token"></button>
        </div>
        <div id="mTokenHelp" class="hint">Token không bị xóa nếu lưu lỗi để bạn chỉnh lại dễ dàng.</div>
      </div>

      <div class="fgrid2">
        <div class="field">
          <label for="mGuild">Guild ID</label>
          <input id="mGuild" class="mono" type="text" placeholder="Để trống = mặc định">
        </div>
        <div class="field">
          <label for="mChan">Voice Channel ID</label>
          <input id="mChan" class="mono" type="text" placeholder="Để trống = mặc định">
        </div>
      </div>

      <div class="fgrid2">
        <div class="field">
          <label for="mSlots">Game Slots (1–5)</label>
          <input id="mSlots" class="mono" type="number" min="1" max="5" value="3">
        </div>
        <div class="field">
          <label for="mRotate">Đổi game mỗi (giờ)</label>
          <input id="mRotate" class="mono" type="number" min="1" max="168" value="6">
        </div>
      </div>

      <div class="field">
        <label>Tùy chọn Voice &amp; Farm</label>
        <div class="switch-grid">
          <label class="switch"><input id="mMute" type="checkbox" checked><span class="small">Self Mute</span></label>
          <label class="switch"><input id="mDeaf" type="checkbox" checked><span class="small">Self Deaf</span></label>
          <label class="switch"><input id="mVideo" type="checkbox"><span class="small">Self Video</span></label>
          <label class="switch"><input id="mStream" type="checkbox" checked><span class="small">Bật LIVE</span></label>
          <label class="switch"><input id="mFarm" type="checkbox" checked><span class="small">Farm Game</span></label>
        </div>
      </div>

      <div class="field">
        <label for="mProxy">
          <span>Proxy (tùy chọn)</span>
          <span id="mProxyMaskHint" class="mono xs muted hide"></span>
        </label>
        <div class="proxy-row">
          <input id="mProxy" class="mono" type="text" placeholder="http://user:pass@host:port hoặc socks5://host:port">
          <button type="button" id="btnTestProxy" class="sec sm">Test Proxy</button>
          <button type="button" id="btnClearProxy" class="err sm hide">Xóa proxy</button>
        </div>
        <div id="mProxyHelp" class="hint">Hỗ trợ http://, https://, socks5://. Để trống khi sửa để giữ nguyên proxy cũ.</div>
        <div id="mProxyRes" class="proxy-res hide"></div>
      </div>
    </div>
    <div class="modal-f">
      <button type="button" class="sec" data-close-modal="accModal">Hủy</button>
      <button type="submit" id="btnSaveAcc" class="ok">Lưu tài khoản</button>
    </div>
  </form>
</div>

<!-- Pause Inline Modal -->
<div id="pauseModal" class="modal-bg hide" role="dialog" aria-modal="true" aria-labelledby="pauseModalTitle">
  <form id="pauseForm" class="modal sm">
    <div class="modal-h">
      <h2 id="pauseModalTitle">Tạm ngắt tài khoản</h2>
      <button type="button" class="ghost sm icon-btn" data-close-modal="pauseModal" aria-label="Đóng">✕</button>
    </div>
    <div class="modal-b">
      <div id="pauseDesc" class="small muted" style="margin-bottom:10px"></div>
      <div class="preset-row">
        <button type="button" class="sec sm" data-preset-min="15">15p</button>
        <button type="button" class="sec sm" data-preset-min="30">30p</button>
        <button type="button" class="sec sm" data-preset-min="60">60p</button>
        <button type="button" class="sec sm" data-preset-min="120">2 giờ</button>
        <button type="button" class="sec sm" data-preset-min="0">Vô hạn</button>
      </div>
      <div class="field">
        <label for="pauseMinutes">Số phút (0 = ngắt tới khi bấm Resume)</label>
        <input id="pauseMinutes" class="mono" type="number" min="0" max="10080" value="60">
      </div>
    </div>
    <div class="modal-f">
      <button type="button" class="sec" data-close-modal="pauseModal">Hủy</button>
      <button type="submit" id="btnConfirmPause" class="warn">Tạm ngắt</button>
    </div>
  </form>
</div>

<!-- Inline Confirm Modal -->
<div id="confirmModal" class="modal-bg hide" role="dialog" aria-modal="true" aria-labelledby="confirmTitle">
  <div class="modal sm">
    <div class="modal-h">
      <h2 id="confirmTitle">Xác nhận</h2>
      <button type="button" class="ghost sm icon-btn" data-close-modal="confirmModal" aria-label="Đóng">✕</button>
    </div>
    <div class="modal-b">
      <div id="confirmMsg" style="font-size:13px;line-height:1.5"></div>
    </div>
    <div class="modal-f">
      <button type="button" class="sec" data-close-modal="confirmModal">Hủy</button>
      <button type="button" id="btnConfirmOk" class="err-solid">Xác nhận</button>
    </div>
  </div>
</div>

<!-- Toast Container -->
<div id="toastWrap" class="toast-wrap" aria-live="polite"></div>

<script>
(function() {
  "use strict";

  var KEY_AUTH = "dvf_auth_token";
  var KEY_VIEW = "dvf_acc_view";

  var VIEW_TITLES = {
    overview: "Tổng quan",
    accounts: "Tài khoản",
    automation: "Tự động hóa",
    settings: "Cấu hình",
    logs: "Nhật ký"
  };

  var state = {
    setupInfo: null,
    status: null,
    accounts: [],
    logs: [],
    defaults: {},
    view: "overview",
    accFilter: "all",
    accViewMode: loadViewMode(),
    pollTimer: null,
    polling: false,
    editingOriginalName: null,
    editingHasProxy: false,
    proxyCleared: false,
    pauseTarget: null,
    confirmAction: null,
    autoDirty: false,
    defDirty: false,
    lastTagSet: ""
  };

  var EYE_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    var map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function(c) { return map[c]; });
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      var keys = Object.keys(attrs);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        var v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === "class") node.className = v;
        else if (k === "text") node.textContent = v;
        else if (k === "title") node.title = v;
        else if (k === "disabled") node.disabled = Boolean(v);
        else node.setAttribute(k, v === true ? "" : String(v));
      }
    }
    if (children) {
      for (var j = 0; j < children.length; j++) {
        var ch = children[j];
        if (ch === null || ch === undefined || ch === false) continue;
        if (typeof ch === "string" || typeof ch === "number") {
          node.appendChild(document.createTextNode(String(ch)));
        } else {
          node.appendChild(ch);
        }
      }
    }
    return node;
  }

  function loadViewMode() {
    try {
      var v = localStorage.getItem(KEY_VIEW);
      if (v === "list" || v === "grid" || v === "compact") return v;
    } catch (_) {}
    return "list";
  }

  function saveViewMode(mode) {
    state.accViewMode = mode;
    try { localStorage.setItem(KEY_VIEW, mode); } catch (_) {}
  }

  function getAuthToken() {
    try {
      return sessionStorage.getItem(KEY_AUTH) || localStorage.getItem(KEY_AUTH) || "";
    } catch (_) {
      return "";
    }
  }

  function setAuthToken(token, remember) {
    clearAuthToken();
    if (!token) return;
    try {
      if (remember) localStorage.setItem(KEY_AUTH, token);
      else sessionStorage.setItem(KEY_AUTH, token);
    } catch (_) {}
  }

  function updateStoredAuthToken(newToken) {
    try {
      if (localStorage.getItem(KEY_AUTH) !== null) {
        localStorage.setItem(KEY_AUTH, newToken);
      } else {
        sessionStorage.setItem(KEY_AUTH, newToken);
      }
    } catch (_) {}
  }

  function clearAuthToken() {
    try { localStorage.removeItem(KEY_AUTH); } catch (_) {}
    try { sessionStorage.removeItem(KEY_AUTH); } catch (_) {}
  }

  function toast(msg, tone) {
    var wrap = $("toastWrap");
    var t = el("div", { class: "toast " + (tone || "info"), role: "status" }, [
      el("span", { text: String(msg || "") }),
      el("button", { type: "button", class: "toast-close", "aria-label": "Đóng thông báo", text: "×" })
    ]);
    t.querySelector("button").addEventListener("click", function() { t.remove(); });
    wrap.appendChild(t);
    while (wrap.children.length > 5) wrap.firstChild.remove();
    setTimeout(function() { if (t.parentNode) t.remove(); }, tone === "err" ? 5500 : 3400);
  }

  function fmtSec(sec) {
    var n = Math.max(0, Math.floor(Number(sec) || 0));
    if (n <= 0) return "Sắp gửi...";
    var h = Math.floor(n / 3600);
    var m = Math.floor((n % 3600) / 60);
    var s = n % 60;
    if (h > 0) return h + "h " + m + "p " + (s < 10 ? "0" : "") + s + "s";
    return m + "p " + (s < 10 ? "0" : "") + s + "s";
  }

  function fmtUptime(sec) {
    var n = Math.max(0, Math.floor(Number(sec) || 0));
    var d = Math.floor(n / 86400);
    var h = Math.floor((n % 86400) / 3600);
    var m = Math.floor((n % 3600) / 60);
    var s = n % 60;
    if (d > 0) return d + "d " + h + "h " + m + "m";
    if (h > 0) return h + "h " + m + "m " + s + "s";
    if (m > 0) return m + "m " + s + "s";
    return s + "s";
  }

  function initPasswordToggles() {
    var btns = document.querySelectorAll("button[data-toggle-pw]");
    for (var i = 0; i < btns.length; i++) {
      btns[i].innerHTML = EYE_OPEN;
      btns[i].addEventListener("click", function() {
        var id = this.getAttribute("data-toggle-pw");
        var inp = $(id);
        if (!inp) return;
        var show = inp.type === "password";
        inp.type = show ? "text" : "password";
        this.innerHTML = show ? EYE_OFF : EYE_OPEN;
      });
    }
  }

  function showScreen(name) {
    $("loadingScreen").classList.toggle("hide", name !== "loading");
    $("setupScreen").classList.toggle("hide", name !== "setup");
    $("loginScreen").classList.toggle("hide", name !== "login");
    $("appShell").classList.toggle("hide", name !== "app");
  }

  function renderAuthMeta(containerId, info) {
    var box = $(containerId);
    box.textContent = "";
    if (!info) return;
    var bindText = info.bindPublic ? "PUBLIC (0.0.0.0)" : "LOCAL";
    box.appendChild(el("span", { class: "badge b-muted", text: "v" + (info.version || "2.1") }));
    box.appendChild(el("span", { class: "badge b-muted", text: info.platform || "node" }));
    box.appendChild(el("span", { class: "badge " + (info.bindPublic ? "b-warn" : "b-ok"), text: bindText }));
    if (info.host || info.port) {
      box.appendChild(el("span", { class: "badge b-muted", text: (info.host || "-") + ":" + (info.port || "-") }));
    }
  }

  function setConnState(mode, txt) {
    var dots = [$("sbDot"), $("mobDot")];
    for (var i = 0; i < dots.length; i++) {
      dots[i].classList.remove("on", "warn");
      if (mode === "on") dots[i].classList.add("on");
      else if (mode === "warn") dots[i].classList.add("warn");
    }
    $("sbConnTxt").textContent = txt;
  }

  async function apiReq(method, url, body, overrideToken) {
    var tok = overrideToken !== undefined ? overrideToken : getAuthToken();
    var headers = { "Content-Type": "application/json" };
    if (tok) headers["X-Auth-Token"] = tok;
    var res = await fetch(url, {
      method: method,
      headers: headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    var data = {};
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) {
      var err = new Error(data.error || data.message || ("HTTP " + res.status));
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function stopPolling() {
    if (state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
  }

  function startPolling() {
    stopPolling();
    state.pollTimer = setInterval(function() {
      if (!state.polling && getAuthToken()) refreshStatus(false);
    }, 3500);
  }

  function logout(msg) {
    stopPolling();
    clearAuthToken();
    state.status = null;
    state.accounts = [];
    state.logs = [];
    state.autoDirty = false;
    state.defDirty = false;
    closeAllModals();
    $("loginPw").value = "";
    if (msg) {
      $("loginErr").textContent = msg;
      $("loginErr").classList.remove("hide");
    } else {
      $("loginErr").classList.add("hide");
    }
    showScreen("login");
    $("loginPw").focus();
  }

  function isAccountError(a) {
    return Boolean(a.authFailed || a.invalidConfig || a.lastError);
  }

  function accountBorderClass(a) {
    if (a.authFailed || a.invalidConfig) return "is-err";
    if (a.paused) return "is-pause";
    if (a.inVoice) return "is-voice";
    return "is-off";
  }

  function buildStatusBadges(a) {
    var nodes = [];
    if (a.paused) {
      nodes.push(el("span", {
        class: "badge b-warn",
        text: "PAUSE" + (a.resumeInMins ? " " + a.resumeInMins + "p" : "")
      }));
    } else if (a.authFailed) {
      nodes.push(el("span", { class: "badge b-err", text: "LỖI TOKEN" }));
    } else if (a.invalidConfig) {
      nodes.push(el("span", { class: "badge b-err", text: "SAI CONFIG" }));
    } else if (a.stopped) {
      nodes.push(el("span", { class: "badge b-muted", text: "STOP" }));
    } else if (a.inVoice) {
      nodes.push(el("span", { class: "badge b-ok", text: "VOICE" }));
    } else {
      nodes.push(el("span", { class: "badge b-warn", text: "CHỜ VOICE" }));
    }
    if (a.streaming) nodes.push(el("span", { class: "badge b-live", text: "LIVE" }));
    if (a.watching) nodes.push(el("span", { class: "badge b-eye", text: "+EYE" }));
    if (a.proxyMasked || a.hasProxy) {
      nodes.push(el("span", { class: "badge b-proxy", text: "PROXY", title: a.proxyMasked || "Đã gắn proxy" }));
    }
    return nodes;
  }

  function switchView(view) {
    if (!VIEW_TITLES[view]) view = "overview";
    state.view = view;
    var views = Object.keys(VIEW_TITLES);
    for (var i = 0; i < views.length; i++) {
      var v = views[i];
      $("view-" + v).classList.toggle("hide", v !== view);
    }
    var navBtns = document.querySelectorAll("[data-view]");
    for (var j = 0; j < navBtns.length; j++) {
      var active = navBtns[j].getAttribute("data-view") === view;
      navBtns[j].classList.toggle("active", active);
      if (active) navBtns[j].setAttribute("aria-current", "page");
      else navBtns[j].removeAttribute("aria-current");
    }
    $("mobTitle").textContent = VIEW_TITLES[view];
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function updateViewModeButtons() {
    var btns = document.querySelectorAll("[data-view-mode]");
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle("active", btns[i].getAttribute("data-view-mode") === state.accViewMode);
    }
  }

  function updateFilterChips() {
    var accs = state.accounts;
    var counts = { all: accs.length, voice: 0, live: 0, paused: 0, error: 0 };
    for (var i = 0; i < accs.length; i++) {
      var a = accs[i];
      if (a.inVoice) counts.voice++;
      if (a.streaming) counts.live++;
      if (a.paused) counts.paused++;
      if (isAccountError(a)) counts.error++;
    }
    var chips = document.querySelectorAll("#accChips .chip");
    for (var j = 0; j < chips.length; j++) {
      var f = chips[j].getAttribute("data-filter");
      chips[j].classList.toggle("active", f === state.accFilter);
      var cntEl = chips[j].querySelector("[data-fc]");
      if (cntEl) cntEl.textContent = String(counts[f] || 0);
    }

    var navAcc = $("navAccCnt");
    navAcc.textContent = String(accs.length);
    navAcc.className = "nav-count" + (counts.error > 0 ? " err" : (counts.voice > 0 ? " ok" : ""));
  }

  function getFilteredAccounts() {
    var q = ($("accSearch").value || "").trim().toLowerCase();
    var flt = state.accFilter;
    return state.accounts.filter(function(a) {
      if (flt === "voice" && !a.inVoice) return false;
      if (flt === "live" && !a.streaming) return false;
      if (flt === "paused" && !a.paused) return false;
      if (flt === "error" && !isAccountError(a)) return false;
      if (!q) return true;
      var hay = [
        a.name, a.username, a.userId, a.guildId, a.channelId,
        a.tokenMask, a.proxyMasked, a.activity,
        Array.isArray(a.games) ? a.games.join(" ") : ""
      ].join(" ").toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }

  function makeActionBtn(label, cls, act, name, title) {
    return el("button", {
      type: "button",
      class: cls + " sm",
      "data-act": act,
      "data-name": name,
      title: title || label,
      text: label
    });
  }

  function buildAccActions(a, compact) {
    var name = a.name;
    var items = [];
    if (a.paused) {
      items.push(makeActionBtn("Resume", "ok", "resume", name));
    } else {
      items.push(makeActionBtn("Pause", "warn", "pause", name));
    }
    if (!a.paused && !a.stopped) {
      items.push(makeActionBtn("Rejoin", "sec", "rejoin", name));
      items.push(makeActionBtn("Stop", "sec", "stop", name));
    } else if (a.stopped && !a.paused) {
      items.push(makeActionBtn("Start", "ok", "start", name));
    }
    items.push(makeActionBtn(compact ? "Chk" : "Check", "sec", "check", name, "Kiểm tra token"));
    items.push(makeActionBtn(compact ? "Sửa" : "Edit", "sec", "edit", name, "Chỉnh sửa cấu hình"));
    items.push(makeActionBtn(compact ? "Xóa" : "Delete", "err", "del", name, "Xóa tài khoản"));
    return items;
  }

  function renderAccounts() {
    updateFilterChips();
    updateViewModeButtons();
    var box = $("accContainer");
    box.textContent = "";
    $("accPageTitle").textContent = "Tài khoản (" + state.accounts.length + ")";

    var list = getFilteredAccounts();
    $("accShownInfo").textContent = "Hiển thị " + list.length + " / " + state.accounts.length;

    if (list.length === 0) {
      var msg = state.accounts.length === 0
        ? 'Chưa có tài khoản nào. Bấm "+ Thêm tài khoản" để bắt đầu.'
        : "Không có tài khoản nào khớp bộ lọc hiện tại.";
      box.appendChild(el("div", { class: "empty-box", text: msg }));
      return;
    }

    if (state.accViewMode === "grid") {
      var grid = el("div", { class: "acc-grid" });
      for (var i = 0; i < list.length; i++) {
        var g = list[i];
        var stClass = "st-" + (g.status || "online");
        var headLeft = el("div", { class: "acc-title" }, [
          el("span", { class: "status-dot " + stClass, title: g.status || "online" }),
          el("span", { class: "acc-name", text: g.name }),
          g.username ? el("span", { class: "small muted", text: "@" + g.username }) : null
        ]);
        var badgeRow = el("div", { style: "display:flex;gap:5px;flex-wrap:wrap" }, buildStatusBadges(g));
        var kv = el("dl", { class: "acc-kv" }, [
          el("dt", { text: "Hoạt động" }),
          el("dd", { text: g.activity || (g.farmGameTime ? "Đang chọn game..." : "Tắt game") }),
          el("dt", { text: "Guild / Kênh" }),
          el("dd", { class: "mono", text: (g.guildId || "-") + " / " + (g.channelId || "-") }),
          el("dt", { text: "Token" }),
          el("dd", { class: "mono", text: g.tokenMask || "-" }),
          el("dt", { text: "Proxy" }),
          el("dd", { class: "mono", text: g.proxyMasked || (g.hasProxy ? "Đã gắn" : "Trực tiếp") }),
          el("dt", { text: "Farm / Servers" }),
          el("dd", { class: "mono", text: Number(g.farmHours || 0).toFixed(1) + "h · " + (g.guildsCount || 0) + " sv" })
        ]);
        var card = el("div", { class: "acc-card " + accountBorderClass(g) }, [
          headLeft,
          badgeRow,
          kv,
          g.lastError ? el("div", { class: "xs", style: "color:#ff8589", text: String(g.lastError) }) : null,
          el("div", { class: "acc-acts" }, buildAccActions(g, false))
        ]);
        grid.appendChild(card);
      }
      box.appendChild(grid);
      return;
    }

    if (state.accViewMode === "compact") {
      var wrap = el("div", { class: "table-wrap" });
      var tbl = el("table", { class: "acc-tbl" });
      tbl.appendChild(el("thead", null, [
        el("tr", null, [
          el("th", { text: "Tài khoản" }),
          el("th", { text: "Trạng thái" }),
          el("th", { text: "Game / Farm" }),
          el("th", { text: "Token / Proxy" }),
          el("th", { text: "SV" }),
          el("th", { style: "text-align:right", text: "Thao tác" })
        ])
      ]));
      var tbody = el("tbody");
      for (var k = 0; k < list.length; k++) {
        var c = list[k];
        var tr = el("tr", null, [
          el("td", null, [
            el("div", { style: "display:flex;align-items:center;gap:6px" }, [
              el("span", { class: "status-dot st-" + (c.status || "online") }),
              el("strong", { text: c.name }),
              c.username ? el("span", { class: "xs muted", text: "@" + c.username }) : null
            ])
          ]),
          el("td", null, [el("div", { style: "display:flex;gap:4px;flex-wrap:wrap" }, buildStatusBadges(c))]),
          el("td", { style: "max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap", text: c.activity || "-" }),
          el("td", { class: "mono xs muted" }, [
            el("div", { text: c.tokenMask || "-" }),
            (c.proxyMasked || c.hasProxy) ? el("div", { style: "color:#a4adff", text: c.proxyMasked || "proxy" }) : null
          ]),
          el("td", { class: "mono", text: String(c.guildsCount || 0) }),
          el("td", null, [el("div", { class: "tbl-acts" }, buildAccActions(c, true))])
        ]);
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);
      wrap.appendChild(tbl);
      box.appendChild(wrap);
      return;
    }

    // Default: List view
    var listEl = el("div", { class: "acc-list" });
    for (var m = 0; m < list.length; m++) {
      var a = list[m];
      var titleChildren = [
        el("span", { class: "status-dot st-" + (a.status || "online"), title: a.status || "online" }),
        el("span", { class: "acc-name", text: a.name }),
        a.username ? el("span", { class: "small muted", text: "@" + a.username }) : null
      ].concat(buildStatusBadges(a));

      var metaChildren = [
        el("span", { text: a.activity || (a.farmGameTime ? "Đang chọn game..." : "Tắt game") }),
        el("span", { class: "mono", text: a.tokenMask || "-" }),
        el("span", { class: "mono", text: (a.guildsCount || 0) + " sv" }),
        (a.channelId) ? el("span", { class: "mono", text: "CH:" + a.channelId }) : null,
        (a.proxyMasked || a.hasProxy) ? el("span", { class: "mono", style: "color:#a4adff", text: "PX:" + (a.proxyMasked || "ON") }) : null
      ];

      var row = el("div", { class: "acc-row " + accountBorderClass(a) }, [
        el("div", { class: "acc-main" }, [
          el("div", { class: "acc-title" }, titleChildren),
          el("div", { class: "acc-meta" }, metaChildren),
          a.lastError ? el("div", { class: "xs", style: "color:#ff8589;margin-top:4px", text: String(a.lastError) }) : null
        ]),
        el("div", { class: "acc-acts" }, buildAccActions(a, false))
      ]);
      listEl.appendChild(row);
    }
    box.appendChild(listEl);
  }

  function tagToneClass(tag) {
    var t = String(tag || "").toUpperCase();
    if (t.indexOf("ERR") !== -1 || t.indexOf("FAIL") !== -1) return "t-err";
    if (t.indexOf("WARN") !== -1 || t.indexOf("PROXY") !== -1) return "t-warn";
    if (t === "WEB" || t === "SYS") return "t-ok";
    return "";
  }

  function renderLogEntries(box, items, autoScroll) {
    var atBottom = (box.scrollHeight - box.scrollTop - box.clientHeight) < 40;
    box.textContent = "";
    if (!items || items.length === 0) {
      box.appendChild(el("div", { class: "muted small", text: "Không có log nào phù hợp." }));
      return;
    }
    var frag = document.createDocumentFragment();
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var tClass = tagToneClass(item.tag);
      var msgText = String(item.msg || "");
      var row = el("div", { class: "log-line" }, [
        el("span", { class: "log-ts", text: String(item.ts || "") }),
        el("span", { class: "log-tag " + tClass, text: "[" + String(item.tag || "SYS") + "]" }),
        el("span", { class: "log-msg", text: msgText })
      ]);
      frag.appendChild(row);
    }
    box.appendChild(frag);
    if (autoScroll && atBottom) box.scrollTop = box.scrollHeight;
  }

  function syncLogTagDropdown() {
    var sel = $("logTag");
    var tagsObj = {};
    for (var i = 0; i < state.logs.length; i++) {
      var t = String(state.logs[i].tag || "");
      if (t) tagsObj[t] = true;
    }
    var tags = Object.keys(tagsObj).sort();
    var sig = tags.join("\\u0001");
    if (sig === state.lastTagSet) return;
    state.lastTagSet = sig;
    var cur = sel.value || "ALL";
    sel.textContent = "";
    sel.appendChild(el("option", { value: "ALL", text: "Tất cả tag" }));
    for (var j = 0; j < tags.length; j++) {
      sel.appendChild(el("option", { value: tags[j], text: tags[j] }));
    }
    sel.value = tagsObj[cur] ? cur : "ALL";
  }

  function getFilteredLogs() {
    var tag = $("logTag").value || "ALL";
    var q = ($("logSearch").value || "").trim().toLowerCase();
    return state.logs.filter(function(item) {
      if (tag !== "ALL" && String(item.tag || "") !== tag) return false;
      if (!q) return true;
      var s = (String(item.ts || "") + " " + String(item.tag || "") + " " + String(item.msg || "")).toLowerCase();
      return s.indexOf(q) !== -1;
    });
  }

  function renderLogs() {
    syncLogTagDropdown();
    var filtered = getFilteredLogs();
    $("logMeta").textContent = "Hiển thị " + filtered.length + " / " + state.logs.length + " dòng";
    $("navLogCnt").textContent = String(state.logs.length);
    renderLogEntries($("logBox"), filtered, $("logAutoScroll").checked);
  }

  function renderOverview(d) {
    var accs = state.accounts;
    var voiceCnt = 0;
    var liveCnt = 0;
    var eyeCnt = 0;
    var farmCnt = 0;
    var farmHours = 0;
    var pauseCnt = 0;
    var errCnt = 0;
    var waitingCnt = 0;

    for (var i = 0; i < accs.length; i++) {
      var a = accs[i];
      if (a.inVoice) voiceCnt++;
      else if (!a.paused && !a.stopped && !a.authFailed && !a.invalidConfig) waitingCnt++;
      if (a.streaming) liveCnt++;
      if (a.watching) eyeCnt++;
      if (a.farmGameTime && !a.paused && !a.stopped) farmCnt++;
      farmHours += Number(a.farmHours || 0);
      if (a.paused) pauseCnt++;
      if (isAccountError(a)) errCnt++;
    }

    var dc = d.deadChat || {};
    var stats = d.stats || {};
    var web = d.web || {};

    $("stTotal").textContent = String(accs.length);
    $("stTotalSub").textContent = (accs.length - pauseCnt - errCnt) + " sẵn sàng";
    $("stVoice").textContent = String(voiceCnt);
    $("stVoiceSub").textContent = waitingCnt + " đang chờ";
    $("stLive").textContent = String(liveCnt);
    $("stEyeSub").textContent = eyeCnt + " mắt xem";
    $("stFarm").textContent = String(farmCnt);
    $("stFarmSub").textContent = farmHours.toFixed(1) + "h phiên này";
    $("stCatalog").textContent = String(d.catalogCount || 0);

    var dcDot = $("stDeadDot");
    dcDot.className = "stat-dot" + (dc.enabled ? " cyan" : "");
    $("stDead").textContent = dc.enabled ? fmtSec(d.deadChatRemainingSec) : "TẮT";
    $("stDeadSub").textContent = (stats.deadChatRounds || 0) + " đợt đã gửi";

    $("stUptime").textContent = fmtUptime(d.uptimeSec || 0);
    $("stMsgSub").textContent = (stats.messagesSeen || 0) + " tin đã thấy";

    var plat = d.platform || (state.setupInfo && state.setupInfo.platform) || "-";
    var hostPort = (web.host || "-") + ":" + (web.port || "-");
    $("stPlatform").textContent = plat;
    $("stHost").textContent = hostPort;

    $("sumVoice").textContent = String(voiceCnt);
    $("sumLive").textContent = String(liveCnt);
    $("sumPause").textContent = String(pauseCnt);
    $("sumErr").textContent = String(errCnt);

    $("ovUpdated").textContent = "Cập nhật lúc " + new Date().toLocaleTimeString() + " · v" + (d.version || "2.1");

    // Mini summary list prioritizing errors, then paused, then active
    var ranked = accs.slice().sort(function(x, y) {
      function score(it) {
        if (isAccountError(it)) return 0;
        if (it.paused) return 1;
        if (it.stopped) return 2;
        if (!it.inVoice) return 3;
        return 4;
      }
      return score(x) - score(y);
    }).slice(0, 6);

    var mini = $("ovMiniList");
    mini.textContent = "";
    if (ranked.length === 0) {
      mini.appendChild(el("div", { class: "small muted", text: "Chưa có tài khoản nào được cấu hình." }));
    } else {
      for (var j = 0; j < ranked.length; j++) {
        var r = ranked[j];
        var right = [];
        if (r.paused) right.push(el("span", { class: "badge b-warn", text: "PAUSE" }));
        else if (isAccountError(r)) right.push(el("span", { class: "badge b-err", text: "LỖI" }));
        else if (r.streaming) right.push(el("span", { class: "badge b-live", text: "LIVE" }));
        else if (r.inVoice) right.push(el("span", { class: "badge b-ok", text: "VOICE" }));
        else if (r.stopped) right.push(el("span", { class: "badge b-muted", text: "STOP" }));
        else right.push(el("span", { class: "badge b-warn", text: "CHỜ" }));
        mini.appendChild(el("div", { class: "mini-row" }, [
          el("div", { class: "mini-row-l" }, [
            el("span", { class: "status-dot st-" + (r.status || "online") }),
            el("span", { class: "mini-row-name", text: r.name }),
            r.username ? el("span", { class: "xs muted", text: "@" + r.username }) : null
          ]),
          el("div", { style: "display:flex;gap:4px;align-items:center;flex-shrink:0" }, right)
        ]));
      }
    }

    var recent = state.logs.slice(-10);
    renderLogEntries($("ovLogBox"), recent, true);
  }

  function renderAutomationAndSettings(d, forceInputs) {
    var watch = d.watch || {};
    var dc = d.deadChat || {};
    var stats = d.stats || {};
    var web = d.web || {};
    var defs = d.defaults || {};

    var anyAutoOn = Boolean(watch.enabled || dc.enabled);
    var autoDot = $("navAutoDot");
    autoDot.classList.toggle("hide", !anyAutoOn);
    autoDot.className = "nav-count" + (anyAutoOn ? " ok" : " hide");

    $("wStatusBadge").textContent = watch.enabled ? ("Đang bật · " + (watch.userId || "chưa có ID")) : "Đang tắt";
    $("wStatusBadge").className = "badge " + (watch.enabled ? "b-ok" : "b-muted");

    var pill = $("dTimerPill");
    if (dc.enabled) {
      pill.textContent = fmtSec(d.deadChatRemainingSec) + " · " + (stats.deadChatRounds || 0) + " đợt";
      pill.className = "dead-pill";
    } else {
      pill.textContent = "Đang tắt (" + (stats.deadChatRounds || 0) + " đợt)";
      pill.className = "dead-pill off";
    }

    var autoFocused = document.activeElement && $("view-automation").contains(document.activeElement);
    if (forceInputs || (!state.autoDirty && !autoFocused)) {
      $("wEn").checked = Boolean(watch.enabled);
      $("wFol").checked = watch.follow !== false;
      $("wUid").value = watch.userId || "";
      $("dEn").checked = Boolean(dc.enabled);
      $("dChan").value = dc.channelId || "";
      $("dMsg").value = dc.message || "Sever Dead chat rồi à";
      $("dMin").value = dc.intervalMinutes || 30;
      $("dStagger").value = dc.staggerMs || 350;
      $("dIgnoreBots").checked = dc.ignoreBots !== false;
      if (forceInputs) state.autoDirty = false;
    }

    var defFocused = document.activeElement && $("defaultsForm").contains(document.activeElement);
    if (forceInputs || (!state.defDirty && !defFocused)) {
      $("defGuild").value = defs.guildId || "";
      $("defChan").value = defs.channelId || "";
      $("defStatus").value = defs.status || "online";
      $("defSlots").value = defs.gameSlots || 3;
      $("defRotate").value = defs.rotateGameHours || 6;
      $("defMute").checked = defs.selfMute !== false;
      $("defDeaf").checked = defs.selfDeaf !== false;
      $("defVideo").checked = Boolean(defs.selfVideo);
      $("defStream").checked = defs.stream !== false;
      $("defFarm").checked = defs.farmGameTime !== false;
      if (forceInputs) {
        state.defDirty = false;
        $("defDirtyNote").textContent = "Đồng bộ với server";
      }
    }

    var bindPublic = web.bindPublic !== undefined ? Boolean(web.bindPublic) : (web.host === "0.0.0.0" || web.host === "::");
    $("sbVer").textContent = "v" + (d.version || "2.1");
    $("sbHost").textContent = (web.host || "-") + ":" + (web.port || "-");
    $("infoVersion").textContent = "v" + (d.version || "2.1");
    $("infoPlatform").textContent = d.platform || "-";
    $("infoHostPort").textContent = (web.host || "-") + ":" + (web.port || "-");
    $("infoBindMode").textContent = bindPublic ? "Public (0.0.0.0 — mạng ngoài/LAN)" : "Localhost (chỉ nội bộ máy này)";
    $("infoBindBadge").textContent = bindPublic ? "PUBLIC" : "LOCAL";
    $("infoBindBadge").className = "badge " + (bindPublic ? "b-warn" : "b-ok");
    $("infoUptime").textContent = fmtUptime(d.uptimeSec || 0);
    $("infoCatalog").textContent = (d.catalogCount || 0) + " game";
    $("infoRounds").textContent = String(stats.deadChatRounds || 0);
    $("infoMsgs").textContent = String(stats.messagesSeen || 0);
  }

  async function refreshStatus(forceInputs) {
    if (state.polling) return;
    state.polling = true;
    try {
      var d = await apiReq("GET", "/api/status");
      state.status = d;
      state.accounts = Array.isArray(d.accounts) ? d.accounts : [];
      state.logs = Array.isArray(d.logs) ? d.logs : [];
      state.defaults = d.defaults || {};
      setConnState("on", "Đã kết nối · " + state.accounts.length + " acc");
      renderOverview(d);
      renderAccounts();
      renderAutomationAndSettings(d, Boolean(forceInputs));
      renderLogs();
    } catch (e) {
      if (e.status === 401) {
        logout("Phiên đăng nhập không hợp lệ hoặc mật khẩu đã thay đổi.");
      } else if (e.status === 429) {
        setConnState("warn", "Bị giới hạn tốc độ (429)");
        toast(e.message, "warn");
      } else {
        setConnState("", "Mất kết nối server");
      }
    } finally {
      state.polling = false;
    }
  }

  async function postAction(url, body, okFallback) {
    try {
      var d = await apiReq("POST", url, body || {});
      toast(d.message || okFallback || "Thành công", "ok");
      await refreshStatus(false);
      return d;
    } catch (e) {
      if (e.status === 401) {
        logout("Mật khẩu hết hạn hoặc sai. Vui lòng đăng nhập lại.");
      } else {
        toast(e.message, "err");
      }
      return null;
    }
  }

  // Modal helpers
  function openModal(id) {
    $(id).classList.remove("hide");
  }

  function closeModal(id) {
    $(id).classList.add("hide");
    if (id === "pauseModal") state.pauseTarget = null;
    if (id === "confirmModal") state.confirmAction = null;
  }

  function closeAllModals() {
    closeModal("accModal");
    closeModal("pauseModal");
    closeModal("confirmModal");
  }

  function openConfirm(title, message, confirmLabel, confirmCls, onOk) {
    $("confirmTitle").textContent = title;
    $("confirmMsg").textContent = message;
    var okBtn = $("btnConfirmOk");
    okBtn.textContent = confirmLabel || "Xác nhận";
    okBtn.className = confirmCls || "err-solid";
    state.confirmAction = onOk;
    openModal("confirmModal");
    okBtn.focus();
  }

  function openAccountModal(acc) {
    var defs = state.defaults || {};
    $("accModalErr").classList.add("hide");
    $("mProxyRes").classList.add("hide");
    state.proxyCleared = false;

    if (acc) {
      state.editingOriginalName = acc.name;
      state.editingHasProxy = Boolean(acc.hasProxy || acc.proxyMasked);
      $("accModalTitle").textContent = "Sửa tài khoản: " + acc.name;
      $("btnSaveAcc").textContent = "Cập nhật tài khoản";
      $("mName").value = acc.name || "";
      $("mStatus").value = acc.status || defs.status || "online";
      $("mToken").value = "";
      $("mToken").required = false;
      $("mTokenLabel").textContent = "Token Discord (để trống = giữ nguyên)";
      $("mToken").placeholder = "Để trống để giữ token cũ";
      $("mTokenMaskHint").textContent = acc.tokenMask || "";
      $("mTokenMaskHint").classList.toggle("hide", !acc.tokenMask);
      $("mTokenHelp").textContent = "Để trống nếu chỉ đổi kênh, proxy hoặc cờ voice. Token không bị xóa khi lưu lỗi.";
      $("mGuild").value = acc.guildId || "";
      $("mChan").value = acc.channelId || "";
      $("mSlots").value = acc.gameSlots || defs.gameSlots || 3;
      $("mRotate").value = acc.rotateGameHours || defs.rotateGameHours || 6;
      $("mMute").checked = acc.selfMute !== undefined ? Boolean(acc.selfMute) : (defs.selfMute !== false);
      $("mDeaf").checked = acc.selfDeaf !== undefined ? Boolean(acc.selfDeaf) : (defs.selfDeaf !== false);
      $("mVideo").checked = acc.selfVideo !== undefined ? Boolean(acc.selfVideo) : Boolean(defs.selfVideo);
      $("mStream").checked = acc.stream !== undefined ? Boolean(acc.stream) : (defs.stream !== false);
      $("mFarm").checked = acc.farmGameTime !== undefined ? Boolean(acc.farmGameTime) : (defs.farmGameTime !== false);
      $("mProxy").value = "";
      $("mProxyMaskHint").textContent = acc.proxyMasked ? ("Hiện tại: " + acc.proxyMasked) : (acc.hasProxy ? "Đang bật proxy" : "");
      $("mProxyMaskHint").classList.toggle("hide", !state.editingHasProxy);
      $("btnClearProxy").classList.toggle("hide", !state.editingHasProxy);
      $("mProxyHelp").textContent = state.editingHasProxy
        ? 'Để trống để giữ proxy hiện tại, nhập URL mới để thay, hoặc bấm "Xóa proxy".'
        : "Hỗ trợ http://, https://, socks5:// (tùy chọn).";
    } else {
      state.editingOriginalName = null;
      state.editingHasProxy = false;
      $("accModalTitle").textContent = "Thêm tài khoản mới";
      $("btnSaveAcc").textContent = "Lưu & Chạy";
      $("mName").value = "";
      $("mStatus").value = defs.status || "online";
      $("mToken").value = "";
      $("mToken").required = true;
      $("mTokenLabel").textContent = "Token Discord *";
      $("mToken").placeholder = "Dán token Discord";
      $("mTokenMaskHint").classList.add("hide");
      $("mTokenHelp").textContent = "Token chỉ bị xóa sau khi server xác nhận lưu thành công.";
      $("mGuild").value = "";
      $("mChan").value = "";
      $("mSlots").value = defs.gameSlots || 3;
      $("mRotate").value = defs.rotateGameHours || 6;
      $("mMute").checked = defs.selfMute !== false;
      $("mDeaf").checked = defs.selfDeaf !== false;
      $("mVideo").checked = Boolean(defs.selfVideo);
      $("mStream").checked = defs.stream !== false;
      $("mFarm").checked = defs.farmGameTime !== false;
      $("mProxy").value = "";
      $("mProxyMaskHint").classList.add("hide");
      $("btnClearProxy").classList.add("hide");
      $("mProxyHelp").textContent = "Hỗ trợ http://, https://, socks5:// (tùy chọn).";
    }

    $("mToken").type = "password";
    var tokenEyeBtn = document.querySelector('button[data-toggle-pw="mToken"]');
    if (tokenEyeBtn) tokenEyeBtn.innerHTML = EYE_OPEN;
    openModal("accModal");
    $("mName").focus();
  }

  function openPauseModal(name) {
    state.pauseTarget = name;
    $("pauseModalTitle").textContent = "Tạm ngắt " + name;
    $("pauseDesc").textContent = 'Chọn thời gian tạm rời voice và dừng farm cho tài khoản "' + name + '".';
    $("pauseMinutes").value = "60";
    openModal("pauseModal");
    $("pauseMinutes").focus();
  }

  function showModalError(id, msg) {
    var box = $(id);
    box.textContent = msg;
    box.classList.remove("hide");
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function(resolve, reject) {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand("copy");
        ta.remove();
        if (ok) resolve();
        else reject(new Error("Trình duyệt chặn sao chép."));
      } catch (e) {
        reject(e);
      }
    });
  }

  function formatLogsAsText(items) {
    var lines = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      lines.push("[" + (it.ts || "") + "] [" + (it.tag || "SYS") + "] " + (it.msg || ""));
    }
    return lines.join("\\n");
  }

  // Bootstrap flow
  async function boot() {
    showScreen("loading");
    $("loadingMsg").textContent = "Đang kiểm tra trạng thái server...";
    $("btnRetryInit").classList.add("hide");
    try {
      var info = await apiReq("GET", "/api/setup/status", undefined, "");
      state.setupInfo = info;
      if (info.setupRequired) {
        renderAuthMeta("setupMeta", info);
        var isLocal = Boolean(info.isLocalRequest);
        $("setupCodeField").classList.toggle("hide", isLocal);
        $("suCode").required = !isLocal;
        $("setupHint").textContent = isLocal
          ? "Bạn đang truy cập từ máy cục bộ. Đặt mật khẩu quản trị mới (>= 6 ký tự) để bắt đầu."
          : "Kết nối từ xa: cần nhập mã Setup Code in trên console server và đặt mật khẩu mới.";
        $("setupHint").className = "auth-note" + (isLocal ? "" : " warn");
        $("setupErr").classList.add("hide");
        showScreen("setup");
        (isLocal ? $("suPass") : $("suCode")).focus();
        return;
      }

      renderAuthMeta("loginMeta", info);
      var saved = getAuthToken();
      if (saved) {
        try {
          var d = await apiReq("GET", "/api/status", undefined, saved);
          state.status = d;
          state.accounts = Array.isArray(d.accounts) ? d.accounts : [];
          state.logs = Array.isArray(d.logs) ? d.logs : [];
          state.defaults = d.defaults || {};
          showScreen("app");
          setConnState("on", "Đã kết nối · " + state.accounts.length + " acc");
          renderOverview(d);
          renderAccounts();
          renderAutomationAndSettings(d, true);
          renderLogs();
          startPolling();
          return;
        } catch (e) {
          if (e.status === 401) clearAuthToken();
        }
      }
      showScreen("login");
      $("loginPw").focus();
    } catch (e) {
      $("loadingMsg").textContent = "Không kết nối được server: " + e.message;
      $("btnRetryInit").classList.remove("hide");
    }
  }

  // Event bindings
  $("btnRetryInit").addEventListener("click", boot);

  $("setupForm").addEventListener("submit", async function(e) {
    e.preventDefault();
    $("setupErr").classList.add("hide");
    var pw = $("suPass").value;
    var pw2 = $("suPass2").value;
    var setupCode = $("suCode").value.trim();
    if (!pw || pw.length < 6) return showModalError("setupErr", "Mật khẩu phải có tối thiểu 6 ký tự.");
    if (pw !== pw2) return showModalError("setupErr", "Hai mật khẩu xác nhận không khớp.");
    if (state.setupInfo && !state.setupInfo.isLocalRequest && !setupCode) {
      return showModalError("setupErr", "Vui lòng nhập Setup Code từ console server.");
    }
    var btn = $("btnSetupSubmit");
    btn.disabled = true;
    try {
      var body = {
        password: pw,
        guildId: $("suGuild").value.trim(),
        channelId: $("suChan").value.trim()
      };
      if (setupCode) body.setupCode = setupCode;
      await apiReq("POST", "/api/setup/init", body, "");
      setAuthToken(pw, true);
      $("suPass").value = "";
      $("suPass2").value = "";
      $("suCode").value = "";
      toast("Thiết lập hoàn tất!", "ok");
      showScreen("app");
      await refreshStatus(true);
      startPolling();
    } catch (err) {
      showModalError("setupErr", err.message);
    } finally {
      btn.disabled = false;
    }
  });

  $("loginForm").addEventListener("submit", async function(e) {
    e.preventDefault();
    $("loginErr").classList.add("hide");
    var pw = $("loginPw").value;
    var remember = $("loginRemember").checked;
    if (!pw) return showModalError("loginErr", "Vui lòng nhập mật khẩu.");
    var btn = $("btnLoginSubmit");
    btn.disabled = true;
    try {
      var d = await apiReq("GET", "/api/status", undefined, pw);
      setAuthToken(pw, remember);
      $("loginPw").value = "";
      state.status = d;
      state.accounts = Array.isArray(d.accounts) ? d.accounts : [];
      state.logs = Array.isArray(d.logs) ? d.logs : [];
      state.defaults = d.defaults || {};
      showScreen("app");
      setConnState("on", "Đã kết nối · " + state.accounts.length + " acc");
      renderOverview(d);
      renderAccounts();
      renderAutomationAndSettings(d, true);
      renderLogs();
      startPolling();
    } catch (err) {
      showModalError("loginErr", err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // Navigation buttons
  var navBtns = document.querySelectorAll("[data-view]");
  for (var i = 0; i < navBtns.length; i++) {
    navBtns[i].addEventListener("click", function() {
      switchView(this.getAttribute("data-view"));
    });
  }

  var gotoBtns = document.querySelectorAll("[data-goto]");
  for (var g = 0; g < gotoBtns.length; g++) {
    gotoBtns[g].addEventListener("click", function() {
      switchView(this.getAttribute("data-goto"));
    });
  }

  var gotoFilterBtns = document.querySelectorAll("[data-goto-filter]");
  for (var gf = 0; gf < gotoFilterBtns.length; gf++) {
    gotoFilterBtns[gf].addEventListener("click", function() {
      state.accFilter = this.getAttribute("data-goto-filter");
      switchView("accounts");
      renderAccounts();
    });
  }

  // Refresh & Logout
  $("btnSbRefresh").addEventListener("click", function() { refreshStatus(true); toast("Đã làm mới dữ liệu", "info"); });
  $("btnMobRefresh").addEventListener("click", function() { refreshStatus(true); toast("Đã làm mới dữ liệu", "info"); });
  $("btnLogRefresh").addEventListener("click", function() { refreshStatus(false); });
  $("btnSbLogout").addEventListener("click", function() { logout(""); });
  $("btnMobLogout").addEventListener("click", function() { logout(""); });
  $("btnInfoLogout").addEventListener("click", function() { logout(""); });

  // Quick actions
  $("btnOvAdd").addEventListener("click", function() { openAccountModal(null); });
  $("btnQaAdd").addEventListener("click", function() { openAccountModal(null); });
  $("btnAccAdd").addEventListener("click", function() { openAccountModal(null); });
  $("btnQaRoll").addEventListener("click", function() { postAction("/api/roll", {}, "Đã đổi game tất cả."); });
  $("btnAccRoll").addEventListener("click", function() { postAction("/api/roll", {}, "Đã đổi game tất cả."); });
  $("btnQaResumeAll").addEventListener("click", function() { postAction("/api/account/resume", {}, "Đã resume tất cả."); });
  $("btnAccResumeAll").addEventListener("click", function() { postAction("/api/account/resume", {}, "Đã resume tất cả."); });
  $("btnQaReload").addEventListener("click", function() { postAction("/api/reload", {}, "Đã reload cấu hình."); });
  $("btnInfoReload").addEventListener("click", function() { postAction("/api/reload", {}, "Đã reload cấu hình."); });

  // Account filters & view mode
  $("accSearch").addEventListener("input", renderAccounts);
  var chipBtns = document.querySelectorAll("#accChips .chip");
  for (var c = 0; c < chipBtns.length; c++) {
    chipBtns[c].addEventListener("click", function() {
      state.accFilter = this.getAttribute("data-filter");
      renderAccounts();
    });
  }

  var modeBtns = document.querySelectorAll("[data-view-mode]");
  for (var vm = 0; vm < modeBtns.length; vm++) {
    modeBtns[vm].addEventListener("click", function() {
      saveViewMode(this.getAttribute("data-view-mode"));
      renderAccounts();
    });
  }

  // Account delegated actions
  $("accContainer").addEventListener("click", async function(e) {
    var btn = e.target.closest("button[data-act]");
    if (!btn) return;
    var act = btn.getAttribute("data-act");
    var name = btn.getAttribute("data-name");
    var acc = null;
    for (var i = 0; i < state.accounts.length; i++) {
      if (state.accounts[i].name === name) { acc = state.accounts[i]; break; }
    }

    if (act === "pause") {
      openPauseModal(name);
    } else if (act === "resume") {
      postAction("/api/account/resume", { name: name }, "Đã resume " + name);
    } else if (act === "rejoin") {
      postAction("/api/account/rejoin", { name: name }, "Đã gửi rejoin " + name);
    } else if (act === "start") {
      postAction("/api/account/start", { name: name }, "Đã khởi động " + name);
    } else if (act === "stop") {
      postAction("/api/account/stop", { name: name }, "Đã dừng " + name);
    } else if (act === "check") {
      btn.disabled = true;
      try {
        var d = await apiReq("POST", "/api/account/check", { name: name });
        toast(d.message || (name + ": OK"), d.ok === false ? "err" : "ok");
      } catch (err) {
        toast(err.message, "err");
      } finally {
        btn.disabled = false;
      }
    } else if (act === "edit") {
      if (acc) openAccountModal(acc);
    } else if (act === "del") {
      openConfirm(
        "Xóa tài khoản",
        'Bạn có chắc muốn xóa tài khoản "' + name + '" khỏi hệ thống?',
        "Xóa",
        "err-solid",
        function() { postAction("/api/account/delete", { name: name }, "Đã xóa " + name); }
      );
    }
  });

  // Account Modal proxy clear & test
  $("mProxy").addEventListener("input", function() {
    if (this.value.trim()) state.proxyCleared = false;
  });

  $("btnClearProxy").addEventListener("click", function() {
    state.proxyCleared = true;
    $("mProxy").value = "";
    $("mProxyRes").className = "proxy-res";
    $("mProxyRes").textContent = "Sẽ gỡ proxy hiện tại khi bấm Cập nhật tài khoản.";
    $("mProxyRes").classList.remove("hide");
  });

  $("btnTestProxy").addEventListener("click", async function() {
    var proxyVal = $("mProxy").value.trim();
    var resBox = $("mProxyRes");
    if (!proxyVal && !(state.editingOriginalName && state.editingHasProxy && !state.proxyCleared)) {
      resBox.className = "proxy-res err";
      resBox.textContent = "Nhập URL proxy (http/https/socks5) để kiểm tra.";
      resBox.classList.remove("hide");
      return;
    }
    var btn = $("btnTestProxy");
    btn.disabled = true;
    resBox.className = "proxy-res";
    resBox.textContent = "Đang kiểm tra kết nối proxy...";
    resBox.classList.remove("hide");
    try {
      var payload = proxyVal ? { proxy: proxyVal } : { name: state.editingOriginalName };
      var d = await apiReq("POST", "/api/account/test-proxy", payload);
      var lat = d.latencyMs !== undefined ? d.latencyMs : (d.ms !== undefined ? d.ms : d.latency);
      var ok = d.ok !== false;
      var msg = d.message || (ok ? "Proxy hoạt động tốt" : (d.error || "Proxy lỗi"));
      if (ok && lat !== undefined && msg.indexOf("ms") === -1) msg += " (" + lat + "ms)";
      resBox.className = "proxy-res " + (ok ? "ok" : "err");
      resBox.textContent = msg;
    } catch (err) {
      resBox.className = "proxy-res err";
      resBox.textContent = "Lỗi: " + err.message;
    } finally {
      btn.disabled = false;
    }
  });

  // Account Modal submit — NEVER clear token on API error!
  $("accForm").addEventListener("submit", async function(e) {
    e.preventDefault();
    $("accModalErr").classList.add("hide");
    var isEdit = Boolean(state.editingOriginalName);
    var name = $("mName").value.trim();
    var token = $("mToken").value.trim();
    if (!name) return showModalError("accModalErr", "Vui lòng nhập tên tài khoản.");
    if (!isEdit && !token) return showModalError("accModalErr", "Vui lòng nhập Token Discord.");

    var slots = Math.max(1, Math.min(5, Number($("mSlots").value) || 3));
    var rotate = Math.max(1, Number($("mRotate").value) || 6);

    var body = {
      name: name,
      guildId: $("mGuild").value.trim(),
      channelId: $("mChan").value.trim(),
      status: $("mStatus").value,
      selfMute: $("mMute").checked,
      selfDeaf: $("mDeaf").checked,
      selfVideo: $("mVideo").checked,
      stream: $("mStream").checked,
      farmGameTime: $("mFarm").checked,
      gameSlots: slots,
      rotateGameHours: rotate
    };
    if (isEdit) body.originalName = state.editingOriginalName;
    if (token) body.token = token;

    var proxyInput = $("mProxy").value.trim();
    if (isEdit) {
      if (proxyInput) body.proxy = proxyInput;
      else if (state.proxyCleared) body.proxy = "";
    } else {
      body.proxy = proxyInput;
    }

    var btn = $("btnSaveAcc");
    btn.disabled = true;
    try {
      var d = await apiReq("POST", "/api/account/upsert", body);
      // Clear token field ONLY after confirmed res.ok
      $("mToken").value = "";
      closeModal("accModal");
      toast(d.message || ("Đã lưu tài khoản " + name), "ok");
      await refreshStatus(false);
    } catch (err) {
      if (err.status === 401) {
        logout("Phiên đăng nhập hết hạn.");
      } else {
        showModalError("accModalErr", err.message);
      }
    } finally {
      btn.disabled = false;
    }
  });

  // Pause modal
  var presetBtns = document.querySelectorAll("[data-preset-min]");
  for (var p = 0; p < presetBtns.length; p++) {
    presetBtns[p].addEventListener("click", function() {
      $("pauseMinutes").value = this.getAttribute("data-preset-min");
    });
  }

  $("pauseForm").addEventListener("submit", async function(e) {
    e.preventDefault();
    var target = state.pauseTarget;
    if (!target) return;
    var mins = Math.max(0, Number($("pauseMinutes").value) || 0);
    closeModal("pauseModal");
    await postAction("/api/account/pause", { name: target, minutes: mins }, "Đã tạm ngắt " + target);
  });

  // Confirm modal
  $("btnConfirmOk").addEventListener("click", function() {
    var fn = state.confirmAction;
    closeModal("confirmModal");
    if (typeof fn === "function") fn();
  });

  // Close modal buttons & backdrop / Escape
  var closeBtns = document.querySelectorAll("[data-close-modal]");
  for (var cb = 0; cb < closeBtns.length; cb++) {
    closeBtns[cb].addEventListener("click", function() {
      closeModal(this.getAttribute("data-close-modal"));
    });
  }

  var backdrops = document.querySelectorAll(".modal-bg");
  for (var bd = 0; bd < backdrops.length; bd++) {
    backdrops[bd].addEventListener("click", function(e) {
      if (e.target === this) closeModal(this.id);
    });
  }

  document.addEventListener("keydown", function(e) {
    if (e.key === "Escape") closeAllModals();
  });

  // Automation forms dirty tracking & submit
  $("watchForm").addEventListener("input", function() { state.autoDirty = true; });
  $("watchForm").addEventListener("change", function() { state.autoDirty = true; });
  $("deadForm").addEventListener("input", function() { state.autoDirty = true; });
  $("deadForm").addEventListener("change", function() { state.autoDirty = true; });

  $("watchForm").addEventListener("submit", async function(e) {
    e.preventDefault();
    var d = await postAction("/api/watch", {
      enabled: $("wEn").checked,
      userId: $("wUid").value.trim(),
      follow: $("wFol").checked
    }, "Đã lưu Stream Watcher.");
    if (d) state.autoDirty = false;
  });

  $("deadForm").addEventListener("submit", async function(e) {
    e.preventDefault();
    var d = await postAction("/api/deadchat", {
      enabled: $("dEn").checked,
      channelId: $("dChan").value.trim(),
      message: $("dMsg").value.trim(),
      intervalMinutes: Math.max(1, Math.min(1440, Number($("dMin").value) || 30)),
      staggerMs: Math.max(100, Math.min(5000, Number($("dStagger").value) || 350)),
      ignoreBots: $("dIgnoreBots").checked
    }, "Đã lưu cấu hình Dead Chat.");
    if (d) state.autoDirty = false;
  });

  $("btnTestDead").addEventListener("click", function() {
    openConfirm(
      "Test gửi Dead Chat đồng loạt",
      "Gửi ngay tin nhắn Dead Chat đã lưu bằng tất cả tài khoản đủ điều kiện trong server?",
      "Gửi ngay",
      "warn",
      function() { postAction("/api/deadchat/test", {}, "Đã gửi test Dead Chat."); }
    );
  });

  // Settings defaults form
  $("defaultsForm").addEventListener("input", function() {
    state.defDirty = true;
    $("defDirtyNote").textContent = "Có thay đổi chưa lưu";
  });
  $("defaultsForm").addEventListener("change", function() {
    state.defDirty = true;
    $("defDirtyNote").textContent = "Có thay đổi chưa lưu";
  });

  $("defaultsForm").addEventListener("submit", async function(e) {
    e.preventDefault();
    var d = await postAction("/api/defaults", {
      guildId: $("defGuild").value.trim(),
      channelId: $("defChan").value.trim(),
      status: $("defStatus").value,
      selfMute: $("defMute").checked,
      selfDeaf: $("defDeaf").checked,
      selfVideo: $("defVideo").checked,
      stream: $("defStream").checked,
      farmGameTime: $("defFarm").checked,
      gameSlots: Math.max(1, Math.min(5, Number($("defSlots").value) || 3)),
      rotateGameHours: Math.max(1, Number($("defRotate").value) || 6)
    }, "Đã lưu cấu hình mặc định.");
    if (d) {
      state.defDirty = false;
      $("defDirtyNote").textContent = "Đã lưu lúc " + new Date().toLocaleTimeString();
    }
  });

  // Change web password form
  $("pwForm").addEventListener("submit", async function(e) {
    e.preventDefault();
    $("pwErr").classList.add("hide");
    var cur = $("pwCur").value;
    var nw = $("pwNew").value;
    var conf = $("pwConf").value;
    if (!cur) return showModalError("pwErr", "Vui lòng nhập mật khẩu hiện tại.");
    if (!nw || nw.length < 6) return showModalError("pwErr", "Mật khẩu mới phải có tối thiểu 6 ký tự.");
    if (nw !== conf) return showModalError("pwErr", "Xác nhận mật khẩu mới không khớp.");
    var btn = $("btnSavePw");
    btn.disabled = true;
    try {
      var d = await apiReq("POST", "/api/web/password", {
        currentPassword: cur,
        newPassword: nw,
        confirm: conf
      });
      updateStoredAuthToken(nw);
      $("pwCur").value = "";
      $("pwNew").value = "";
      $("pwConf").value = "";
      toast(d.message || "Đã đổi mật khẩu Web Panel.", "ok");
    } catch (err) {
      showModalError("pwErr", err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // Log filters, copy & download
  $("logTag").addEventListener("change", renderLogs);
  $("logSearch").addEventListener("input", renderLogs);

  $("btnLogCopy").addEventListener("click", async function() {
    var txt = formatLogsAsText(getFilteredLogs());
    if (!txt) return toast("Không có log để sao chép.", "warn");
    try {
      await copyText(txt);
      toast("Đã sao chép " + getFilteredLogs().length + " dòng log.", "ok");
    } catch (err) {
      toast("Không sao chép được: " + err.message, "err");
    }
  });

  $("btnLogDownload").addEventListener("click", function() {
    var items = getFilteredLogs();
    if (items.length === 0) return toast("Không có log để tải.", "warn");
    var txt = formatLogsAsText(items);
    var blob = new Blob([txt], { type: "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var now = new Date();
    function pad(n) { return n < 10 ? "0" + n : String(n); }
    var fname = "voice-farm-logs-"
      + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate())
      + "-" + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds()) + ".txt";
    var a = document.createElement("a");
    a.href = url;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
    toast("Đã tải " + fname, "ok");
  });

  initPasswordToggles();
  boot();
})();
</script>
</body>
</html>`;

function getDashboardHtml() {
    return DASHBOARD_HTML;
}

module.exports = { getDashboardHtml };
