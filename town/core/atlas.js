// One canvas atlas for every screen, sign and label in the shop: one texture, two materials (lit and glowing).
import * as THREE from 'three';
export const ATLAS = { W: 2048, H: 2048, R: {
  caution: [0, 1024, 256, 224], volt: [256, 1024, 256, 224], plateA: [512, 1024, 384, 128], plateB: [512, 1152, 384, 128], extSign: [896, 1024, 192, 256],
  clip: [1088, 1024, 256, 352], drum: [1344, 1024, 384, 256], extLabel: [1728, 1024, 128, 192], ppe: [0, 1248, 384, 256], lockout: [384, 1280, 256, 192],
  sds: [640, 1280, 256, 320], wear: [1344, 1280, 512, 512],
  latheHMI: [0, 0, 512, 384], millHMI: [512, 0, 512, 384], monitor: [1024, 0, 640, 384], qaSign: [0, 384, 1024, 192],
  holdSign: [1024, 384, 512, 256], whiteboard: [0, 576, 768, 448], safety: [768, 576, 512, 256], truck: [1280, 640, 768, 192],
  recv: [1536, 384, 512, 128], ship: [1536, 512, 512, 128], tag: [1664, 0, 192, 128], label: [1856, 0, 192, 128],
  binders: [1664, 128, 384, 256], panel: [1280, 832, 384, 192], keys: [1664, 832, 384, 192],
  sInsp: [0, 1504, 320, 64], sQa: [320, 1504, 320, 64], sFront: [0, 1568, 320, 64], sBreak: [320, 1568, 320, 64], sRest: [0, 1632, 320, 64], sRackTi: [320, 1632, 320, 64],
  sRackSs: [0, 1696, 320, 64], sHold: [320, 1696, 320, 160], sFinish: [0, 1760, 320, 64], sCmm: [0, 1824, 320, 64], sSaw: [0, 1888, 320, 64],
  company: [640, 1600, 704, 192], policy: [640, 1792, 704, 256], qmsScreen: [1344, 1792, 384, 256] } };

export function drawAtlas() {
  const c = document.createElement('canvas'); c.width = ATLAS.W; c.height = ATLAS.H; const x = c.getContext('2d');
  x.fillStyle = '#808080'; x.fillRect(0, 0, c.width, c.height);
  const R = ATLAS.R; const font = (px, w = 600) => `${w} ${px}px "DejaVu Sans", Arial, sans-serif`;
  const mono = (px) => `${px}px "DejaVu Sans Mono", monospace`;
  // CNC control screens: dark blue UI, position readouts, program listing
  const hmi = ([X, Y, W, H], title, prog) => {
    x.fillStyle = '#0b1622'; x.fillRect(X, Y, W, H); x.fillStyle = '#1d3a5c'; x.fillRect(X, Y, W, 34);
    x.fillStyle = '#d6e6f5'; x.font = font(20); x.fillText(title, X + 10, Y + 24); x.fillStyle = '#7fd67f'; x.fillText('AUTO', X + W - 80, Y + 24);
    x.font = mono(22); const ax = ['X', 'Y', 'Z', 'B', 'C'];
    ax.forEach((a, i) => { x.fillStyle = '#9fb4c8'; x.fillText(a, X + 14, Y + 72 + i * 32); x.fillStyle = '#f2f2f2'; x.fillText((Math.sin(i * 7.3) * 120).toFixed(3).padStart(9), X + 44, Y + 72 + i * 32); });
    x.fillStyle = '#132a40'; x.fillRect(X + W * 0.5, Y + 46, W * 0.5 - 10, H - 100);
    x.font = mono(16); prog.forEach((l, i) => { x.fillStyle = i === 2 ? '#ffd84a' : '#bcd0e0'; x.fillText(l, X + W * 0.5 + 8, Y + 68 + i * 22); });
    for (let i = 0; i < 6; i++) { x.fillStyle = '#24415f'; x.fillRect(X + 10 + i * ((W - 20) / 6), Y + H - 44, (W - 20) / 6 - 6, 34); x.fillStyle = '#cfe0f0'; x.font = font(13); x.fillText(['POS', 'PROG', 'OFS', 'SYS', 'MSG', 'GRPH'][i], X + 18 + i * ((W - 20) / 6), Y + H - 22); }
  };
  hmi(R.latheHMI, 'O1207  TI-6AL-4V PIN', ['N10 G50 S8000', 'N20 T0101', 'N30 G96 S120 M03', 'N40 G00 X6.2 Z0', 'N50 G01 X-0.4 F.03', 'N60 G00 Z1.', 'N70 X5.6', 'N80 G01 Z-12. F.05', 'N90 X6.4']);
  hmi(R.millHMI, 'O3340  BONE PLATE OP2', ['N100 G90 G54', 'N110 T12 M06', 'N120 S14000 M03', 'N130 G68.2 X0 Y0', 'N140 G53.1', 'N150 G00 X12. Y4.', 'N160 G43 H12 Z50.', 'N170 G01 Z-1.2 F800', 'N180 X40.']);
  // QA office monitor: an inspection report spreadsheet
  { const [X, Y, W, H] = R.monitor; x.fillStyle = '#eef1f4'; x.fillRect(X, Y, W, H); x.fillStyle = '#2b579a'; x.fillRect(X, Y, W, 30); x.fillStyle = '#fff'; x.font = font(16); x.fillText('FAI-0412  Inspection Report  -  Rev C', X + 10, Y + 21);
    x.font = font(13, 400); const cols = ['Char', 'Nominal', 'Tol', 'Actual', 'OK'];
    for (let r = 0; r < 13; r++) for (let k = 0; k < 5; k++) { const cx = X + 10 + k * 124; const cy = Y + 40 + r * 25; x.strokeStyle = '#c9d0d8'; x.strokeRect(cx, cy, 124, 25);
      x.fillStyle = r === 0 ? '#1f2a36' : (k === 4 ? (r === 7 ? '#c0392b' : '#2e8b57') : '#333'); const t = r === 0 ? cols[k] : [String(r), (2 + r * 0.75).toFixed(3), '+/-.005', (2 + r * 0.75 + (r === 7 ? 0.007 : 0.001)).toFixed(4), r === 7 ? 'NC' : 'OK'][k]; x.fillText(t, cx + 6, cy + 17); } }
  // signs
  const sign = ([X, Y, W, H], bg, fg, text, sz, sub) => { x.fillStyle = bg; x.fillRect(X, Y, W, H); x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(X + 8, Y + 8, W - 16, H - 16); x.fillStyle = fg; x.font = font(sz, 800); x.textAlign = 'center'; x.fillText(text, X + W / 2, Y + H / 2 + sz * (sub ? 0.05 : 0.35)); if (sub) { x.font = font(sz * 0.36, 600); x.fillText(sub, X + W / 2, Y + H / 2 + sz * 0.62); } x.textAlign = 'left'; };
  sign(R.qaSign, '#1c3d6e', '#ffffff', 'QUALITY ASSURANCE', 92);
  sign(R.holdSign, '#c62828', '#ffffff', 'HOLD', 120, 'NONCONFORMING - DO NOT USE');
  sign(R.safety, '#1565c0', '#ffffff', 'SAFETY GLASSES', 50, 'REQUIRED BEYOND THIS POINT');
  sign(R.recv, '#f2c200', '#111111', 'RECEIVING', 72);
  sign(R.ship, '#f2c200', '#111111', 'SHIPPING', 72);
  // whiteboard
  { const [X, Y, W, H] = R.whiteboard; x.fillStyle = '#f4f5f2'; x.fillRect(X, Y, W, H); x.lineWidth = 3; x.font = '34px "DejaVu Sans", sans-serif';
    x.fillStyle = '#1b4fa0'; x.fillText('This week', X + 30, Y + 60); x.fillStyle = '#222'; x.font = '26px "DejaVu Sans", sans-serif';
    ['- FAI 0412 bone plate', '- CAPA 23-07 close-out', '- cal: mics due 12/22', '- MRB Thurs 2pm'].forEach((l, i) => x.fillText(l, X + 40, Y + 120 + i * 50));
    x.strokeStyle = '#c0392b'; x.beginPath(); x.ellipse(X + 560, Y + 230, 120, 70, 0.1, 0, 7); x.stroke(); x.fillStyle = '#c0392b'; x.fillText('NC #7 !', X + 505, Y + 240);
    x.fillStyle = '#ccc'; x.fillRect(X, Y + H - 18, W, 18); }
  // truck decal
  { const [X, Y, W, H] = R.truck; x.fillStyle = '#f3f3f1'; x.fillRect(X, Y, W, H); x.fillStyle = '#1e4f91'; x.fillRect(X, Y + H - 40, W, 26); x.font = font(64, 800); x.fillText('KESTREL FREIGHT', X + 30, Y + 90); x.fillStyle = '#c2410c'; x.fillRect(X + 30, Y + 104, 240, 10); }
  // red hold tag and a white part label
  { const [X, Y, W, H] = R.tag; x.fillStyle = '#d32f2f'; x.fillRect(X, Y, W, H); x.fillStyle = '#fff'; x.font = font(40, 800); x.fillText('HOLD', X + 40, Y + 58); x.font = font(18); x.fillText('NCR-0219', X + 46, Y + 96); }
  { const [X, Y, W, H] = R.label; x.fillStyle = '#fafafa'; x.fillRect(X, Y, W, H); x.fillStyle = '#111'; for (let i = 0; i < 40; i++) x.fillRect(X + 16 + i * 4, Y + 70, (i * 7) % 3 + 1, 40); x.font = font(18); x.fillText('PO 44871', X + 16, Y + 30); x.fillText('Ti 6Al-4V', X + 16, Y + 56); }
  // binder spines
  { const [X, Y, W, H] = R.binders; const cs = ['#1f4e8c', '#2e7d32', '#b71c1c', '#1f4e8c', '#424242', '#f9a825', '#1f4e8c', '#6a1b9a'];
    cs.forEach((cc, i) => { x.fillStyle = cc; x.fillRect(X + i * (W / 8), Y, W / 8 - 3, H); x.fillStyle = '#f5f5f5'; x.fillRect(X + i * (W / 8) + 8, Y + 30, W / 8 - 19, 60); }); }
  // control panel buttons
  { const [X, Y, W, H] = R.panel; x.fillStyle = '#26292d'; x.fillRect(X, Y, W, H); for (let r = 0; r < 4; r++) for (let k = 0; k < 8; k++) { x.fillStyle = ['#d8d8d8', '#9aa0a6', '#4caf50', '#f9a825'][(r * 3 + k) % 4 === 2 && r === 3 ? 2 : (k === 7 && r === 0 ? 3 : 0)]; x.fillRect(X + 14 + k * 46, Y + 14 + r * 44, 36, 32); } }
  { const [X, Y, W, H] = R.keys; x.fillStyle = '#1a1a1a'; x.fillRect(X, Y, W, H); x.fillStyle = '#3a3a3a'; for (let r = 0; r < 5; r++) for (let k = 0; k < 15; k++) x.fillRect(X + 6 + k * 25, Y + 8 + r * 36, 21, 30); }

  // ---- B2 decals: brand-neutral warning stickers, nameplates, labels ----
  const sticker = ([X, Y, W, H], head, headBg, body, sym) => { x.fillStyle = '#f7f5ee'; x.fillRect(X, Y, W, H); x.fillStyle = headBg; x.fillRect(X + 6, Y + 6, W - 12, H * 0.3);
    x.fillStyle = headBg === '#f2c200' ? '#111' : '#fff'; x.font = font(H * 0.17, 800); x.textAlign = 'center'; x.fillText(head, X + W / 2, Y + 6 + H * 0.22);
    x.fillStyle = '#111'; x.font = font(H * 0.085, 600); body.forEach((l, i) => x.fillText(l, X + W * 0.6, Y + H * 0.5 + i * H * 0.12));
    x.fillStyle = '#f2c200'; x.beginPath(); const cx = X + W * 0.2; const cy = Y + H * 0.62; const r = H * 0.2; x.moveTo(cx, cy - r); x.lineTo(cx + r, cy + r * 0.8); x.lineTo(cx - r, cy + r * 0.8); x.closePath(); x.fill(); x.lineWidth = 4; x.strokeStyle = '#111'; x.stroke();
    x.fillStyle = '#111'; x.font = font(r * 1.1, 800); x.fillText(sym, cx, cy + r * 0.6); x.textAlign = 'left'; };
  sticker(R.caution, 'CAUTION', '#f2c200', ['KEEP DOORS', 'CLOSED WHILE', 'SPINDLE RUNS'], '!');
  sticker(R.volt, 'DANGER', '#c62828', ['HAZARDOUS', 'VOLTAGE', 'LOCK OUT FIRST'], 'ϟ');
  const plate = ([X, Y, W, H], model, sub) => { const g = x.createLinearGradient(X, Y, X + W, Y + H); g.addColorStop(0, '#c9ccce'); g.addColorStop(0.5, '#eceeee'); g.addColorStop(1, '#a9adb0'); x.fillStyle = g; x.fillRect(X, Y, W, H);
    x.strokeStyle = '#6d7175'; x.lineWidth = 3; x.strokeRect(X + 4, Y + 4, W - 8, H - 8); x.fillStyle = '#23272b'; x.font = font(44, 800); x.fillText(model, X + 20, Y + 62); x.font = font(18, 600); x.fillText(sub, X + 22, Y + 98);
    for (const [a, b] of [[12, 12], [W - 12, 12], [12, H - 12], [W - 12, H - 12]]) { x.fillStyle = '#7d8185'; x.beginPath(); x.arc(X + a, Y + b, 5, 0, 7); x.fill(); } };
  plate(R.plateA, 'SL-32 SWISS', 'SLIDING HEADSTOCK CNC LATHE   S/N 20-1147');
  plate(R.plateB, 'VX-5 TRUNNION', '5-AXIS VERTICAL MACHINING CTR   S/N 19-0832');
  { const [X, Y, W, H] = R.extSign; x.fillStyle = '#c62828'; x.fillRect(X, Y, W, H); x.fillStyle = '#fff'; x.font = font(30, 800); x.textAlign = 'center'; x.fillText('FIRE', X + W / 2, Y + 50); x.fillText('EXTIN-', X + W / 2, Y + 86); x.fillText('GUISHER', X + W / 2, Y + 122);
    x.beginPath(); x.moveTo(X + W / 2, Y + 240); x.lineTo(X + W / 2 - 40, Y + 170); x.lineTo(X + W / 2 + 40, Y + 170); x.closePath(); x.fill(); x.textAlign = 'left'; }
  { const [X, Y, W, H] = R.clip; x.fillStyle = '#6b4a2b'; x.fillRect(X, Y, W, H); x.fillStyle = '#f6f4ee'; x.fillRect(X + 14, Y + 40, W - 28, H - 54); x.fillStyle = '#9aa0a6'; x.fillRect(X + W / 2 - 50, Y + 8, 100, 44);
    x.fillStyle = '#111'; x.font = font(17, 800); x.fillText('SETUP / FIRST ARTICLE', X + 24, Y + 72); x.font = font(13, 400);
    for (let i = 0; i < 12; i++) { x.strokeStyle = '#b8bec4'; x.beginPath(); x.moveTo(X + 24, Y + 96 + i * 20); x.lineTo(X + W - 24, Y + 96 + i * 20); x.stroke(); x.fillStyle = i < 7 ? '#1b3f9e' : '#222'; if (i < 9) x.fillText(['Job 0412  Op 20', 'Mat: Ti-6Al-4V ELI', 'Heat 7H2231', 'Dia 6.350 +.000/-.013', 'OAL 18.00 +/-.05', 'Insp: JR   12/18', 'Pass  /  Pass  /  Pass', 'Mic S/N 0091 cal 06/27', 'Release: ___________'][i], X + 26, Y + 92 + i * 20); } }
  { const [X, Y, W, H] = R.drum; x.fillStyle = '#1d4f91'; x.fillRect(X, Y, W, H); x.fillStyle = '#f5f5f0'; x.fillRect(X + 90, Y + 40, 200, 170); x.fillStyle = '#111'; x.font = font(26, 800); x.fillText('CUTTING', X + 110, Y + 80); x.fillText('FLUID', X + 110, Y + 110);
    x.font = font(14, 600); x.fillText('Semi-synthetic, 55 gal', X + 104, Y + 140); x.fillText('Mix 7-9% with water', X + 104, Y + 162); x.fillStyle = '#c62828'; x.fillRect(X + 104, Y + 176, 60, 24); x.fillStyle = '#f2c200'; x.fillRect(X + 170, Y + 176, 60, 24); }
  { const [X, Y, W, H] = R.extLabel; x.fillStyle = '#c62828'; x.fillRect(X, Y, W, H); x.fillStyle = '#f5f5f0'; x.fillRect(X + 14, Y + 30, W - 28, 120); x.fillStyle = '#111'; x.font = font(18, 800); x.fillText('ABC', X + 44, Y + 64); x.font = font(11, 600); x.fillText('DRY CHEM', X + 30, Y + 88); x.fillText('10 LB', X + 44, Y + 108); x.fillStyle = '#2e7d32'; x.fillRect(X + 30, Y + 120, 68, 16); }
  { const [X, Y, W, H] = R.ppe; x.fillStyle = '#1565c0'; x.fillRect(X, Y, W, H); x.fillStyle = '#fff'; x.font = font(34, 800); x.textAlign = 'center'; x.fillText('EYE & EAR', X + W / 2, Y + 60); x.fillText('PROTECTION', X + W / 2, Y + 100); x.font = font(20, 600); x.fillText('MUST BE WORN IN THIS AREA', X + W / 2, Y + 140);
    x.beginPath(); x.arc(X + W / 2 - 50, Y + 200, 30, 0, 7); x.arc(X + W / 2 + 50, Y + 200, 30, 0, 7); x.fill(); x.textAlign = 'left'; }
  { const [X, Y, W, H] = R.lockout; x.fillStyle = '#f5f5f0'; x.fillRect(X, Y, W, H); x.fillStyle = '#c62828'; x.fillRect(X, Y, W, 60); x.fillStyle = '#fff'; x.font = font(36, 800); x.fillText('DANGER', X + 40, Y + 45); x.fillStyle = '#111'; x.font = font(22, 800); x.fillText('LOCKOUT POINT', X + 30, Y + 100); x.font = font(16, 600); x.fillText('Main disconnect', X + 30, Y + 130); x.fillText('480 V  3 ph', X + 30, Y + 154); }
  { const [X, Y, W, H] = R.sds; x.fillStyle = '#e8b511'; x.fillRect(X, Y, W, H); x.fillStyle = '#111'; x.font = font(40, 800); x.fillText('SDS', X + 80, Y + 60); x.fillStyle = '#f5f5f0'; x.fillRect(X + 20, Y + 80, W - 40, H - 100); x.fillStyle = '#333'; for (let i = 0; i < 9; i++) x.fillRect(X + 34, Y + 100 + i * 22, W - 68 - (i % 3) * 30, 8); }
  // generic grime/wear sheet (dark smudges on light) used on machine fronts
  { const [X, Y, W, H] = R.wear; x.fillStyle = '#fff'; x.fillRect(X, Y, W, H); let s = 9; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 300; i++) { const gx = X + r() * W; const gy = Y + H * (0.4 + 0.6 * r() * r()); const gr = x.createRadialGradient(gx, gy, 0, gx, gy, 4 + r() * 28); gr.addColorStop(0, `rgba(40,34,28,${0.05 + r() * 0.12})`); gr.addColorStop(1, 'rgba(40,34,28,0)'); x.fillStyle = gr; x.fillRect(gx - 40, gy - 40, 80, 80); } }
  // ---- Fennimore room signs, company sign, policy board, QMS login screen ----
  const room = ([X, Y, W, H], t, bg = '#1c3d6e', fg = '#fff') => { x.fillStyle = bg; x.fillRect(X, Y, W, H); x.fillStyle = fg; x.font = font(H * 0.48, 700); x.textAlign = 'center'; x.fillText(t, X + W / 2, Y + H * 0.66); x.textAlign = 'left'; };
  room(R.sInsp, 'RECEIVING INSPECTION / CAL'); room(R.sQa, 'QUALITY ASSURANCE'); room(R.sFront, 'OFFICE'); room(R.sBreak, 'BREAK ROOM'); room(R.sRest, 'RESTROOMS');
  room(R.sRackTi, 'TITANIUM - F136', '#1f4e8c'); room(R.sRackSs, 'STAINLESS - F138', '#555b62'); room(R.sFinish, 'DEBURR / PASSIVATION'); room(R.sCmm, 'FINAL INSPECTION - CMM'); room(R.sSaw, 'SAW / MATERIAL PREP');
  { const [X, Y, W, H] = R.sHold; x.fillStyle = '#f2c200'; x.fillRect(X, Y, W, H); x.fillStyle = '#111'; x.font = font(52, 800); x.textAlign = 'center'; x.fillText('HOLD', X + W / 2, Y + 70); x.font = font(20, 700); x.fillText('AWAITING RECEIVING', X + W / 2, Y + 108); x.fillText('INSPECTION - F-743-01', X + W / 2, Y + 136); x.textAlign = 'left'; }
  { const [X, Y, W, H] = R.company; x.fillStyle = '#1c3d6e'; x.fillRect(X, Y, W, H); x.fillStyle = '#fff'; x.font = font(64, 800); x.fillText('FENNIMORE', X + 34, Y + 84); x.font = font(34, 600); x.fillText('PRECISION MEDICAL, INC.', X + 36, Y + 136);
    x.fillStyle = '#c2410c'; x.fillRect(X + 36, Y + 152, 300, 8); x.fillStyle = '#cfd9e6'; x.font = font(20, 500); x.fillText('1180 Tamworth Road   ISO 13485', X + 360, Y + 162); }
  { const [X, Y, W, H] = R.policy; x.fillStyle = '#c9b48a'; x.fillRect(X, Y, W, H); x.fillStyle = '#fbfaf5'; x.fillRect(X + 14, Y + 14, 380, H - 28); x.fillStyle = '#1c3d6e'; x.font = font(22, 800); x.fillText('QUALITY POLICY', X + 30, Y + 46);
    x.fillStyle = '#222'; x.font = font(13, 500); ['We make parts that go into people. We machine', 'what the drawing says, from material we can', 'trace to the heat, and we ship nothing we have', 'not proven conforms. Everyone here can stop', 'the job. We keep our records true, we fix the', 'cause and not just the part.', '', '   - Gene Haverstock, President'].forEach((l, i) => x.fillText(l, X + 30, Y + 76 + i * 20));
    x.fillStyle = '#fbfaf5'; x.fillRect(X + 410, Y + 14, 280, 150); x.fillStyle = '#222'; x.font = font(14, 800); x.fillText('ORG CHART', X + 424, Y + 36); x.strokeStyle = '#444'; x.lineWidth = 2;
    const bx = (bx0, by0) => { x.strokeRect(X + bx0, Y + by0, 60, 22); }; bx(520, 46); [430, 500, 570, 640].forEach((q) => { bx(q - 5, 96); x.beginPath(); x.moveTo(X + 550, Y + 68); x.lineTo(X + q + 25, Y + 96); x.stroke(); });
    x.fillStyle = '#fff59d'; x.fillRect(X + 420, Y + 176, 120, 60); x.fillStyle = '#ffab91'; x.fillRect(X + 556, Y + 180, 120, 56); x.fillStyle = '#333'; x.font = font(13, 600); x.fillText('Softball sign-up', X + 426, Y + 200); x.fillText('MLK Day: OPEN', X + 562, Y + 204); }
  { const [X, Y, W, H] = R.qmsScreen; x.fillStyle = '#e9edf2'; x.fillRect(X, Y, W, H); x.fillStyle = '#1c3d6e'; x.fillRect(X, Y, W, 34); x.fillStyle = '#fff'; x.font = font(17, 700); x.fillText('FPM-QMS   Fennimore Precision Medical', X + 10, Y + 23);
    x.fillStyle = '#1f2a36'; x.font = font(14, 600); ['Receiving log', 'NCR / CAPA', 'Calibration register', 'Document control', 'Training', 'Travelers'].forEach((l, i) => { x.fillStyle = i === 0 ? '#cfe0f5' : '#ffffff'; x.fillRect(X + 10, Y + 46 + i * 32, 140, 26); x.fillStyle = '#1f2a36'; x.fillText(l, X + 16, Y + 64 + i * 32); });
    for (let r = 0; r < 7; r++) { x.fillStyle = r % 2 ? '#ffffff' : '#f3f6f9'; x.fillRect(X + 162, Y + 46 + r * 26, W - 172, 26); x.fillStyle = '#333'; x.font = font(12, 400); x.fillText(['RCV-27-0001  Ti F136  6N3318  HOLD', 'RCV-26-0412  316LVM  4452810  ACC', 'RCV-26-0411  Ti F136  6N2207  ACC', 'NCR-0219  bar bow  OPEN', 'CAL-02  due 2026-12-31', 'WI-711 rev C  in review', 'F-743-01 rev F'][r], X + 168, Y + 63 + r * 26); } }
  return c;
}

export function atlasPlane(name, w, h) {
  const [X, Y, W, H] = ATLAS.R[name]; const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) { uv.setXY(i, (X + uv.getX(i) * W) / ATLAS.W, 1 - (Y + (1 - uv.getY(i)) * H) / ATLAS.H); }
  return g;
}
