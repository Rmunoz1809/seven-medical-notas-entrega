// Órdenes en tránsito: equipos y accesorios pedidos que aún no llegan.
// Se cargan con número de orden, equipos (serial) y los transductores de cada equipo; al llegar se marcan
// y pasan a "En oficina" en el inventario.
import { llamar } from '../fb.js?v=fd403d0125818';
import { datos } from '../datos.js?v=fd403d0125818';
import { ordenesDe, enTransito } from '../comun.js?v=fd403d0125818';
import { $, $$, esc, fecha, hoyISO, chip, abrirModal, toast, coincide, diasEntre, conBoton } from '../ui.js?v=fd403d0125818';

const filtro = { ver: 'transito', q: '' };
export const ordenes = () => ordenesDe(datos.items)
  .sort((a, b) => (a.estado === 'Llegó') - (b.estado === 'Llegó') || String(a.fecha_estimada || '9').localeCompare(String(b.fecha_estimada || '9')));
export const orden = id => ordenes().find(o => o.id === id);
export const atrasada = o => o.estado !== 'Llegó' && o.fecha_estimada && o.fecha_estimada < hoyISO();

const etiq = it => esc(it.modelo || it.descripcion);
const serie = it => (it.numero_serie ? `<span class="serie">${esc(it.numero_serie)}</span>` : '<span class="muted small">sin serial</span>');
const textoBusqueda = o => [o.numero, o.proveedor, o.notas, ...o.items.map(i => `${i.modelo} ${i.descripcion} ${i.numero_serie || ''}`)].join(' ');

export function chipOrden(o) {
  if (atrasada(o)) return chip(`Atrasada ${diasEntre(o.fecha_estimada)} d`, 'rojo');
  return chip(o.estado, o.estado === 'Llegó' ? 'verde' : o.estado === 'Llegó parcial' ? 'amarillo' : 'cielo');
}

// ------------------------------------------------------------ Lista
export function vistaTransito(_, vista) {
  $('#titulo').textContent = 'En tránsito';
  $('#acciones').innerHTML = '<a class="btn btn-primary" href="#/orden/nueva">+ Nueva orden</a>';
  const todas = ordenes();
  const nTransito = todas.filter(o => o.estado !== 'Llegó').length;
  vista.innerHTML = `<div class="card">
    <div class="filtros">
      <input type="search" id="o-q" placeholder="Buscar orden, proveedor, modelo o serial" value="${esc(filtro.q)}">
      <div class="segmentos" role="tablist">
        <button data-ver="transito" class="${filtro.ver === 'transito' ? 'activo' : ''}">Por llegar <span class="cuenta">${nTransito}</span></button>
        <button data-ver="todas" class="${filtro.ver === 'todas' ? 'activo' : ''}">Todas <span class="cuenta">${todas.length}</span></button>
      </div>
    </div>
    <div class="tabla-wrap"><table>
      <thead><tr><th>Orden</th><th>Contenido</th><th>Llegada estimada</th><th>Estado</th></tr></thead>
      <tbody id="o-filas"></tbody></table></div></div>`;
  const pintar = () => {
    const lista = todas.filter(o => (filtro.ver === 'todas' || o.estado !== 'Llegó') && (!filtro.q || coincide(textoBusqueda(o), filtro.q)));
    $('#o-filas').innerHTML = lista.map((o, i) => `<tr class="click entra" style="--i:${Math.min(i, 12)}" onclick="location.hash='#/orden/${o.id}'">
      <td class="nowrap"><b>${esc(o.numero)}</b>${o.proveedor ? `<div class="sub-linea">${esc(o.proveedor)}</div>` : ''}</td>
      <td><b>${o.n_equipos}</b> equipo${o.n_equipos === 1 ? '' : 's'} · <b>${o.n_accesorios}</b> accesorio${o.n_accesorios === 1 ? '' : 's'}
        <div class="sub-linea">${esc([...new Set(o.equipos.map(e => e.modelo || e.descripcion))].join(', '))}</div></td>
      <td class="nowrap">${o.fecha_estimada ? fecha(o.fecha_estimada) : '<span class="muted">—</span>'}${o.llego_fecha && o.estado === 'Llegó' ? `<div class="sub-linea">Llegó ${fecha(o.llego_fecha)}</div>` : ''}</td>
      <td>${chipOrden(o)}</td></tr>`).join('')
      || `<tr><td colspan="4" class="vacio">${todas.length ? 'Ninguna orden coincide.' : 'No hay órdenes en tránsito. Crea una con «+ Nueva orden».'}</td></tr>`;
  };
  $('#o-q').oninput = e => { filtro.q = e.target.value; pintar(); };
  $$('[data-ver]').forEach(b => { b.onclick = () => { filtro.ver = b.dataset.ver; vistaTransito(_, vista); }; });
  pintar();
}

// ------------------------------------------------------------ Detalle
export function vistaOrden(id, vista) {
  const o = orden(id);
  if (!o) { $('#titulo').textContent = 'Orden'; vista.innerHTML = '<div class="vacio">Orden no encontrada.</div>'; return; }
  $('#titulo').textContent = `Orden ${o.numero}`;
  const pendientes = o.items.filter(enTransito);
  $('#acciones').innerHTML = `${pendientes.length ? `<a class="btn" href="#/orden/${o.id}/editar">Editar</a><button class="btn btn-primary" id="btn-llego">Marcar como llegó</button>` : ''}`;
  if (pendientes.length) $('#btn-llego').onclick = () => formLlegada(o);
  const dato = (e, v) => `<div class="dato"><div class="etq">${e}</div><div class="val">${v || '—'}</div></div>`;
  const filaAcc = a => `<li class="acc"><a href="#/item/${a.id}">${etiq(a)}</a> ${serie(a)}${a.cantidad > 1 ? ` <span class="muted small">× ${a.cantidad}</span>` : ''} ${chip(a.estado)}</li>`;
  vista.innerHTML = `
    ${atrasada(o) ? `<div class="aviso aviso-rojo entra">Pasó la fecha estimada de llegada (${fecha(o.fecha_estimada)}).</div>` : ''}
    <div class="card card-cuerpo entra"><div class="datos">
      ${dato('Estado', chipOrden(o))}
      ${dato('Número de orden', `<b>${esc(o.numero)}</b>`)}
      ${dato('Proveedor', esc(o.proveedor))}
      ${dato('Fecha de pedido', o.fecha_pedido ? fecha(o.fecha_pedido) : '')}
      ${dato('Llegada estimada', o.fecha_estimada ? fecha(o.fecha_estimada) : '')}
      ${dato('Contenido', `${o.n_equipos} equipo(s) · ${o.n_accesorios} accesorio(s)`)}
      ${o.llego_fecha ? dato('Llegó', fecha(o.llego_fecha)) : ''}
      ${o.notas ? dato('Notas', esc(o.notas)) : ''}
    </div></div>
    <div class="card entra" style="--i:1"><div class="card-cab"><h2>Equipos y transductores</h2><span class="muted small">${o.items.length} registro(s)</span></div>
      <div class="orden-equipos">
      ${o.equipos.map(e => `<div class="orden-eq">
        <div class="orden-eq-cab"><a href="#/item/${e.id}"><b>${etiq(e)}</b></a> ${serie(e)} ${chip(e.estado)}
          ${e.descripcion && e.descripcion !== e.modelo ? `<div class="sub-linea">${esc(e.descripcion)}</div>` : ''}</div>
        ${e.accesorios.length ? `<ul class="orden-acc">${e.accesorios.map(filaAcc).join('')}</ul>` : '<div class="muted small orden-acc-vacio">Sin transductores registrados</div>'}
      </div>`).join('')}
      ${o.sueltos.length ? `<div class="orden-eq"><div class="orden-eq-cab"><b>Accesorios sueltos</b></div><ul class="orden-acc">${o.sueltos.map(filaAcc).join('')}</ul></div>` : ''}
      </div></div>`;
}

function formLlegada(o) {
  const pend = o.items.filter(enTransito);
  const elegidos = new Set(pend.map(i => i.id));
  const linea = it => `<label class="check" style="font-weight:400"><input type="checkbox" data-ll="${it.id}" checked>
    <span><b>${etiq(it)}</b> <span class="muted small">${esc(it.numero_serie || (it.cantidad > 1 ? `× ${it.cantidad}` : 'sin serial'))}</span></span></label>`;
  const grupos = [...o.equipos.map(e => [e, e.accesorios]), [null, o.sueltos]]
    .map(([e, acc]) => [e && enTransito(e) ? e : null, acc.filter(enTransito)])
    .filter(([e, acc]) => e || acc.length);
  const cuerpo = abrirModal(`Marcar como llegó · Orden ${o.numero}`, `
    <div class="form"><label>Fecha de llegada<input type="date" id="ll-fecha" value="${hoyISO()}"></label></div>
    <p class="muted small" style="margin:14px 0 8px">Desmarca lo que todavía no llegó. Lo marcado pasa a <b>En oficina</b> en el inventario.</p>
    <div class="lista-simple" style="max-height:340px;overflow-y:auto">
      ${grupos.map(([e, acc]) => `<div class="ll-grupo">${e ? linea(e) : '<div class="small muted">Accesorios sueltos</div>'}
        ${acc.length ? `<div class="ll-acc">${acc.map(linea).join('')}</div>` : ''}</div>`).join('')}
    </div>`, [
    { texto: 'Cancelar' },
    { texto: 'Marcar como llegó', clase: 'btn-primary', accion: async () => {
      const r = await llamar('recibirOrden', { orden_id: o.id, item_ids: [...elegidos], fecha: $('#ll-fecha').value });
      toast(`${r.recibidos} ítem(s) ingresaron al inventario`, 'ok');
      return true;
    } },
  ], { ancho: '560px' });
  $$('[data-ll]', cuerpo).forEach(c => { c.onchange = () => { c.checked ? elegidos.add(c.dataset.ll) : elegidos.delete(c.dataset.ll); }; });
}

// ------------------------------------------------------------ Formulario (nueva / editar)
const accVacio = () => ({ modelo: '', numero_serie: '', descripcion: 'Transductor', cantidad: 1 });
const eqVacio = () => ({ marca: 'Mindray', modelo: '', numero_serie: '', descripcion: 'Equipo de Ultrasonido', accesorios: [] });

export function vistaFormOrden(id, vista) {
  const previa = id ? orden(id) : null;
  if (id && !previa) { $('#titulo').textContent = 'Orden'; vista.innerHTML = '<div class="vacio">Orden no encontrada.</div>'; return; }
  $('#titulo').textContent = previa ? `Editar orden ${previa.numero}` : 'Nueva orden en tránsito';
  const limpio = it => ({ id: it.id, marca: it.marca, modelo: it.modelo, numero_serie: it.numero_serie || '', descripcion: it.descripcion,
    cantidad: it.cantidad, notas: it.notas, llego: !enTransito(it) });
  const st = previa ? {
    equipos: previa.equipos.map(e => ({ ...limpio(e), accesorios: e.accesorios.map(limpio) })),
    sueltos: previa.sueltos.map(limpio),
  } : { equipos: [eqVacio()], sueltos: [] };
  let nuevo = null; // última fila agregada, para animarla y enfocarla
  let primera = true; // solo la primera pintura entra con movimiento; después, solo lo nuevo
  const modelosEq = [...new Set(datos.items.filter(i => i.categoria === 'Equipo').map(i => i.modelo).filter(Boolean))].sort();
  const modelosAcc = [...new Set(datos.items.filter(i => i.categoria !== 'Equipo').map(i => i.modelo).filter(Boolean))].sort();

  vista.innerHTML = `
    <div class="card card-cuerpo entra"><div class="form">
      <label>Número de orden *<input id="or-num" value="${esc(previa?.numero)}" placeholder="Ej. PO-2026-118" autocomplete="off"></label>
      <label>Proveedor<input id="or-prov" list="dl-prov" value="${esc(previa?.proveedor ?? 'Mindray')}"></label>
      <label>Fecha de pedido<input type="date" id="or-fp" value="${esc(previa?.fecha_pedido || hoyISO())}"></label>
      <label>Llegada estimada<input type="date" id="or-fe" value="${esc(previa?.fecha_estimada)}"></label>
      <label class="full">Notas<textarea id="or-notas" placeholder="Transporte, guía, contenedor…">${esc(previa?.notas)}</textarea></label>
    </div></div>
    <div id="or-equipos"></div>
    <div class="card entra" style="--i:2"><div class="card-cab"><h2>Accesorios sueltos</h2><span class="muted small">Que no van con un equipo en particular</span></div>
      <div class="card-cuerpo"><div id="or-sueltos"></div><button class="btn btn-sm" id="or-add-suelto" type="button">+ Accesorio suelto</button></div></div>
    <div class="barra-guardar"><a class="btn" href="${previa ? `#/orden/${previa.id}` : '#/transito'}">Cancelar</a>
      <button class="btn" id="or-add-eq" type="button">+ Equipo</button>
      <button class="btn btn-primary" id="or-guardar">${previa ? 'Guardar cambios' : 'Guardar orden en tránsito'}</button></div>
    <datalist id="dl-prov">${[...new Set(['Mindray', ...ordenes().map(o => o.proveedor).filter(Boolean)])].map(x => `<option value="${esc(x)}">`).join('')}</datalist>
    <datalist id="dl-mod-eq">${modelosEq.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
    <datalist id="dl-mod-acc">${modelosAcc.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;

  const filaAcc = (a, ruta) => `<div class="or-acc ${nuevo === ruta ? 'entra-fila' : ''}" data-ruta="${ruta}">
    <input data-f="modelo" list="dl-mod-acc" value="${esc(a.modelo)}" placeholder="Modelo (ej. C5-2s)" ${a.llego ? 'disabled' : ''}>
    <input data-f="numero_serie" value="${esc(a.numero_serie)}" placeholder="Serial" ${a.llego ? 'disabled' : ''}>
    <input data-f="descripcion" value="${esc(a.descripcion)}" placeholder="Descripción" ${a.llego ? 'disabled' : ''}>
    <input data-f="cantidad" type="number" min="1" value="${a.cantidad || 1}" title="Cantidad (1 si tiene serial)" ${a.numero_serie || a.llego ? 'disabled' : ''}>
    ${a.llego ? '<span class="muted small">Ya llegó</span>' : `<button class="btn btn-sm btn-ghost" data-quitar="${ruta}" type="button" aria-label="Quitar">Quitar</button>`}
  </div>`;
  const pintar = () => {
    $('#or-equipos').innerHTML = st.equipos.map((e, i) => `<div class="card or-eq ${nuevo === `e${i}` ? 'entra-fila' : primera ? 'entra' : ''}" style="--i:${Math.min(i + 1, 6)}" data-ruta="e${i}">
      <div class="card-cab"><h2>Equipo ${i + 1}</h2>${e.llego ? '<span class="muted small">Ya llegó: solo se pueden agregar transductores</span>' : `<button class="btn btn-sm btn-ghost" data-quitar="e${i}" type="button">Quitar equipo</button>`}</div>
      <div class="card-cuerpo">
        <div class="form form-3">
          <label>Modelo *<input data-f="modelo" list="dl-mod-eq" value="${esc(e.modelo)}" placeholder="Ej. Consona N8" ${e.llego ? 'disabled' : ''}></label>
          <label>Número de serie<input data-f="numero_serie" value="${esc(e.numero_serie)}" placeholder="Serial del equipo" ${e.llego ? 'disabled' : ''}></label>
          <label>Marca<input data-f="marca" value="${esc(e.marca)}" ${e.llego ? 'disabled' : ''}></label>
          <label class="full">Descripción<input data-f="descripcion" value="${esc(e.descripcion)}" ${e.llego ? 'disabled' : ''}></label>
        </div>
        <div class="or-acc-tit">Transductores y accesorios de este equipo</div>
        <div class="or-accs">${e.accesorios.map((a, j) => filaAcc(a, `e${i}a${j}`)).join('') || '<div class="muted small">Ninguno todavía.</div>'}</div>
        <button class="btn btn-sm" data-add-acc="${i}" type="button">+ Transductor</button>
      </div></div>`).join('') || '<div class="card card-cuerpo muted entra">Sin equipos. Usa «+ Equipo» abajo.</div>';
    $('#or-sueltos').innerHTML = st.sueltos.map((a, j) => filaAcc(a, `s${j}`)).join('') || '<div class="muted small" style="margin-bottom:10px">Ninguno.</div>';
    // enlazar campos
    $$('[data-ruta] [data-f]', vista).forEach(inp => {
      inp.oninput = () => {
        const obj = resolver(inp.closest('[data-ruta]').dataset.ruta);
        obj[inp.dataset.f] = inp.dataset.f === 'cantidad' ? Number(inp.value || 1) : inp.value;
        if (inp.dataset.f === 'numero_serie' && inp.closest('.or-acc')) {
          const c = inp.closest('.or-acc').querySelector('[data-f="cantidad"]');
          c.disabled = !!inp.value.trim(); if (c.disabled) { c.value = 1; obj.cantidad = 1; }
        }
      };
    });
    primera = false;
    $$('[data-quitar]', vista).forEach(b => { b.onclick = () => quitar(b.dataset.quitar); });
    $$('[data-add-acc]', vista).forEach(b => {
      b.onclick = () => { const i = Number(b.dataset.addAcc); st.equipos[i].accesorios.push(accVacio()); nuevo = `e${i}a${st.equipos[i].accesorios.length - 1}`; pintarYEnfocar(); };
    });
  };
  const resolver = ruta => {
    const m = ruta.match(/^e(\d+)(?:a(\d+))?$|^s(\d+)$/);
    if (m[3] != null) return st.sueltos[Number(m[3])];
    const e = st.equipos[Number(m[1])];
    return m[2] != null ? e.accesorios[Number(m[2])] : e;
  };
  const quitar = ruta => {
    const el = vista.querySelector(`[data-ruta="${ruta}"]`);
    const hacer = () => {
      const m = ruta.match(/^e(\d+)(?:a(\d+))?$|^s(\d+)$/);
      if (m[3] != null) st.sueltos.splice(Number(m[3]), 1);
      else if (m[2] != null) st.equipos[Number(m[1])].accesorios.splice(Number(m[2]), 1);
      else st.equipos.splice(Number(m[1]), 1);
      nuevo = null; pintar();
    };
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return hacer();
    el.classList.add('sale');
    el.addEventListener('animationend', hacer, { once: true });
  };
  const pintarYEnfocar = () => {
    pintar();
    const el = nuevo && vista.querySelector(`[data-ruta="${nuevo}"]`);
    el?.querySelector('input:not([disabled])')?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  $('#or-add-eq').onclick = () => { st.equipos.push(eqVacio()); nuevo = `e${st.equipos.length - 1}`; pintarYEnfocar(); };
  $('#or-add-suelto').onclick = () => { st.sueltos.push(accVacio()); nuevo = `s${st.sueltos.length - 1}`; pintarYEnfocar(); };
  $('#or-guardar').onclick = e => conBoton(e.currentTarget, async () => {
    const vacio = a => !String(a.modelo || '').trim() && !String(a.numero_serie || '').trim();
    const sinLlego = ({ llego, ...x }) => x;
    const r = await llamar('guardarOrden', {
      orden_id: previa?.id, numero: $('#or-num').value, proveedor: $('#or-prov').value,
      fecha_pedido: $('#or-fp').value, fecha_estimada: $('#or-fe').value, notas: $('#or-notas').value,
      equipos: st.equipos.filter(x => !vacio(x) || x.id).map(x => ({ ...sinLlego(x), accesorios: x.accesorios.filter(a => !vacio(a) || a.id).map(sinLlego) })),
      sueltos: st.sueltos.filter(a => !vacio(a) || a.id).map(sinLlego),
      existentes: previa ? previa.items.map(i => i.id) : [],
    });
    toast(previa ? 'Orden actualizada' : 'Orden guardada: en tránsito', 'ok');
    location.hash = `#/orden/${r.id}`;
  });
  pintar();
  if (!previa) $('#or-num').focus();
  return { conForm: true };
}
