// Cobros y facturas del Candy: elegir qué se cobra (por producto y precio), registrar la factura
// y llevar el historial. Cada renglón de ticket guarda cuánto se pagó (pag) y el ticket queda
// "cobrada" cuando se pagó entero. Las facturas viven en consig_portal/{pid}.facturas.
(function(){
  function C(){ return window.ptCore; }
  var Q={ sel:{}, extra:[], nro:'', fecha:'', abierta:null, verExtra:false };
  function hoy(){ var d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
  function facturas(){ var d=C().P.doc||{}; return (d.facturas||[]).slice().sort(function(a,b){ return (b.fecha||'')<(a.fecha||'')?-1:1; }); }
  function pagDe(l){ return Math.min(C().num(l.cant), C().num(l.pag)); }
  function fTxt(s){ if(!s) return ''; var p=s.split('-'); return p[2]+'/'+p[1]+'/'+p[0]; }

  // Lo que se debe, agrupado por producto + precio (el precio es el del día de la venta)
  function pendientes(){
    var c=C(), G={}, its={}; c.items().forEach(function(it){ its[it.id]=it; });
    c.P.ventas.filter(function(v){ return !v.anulada && !v.cobrada; })
      .sort(function(a,b){ return (a.dia||'')<(b.dia||'')?-1:1; })
      .forEach(function(v){
        c.lineasDe(v).forEach(function(l,i){
          var p=c.num(l.cant)-pagDe(l); if(p<=0) return;
          var key=l.k+'|'+c.num(l.precio);
          var g=G[key]||(G[key]={ key:key, k:l.k, nombre:(its[l.k]||{}).nombre||l.nombre, precio:c.num(l.precio), pend:0, refs:[], dias:[] });
          g.pend+=p; g.refs.push({ v:v.id, i:i, p:p }); if(g.dias.indexOf(v.dia)<0) g.dias.push(v.dia);
        });
      });
    var arr=Object.keys(G).map(function(k){ return G[k]; }).sort(function(a,b){ return a.nombre.localeCompare(b.nombre) || b.precio-a.precio; });
    // marcar productos con más de un precio pendiente
    var n={}; arr.forEach(function(g){ n[g.k]=(n[g.k]||0)+1; }); arr.forEach(function(g){ g.variosPrecios=n[g.k]>1; });
    return arr;
  }
  function seleccion(G){
    var c=C(), L=[], tot=0, u=0;
    G.forEach(function(g){ var n=Math.min(g.pend, c.num(Q.sel[g.key])); if(n>0){ L.push({ g:g, n:n }); tot+=n*g.precio; u+=n; } });
    Q.extra.forEach(function(x){ var n=c.num(x.cant), pr=c.num(x.precio); if(x.nombre && n>0){ tot+=n*pr; u+=n; } });
    return { L:L, tot:tot, u:u };
  }
  function textoFactura(G){
    var c=C(), s=seleccion(G), lin=[];
    s.L.forEach(function(x){ lin.push(x.g.nombre+' — '+x.n+' × '+c.peso(x.g.precio)+' = '+c.peso(x.n*x.g.precio)); });
    Q.extra.forEach(function(x){ var n=c.num(x.cant), pr=c.num(x.precio); if(x.nombre && n>0) lin.push(x.nombre+' — '+n+' × '+c.peso(pr)+' = '+c.peso(n*pr)); });
    return lin.join('\n')+'\n\nTotal: '+c.peso(s.tot);
  }

  function html(){
    var c=C(), G=pendientes(), s=seleccion(G), F=facturas(), r=c.resumen();
    if(!Q.fecha) Q.fecha=hoy();
    var cobrado=F.reduce(function(a,f){ return a+c.num(f.monto); },0);
    var h='<div class="cs-in"><div class="cs-titulo"><div><h2>Cobros y facturas</h2><p class="cs-sub">Elegí qué te está pagando Rubén, registrá la factura y queda todo anotado. Cada venta se cobra al precio que tenía el día que se vendió.</p></div></div>';
    if(Q.aviso){ h+='<div class="cs-ok">'+c.esc(Q.aviso)+'</div>'; Q.aviso=''; }
    h+='<div class="cs-kpis">'+
      '<div class="cs-kpi destacado"><span>Te debe ahora</span><b>'+c.peso(r.tot.m)+'</b><small>'+c.cant(r.tot.u)+' productos vendidos sin pagar</small></div>'+
      '<div class="cs-kpi"><span>Seleccionado para cobrar</span><b>'+c.peso(s.tot)+'</b><small>'+c.cant(s.u)+' productos</small></div>'+
      '<div class="cs-kpi"><span>Facturas registradas</span><b>'+F.length+'</b><small>'+(F.length?'Total '+c.peso(cobrado):'todavía ninguna')+'</small></div>'+
    '</div>';

    // 1. Qué se cobra
    h+='<div class="cs-card"><div class="cs-card-h"><div><h3>1 · ¿Qué te está pagando?</h3><small class="cs-gris">Lo vendido según los tickets que cargó Rubén, separado por precio.</small></div>'+
      (G.length?'<div class="cb-acc"><button type="button" class="cs-btn" data-cb="todo">Todo</button><button type="button" class="cs-btn ghost" data-cb="nada">Nada</button></div>':'')+'</div>';
    if(!G.length) h+='<div class="cs-vacio">✓ No hay ventas sin cobrar en la web.</div>';
    else{
      h+='<div class="cs-tabla-wrap"><table class="cs-tabla cb-tabla"><thead><tr><th>Producto</th><th class="num">Precio</th><th class="num">Debe</th><th class="num">Cobrar</th><th class="num">Subtotal</th></tr></thead><tbody>';
      G.forEach(function(g){
        var n=Math.min(g.pend, c.num(Q.sel[g.key]));
        h+='<tr class="'+(n?'on':'')+'"><td><b>'+c.esc(g.nombre)+'</b>'+(g.variosPrecios?' <i class="cb-tag">otro precio</i>':'')+'<small class="cs-gris">Vendido '+g.dias.map(function(d){ return d?c.diaTxt(d):''; }).join(', ')+'</small></td>'+
          '<td class="num">'+c.peso(g.precio)+'</td><td class="num">'+c.cant(g.pend)+'</td>'+
          '<td class="num"><div class="cb-cant"><button type="button" data-cb="menos" data-key="'+c.esc(g.key)+'">−</button><input inputmode="numeric" data-cb-n="'+c.esc(g.key)+'" value="'+(n||'')+'" placeholder="0"><button type="button" data-cb="mas" data-key="'+c.esc(g.key)+'">+</button></div></td>'+
          '<td class="num">'+(n?c.peso(n*g.precio):'—')+'</td></tr>';
      });
      h+='</tbody></table></div>';
    }
    // renglones fuera de la web
    h+='<div class="cb-extra">';
    if(Q.extra.length){
      h+='<div class="cb-extra-t">Cosas que no están cargadas en la web (por ejemplo del Excel viejo)</div>';
      Q.extra.forEach(function(x,i){
        h+='<div class="cb-extra-f"><input placeholder="Producto" data-cb-x="nombre" data-i="'+i+'" value="'+c.esc(x.nombre||'')+'"><input inputmode="numeric" placeholder="Cant." data-cb-x="cant" data-i="'+i+'" value="'+c.esc(x.cant||'')+'"><input inputmode="numeric" placeholder="Precio" data-cb-x="precio" data-i="'+i+'" value="'+c.esc(x.precio||'')+'"><button type="button" class="cs-link" data-cb="quitar-x" data-i="'+i+'">Quitar</button></div>';
      });
    }
    h+='<button type="button" class="cs-link" data-cb="mas-x">+ Agregar algo que no está en la web</button></div></div>';

    // 2. Factura
    h+='<div class="cs-card"><div class="cs-card-h"><div><h3>2 · Factura</h3><small class="cs-gris">Copiá el detalle para hacer la factura en ARCA y después registrala acá.</small></div></div><div class="cb-fact">'+
      '<label>Nº de factura<input class="cg-in" data-cb-f="nro" placeholder="00003-00000037" value="'+c.esc(Q.nro)+'"></label>'+
      '<label>Fecha<input class="cg-in" type="date" data-cb-f="fecha" value="'+c.esc(Q.fecha)+'"></label>'+
      '<div class="cb-total"><span>Total</span><b>'+c.peso(s.tot)+'</b></div>'+
      '<div class="cb-btns"><button type="button" class="cs-btn" data-cb="copiar"'+(s.u?'':' disabled')+'>📋 Copiar detalle</button><button type="button" class="cs-btn primario" data-cb="registrar"'+(s.u?'':' disabled')+'>✓ Registrar cobro</button></div>'+
    '</div></div>';

    // 3. Historial
    h+='<div class="cs-card"><div class="cs-card-h"><div><h3>Facturas registradas</h3><small class="cs-gris">Lo que ya te pagó. Rubén también las ve.</small></div></div>';
    if(!F.length) h+='<div class="cs-vacio">Todavía no registraste ninguna.</div>';
    else h+='<div class="cs-movs">'+F.map(function(f){
      var ab=Q.abierta===f.id, u=(f.lineas||[]).reduce(function(a,l){ return a+c.num(l.cant); },0);
      return '<div class="cb-f"><button type="button" class="cs-mov cb-fh" data-cb="abrir" data-id="'+c.esc(f.id)+'"><span class="cs-tag verde">Pagado</span><div class="cs-mov-t"><b>Factura '+c.esc(f.nro||'s/n')+'</b><small>'+fTxt(f.fecha)+' · '+c.cant(u)+' productos</small></div><div class="cs-mov-r"><b>'+c.peso(f.monto)+'</b><small>'+(ab?'ocultar ▲':'ver detalle ▼')+'</small></div></button>'+
        (ab?'<div class="cb-det">'+(f.lineas||[]).map(function(l){ return '<div><span>'+c.esc(l.nombre)+(l.manual?' <i class="cb-tag gris">fuera de la web</i>':'')+'</span><span>'+c.cant(l.cant)+' × '+c.peso(l.precio)+'</span><b>'+c.peso(c.num(l.cant)*c.num(l.precio))+'</b></div>'; }).join('')+
          (f.nota?'<p class="cs-gris">'+c.esc(f.nota)+'</p>':'')+'<button type="button" class="cs-link rojo" data-cb="borrar" data-id="'+c.esc(f.id)+'">Borrar esta factura (las ventas vuelven a quedar sin pagar)</button></div>':'')+'</div>';
    }).join('')+'</div>';
    h+='</div>';
    return h+'</div>';
  }

  function registrar(){
    var c=C(), G=pendientes(), s=seleccion(G);
    if(!s.u) return;
    if(!confirm('¿Registrar el cobro de '+c.peso(s.tot)+' ('+c.cant(s.u)+' productos)'+(Q.nro?' con la factura '+Q.nro:'')+'?')) return;
    var porTicket={}, lineas=[];
    s.L.forEach(function(x){
      var falta=x.n, refs=[];
      x.g.refs.forEach(function(rf){ if(falta<=0) return; var t=Math.min(falta, rf.p); falta-=t; refs.push({ v:rf.v, i:rf.i, c:t }); (porTicket[rf.v]||(porTicket[rf.v]=[])).push({ i:rf.i, c:t }); });
      lineas.push({ k:x.g.k, nombre:x.g.nombre, cant:x.n, precio:x.g.precio, refs:refs });
    });
    Q.extra.forEach(function(x){ var n=c.num(x.cant); if(x.nombre && n>0) lineas.push({ nombre:String(x.nombre).trim(), cant:n, precio:c.num(x.precio), manual:true }); });
    var fac={ id:c.nuevoId(), nro:String(Q.nro||'').trim(), fecha:Q.fecha||hoy(), monto:s.tot, lineas:lineas, por:c.emailAct(), creada:Date.now() };
    var ref=c.db().collection('consig_portal').doc(c.P.pid), bt=c.db().batch();
    Object.keys(porTicket).forEach(function(vid){
      var v=c.P.ventas.find(function(x){ return x.id===vid; }); if(!v) return;
      var L=c.lineasDe(v).map(function(l){ return Object.assign({}, l); });
      porTicket[vid].forEach(function(a){ L[a.i].pag=c.num(L[a.i].pag)+a.c; });
      var todo=L.every(function(l){ return c.num(l.pag)>=c.num(l.cant); });
      var upd={ lineas:L };
      if(todo){ upd.cobrada=true; upd.cobradaEn=c.FV().serverTimestamp(); upd.cobradaPor=c.emailAct(); upd.factura=fac.nro; }
      bt.update(ref.collection('ventas').doc(vid), upd);
    });
    bt.update(ref, { facturas: c.FV().arrayUnion(fac) });
    bt.commit().then(function(){ if(document.activeElement) document.activeElement.blur(); Q.sel={}; Q.extra=[]; Q.nro=''; Q.aviso='✓ Cobro de '+c.peso(s.tot)+' registrado.'; c.pintar(); })
      .catch(function(err){ alert('No se pudo guardar: '+err.message); });
  }
  function borrar(id){
    var c=C(), f=(c.P.doc.facturas||[]).find(function(x){ return x.id===id; }); if(!f) return;
    if(!confirm('¿Borrar la factura '+(f.nro||'')+' de '+c.peso(f.monto)+'?\n\nLas ventas que cubría vuelven a quedar sin pagar.')) return;
    var ref=c.db().collection('consig_portal').doc(c.P.pid), bt=c.db().batch(), porTicket={};
    (f.lineas||[]).forEach(function(l){ (l.refs||[]).forEach(function(rf){ (porTicket[rf.v]||(porTicket[rf.v]=[])).push(rf); }); });
    Object.keys(porTicket).forEach(function(vid){
      var v=c.P.ventas.find(function(x){ return x.id===vid; }); if(!v) return;
      var L=c.lineasDe(v).map(function(l){ return Object.assign({}, l); });
      porTicket[vid].forEach(function(rf){ if(L[rf.i]) L[rf.i].pag=Math.max(0, c.num(L[rf.i].pag)-c.num(rf.c)); });
      bt.update(ref.collection('ventas').doc(vid), { lineas:L, cobrada:false, factura:c.FV().delete() });
    });
    bt.update(ref, { facturas:(c.P.doc.facturas||[]).filter(function(x){ return x.id!==id; }) });
    bt.commit().then(function(){ Q.abierta=null; Q.aviso='Factura borrada.'; c.pintar(); }).catch(function(err){ alert('No se pudo borrar: '+err.message); });
  }

  function enOverlay(e){ return e.target.closest && e.target.closest('#pt-overlay'); }
  document.addEventListener('click', function(e){
    var b=e.target.closest('[data-cb]'); if(!b || !enOverlay(e)) return;
    var c=C(), a=b.dataset.cb, G;
    if(a==='todo'){ pendientes().forEach(function(g){ Q.sel[g.key]=g.pend; }); c.pintar(); return; }
    if(a==='nada'){ Q.sel={}; c.pintar(); return; }
    if(a==='mas' || a==='menos'){ G=pendientes().find(function(g){ return g.key===b.dataset.key; }); if(!G) return; var n=c.num(Q.sel[G.key])+(a==='mas'?1:-1); Q.sel[G.key]=Math.max(0,Math.min(G.pend,n)); c.pintar(); return; }
    if(a==='mas-x'){ Q.extra.push({nombre:'',cant:'',precio:''}); c.pintar(); return; }
    if(a==='quitar-x'){ Q.extra.splice(+b.dataset.i,1); c.pintar(); return; }
    if(a==='abrir'){ Q.abierta = Q.abierta===b.dataset.id ? null : b.dataset.id; c.pintar(); return; }
    if(a==='borrar'){ borrar(b.dataset.id); return; }
    if(a==='registrar'){ registrar(); return; }
    if(a==='copiar'){ var t=textoFactura(pendientes()); var ok=function(){ b.textContent='✓ Copiado'; setTimeout(function(){ b.textContent='📋 Copiar detalle'; },1500); };
      if(navigator.clipboard) navigator.clipboard.writeText(t).then(ok, function(){ prompt('Copiá:', t); }); else prompt('Copiá:', t); return; }
  });
  document.addEventListener('change', function(e){
    if(!enOverlay(e)) return; var t=e.target, c=C();
    if(t.dataset.cbN){ Q.sel[t.dataset.cbN]=c.num(t.value); c.pintar(); }
    else if(t.dataset.cbX){ Q.extra[+t.dataset.i][t.dataset.cbX]=t.value; c.pintar(); }
    else if(t.dataset.cbF){ Q[t.dataset.cbF]=t.value; }
  });

  (function(){
    var st=document.createElement('style');
    st.textContent=
      '.cb-acc{display:flex;gap:6px}.cb-tabla td small{display:block;margin-top:2px;font-size:0.76rem}.cb-tabla tr.on td{background:#F0F8F3}'+
      '.cb-tag{font-style:normal;font-size:0.68rem;font-weight:700;background:#FEF3C7;color:#92400E;padding:2px 6px;border-radius:99px;margin-left:4px;vertical-align:1px}.cb-tag.gris{background:#F1EEE9;color:#6B665E}'+
      '.cb-cant{display:inline-flex;align-items:center;border:1px solid #DCD6CD;border-radius:8px;overflow:hidden;background:#fff}.cb-cant button{border:none;background:#F7F5F1;width:30px;height:32px;font-size:1rem;cursor:pointer}.cb-cant input{width:44px;border:none;text-align:center;font:inherit;font-weight:700;height:32px}'+
      '.cb-extra{padding:12px 18px 16px;border-top:1px solid #EEEAE4}.cb-extra-t{font-size:0.82rem;font-weight:600;color:#6B665E;margin-bottom:8px}'+
      '.cb-extra-f{display:grid;grid-template-columns:1fr 80px 110px auto;gap:8px;margin-bottom:8px;align-items:center}.cb-extra-f input{border:1px solid #DCD6CD;border-radius:8px;padding:8px 10px;font:inherit;min-width:0}'+
      '.cb-fact{display:grid;grid-template-columns:1fr 170px 160px;gap:14px;padding:16px 18px;align-items:end}.cb-fact label{display:flex;flex-direction:column;gap:5px;font-size:0.8rem;font-weight:600;color:#6B665E}'+
      '.cb-total{display:flex;flex-direction:column;gap:2px}.cb-total span{font-size:0.8rem;font-weight:600;color:#6B665E}.cb-total b{font-size:1.4rem}'+
      '.cb-btns{grid-column:1/-1;display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}'+
      '.cb-f{border-bottom:1px solid #F1EEE9}.cb-f:last-child{border-bottom:none}.cb-fh{width:100%;background:none;border:none;font:inherit;text-align:left;cursor:pointer;color:inherit}'+
      '.cb-det{padding:4px 18px 14px 18px;background:#FAF9F7}.cb-det>div{display:grid;grid-template-columns:1fr auto 100px;gap:10px;padding:6px 0;font-size:0.88rem;border-bottom:1px dashed #E8E3DB}.cb-det>div b{text-align:right}'+
      '.cs-link.rojo{color:#B91C1C;margin-top:10px}'+
      '@media(max-width:640px){.cb-fact{grid-template-columns:1fr 1fr}.cb-fact label:first-child{grid-column:1/-1}.cb-extra-f{grid-template-columns:1fr 60px 84px}.cb-extra-f .cs-link{grid-column:1/-1;justify-self:start}}';
    document.head.appendChild(st);
  })();

  window.ptCobros = { html:html, entrar:function(){ Q.sel={}; Q.extra=[]; }, facturas:facturas };
})();
