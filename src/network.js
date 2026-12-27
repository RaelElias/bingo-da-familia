'use strict';
/* Endereços do jogo, origem de cada pedido e Wi-Fi do notebook. */
const os = require('os');
const { execFile } = require('child_process');
const { runtime } = require('./config');

/* Pedido que veio pela internet (o túnel entrega como se fosse deste computador). */
const viaInternet = (req) => Boolean(req.headers['cf-connecting-ip'] || req.headers['cf-ray'] || req.headers['x-forwarded-for']);
const clientIp = (req) => (viaInternet(req) && req.headers['cf-connecting-ip']) || req.socket.remoteAddress;
const isThisComputer = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);

function addresses() {
  const list = [];
  for (const [name, infos] of Object.entries(os.networkInterfaces())) {
    for (const info of infos || []) {
      if (info.family !== 'IPv4' || info.internal || info.address.startsWith('169.254.')) continue;
      const virtual = /virtual|vethernet|vmware|vbox|wsl|hyper-v|tailscale|zerotier|vpn/i.test(name);
      const score = (virtual ? 10 : 0) + (/wi-?fi|wlan|wireless/i.test(name) ? 0 : 1);
      list.push({ score, url: `http://${info.address}:${runtime.port}` });
    }
  }
  const local = list.sort((a, b) => a.score - b.score).map((a) => a.url);
  return runtime.publicUrl ? [runtime.publicUrl, ...local] : local;
}

/* ---------- Wi-Fi do notebook (QR Code do Wi-Fi no telão) ----------
   Lê do Windows a rede em que o notebook está e a senha salva dela.
   Assim o QR fica certo em qualquer casa, sem digitar nada. */
let wifi = null;
let wifiAt = 0;
let wifiBusy = false;

function netsh(args) {
  return new Promise((resolve) => {
    execFile('netsh', args, { windowsHide: true, timeout: 8000, encoding: 'buffer' }, (err, out) => {
      if (err || !out) return resolve('');
      const text = out.toString('utf8');
      resolve(text.includes('\uFFFD') ? out.toString('latin1') : text);
    });
  });
}

const wifiEscape = (s) => s.replace(/([\\;,:"])/g, '\\$1');

async function readWifi() {
  if (process.platform !== 'win32') return null;
  const info = await netsh(['wlan', 'show', 'interfaces']);
  const ssid = (info.match(/^\s*SSID\s*:\s*(.+?)\s*$/m) || [])[1];
  if (!ssid) return null;
  const auth = (info.match(/^\s*(?:Autentica\S*|Authentication)\s*:\s*(.+?)\s*$/m) || [])[1] || '';
  if (/^(open|abert)/i.test(auth)) return { ssid, password: '', qr: `WIFI:T:nopass;S:${wifiEscape(ssid)};;` };
  const profile = await netsh(['wlan', 'show', 'profile', `name=${ssid}`, 'key=clear']);
  const password = (profile.match(/^\s*(?:Key Content|Conte\S{1,3}do da Chave)\s*:\s*(.*?)\s*$/m) || [])[1];
  if (!password) return { ssid, password: null, qr: null };
  return { ssid, password, qr: `WIFI:T:WPA;S:${wifiEscape(ssid)};P:${wifiEscape(password)};;` };
}

/* Responde na hora com o que já sabe e atualiza em segundo plano (troca de rede). */
function currentWifi() {
  if (!wifiBusy && Date.now() - wifiAt > 15000) {
    wifiBusy = true;
    readWifi().then((w) => { wifi = w; }, () => {}).finally(() => { wifiAt = Date.now(); wifiBusy = false; });
  }
  return wifi;
}
currentWifi();

module.exports = { viaInternet, clientIp, isThisComputer, addresses, currentWifi };
