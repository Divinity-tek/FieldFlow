import{t as e}from"./es-DCCE16LJ.js";import{t}from"./jspdf.es.min-05tXuuXj.js";function n(e){let t=Number(e.subtotal)||0,n=Number(e.discount_percent)||0,r=+(n/100*t).toFixed(2),i=+(t-r).toFixed(2),a=Number(e.tax_rate)||0,o=Number(e.tax2_rate)||0,s=e.tax_mode||`single`,c=0,l=0;if(s===`single`)c=+(a/100*i).toFixed(2);else if(s===`dual_split`)c=+(a/100*i).toFixed(2),l=+(o/100*i).toFixed(2);else if(s===`compound`)c=+(a/100*i).toFixed(2),l=+((i+c)*(o/100)).toFixed(2);else if(s===`per_line`){let r=0,i=0;for(let a of e.lineItems||[]){let e=Number(a.total??a.quantity*a.unit_price)||0,o=t>0?e*(1-n/100):0;r+=o*((Number(a.tax1_rate)||0)/100),i+=o*((Number(a.tax2_rate)||0)/100)}c=+r.toFixed(2),l=+i.toFixed(2)}let u=+(i+c+l).toFixed(2);return{subtotal:t,discount_amount:r,taxableBase:i,tax_amount:c,tax2_amount:l,total:u}}function r(e,t=`USD`){try{return new Intl.NumberFormat(void 0,{style:`currency`,currency:t||`USD`}).format(Number(e)||0)}catch{return`${t} ${(Number(e)||0).toFixed(2)}`}}var i=e=>String(e??``).replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`).replace(/"/g,`&quot;`).replace(/'/g,`&#039;`),a={estimate:`ESTIMATE`,invoice:`INVOICE`,receipt:`RECEIPT`};async function o(e){let t=e.currency||`USD`,n=e=>r(Number(e)||0,t),o=e.branding?.primaryColor||`#0f172a`,s=e.branding?.accentColor||`#2563eb`,c=e.branding?.companyName||e.from?.name||``,l=e.branding?.footerText||``,u=e.branding?.logoUrl||``,d=a[e.kind],f=e.issued_at?new Date(e.issued_at).toLocaleDateString():``,p=e.due_date?new Date(e.due_date).toLocaleDateString():``,m=e.paid_at?new Date(e.paid_at).toLocaleDateString():``,h=(e.lineItems||[]).filter(e=>(e.description||``).trim()).map((t,r)=>{let a=Number(t.quantity)||0,o=Number(t.unit_price)||0,s=Number(t.total??a*o)||0,c=[];return(e.tax_mode||`single`)===`per_line`&&(t.tax1_rate&&c.push(`${e.tax1_label||`Tax`} ${t.tax1_rate}%`),t.tax2_rate&&c.push(`${e.tax2_label||`Tax 2`} ${t.tax2_rate}%`)),`<tr>
        <td class="num">${r+1}</td>
        <td class="desc">${i(t.description)}${c.length?`<div class="tax-tags">${c.map(i).join(` • `)}</div>`:``}</td>
        <td class="right">${a}${t.unit?` <span style="color:#666;font-size:0.85em">${i(String(t.unit))}</span>`:``}</td>
        <td class="right">${n(o)}</td>
        <td class="right">${n(s)}</td>
      </tr>`}).join(``),g=[];if(g.push(`<tr><td>Subtotal</td><td class="right">${n(e.subtotal)}</td></tr>`),(Number(e.discount_amount)||0)>0&&g.push(`<tr><td>Discount${e.discount_percent?` (${e.discount_percent}%)`:``}</td><td class="right">-${n(e.discount_amount)}</td></tr>`),(Number(e.tax_amount)||0)>0&&g.push(`<tr><td>${i(e.tax1_label||`Tax`)}${e.tax_rate?` (${e.tax_rate}%)`:``}</td><td class="right">${n(e.tax_amount)}</td></tr>`),(Number(e.tax2_amount)||0)>0){let t=e.tax_mode===`compound`?` · compound`:``;g.push(`<tr><td>${i(e.tax2_label||`Tax 2`)}${e.tax2_rate?` (${e.tax2_rate}%)`:``}${t}</td><td class="right">${n(e.tax2_amount)}</td></tr>`)}g.push(`<tr class="grand"><td>Total</td><td class="right">${n(e.total)}</td></tr>`),(e.kind===`invoice`||e.kind===`receipt`)&&((Number(e.amount_paid)||0)>0&&g.push(`<tr><td>Amount Paid</td><td class="right">-${n(e.amount_paid)}</td></tr>`),e.kind===`invoice`&&(Number(e.balance_due)||0)>0&&g.push(`<tr class="balance"><td>Balance Due</td><td class="right">${n(e.balance_due)}</td></tr>`));let _=e=>e.filter(([,e])=>e!=null&&e!==``&&Number(e)>0),v=e.dispatch?_([[`T&M (call-out)`,e.dispatch.nbd_tm],[`Hourly`,e.dispatch.hourly],[`Half Day`,e.dispatch.half_day],[`Full Day`,e.dispatch.full_day]]):[],y=e.dispatch?_([[`T&M (call-out)`,e.dispatch.sbd_tm],[`Hourly`,e.dispatch.sbd_hourly],[`Half Day`,e.dispatch.sbd_half_day],[`Full Day`,e.dispatch.sbd_full_day]]):[],b=(e,t)=>t.length?`<div class="dispatch-sub">
        <div class="dispatch-sub-title">${i(e)}</div>
        <table class="mini"><thead><tr><th>Service</th><th class="right">Rate</th></tr></thead>
          <tbody>${t.map(([e,t])=>`<tr><td>${i(e)}</td><td class="right">${n(t)}</td></tr>`).join(``)}</tbody>
        </table>
      </div>`:``,x=v.length||y.length||e.dispatch?.remarks?`<div class="block">
        <div class="block-title">Dispatch Pricing</div>
        ${b(`NBD (Next Business Day)`,v)}
        ${b(`SBD (Same Business Day)`,y)}
        ${e.dispatch?.remarks?`<div class="muted pre">${i(e.dispatch.remarks)}</div>`:``}
      </div>`:``,S=(e,t)=>t?`
    <div class="party">
      <div class="party-label">${i(e)}</div>
      ${t.name?`<div class="party-name">${i(t.name)}</div>`:``}
      ${t.address?`<div class="muted pre">${i(t.address)}</div>`:``}
      ${t.email?`<div class="muted">${i(t.email)}</div>`:``}
      ${t.phone?`<div class="muted">${i(t.phone)}</div>`:``}
    </div>`:``,C=e.status?`<span class="badge">${i(String(e.status).toUpperCase())}</span>`:``,w=e.linkedRef?`<div class="muted small">From ${i(e.linkedRef.kind)} ${i(e.linkedRef.number)}</div>`:``,T=e.kind===`receipt`?`
    <div class="block payment">
      <div class="block-title">Payment Details</div>
      <table class="mini">
        ${m?`<tr><td>Paid On</td><td class="right">${i(m)}</td></tr>`:``}
        ${e.payment_method?`<tr><td>Method</td><td class="right">${i(e.payment_method)}</td></tr>`:``}
        ${e.payment_reference?`<tr><td>Reference</td><td class="right">${i(e.payment_reference)}</td></tr>`:``}
        <tr class="grand"><td>Amount</td><td class="right">${n(e.amount_paid??e.total)}</td></tr>
      </table>
    </div>`:``,E=e.payment_details,D=e.kind===`invoice`&&E&&(E.account_name||E.iban||E.swift_bic||E.bank_name_address)?`
        <div class="block bank-details">
          <div class="block-title">Payment Details</div>

          <table class="mini">
            ${E.account_name?`<tr>
                    <td>Account Name</td>
                    <td class="right">${i(E.account_name)}</td>
                  </tr>`:``}

            ${E.iban?`<tr>
                    <td>IBAN</td>
                    <td class="right">${i(E.iban)}</td>
                  </tr>`:``}

            ${E.swift_bic?`<tr>
                    <td>Swift / BIC</td>
                    <td class="right">${i(E.swift_bic)}</td>
                  </tr>`:``}

            ${E.bank_name_address?`<tr>
                    <td>Bank Name and Address</td>
                    <td class="right pre">${i(E.bank_name_address)}</td>
                  </tr>`:``}
          </table>
        </div>
      `:``;return`<!DOCTYPE html><html><head><meta charset="utf-8"/>
<title>${d} ${i(e.number||``)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; margin: 0; color: #0f172a; background: #f8fafc; }
  .page { max-width: 820px; margin: 24px auto; padding: 40px 44px; background: #ffffff; box-shadow: 0 1px 3px rgba(0,0,0,.06); }
  .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; padding-bottom: 18px; border-bottom: 3px solid ${o}; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand img { max-height: 56px; max-width: 200px; object-fit: contain; }
  .company { font-size: 18px; font-weight: 700; color: ${o}; line-height: 1.2; }
  .doc-meta { text-align: right; }
  .doc-label { font-size: 26px; font-weight: 800; letter-spacing: 1px; color: ${o}; margin: 0; }
  .doc-num { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #475569; font-size: 13px; margin-top: 2px; }
  .badge { display: inline-block; margin-top: 8px; padding: 3px 10px; border-radius: 999px; background: ${s}1A; color: ${s}; font-size: 11px; font-weight: 700; letter-spacing: .5px; }
  .meta-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px 18px; margin: 14px 0 4px; font-size: 12px; }
  .meta-grid .label { color: #64748b; text-transform: uppercase; font-size: 10px; letter-spacing: .5px; }
  .meta-grid .value { color: #0f172a; font-weight: 600; }
  .parties { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin: 22px 0 8px; }
  .party-label { color: #64748b; text-transform: uppercase; font-size: 10px; letter-spacing: .5px; margin-bottom: 4px; }
  .party-name { font-weight: 700; color: #0f172a; font-size: 14px; }
  .muted { color: #64748b; font-size: 12px; }
  .small { font-size: 11px; }
  .pre { white-space: pre-wrap; }
  .title { margin: 18px 0 6px; font-size: 16px; font-weight: 700; color: ${o}; }
  .lines-wrap { width: 100%; overflow: hidden; }
  table.lines { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; table-layout: fixed; }
  table.lines col.c-num { width: 28px; }
  table.lines col.c-desc { width: auto; }
  table.lines col.c-qty { width: 60px; }
  table.lines col.c-rate { width: 95px; }
  table.lines col.c-amt { width: 110px; }
  table.lines thead th { text-align: left; padding: 10px 12px; background: ${o}; color: #ffffff; font-size: 11px; text-transform: uppercase; letter-spacing: .5px; }
  table.lines thead th.right { text-align: right; }
  table.lines tbody td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; vertical-align: top; word-wrap: break-word; overflow-wrap: anywhere; line-height: 1.4; }
  table.lines tbody td.right { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  table.lines tbody td.num { color: #94a3b8; width: 28px; }
  table.lines tbody td.desc { white-space: normal; word-break: break-word; overflow-wrap: anywhere; hyphens: auto; -webkit-hyphens: auto; max-width: 0; }
  .tax-tags { font-size: 11px; color: #64748b; margin-top: 2px; }
  .totals-row { margin-top: 16px; display: grid; grid-template-columns: 1fr auto; gap: 24px; align-items: end; }
  .totals { display: flex; justify-content: flex-end; }
  table.totals-tbl { min-width: 280px; border-collapse: collapse; font-size: 13px; }
  table.totals-tbl td { padding: 6px 10px; }
  table.totals-tbl td.right { text-align: right; font-variant-numeric: tabular-nums; }
  table.totals-tbl tr.grand td { border-top: 2px solid ${o}; font-weight: 800; font-size: 15px; padding-top: 10px; color: ${o}; }
  table.totals-tbl tr.balance td { background: ${s}10; color: ${s}; font-weight: 800; }
  .block { margin-top: 22px; padding: 14px 16px; border: 1px solid #e2e8f0; border-radius: 8px; background: #f8fafc; }
  .block.payment { background: ${s}0d; border-color: ${s}40; }
  .block-title { font-size: 12px; font-weight: 700; color: ${o}; text-transform: uppercase; letter-spacing: .5px; margin-bottom: 8px; }
  table.mini { width: 100%; border-collapse: collapse; font-size: 12px; }
  table.mini td { padding: 4px 0; }
  table.mini td.right { text-align: right; font-variant-numeric: tabular-nums; }
  table.mini tr.grand td { border-top: 1px solid #cbd5e1; padding-top: 6px; font-weight: 700; }
  table.mini th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .5px; color: #64748b; padding: 4px 0; border-bottom: 1px solid #e2e8f0; }
  table.mini th.right { text-align: right; }
  .dispatch-sub { margin-top: 8px; }
  .dispatch-sub-title { font-size: 11px; font-weight: 700; color: ${s}; margin-bottom: 4px; }
  .notes { margin-top: 18px; padding: 12px 14px; background: #f1f5f9; border-left: 3px solid ${s}; border-radius: 4px; font-size: 12px; white-space: pre-wrap; }
  .signature { margin-top: 22px; border-top: 1px dashed #cbd5e1; padding-top: 12px; }
  .signature img { max-height: 80px; max-width: 240px; }
  .bank-details .pre {
    white-space: pre-wrap;
  }
  .footer { margin-top: 28px; padding-top: 14px; border-top: 1px solid #e2e8f0; color: #94a3b8; font-size: 11px; text-align: center; }
  table.lines thead { display: table-header-group; }
  table.lines tfoot { display: table-footer-group; }
  table.lines tr { page-break-inside: avoid; break-inside: avoid; }
  table.lines tbody td { orphans: 3; widows: 3; }
  .block, .notes, .signature, .totals-row, .party, table.totals-tbl, table.totals-tbl tr, table.totals-tbl tbody, .footer { page-break-inside: avoid; break-inside: avoid; }
  .header { page-break-after: avoid; break-after: avoid; }
  h1, h2, h3, .title, .block-title { page-break-after: avoid; break-after: avoid; }
  /* Keep totals + payment terms grouped with at least the previous content */
  .totals-row { page-break-before: auto; break-before: auto; page-break-inside: avoid; break-inside: avoid; }
  .signature { page-break-before: auto; break-before: auto; page-break-inside: avoid; break-inside: avoid; }
  @page { size: A4; margin: 14mm 12mm; }
  @media print {
    html, body { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { margin: 0; }
    .page { box-shadow: none; margin: 0; padding: 0; max-width: 100%; width: 100%; }
    a { color: inherit; text-decoration: none; }
    /* Force a clean break if a row would be cut — browsers honor avoid on tr above. */
    table.lines { page-break-inside: auto; break-inside: auto; }
    table.lines tbody { page-break-inside: auto; break-inside: auto; }
  }
</style>
</head><body><div class="page">
  <div class="header">
    <div class="brand">
      ${u?`<img src="${i(u)}" alt="logo"/>`:``}
      <div>
        ${c?`<div class="company">${i(c)}</div>`:``}
        ${e.from?.address?`<div class="muted pre">${i(e.from.address)}</div>`:``}
        ${e.from?.email?`<div class="muted small">${i(e.from.email)}</div>`:``}
      </div>
    </div>
    <div class="doc-meta">
      <p class="doc-label">${d}</p>
      ${e.number?`<div class="doc-num">${i(e.number)}</div>`:``}
      ${C}
      ${w}
    </div>
  </div>

  <div class="meta-grid">
    ${f?`<div><div class="label">Issued</div><div class="value">${i(f)}</div></div>`:``}
    ${p?`<div><div class="label">${e.kind===`estimate`?`Valid Until`:`Due`}</div><div class="value">${i(p)}</div></div>`:``}
    ${m&&e.kind!==`receipt`?`<div><div class="label">Paid</div><div class="value">${i(m)}</div></div>`:``}
    ${e.purchase_order_number?`<div><div class="label">PO Number</div><div class="value">${i(e.purchase_order_number)}</div></div>`:``}
    ${e.title?`<div><div class="label">Reference</div><div class="value">${i(e.title)}</div></div>`:``}
  </div>

  <div class="parties">
    ${S(`From`,e.from)}
    ${S(e.kind===`receipt`?`Received From`:`Bill To`,e.to)}
  </div>

  ${h?`
  <div class="lines-wrap">
  <table class="lines">
    <colgroup><col class="c-num"/><col class="c-desc"/><col class="c-qty"/><col class="c-rate"/><col class="c-amt"/></colgroup>
    <thead><tr>
      <th>#</th><th>Description</th><th class="right">Qty</th><th class="right">Rate</th><th class="right">Amount</th>
    </tr></thead>
    <tbody>${h}</tbody>
  </table>
  </div>`:``}
    <div class="totals-row">
    <div></div>

    <div class="totals">
      <table class="totals-tbl">${g.join(``)}</table>
    </div>
  </div>

  ${D}
  ${T}

  ${x}
  ${e.payment_terms?`<div class="notes"><strong>Payment Terms</strong><br/>${i(e.payment_terms)}</div>`:``}
  ${e.notes?`<div class="notes"><strong>Notes</strong><br/>${i(e.notes)}</div>`:``}
  ${e.signature_data?`<div class="signature"><div class="muted small">Signed${e.signed_at?` on `+new Date(e.signed_at).toLocaleString():``}${e.signed_by?` by `+i(e.signed_by):``}</div><img src="${i(e.signature_data)}" alt="signature"/></div>`:``}
  ${l?`<div class="footer">${i(l)}</div>`:`<div class="footer">This document was generated electronically.</div>`}
</div>
<script>
(function(){
  // A4 printable area at 96dpi with 14mm/12mm margins ≈ 703 x 1056 px.
  // These are conservative fallbacks; actual values are measured at runtime
  // from the document's CSS environment via a 1mm probe.
  var MAX_W = 703;
  var MAX_H = 1056;

  // Measure real px-per-mm and derive printable height from the @page rule
  // (size: A4; margin: 14mm 12mm). This avoids drift between the constant
  // and the browser's actual layout, which is what produced blank bands.
  function getPageMetrics(){
    var probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;left:-9999px;top:-9999px;height:100mm;width:100mm;';
    document.body.appendChild(probe);
    var pxPerMm = probe.getBoundingClientRect().height / 100;
    probe.parentNode.removeChild(probe);
    if (!isFinite(pxPerMm) || pxPerMm <= 0) pxPerMm = 96 / 25.4;
    var pageH = 297 * pxPerMm;
    var pageW = 210 * pxPerMm;
    var marginV = 14 * pxPerMm;
    var marginH = 12 * pxPerMm;
    var contentH = pageH - 2 * marginV;
    var contentW = pageW - 2 * marginH;
    return { pxPerMm: pxPerMm, pageH: pageH, contentH: contentH, contentW: contentW, marginV: marginV };
  }

  // Legibility floor: never shrink below 80% of base (≈10.4px on 13px base).
  // Once the floor is reached, allow wrapping inside line cells so content keeps
  // fitting horizontally without becoming too small to read.
  var MIN_SCALE = 0.8;
  function fitWidth(page){
    var scale = 1;
    var iter = 0;
    var hitFloor = false;
    while (iter++ < 14) {
      var overflow = false;
      var tables = page.querySelectorAll('table.lines, table.totals-tbl');
      for (var i=0;i<tables.length;i++){
        if (tables[i].scrollWidth > tables[i].clientWidth + 1) { overflow = true; break; }
      }
      if (!overflow && page.scrollWidth <= MAX_W + 4) break;
      if (scale - 0.05 < MIN_SCALE) { hitFloor = true; break; }
      scale -= 0.05;
      page.style.fontSize = (scale * 100).toFixed(1) + '%';
      var cells = page.querySelectorAll('table.lines th, table.lines td');
      for (var j=0;j<cells.length;j++){ cells[j].style.padding = (8*scale).toFixed(1)+'px '+(10*scale).toFixed(1)+'px'; }
    }
    if (hitFloor) {
      // Pin to the minimum readable scale and let description cells wrap cleanly
      // instead of shrinking text further. Numeric cells stay on a single line.
      scale = MIN_SCALE;
      page.style.fontSize = (scale * 100).toFixed(1) + '%';
      var cells2 = page.querySelectorAll('table.lines th, table.lines td');
      for (var k=0;k<cells2.length;k++){
        cells2[k].style.padding = (8*scale).toFixed(1)+'px '+(10*scale).toFixed(1)+'px';
      }
      var descCells = page.querySelectorAll('table.lines td.desc');
      for (var d=0;d<descCells.length;d++){
        var dc = descCells[d];
        dc.style.whiteSpace = 'normal';
        dc.style.wordBreak = 'break-word';
        dc.style.overflowWrap = 'anywhere';
        dc.style.hyphens = 'auto';
        dc.style.webkitHyphens = 'auto';
        dc.style.lineHeight = '1.35';
      }
    }
    return scale;
  }

  // Insert explicit page-break spacers before any line-row that would cross a page boundary.
  function paginateRows(page, metrics){
    var rows = page.querySelectorAll('table.lines tbody tr');
    if (!rows.length) return;
    page.querySelectorAll('.pb-spacer').forEach(function(n){ n.remove(); });
    var pageTop = page.getBoundingClientRect().top;
    var contentH = metrics.contentH;
    // Bottom safety margin scales with px-per-mm so it stays ~2mm regardless of DPI.
    var safety = Math.max(4, metrics.pxPerMm * 2);
    for (var i=0;i<rows.length;i++){
      var r = rows[i];
      var rect = r.getBoundingClientRect();
      var topOnPage = ((rect.top - pageTop) % contentH + contentH) % contentH;
      var bottomOnPage = topOnPage + rect.height;
      if (bottomOnPage > contentH - safety) {
        var remaining = contentH - topOnPage;
        // Cap to remaining space (no extra padding) so we never produce a
        // visible blank band larger than the actual gap to the page edge.
        var h = Math.max(0, remaining - 1);
        var spacer = document.createElement('tr');
        spacer.className = 'pb-spacer';
        var td = document.createElement('td');
        td.colSpan = 5;
        td.style.padding = '0';
        td.style.border = '0';
        td.style.height = h + 'px';
        td.style.pageBreakAfter = 'always';
        td.style.breakAfter = 'page';
        spacer.appendChild(td);
        r.parentNode.insertBefore(spacer, r);
      }
    }
  }

  // Push atomic blocks (totals row, signature, footer) onto a fresh page if they
  // would otherwise straddle a page boundary. Spacer height is the *exact*
  // remaining space on the current page (measured, not constant-based) so we
  // don't introduce blank bands on the next page.
  function paginateBlocks(page, metrics){
    page.querySelectorAll('.pb-block-spacer').forEach(function(n){ n.remove(); });
    var pageTop = page.getBoundingClientRect().top;
    var contentH = metrics.contentH;
    var safety = Math.max(4, metrics.pxPerMm * 2);
    var selectors = ['.totals-row', '.signature', '.footer', '.notes'];
    for (var s=0;s<selectors.length;s++){
      var blocks = page.querySelectorAll(selectors[s]);
      for (var i=0;i<blocks.length;i++){
        var el = blocks[i];
        // Skip blocks that already follow a forced break (no measurable gap).
        var rect = el.getBoundingClientRect();
        var topOnPage = ((rect.top - pageTop) % contentH + contentH) % contentH;
        var bottomOnPage = topOnPage + rect.height;
        // Only intervene if the block fits on its own page AND currently straddles.
        if (rect.height < contentH - safety && bottomOnPage > contentH - safety) {
          var remaining = contentH - topOnPage;
          var h = Math.max(0, remaining - 1);
          var spacer = document.createElement('div');
          spacer.className = 'pb-block-spacer';
          spacer.style.height = h + 'px';
          spacer.style.margin = '0';
          spacer.style.padding = '0';
          spacer.style.pageBreakAfter = 'always';
          spacer.style.breakAfter = 'page';
          el.parentNode.insertBefore(spacer, el);
        }
      }
    }
  }

  function run(){
    var page = document.querySelector('.page');
    if (!page) return;
    var metrics = getPageMetrics();
    // Keep MAX_W/MAX_H in sync with measured values for fitWidth's loop.
    MAX_W = metrics.contentW;
    MAX_H = metrics.contentH;
    fitWidth(page);
    requestAnimationFrame(function(){
      paginateRows(page, metrics);
      requestAnimationFrame(function(){ paginateBlocks(page, metrics); });
    });
  }
  if (document.readyState === 'complete') run();
  else window.addEventListener('load', run);
  window.addEventListener('beforeprint', run);
  window.addEventListener('resize', run);
})();
<\/script>

</body></html>`}async function s(n){let r=await o(n),i=document.createElement(`iframe`);i.style.position=`fixed`,i.style.left=`-10000px`,i.style.top=`0`,i.style.width=`820px`,i.style.height=`1200px`,i.style.border=`0`,i.style.visibility=`hidden`,document.body.appendChild(i);try{await new Promise((e,t)=>{let n=window.setTimeout(()=>{t(Error(`PDF render timed out`))},2e4);i.onload=()=>{window.clearTimeout(n),e()},i.onerror=()=>{window.clearTimeout(n),t(Error(`PDF iframe failed to load`))},i.srcdoc=r});let n=i.contentDocument;if(!n)throw Error(`Could not access PDF document`);let a=Array.from(n.images);await Promise.all(a.map(e=>new Promise(t=>{e.complete?t():(e.onload=()=>t(),e.onerror=()=>t())}))),await new Promise(e=>requestAnimationFrame(()=>requestAnimationFrame(()=>e())));let o=n.querySelector(`.page`);if(!o)throw Error(`Invoice page could not be rendered`);let s=await e(o,{pixelRatio:2,backgroundColor:`#ffffff`,cacheBust:!0}),c=new t({orientation:`portrait`,unit:`mm`,format:`a4`,compress:!0}),l=s.width/210,u=Math.floor(297*l),d=0,f=0;for(;d<s.height;){let e=Math.min(u,s.height-d),t=document.createElement(`canvas`);t.width=s.width,t.height=e;let n=t.getContext(`2d`);if(!n)throw Error(`Could not create PDF canvas`);n.fillStyle=`#ffffff`,n.fillRect(0,0,t.width,t.height),n.drawImage(s,0,d,s.width,e,0,0,s.width,e);let r=t.toDataURL(`image/jpeg`,.92);f>0&&c.addPage();let i=e/l;c.addImage(r,`JPEG`,0,0,210,i,void 0,`FAST`),d+=e,f+=1}return c.output(`blob`)}finally{setTimeout(()=>i.remove(),1e3)}}async function c(e){let t=await o(e),n=window.open(``,`_blank`);if(!n)throw Error(`Popup blocked — allow popups for this site to open the PDF preview.`);return n.document.write(t),n.document.close(),n.onload=()=>n.print(),!0}async function l(e){if(!e?.length)throw Error(`No documents to print.`);let t=await Promise.all(e.map(e=>o(e))),n=new DOMParser,r=[],i=[];t.forEach(e=>{let t=n.parseFromString(e,`text/html`);t.querySelectorAll(`style`).forEach(e=>r.push(e.innerHTML)),i.push(t.body.innerHTML)});let a=Array.from(new Set(r)).join(`
`),s=`<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Invoices (${e.length})</title>
<style>${a}
.doc-break { page-break-after: always; break-after: page; }
.doc-break:last-child { page-break-after: auto; break-after: auto; }
</style></head><body>${i.map(e=>`<div class="doc-break">${e}</div>`).join(``)}
<script>window.addEventListener('load',function(){setTimeout(function(){window.print();},250);});<\/script>
</body></html>`,c=window.open(``,`_blank`);if(!c)throw Error(`Popup blocked — allow popups for this site to print.`);return c.document.write(s),c.document.close(),!0}async function u(e,t){let n;try{n=await o(e)}catch(e){throw Error(`Could not build document: ${e?.message||e}`)}let r=document.createElement(`iframe`);r.style.position=`fixed`,r.style.right=`0`,r.style.bottom=`0`,r.style.width=`0`,r.style.height=`0`,r.style.border=`0`,document.body.appendChild(r);try{await new Promise((e,t)=>{let i=setTimeout(()=>t(Error(`PDF render timed out`)),15e3);r.onload=()=>{clearTimeout(i),e()},r.onerror=()=>{clearTimeout(i),t(Error(`PDF iframe failed to load`))},r.srcdoc=n});let e=r.contentWindow;if(!e)throw Error(`PDF preview window unavailable (browser blocked it).`);e.document.title=t.replace(/\.pdf$/i,``),e.focus(),e.print()}finally{setTimeout(()=>r.remove(),1500)}}export{s as a,r as i,n,c as o,u as r,l as s,o as t};