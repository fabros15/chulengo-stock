// Copia de seguridad: baja en un archivo todo lo que la cuenta tiene guardado
// (remitos, clientes de remito, presupuestos, etiquetas, QR, SVG, preferencias, el Candy
// y los estados de cuenta que viven en este navegador). Es solo lectura: no cambia nada.
(function(){
  var KEY_ULT = 'chulengo_ultima_copia';

  function db(){ return firebase.firestore(); }
  function usuario(){ return window.currentUser || (firebase.auth && firebase.auth().currentUser); }
  function colab(){ return typeof isColaborador === 'function' && isColaborador(); }
  function pad(n){ return ('0'+n).slice(-2); }

  // Fechas de Firestore -> texto ISO, para que el archivo se pueda leer y volver a cargar.
  function limpio(v){
    if(v === null || v === undefined) return v;
    if(typeof v.toDate === 'function'){ try{ return v.toDate().toISOString(); }catch(_){ return null; } }
    if(Array.isArray(v)) return v.map(limpio);
    if(typeof v === 'object'){ var o = {}; Object.keys(v).forEach(function(k){ o[k] = limpio(v[k]); }); return o; }
    return v;
  }
  function docs(snap){ return snap.docs.map(function(d){ return { id:d.id, datos:limpio(d.data()) }; }); }
  function deUid(col){ return db().collection(col).where('uid','==',usuario().uid).get().then(docs); }
  function deEquipo(col){
    var ref = db().collection(col);
    var q = colab() ? ref.where('equipo','==', (typeof EQUIPO!=='undefined'?EQUIPO:'chulengo')) : ref.where('uid','==',usuario().uid);
    return q.get().then(docs);
  }
  function seguro(nombre, p, avisos){
    return p.catch(function(e){ avisos.push(nombre+': '+((e && e.message) || e)); return null; });
  }
  function candy(){
    if(!colab()) return Promise.resolve(null);
    return db().collection('consig_portal').get().then(function(snap){
      return Promise.all(snap.docs.map(function(d){
        return Promise.all([
          d.ref.collection('ventas').get().then(docs),
          d.ref.collection('privado').get().then(docs).catch(function(){ return null; })
        ]).then(function(r){ return { id:d.id, datos:limpio(d.data()), ventas:r[0], privado:r[1] }; });
      }));
    });
  }
  function navegador(){
    var o = {};
    ['chulengo_estados_cuenta','chulengo_ec_marca','chulengo_marca','chulengo_formas_pago','chulengo_receptores'].forEach(function(k){
      try{ var v = localStorage.getItem(k); if(v != null){ try{ o[k] = JSON.parse(v); }catch(_){ o[k] = v; } } }catch(_){}
    });
    return o;
  }

  function contar(x){ return Array.isArray(x) ? x.length : 0; }

  window.descargarCopiaSeguridad = function(btn){
    var u = usuario();
    if(!u){ if(typeof mostrarLoginModal === 'function') mostrarLoginModal('default'); return; }
    var est = document.getElementById('bk-estado');
    var txt = btn ? btn.textContent : '';
    if(btn){ btn.disabled = true; btn.textContent = 'Armando la copia…'; }
    if(est) est.textContent = '';
    var avisos = [];
    var listo = (typeof colaboradoresListos !== 'undefined' && !colaboradoresListos && typeof cargarColaboradores === 'function')
      ? new Promise(function(r){ cargarColaboradores(r); }) : Promise.resolve();

    listo.then(function(){
      return Promise.all([
        seguro('remitos', deEquipo('remitos_historial'), avisos),
        seguro('clientes de remito', deEquipo('clientes_remito_info'), avisos),
        seguro('presupuestos', deUid('presupuestos'), avisos),
        seguro('etiquetas', deUid('etiquetas_historial'), avisos),
        seguro('QR', deUid('qr_historial'), avisos),
        seguro('SVG', deUid('svg_historial'), avisos),
        seguro('preferencias', db().collection('usuarios').doc(u.uid).get().then(function(d){ return d.exists ? limpio(d.data()) : null; }), avisos),
        seguro('Candy', candy(), avisos)
      ]);
    }).then(function(r){
      var copia = {
        tipo: 'copia-chulengo-estudio', version: 1,
        fecha: new Date().toISOString(),
        cuenta: { email: u.email, uid: u.uid, equipo: colab() },
        remitos: r[0], clientesRemito: r[1], presupuestos: r[2], etiquetas: r[3], qr: r[4], svg: r[5],
        preferencias: r[6], candy: r[7],
        enEsteNavegador: navegador(),
        noSeCopio: avisos
      };
      var d = new Date(), nombre = 'copia-chulengo-'+d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'.json';
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(copia, null, 1)], {type:'application/json'}));
      a.download = nombre; document.body.appendChild(a); a.click();
      setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 2000);
      try{ localStorage.setItem(KEY_ULT, String(Date.now())); }catch(_){}
      var ec = (copia.enEsteNavegador.chulengo_estados_cuenta || []);
      var res = contar(copia.remitos)+' remitos · '+contar(copia.presupuestos)+' presupuestos · '+contar(copia.etiquetas)+' etiquetas · '+(Array.isArray(ec)?ec.length:0)+' estados de cuenta'+(copia.candy?' · Candy':'');
      if(est) est.innerHTML = '✓ Listo: <b>'+nombre+'</b><br><span style="color:#6B655C">'+res+'</span>'+(avisos.length?'<br><span style="color:#B45309">No se pudo copiar: '+avisos.map(function(x){ return x.split(':')[0]; }).join(', ')+'</span>':'');
      pintarUltima();
    }).catch(function(e){
      if(est) est.innerHTML = '<span style="color:#B91C1C">No se pudo armar la copia: '+((e && e.message) || e)+'</span>';
    }).then(function(){ if(btn){ btn.disabled = false; btn.textContent = txt; } });
  };

  function pintarUltima(){
    var el = document.getElementById('bk-ultima'); if(!el) return;
    var t = 0; try{ t = Number(localStorage.getItem(KEY_ULT)) || 0; }catch(_){}
    if(!t){ el.innerHTML = '<span style="color:#B45309">Todavía no bajaste ninguna copia desde este dispositivo.</span>'; return; }
    var dias = Math.floor((Date.now()-t)/864e5), f = new Date(t);
    var cuando = dias===0 ? 'hoy' : dias===1 ? 'ayer' : 'hace '+dias+' días';
    el.innerHTML = 'Última copia desde este dispositivo: <b>'+cuando+'</b> ('+pad(f.getDate())+'/'+pad(f.getMonth()+1)+')'+
      (dias>=7 ? ' · <span style="color:#B45309">conviene bajar una nueva</span>' : '');
  }

  function montar(){
    var cab = document.getElementById('cuenta-header');
    if(!cab || document.getElementById('bk-card')) return;
    var c = document.createElement('div');
    c.id = 'bk-card';
    c.style.cssText = 'background:#fff;border:1px solid #E2DDD6;border-radius:14px;padding:1.1rem 1.25rem;margin-bottom:1.5rem;font-family:Inter,sans-serif';
    c.innerHTML =
      '<div style="display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap">'+
        '<div style="font-size:1.5rem;line-height:1">💾</div>'+
        '<div style="flex:1;min-width:200px">'+
          '<div style="font-weight:700;color:#1A1814;font-size:0.98rem">Copia de seguridad</div>'+
          '<div style="font-size:0.84rem;color:#6B655C;margin-top:3px;line-height:1.45">Baja en un archivo tus remitos, presupuestos, etiquetas, clientes, los estados de cuenta de este navegador (y si sos del equipo, el stock del Candy). Guardalo en la PC o en Drive: si algún día se pierde algo, se recupera desde ahí.</div>'+
          '<div id="bk-ultima" style="font-size:0.8rem;color:#6B655C;margin-top:8px"></div>'+
          '<div id="bk-estado" style="font-size:0.82rem;color:#14532D;margin-top:8px"></div>'+
        '</div>'+
        '<button type="button" onclick="descargarCopiaSeguridad(this)" style="background:#2D6A4F;color:#fff;border:none;border-radius:9px;padding:10px 16px;font-weight:700;font-size:0.85rem;cursor:pointer;font-family:Inter,sans-serif">⬇ Descargar copia</button>'+
      '</div>';
    cab.parentNode.insertBefore(c, cab.nextSibling);
    pintarUltima();
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
  window.addEventListener('hashchange', function(){ montar(); pintarUltima(); });
})();
