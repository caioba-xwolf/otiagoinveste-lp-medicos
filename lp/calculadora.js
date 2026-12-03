/* =========================================================
   Calculadora: nome, sobrenome e e-mail -> download da simulação em PDF.
   O PDF é gerado aqui mesmo (sem bibliotecas externas): uma página A4 com
   os dados, o resultado, a comparação, o objetivo e o gráfico.
   ========================================================= */
(function () {
  "use strict";
  var C = window.LP_CONFIG || {};
  var track = window.lpTrack || function () {};
  var form = document.getElementById("calc-form");
  if (!form) return;

  var $ = function (id) { return document.getElementById(id); };
  var fields = {
    nome: { el: $("c-nome"), err: $("ce-nome") },
    sobrenome: { el: $("c-sobrenome"), err: $("ce-sobrenome") },
    email: { el: $("c-email"), err: $("ce-email") }
  };
  var btn = $("c-submit"), done = $("calc-done");

  var brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  function money(v) { return brl.format(Math.round(v)).replace(/ /g, " "); }
  function moneyShort(v) {
    if (Math.abs(v) >= 1e6) return "R$ " + (v / 1e6).toFixed(1).replace(".", ",") + " mi";
    if (Math.abs(v) >= 1e3) return "R$ " + Math.round(v / 1e3) + " mil";
    return money(v);
  }
  function pct(v) { return (v * 100).toFixed(1).replace(".", ",").replace(",0", "") + "%"; }

  var started = false;
  form.addEventListener("focusin", function () {
    if (started) return; started = true;
    track("form_start", { form_id: "calculadora" });
  });

  function setError(k, msg) {
    var f = fields[k];
    f.err.textContent = msg || "";
    if (msg) { f.el.setAttribute("aria-invalid", "true"); f.el.parentNode.setAttribute("data-invalid", ""); }
    else { f.el.removeAttribute("aria-invalid"); f.el.parentNode.removeAttribute("data-invalid"); }
  }
  function validate() {
    var e = {};
    if (fields.nome.el.value.trim().length < 2) e.nome = "Informe seu nome.";
    if (fields.sobrenome.el.value.trim().length < 2) e.sobrenome = "Informe seu sobrenome.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(fields.email.el.value.trim())) e.email = "Informe um e-mail válido.";
    Object.keys(fields).forEach(function (k) { setError(k, e[k]); });
    return e;
  }

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    if ($("c-site") && $("c-site").value) return; // honeypot
    var errs = validate();
    var first = Object.keys(fields).find(function (k) { return errs[k]; });
    if (first) { fields[first].el.focus(); track("form_error", { form_id: "calculadora", field: first }); return; }

    var nome = fields.nome.el.value.trim(), sobrenome = fields.sobrenome.el.value.trim();
    var email = fields.email.el.value.trim();
    var cur = window.LPSim && window.LPSim.current ? window.LPSim.current() : null;
    if (!cur) return;
    var goalTxt = ($("goal-out") && $("goal-out").textContent) || "";

    // 1) PDF (não depende do envio do lead)
    try {
      var bytes = buildPdf(nome + " " + sobrenome, cur, goalTxt);
      var blob = new Blob([bytes], { type: "application/pdf" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "simulacao-" + slug(nome + "-" + sobrenome) + ".pdf";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    } catch (err) {
      if (window.console) console.error(err);
    }

    track("calculator_download", {
      form_id: "calculadora",
      objetivo: cur.goal ? cur.goal.rotulo : "",
      prazo_anos: cur.state.anos
    }, { meta: "CalculadoraDownload", metaCustom: true });

    if (done) { done.hidden = false; }
    btn.querySelector(".btn-label").textContent = "Baixar novamente";

    // 2) Envio do contato (melhor esforço; só no site oficial)
    if (C.demo || !C.leadEndpoint) return;
    var attr = window.lpAttribution ? window.lpAttribution() : {};
    var s = cur.state, sim = cur.sim;
    var payload = Object.assign({
      nome: nome + " " + sobrenome,
      primeiro_nome: nome,
      sobrenome: sobrenome,
      email: email,
      telefone: "",
      whatsapp: "",
      origem: "calculadora",
      objetivo: cur.goal ? cur.goal.rotulo : "",
      simulacao: "Inicial " + money(s.P) + " | Aporte " + money(s.aporte) + "/mês | " + s.anos + " anos a " + pct(s.taxa) + " a.a. | Final projetado " + money(sim.vf),
      simulacao_objetivo: goalTxt,
      pagina: window.location.pathname.replace(/\/$/, "") || "/",
      data_hora_conversao: new Date().toISOString(),
      data_hora_local: new Date().toLocaleString("pt-BR"),
      email_cliente: C.emailDestino,
      assunto_email: "Nova simulação baixada na Calculadora - O Tiago Investe",
      from_name: C.emailFromName
    }, attr);
    try {
      fetch(C.leadEndpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), keepalive: true })
        .catch(function () {});
    } catch (e) {}
  });

  function slug(t) {
    return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "simulacao";
  }

  /* =========================================================
     Gerador de PDF mínimo (A4, Helvetica, WinAnsi)
     ========================================================= */
  // Larguras aproximadas da Helvetica (por 1000 unidades)
  var W = {};
  (function () {
    var groups = [
      [278, " .,:;!/|ijlIt'f[]"], [333, "-()r`\"*"], [222, ""], [500, "ckszvxyJ"], [556, "0123456789abdeghnopqu$#_?L"],
      [584, "+=<>"], [611, "FTZ"], [667, "ABEKPSVXY"], [722, "CDHNRUw"], [778, "GOQ"], [833, "mM"], [889, "%"], [944, "W"]
    ];
    groups.forEach(function (g) { for (var k = 0; k < g[1].length; k++) W[g[1][k]] = g[0]; });
    W.i = W.j = W.l = 222; W.f = W.t = 278; W.r = 333;
  })();
  function base(ch) { return ch.normalize ? ch.normalize("NFD")[0] : ch; }
  function textW(t, size, bold) {
    var w = 0;
    for (var k = 0; k < t.length; k++) w += W[t[k]] || W[base(t[k])] || 556;
    return w * size / 1000 * (bold ? 1.06 : 1);
  }
  function wrap(t, size, maxW, bold) {
    var words = t.split(/\s+/), lines = [], line = "";
    words.forEach(function (w) {
      var test = line ? line + " " + w : w;
      if (textW(test, size, bold) > maxW && line) { lines.push(line); line = w; } else line = test;
    });
    if (line) lines.push(line);
    return lines;
  }
  // Converte para WinAnsi (Latin-1 + aspas/travessão) e escapa para string PDF
  function pdfStr(t) {
    var map = { "—": "\x97", "–": "\x96", "“": "\x93", "”": "\x94", "‘": "\x91", "’": "\x92", "…": "\x85", " ": " ", "•": "\x95", " ": " " };
    var out = "";
    for (var k = 0; k < t.length; k++) {
      var ch = t[k];
      if (map[ch]) ch = map[ch];
      else if (ch.charCodeAt(0) > 255) ch = "?";
      if (ch === "\\" || ch === "(" || ch === ")") ch = "\\" + ch;
      out += ch;
    }
    return "(" + out + ")";
  }
  function rgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map(function (v) { return v.toFixed(3); }).join(" ");
  }

  function buildPdf(nomeCompleto, cur, goalTxt) {
    var PW = 595.28, PH = 841.89, M = 44;
    var ops = [], links = [];
    var NAVY = "#101d30", GOLD = "#b69b69", GOLDT = "#7d6539", MUTED = "#5b6573", LINE = "#dfe3e8", OFF = "#f6f7f8";

    function fill(c) { ops.push(rgb(c) + " rg"); }
    function stroke(c) { ops.push(rgb(c) + " RG"); }
    function rect(x, y, w, h, c) { fill(c); ops.push([x, y, w, h].map(f).join(" ") + " re f"); }
    function f(v) { return (Math.round(v * 100) / 100).toString(); }
    // y em coordenadas "de cima para baixo"
    function text(t, x, yTop, size, opt) {
      opt = opt || {};
      var font = opt.bold ? "/F2" : "/F1";
      var xx = x;
      if (opt.align === "right") xx = x - textW(t, size, opt.bold);
      if (opt.align === "center") xx = x - textW(t, size, opt.bold) / 2;
      fill(opt.color || NAVY);
      ops.push("BT " + font + " " + f(size) + " Tf " + f(xx) + " " + f(PH - yTop) + " Td " + pdfStr(t) + " Tj ET");
    }
    function para(t, x, yTop, size, maxW, opt) {
      opt = opt || {};
      var lh = opt.lh || size * 1.4;
      wrap(t, size, maxW, opt.bold).forEach(function (ln, k) { text(ln, x, yTop + k * lh, size, opt); });
      return yTop + wrap(t, size, maxW, opt.bold).length * lh;
    }
    function hline(x1, x2, yTop, c, w) { stroke(c); ops.push(f(w || 1) + " w " + f(x1) + " " + f(PH - yTop) + " m " + f(x2) + " " + f(PH - yTop) + " l S"); }

    var s = cur.state, sim = cur.sim, n = s.anos;
    var hoje = new Date().toLocaleDateString("pt-BR");

    // Cabeçalho
    rect(0, PH - 72, PW, 72, NAVY);
    rect(M, PH - 53, 34, 34, GOLD);
    text("TL", M + 17, 41, 14, { bold: true, color: NAVY, align: "center" });
    text("O Tiago Investe", M + 46, 33, 16, { bold: true, color: "#ffffff" });
    text("Método M.A.P.A. · Simulação de investimentos", M + 46, 49, 9.5, { color: "#d4bf96" });
    text("Gerada em " + hoje, PW - M, 41, 9, { color: "#c9d1dc", align: "right" });

    var y = 100;
    text("Simulação preparada para", M, y, 10, { color: GOLDT, bold: true });
    y += 20;
    text(nomeCompleto, M, y, 18, { bold: true });
    y += 24;

    // Dados informados
    text("SEUS DADOS", M, y, 8.5, { bold: true, color: GOLDT }); y += 8;
    var dados = [
      ["Patrimônio inicial", money(s.P)],
      ["Aporte mensal", money(s.aporte)],
      ["Prazo", n + (n === 1 ? " ano" : " anos")],
      ["Taxa usada na simulação", pct(s.taxa) + " ao ano (a mesma nos dois cenários)"],
      ["Inflação considerada (dinheiro parado)", pct(s.inflacao || 0) + " ao ano"]
    ];
    dados.forEach(function (d) {
      y += 16;
      text(d[0], M, y, 10, { color: MUTED });
      text(d[1], PW - M, y, 10, { bold: true, align: "right" });
      hline(M, PW - M, y + 6, LINE, 0.6);
    });
    y += 22;

    // Resultado
    text("RESULTADO PROJETADO COM O MÉTODO M.A.P.A.", M, y, 8.5, { bold: true, color: GOLDT }); y += 10;
    var boxW = (PW - 2 * M - 16) / 3, bh = 50;
    var boxes = [
      ["Valor final projetado", money(sim.vf), true],
      ["Total de aportes", money(sim.aportes), false],
      ["Rendimentos projetados", money(sim.rendimentos), false]
    ];
    boxes.forEach(function (b, k) {
      var bx = M + k * (boxW + 8);
      rect(bx, PH - y - bh, boxW, bh, b[2] ? NAVY : OFF);
      text(b[0], bx + 12, y + 18, 8.5, { color: b[2] ? "#c9d1dc" : MUTED });
      text(b[1], bx + 12, y + 38, 15, { bold: true, color: b[2] ? "#ffffff" : NAVY });
    });
    y += bh + 14;

    // Objetivo
    var rendaFim = sim.vf * sim.iMensal;
    var gy = y;
    text("SEU OBJETIVO" + (cur.goal ? ": " + cur.goal.rotulo.toUpperCase() : ""), M + 12, y + 8, 8.5, { bold: true, color: GOLDT });
    y = para(goalTxt || "Nenhum objetivo selecionado.", M + 12, y + 24, 10.5, PW - 2 * M - 12, { bold: true });
    y = para("Rendimento mensal projetado ao final do prazo: " + money(rendaFim) + " por mês, sem consumir o patrimônio.", M + 12, y + 4, 9.5, PW - 2 * M - 12, { color: MUTED });
    rect(M, PH - y, 3, y - gy, GOLD);
    y += 16;

    // Comparação
    text("COMPARE OS CAMINHOS (MESMA TAXA DE " + pct(s.taxa).toUpperCase() + " AO ANO)", M, y, 8.5, { bold: true, color: GOLDT }); y += 8;
    var comp = [
      ["Sem método (só o valor inicial, sem novos aportes)", money(sim.B[n])],
      ["Com o Método M.A.P.A. (aporte com regra e reinvestimento)", money(sim.C[n])],
      ["Diferença projetada", money(sim.C[n] - sim.B[n])]
    ];
    comp.forEach(function (d, k) {
      y += 16;
      text(d[0], M, y, 10, { color: k === 2 ? NAVY : MUTED, bold: k === 2 });
      text(d[1], PW - M, y, 10, { bold: true, align: "right", color: k === 2 ? GOLDT : NAVY });
      hline(M, PW - M, y + 6, LINE, 0.6);
    });
    y += 22;

    // Gráfico
    var gx = M + 52, gw = PW - M - gx, gh = 118, gTop = y + 14;
    text("EVOLUÇÃO PROJETADA DO PATRIMÔNIO", M, y, 8.5, { bold: true, color: GOLDT });
    var maxV = Math.max.apply(null, sim.C.concat(sim.B));
    var alvo = cur.alvo;
    if (alvo && isFinite(alvo) && alvo <= maxV * 3) maxV = Math.max(maxV, alvo);
    var step = niceStep(maxV / 4), top = Math.ceil(maxV / step) * step;
    function px(i) { return gx + (n ? i / n : 0) * gw; }
    function py(v) { return PH - (gTop + gh - (v / top) * gh); }
    for (var t = 0; t <= top + 1; t += step) {
      var yy = gTop + gh - (t / top) * gh;
      hline(gx, gx + gw, yy, "#e8ecf0", 0.6);
      text(moneyShort(t), gx - 6, yy + 3, 7.5, { color: MUTED, align: "right" });
    }
    var every = n <= 10 ? 1 : n <= 20 ? 2 : 5;
    for (var a = 0; a <= n; a += every) text(String(a), px(a), gTop + gh + 13, 7.5, { color: MUTED, align: "center" });
    text("anos", gx + gw, gTop + gh + 24, 7.5, { color: MUTED, align: "right" });
    function poly(arr, c, w, dash) {
      stroke(c);
      ops.push((dash ? "[4 3] 0 d " : "[] 0 d ") + f(w) + " w 1 j");
      ops.push(arr.map(function (v, k) { return f(px(k)) + " " + f(py(v)) + (k ? " l" : " m"); }).join(" ") + " S");
      ops.push("[] 0 d");
    }
    poly(sim.A, "#9aa3ae", 1.2, true);
    poly(sim.B, "#263d58", 1.6);
    poly(sim.C, GOLD, 2.6);
    if (alvo && isFinite(alvo) && alvo <= top) {
      stroke(GOLDT); ops.push("[5 4] 0 d 1 w " + f(gx) + " " + f(py(alvo)) + " m " + f(gx + gw) + " " + f(py(alvo)) + " l S [] 0 d");
      text("Meta: " + moneyShort(alvo), gx + 4, PH - py(alvo) - 4, 7.5, { bold: true, color: GOLDT });
    }
    // legenda
    var ly = gTop + gh + 36, lx = M;
    [["Com o Método M.A.P.A.", GOLD], ["Sem método", "#263d58"], ["Dinheiro parado (poder de compra)", "#9aa3ae"]].forEach(function (l) {
      rect(lx, PH - ly + 1, 14, 3, l[1]);
      text(l[0], lx + 19, ly + 2, 8, { color: MUTED });
      lx += 19 + textW(l[0], 8) + 18;
    });
    y = ly + 18;

    // CTA Café Digital
    var ch = 54;
    rect(M, PH - y - ch, PW - 2 * M, ch, NAVY);
    text("Quer transformar esta simulação em um plano real?", M + 16, y + 21, 12.5, { bold: true, color: "#ffffff" });
    text("Agende seu Café Digital gratuito com o Tiago: otiagoinveste.com/#agendar", M + 16, y + 39, 10, { color: "#d4bf96" });
    links.push({ x: M, y: PH - y - ch, w: PW - 2 * M, h: ch, url: "https://otiagoinveste.com/?utm_source=calculadora&utm_medium=pdf#agendar" });
    y += ch + 14;

    // Aviso
    para("Simulação matemática e ilustrativa, com taxa constante, sem considerar impostos, taxas ou oscilações de mercado. Não representa promessa ou garantia de rentabilidade, nem oferta ou recomendação de investimento. Investimentos envolvem riscos, inclusive de perda do capital. Rentabilidade passada não garante rentabilidade futura.",
      M, y, 7.5, PW - 2 * M, { color: MUTED, lh: 10 });

    return assemble(ops.join("\n"), links, PW, PH);
  }

  function niceStep(raw) {
    var p = Math.pow(10, Math.floor(Math.log10(raw || 1))), r = raw / p;
    return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * p;
  }

  function assemble(content, links, PW, PH) {
    var objs = [];
    objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
    objs[2] = "<< /Type /Pages /Kids [3 0 R] /Count 1 >>";
    var annots = links.map(function (l, k) { return (7 + k) + " 0 R"; }).join(" ");
    objs[3] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + PW + " " + PH + "] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R" + (links.length ? " /Annots [" + annots + "]" : "") + " >>";
    objs[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
    objs[5] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
    objs[6] = "<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream";
    links.forEach(function (l, k) {
      objs[7 + k] = "<< /Type /Annot /Subtype /Link /Rect [" + [l.x, l.y, l.x + l.w, l.y + l.h].join(" ") + "] /Border [0 0 0] /A << /S /URI /URI (" + l.url + ") >> >>";
    });
    var out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", offs = [];
    for (var k = 1; k < objs.length; k++) { offs[k] = out.length; out += k + " 0 obj\n" + objs[k] + "\nendobj\n"; }
    var xref = out.length;
    out += "xref\n0 " + objs.length + "\n0000000000 65535 f \n";
    for (k = 1; k < objs.length; k++) out += ("0000000000" + offs[k]).slice(-10) + " 00000 n \n";
    out += "trailer\n<< /Size " + objs.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF";
    var bytes = new Uint8Array(out.length);
    for (k = 0; k < out.length; k++) bytes[k] = out.charCodeAt(k) & 255;
    return bytes;
  }

  // Exposto para testes
  window.LPCalc = { buildPdf: buildPdf };
})();
