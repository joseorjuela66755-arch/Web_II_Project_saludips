// public/js/app.js — SaludIPS: portal público + oficina virtual por roles (Bootstrap 5 + Socket.IO)
// Todo el texto que viene de la API se pinta con textContent (nunca innerHTML con datos): protección contra XSS.
(() => {
  'use strict';

  // ============================================================ Constantes
  const TIPOS_DOCUMENTO = [
    ['CC', 'Cédula de ciudadanía'], ['TI', 'Tarjeta de identidad'], ['RC', 'Registro civil'],
    ['CE', 'Cédula de extranjería'], ['PA', 'Pasaporte'], ['PEP', 'Permiso especial de permanencia'], ['CD', 'Carné diplomático'],
  ];
  const ROLES = { ADMIN: 'Administrador', ADMINISTRATIVO: 'Personal administrativo', MEDICO: 'Médico', PACIENTE: 'Paciente' };
  const ESTADOS = { PROGRAMADA: 'Programada', ATENDIDA: 'Atendida', CANCELADA: 'Cancelada', NO_ASISTIO: 'No asistió' };
  const COLOR_ESTADO = { PROGRAMADA: '#0b4f9c', ATENDIDA: '#12a37f', CANCELADA: '#9aa8b5', NO_ASISTIO: '#e2525c' };
  const TIPOS_ORDEN = { MEDICAMENTO: 'Fórmula médica', LABORATORIO: 'Laboratorio clínico', IMAGENOLOGIA: 'Imágenes diagnósticas', REMISION: 'Remisión a especialista', INCAPACIDAD: 'Incapacidad' };
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const ICONO_NOTIF = {
    RECORDATORIO_CITA: ['bi-alarm', 'suave-naranja'], CITA_AGENDADA: ['bi-calendar-check', 'suave-azul'], CITA_CANCELADA: ['bi-calendar-x', 'suave-rojo'],
    ORDEN_EMITIDA: ['bi-file-earmark-medical', 'suave-verde'], BIENVENIDA: ['bi-emoji-smile', 'suave-morado'],
  };
  const CANAL = { EMAIL: ['bi-envelope', 'Correo'], SMS: ['bi-phone', 'SMS'], SISTEMA: ['bi-app-indicator', 'App'] };

  // Menú de cada rol: [id, etiqueta, ícono]
  const MENUS = {
    PACIENTE: [['inicio', 'Inicio', 'bi-house'], ['citas', 'Mis citas', 'bi-calendar-week'], ['agendar', 'Agendar cita', 'bi-calendar-plus'], ['ordenes', 'Órdenes médicas', 'bi-capsule'], ['historia', 'Mi historia clínica', 'bi-journal-medical'], ['notificaciones', 'Notificaciones', 'bi-bell'], ['perfil', 'Mi perfil', 'bi-person']],
    MEDICO: [['inicio', 'Tablero', 'bi-speedometer2'], ['citas', 'Mi agenda', 'bi-calendar-week'], ['pacientes', 'Pacientes', 'bi-people'], ['notificaciones', 'Notificaciones', 'bi-bell'], ['perfil', 'Mi perfil', 'bi-person']],
    ADMINISTRATIVO: [['inicio', 'Tablero', 'bi-speedometer2'], ['citas', 'Agenda general', 'bi-calendar-week'], ['agendar', 'Agendar cita', 'bi-calendar-plus'], ['pacientes', 'Pacientes', 'bi-people'], ['recordatorios', 'Recordatorios', 'bi-send'], ['notificaciones', 'Notificaciones', 'bi-bell'], ['perfil', 'Mi perfil', 'bi-person']],
    ADMIN: [['inicio', 'Tablero', 'bi-speedometer2'], ['citas', 'Agenda general', 'bi-calendar-week'], ['agendar', 'Agendar cita', 'bi-calendar-plus'], ['medicos', 'Médicos', 'bi-heart-pulse'], ['usuarios', 'Usuarios', 'bi-person-gear'], ['pacientes', 'Pacientes e historias', 'bi-people'], ['recordatorios', 'Recordatorios', 'bi-send'], ['notificaciones', 'Notificaciones', 'bi-bell'], ['perfil', 'Mi perfil', 'bi-person']],
  };

  const SERVICIOS = [
    ['serv-medicina.svg', 'Medicina general', 'Consulta de primera vez y control para toda la familia.'],
    ['serv-pediatria.svg', 'Pediatría', 'Crecimiento y desarrollo, vacunación y atención infantil.'],
    ['serv-laboratorio.svg', 'Laboratorio clínico', 'Toma de muestras y resultados con orden médica.'],
    ['serv-imagenes.svg', 'Imágenes diagnósticas', 'Rayos X, ecografías y estudios especializados.'],
    ['serv-odontologia.svg', 'Odontología', 'Valoración, higiene oral y tratamientos.'],
    ['serv-urgencias.svg', 'Urgencias 24 horas', 'Atención inmediata todos los días del año.'],
  ];
  const SEDES = [
    ['Sede Centro', 'Carrera 23 # 25-40, Manizales', 'Lun a vie 7:00 a. m. – 7:00 p. m.', 'bi-hospital'],
    ['Sede Cable', 'Calle 65 # 23-10, Manizales', 'Lun a sáb 7:00 a. m. – 5:00 p. m.', 'bi-building-add'],
    ['Urgencias Av. Santander', 'Avenida Santander # 50-12, Manizales', 'Abierto 24 horas', 'bi-truck-front'],
  ];

  // ============================================================ Estado
  const estado = {
    token: sessionStorage.getItem('saludips_token'),
    usuario: null,
    seccion: 'inicio',
    socket: null,
    notificaciones: [],
    citas: [],
    resaltar: new Set(),
    pendiente: null, // sección pedida desde el portal antes de iniciar sesión
    enlaceDemo: null,
    tokenRestablecer: null,
    filtros: { estado: '', fecha: '', pacienteId: '' },
  };

  // ============================================================ Utilidades
  const $ = (sel, raiz = document) => raiz.querySelector(sel);
  const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

  // h('div', { class: 'x', onclick: fn }, 'texto', otroNodo) — crea nodos sin innerHTML
  function h(tag, props = {}, ...hijos) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props ?? {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'dataset') Object.assign(n.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else if (v === true) n.setAttribute(k, '');
      else n.setAttribute(k, v);
    }
    for (const hijo of hijos.flat(Infinity)) {
      if (hijo === null || hijo === undefined || hijo === false) continue;
      n.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
    }
    return n;
  }
  const icono = (clase, extra = '') => h('i', { class: `bi ${clase} ${extra}`.trim(), 'aria-hidden': 'true' });
  const boton = (texto, clase, onclick, ico, extra = {}) => h('button', { type: 'button', class: `btn ${clase}`, onclick, ...extra }, ico ? icono(ico, texto ? 'me-1' : '') : null, texto);

  const diaDe = (f) => String(f).slice(0, 10);
  const hoyColombia = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
  const instanteCita = (c) => { const [y, m, d] = diaDe(c.fecha).split('-').map(Number); const [hh, mm] = c.hora.split(':').map(Number); return new Date(Date.UTC(y, m - 1, d, hh + 5, mm)); };
  const fechaCorta = (f) => { const [y, m, d] = diaDe(f).split('-'); return `${Number(d)} ${MESES[Number(m) - 1]} ${y}`; };
  const fechaHora = (iso) => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  function faltaTexto(ms) {
    const min = Math.round(ms / 60000);
    if (min < 60) return `${min} min`;
    const horas = Math.floor(min / 60);
    if (horas < 24) return `${horas} h ${min % 60} min`;
    const dias = Math.floor(horas / 24);
    return `${dias} día${dias === 1 ? '' : 's'} ${horas % 24} h`;
  }
  const iniciales = (nombre) => nombre.replace(/^(Dra?\.)\s*/, '').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  const esRol = (...roles) => roles.includes(estado.usuario?.rol);

  // ============================================================ API
  async function api(ruta, opciones = {}) {
    const resp = await fetch(ruta, {
      ...opciones,
      headers: { 'Content-Type': 'application/json', ...(estado.token ? { Authorization: `Bearer ${estado.token}` } : {}), ...opciones.headers },
      body: opciones.body && typeof opciones.body !== 'string' ? JSON.stringify(opciones.body) : opciones.body,
    });
    const datos = resp.status === 204 ? null : await resp.json().catch(() => null);
    if (resp.status === 401 && estado.token && !ruta.startsWith('/api/auth/login')) {
      cerrarSesion();
      toast('Tu sesión terminó', 'Inicia sesión de nuevo.', 'peligro');
    }
    if (!resp.ok) {
      const error = new Error(datos?.error ?? `Error ${resp.status}`);
      error.status = resp.status;
      error.detalles = datos?.detalles ?? [];
      throw error;
    }
    return datos;
  }
  const mensajeError = (e) => (e.detalles?.length ? e.detalles.map((d) => d.mensaje).join(' · ') : e.message);

  // Descarga un PDF protegido (con token) y lo abre o lo guarda
  async function abrirPdf(ruta, nombre, { descargar = false } = {}) {
    try {
      const resp = await fetch(ruta, { headers: { Authorization: `Bearer ${estado.token}` } });
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error ?? 'No se pudo generar el PDF');
      const url = URL.createObjectURL(await resp.blob());
      if (descargar) {
        const a = h('a', { href: url, download: nombre });
        document.body.append(a); a.click(); a.remove();
      } else {
        const ventana = window.open(url, '_blank', 'noopener');
        if (!ventana) { const a = h('a', { href: url, download: nombre }); document.body.append(a); a.click(); a.remove(); }
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast(descargar ? 'PDF descargado' : 'PDF generado', nombre, 'exito');
    } catch (e) {
      toast('No se pudo obtener el PDF', e.message, 'peligro');
    }
  }

  // ============================================================ Toasts, modales y formularios
  function toast(titulo, texto = '', tipo = 'info') {
    const colores = { info: 'text-bg-primary', exito: 'text-bg-success', peligro: 'text-bg-danger', aviso: 'text-bg-warning' };
    const nodo = h('div', { class: `toast align-items-center ${colores[tipo] ?? colores.info}`, role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' },
      h('div', { class: 'd-flex' },
        h('div', { class: 'toast-body' }, h('strong', { class: 'd-block' }, titulo), texto ? h('small', {}, texto) : null),
        h('button', { type: 'button', class: 'btn-close btn-close-white me-2 m-auto', 'data-bs-dismiss': 'toast', 'aria-label': 'Cerrar' })));
    $('#toasts').append(nodo);
    const t = new bootstrap.Toast(nodo, { delay: 5500 });
    nodo.addEventListener('hidden.bs.toast', () => nodo.remove());
    t.show();
  }

  const modalGeneral = () => bootstrap.Modal.getOrCreateInstance('#modal-general');
  // Abre el modal genérico con un cuerpo y botones; devuelve el nodo del cuerpo
  function abrirModal({ titulo, cuerpo, botones = [], tamano = '' }) {
    $('#modal-general-dialogo').className = `modal-dialog modal-dialog-scrollable ${tamano}`;
    $('#titulo-general').textContent = titulo;
    $('#cuerpo-general').replaceChildren(cuerpo);
    $('#pie-general').replaceChildren(...botones);
    modalGeneral().show();
    return $('#cuerpo-general');
  }
  const cerrarModal = () => modalGeneral().hide();

  // Confirmación con modal de Bootstrap (nunca window.confirm)
  // Resuelve cuando el modal ya terminó de cerrarse, así otro modal puede abrirse justo después
  function confirmar({ titulo, mensaje, textoBoton = 'Confirmar', clase = 'btn-danger' }) {
    return new Promise((resolver) => {
      let respuesta = false;
      abrirModal({
        titulo,
        cuerpo: h('p', { class: 'mb-0' }, mensaje),
        botones: [boton('Cancelar', 'btn-light', () => { respuesta = false; cerrarModal(); }), boton(textoBoton, clase, () => { respuesta = true; cerrarModal(); })],
      });
      $('#modal-general').addEventListener('hidden.bs.modal', () => resolver(respuesta), { once: true });
    });
  }

  // Campo de formulario Bootstrap: { nombre, etiqueta, tipo, opciones, valor, requerido, col, ayuda, ...atributos }
  function campo({ nombre, etiqueta, tipo = 'text', opciones, valor = '', requerido = false, col = 'col-12', ayuda, ...attrs }) {
    const id = `f-${nombre}-${Math.random().toString(36).slice(2, 7)}`;
    let control;
    if (tipo === 'select') {
      control = h('select', { class: 'form-select', id, name: nombre, ...attrs }, opciones.map(([v, t]) => h('option', { value: v, selected: String(v) === String(valor) }, t)));
    } else if (tipo === 'textarea') {
      control = h('textarea', { class: 'form-control', id, name: nombre, rows: attrs.rows ?? 3, ...attrs }, valor ?? '');
    } else if (tipo === 'checkbox') {
      return h('div', { class: col }, h('div', { class: 'form-check form-switch' }, h('input', { class: 'form-check-input', type: 'checkbox', id, name: nombre, checked: Boolean(valor) }), h('label', { class: 'form-check-label', for: id }, etiqueta)));
    } else {
      control = h('input', { class: 'form-control', id, name: nombre, type: tipo, value: valor ?? '', ...attrs });
    }
    return h('div', { class: col },
      h('label', { class: 'form-label small fw-semibold', for: id }, etiqueta, requerido ? h('span', { class: 'text-danger' }, ' *') : null),
      control, h('div', { class: 'invalid-feedback' }), ayuda ? h('div', { class: 'form-text' }, ayuda) : null);
  }

  // Lee un formulario: números y casillas convertidos; vacíos omitidos
  function leerFormulario(form, { numeros = [] } = {}) {
    const datos = {};
    for (const el of form.elements) {
      if (!el.name) continue;
      if (el.type === 'checkbox') { datos[el.name] = el.checked; continue; }
      const v = el.value.trim();
      if (v === '') continue;
      datos[el.name] = numeros.includes(el.name) ? Number(v) : v;
    }
    return datos;
  }

  // Marca en rojo los campos que la API rechazó (detalles de Zod)
  function mostrarErrores(form, error, alerta) {
    $$('.is-invalid', form).forEach((n) => n.classList.remove('is-invalid'));
    let sinCampo = [];
    for (const d of error.detalles ?? []) {
      const control = form.elements[d.campo];
      if (control && control.classList) {
        control.classList.add('is-invalid');
        const fb = control.closest('[class*="col"], .form-check, .mb-2, .mb-3')?.querySelector('.invalid-feedback');
        if (fb) fb.textContent = d.mensaje;
      } else sinCampo.push(d.mensaje);
    }
    if (alerta) {
      const texto = error.detalles?.length ? (sinCampo.length ? sinCampo.join(' · ') : 'Revisa los campos marcados en rojo.') : error.message;
      alerta.className = 'alert alert-danger small';
      alerta.textContent = texto;
    }
  }

  async function conBoton(btn, textoCargando, fn) {
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = textoCargando;
    try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = original; }
  }

  // ============================================================ Portal público
  function prepararPortal() {
    $('#anio').textContent = new Date().getFullYear();
    $$('[data-tipos-documento]').forEach((sel) => sel.replaceChildren(...TIPOS_DOCUMENTO.map(([v, t]) => h('option', { value: v }, `${v} — ${t}`))));
    $('#lista-servicios').replaceChildren(...SERVICIOS.map(([img, titulo, texto]) => h('div', { class: 'col-sm-6 col-lg-4' },
      h('div', { class: 'card tarjeta-servicio' },
        h('img', { src: `/img/${img}`, class: 'card-img-top', alt: titulo, loading: 'lazy' }),
        h('div', { class: 'card-body' }, h('h3', { class: 'h5 fw-bold' }, titulo), h('p', { class: 'text-secondary small' }, texto),
          boton('Agendar', 'btn-sm btn-outline-primary', () => irA('agendar'), 'bi-calendar-plus'))))));
    $('#lista-sedes').replaceChildren(...SEDES.map(([nombre, direccion, horario, ico]) => h('div', { class: 'col-md-4' },
      h('div', { class: 'card tarjeta-sede p-3' },
        h('div', { class: 'd-flex gap-3 align-items-start' }, h('span', { class: 'icono-sede' }, icono(ico)),
          h('div', {}, h('h3', { class: 'h6 fw-bold mb-1' }, nombre), h('p', { class: 'small text-secondary mb-1' }, direccion), h('p', { class: 'small mb-2' }, icono('bi-clock', 'me-1'), horario),
            h('div', { class: 'd-flex gap-2' },
              h('a', { class: 'btn btn-sm btn-primary', href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion)}`, target: '_blank', rel: 'noopener' }, icono('bi-signpost-2', 'me-1'), 'Cómo llegar'),
              h('a', { class: 'btn btn-sm btn-outline-primary', href: 'tel:+576060000000' }, icono('bi-telephone', 'me-1'), 'Llamar'))))))));

    // Selector Afiliados / Personal IPS
    $$('[data-modo-login]').forEach((b) => b.addEventListener('click', () => cambiarModoLogin(b.dataset.modoLogin)));
    $('#form-login').addEventListener('submit', iniciarSesion);
    $('#form-registro').addEventListener('submit', registrar);
    $('#form-olvide').addEventListener('submit', olvidePassword);
    $('#form-restablecer').addEventListener('submit', restablecerPassword);
    $('#reg-password').addEventListener('input', (e) => medirClave(e.target.value));

    // ¿Viene de un enlace de "olvidé mi contraseña"?
    const token = new URLSearchParams(location.search).get('restablecer');
    if (token) { estado.tokenRestablecer = token; bootstrap.Modal.getOrCreateInstance('#modal-restablecer').show(); }
  }

  function cambiarModoLogin(modo) {
    $$('[data-modo-login]').forEach((b) => b.classList.toggle('active', b.dataset.modoLogin === modo));
    $('.login-documento').classList.toggle('d-none', modo !== 'documento');
    $('.login-correo').classList.toggle('d-none', modo !== 'correo');
    $('#form-login').dataset.modo = modo;
  }

  function medirClave(clave) {
    const puntos = [/.{8,}/, /[A-Z]/, /[a-z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(clave)).length;
    const barra = $('#fuerza-clave');
    barra.style.width = `${puntos * 20}%`;
    barra.className = `progress-bar ${puntos <= 2 ? 'bg-danger' : puntos <= 4 ? 'bg-warning' : 'bg-success'}`;
  }

  // Lleva al usuario a una sección; si no ha iniciado sesión, lo manda a la oficina virtual
  function irA(seccion) {
    if (estado.usuario) return mostrarSeccion(seccion);
    estado.pendiente = seccion;
    irALogin('Inicia sesión para continuar con tu trámite.');
  }
  function irALogin(mensaje) {
    const tarjeta = $('#oficina-virtual');
    tarjeta.scrollIntoView({ behavior: 'smooth', block: 'center' });
    tarjeta.classList.remove('resaltar-login'); void tarjeta.offsetWidth; tarjeta.classList.add('resaltar-login');
    if (mensaje) toast('Oficina virtual', mensaje);
    setTimeout(() => ($('#form-login').dataset.modo === 'correo' ? $('#login-email') : $('#login-documento')).focus(), 500);
  }

  async function iniciarSesion(evento) {
    evento.preventDefault();
    const alerta = $('#login-alerta');
    alerta.classList.add('d-none');
    const porCorreo = $('#form-login').dataset.modo === 'correo';
    const cuerpo = porCorreo
      ? { email: $('#login-email').value.trim(), password: $('#login-password').value }
      : { tipoDocumento: $('#login-tipo').value, documento: $('#login-documento').value.trim(), password: $('#login-password').value };
    try {
      await conBoton($('#btn-login'), 'Verificando…', async () => {
        const datos = await api('/api/auth/login', { method: 'POST', body: cuerpo });
        await entrar(datos.token, datos.usuario);
      });
      $('#login-password').value = '';
    } catch (e) {
      alerta.textContent = e.status === 429 ? 'Demasiados intentos. Espera unos minutos.' : mensajeError(e);
      alerta.classList.remove('d-none');
    }
  }

  async function registrar(evento) {
    evento.preventDefault();
    const form = evento.target;
    const alerta = $('#registro-alerta');
    alerta.className = 'alert d-none';
    const datos = leerFormulario(form);
    datos.aceptaTerminos = $('#reg-aceptaTerminos').checked;
    datos.aceptaDatos = $('#reg-aceptaDatos').checked;
    try {
      await conBoton($('#btn-registrar'), 'Creando tu cuenta…', async () => {
        await api('/api/auth/register', { method: 'POST', body: datos });
        const sesion = await api('/api/auth/login', { method: 'POST', body: { tipoDocumento: datos.tipoDocumento, documento: datos.documento, password: datos.password } });
        bootstrap.Modal.getOrCreateInstance('#modal-registro').hide();
        form.reset(); medirClave('');
        toast('¡Cuenta creada!', 'Bienvenido(a) a SaludIPS.', 'exito');
        await entrar(sesion.token, sesion.usuario);
      });
    } catch (e) {
      mostrarErrores(form, e, alerta);
      alerta.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  async function olvidePassword(evento) {
    evento.preventDefault();
    const alerta = $('#olvide-alerta');
    const email = $('#olv-email').value.trim();
    const documento = $('#olv-documento').value.trim();
    const cuerpo = email ? { email } : { tipoDocumento: $('#olv-tipo').value, documento };
    $('#olvide-demo').classList.add('d-none');
    try {
      const r = await conBoton($('#btn-olvide'), 'Enviando…', () => api('/api/auth/olvide-password', { method: 'POST', body: cuerpo }));
      alerta.className = 'alert alert-success small';
      alerta.textContent = r.mensaje;
      if (r.enlaceDemo) { estado.enlaceDemo = r.enlaceDemo; $('#olvide-demo').classList.remove('d-none'); }
    } catch (e) {
      alerta.className = 'alert alert-danger small';
      alerta.textContent = mensajeError(e);
    }
  }

  async function restablecerPassword(evento) {
    evento.preventDefault();
    const alerta = $('#restablecer-alerta');
    try {
      const r = await conBoton($('#btn-restablecer'), 'Guardando…', () => api('/api/auth/restablecer-password', {
        method: 'POST', body: { token: estado.tokenRestablecer, password: $('#rst-password').value, confirmarPassword: $('#rst-confirmar').value },
      }));
      bootstrap.Modal.getOrCreateInstance('#modal-restablecer').hide();
      history.replaceState(null, '', location.pathname);
      toast('Contraseña actualizada', r.mensaje, 'exito');
      irALogin();
    } catch (e) {
      alerta.className = 'alert alert-danger small';
      alerta.textContent = mensajeError(e);
    }
  }

  // ============================================================ Sesión
  async function entrar(token, usuario) {
    estado.token = token;
    estado.usuario = usuario;
    sessionStorage.setItem('saludips_token', token);
    $('#portal').classList.add('d-none');
    $('#app').classList.remove('d-none');
    $('#usuario-nombre').textContent = usuario.nombre;
    $('#usuario-rol').textContent = ROLES[usuario.rol];
    $('#avatar').textContent = iniciales(usuario.nombre);
    pintarMenu();
    conectarSocket();
    await cargarNotificaciones();
    const destino = estado.pendiente && MENUS[usuario.rol].some(([id]) => id === estado.pendiente) ? estado.pendiente : 'inicio';
    estado.pendiente = null;
    mostrarSeccion(destino);
    window.scrollTo(0, 0);
  }

  function cerrarSesion() {
    estado.socket?.disconnect();
    Object.assign(estado, { token: null, usuario: null, socket: null, notificaciones: [], citas: [] });
    sessionStorage.removeItem('saludips_token');
    $('#app').classList.add('d-none');
    $('#portal').classList.remove('d-none');
    window.scrollTo(0, 0);
  }

  async function restaurarSesion() {
    if (!estado.token) return;
    try { await entrar(estado.token, await api('/api/auth/perfil')); } catch { cerrarSesion(); }
  }

  function pintarMenu() {
    const items = MENUS[estado.usuario.rol].map(([id, texto, ico]) => h('a', { href: '#', class: 'nav-link', dataset: { accion: 'ir-seccion', seccion: id } }, icono(ico), texto,
      id === 'notificaciones' ? h('span', { class: 'badge rounded-pill bg-danger ms-auto d-none', id: 'menu-contador' }) : null));
    $('#nav-app').replaceChildren(h('div', { class: 'grupo' }, ROLES[estado.usuario.rol]), ...items);
  }

  function mostrarSeccion(id) {
    if (!MENUS[estado.usuario.rol].some(([s]) => s === id)) id = 'inicio';
    estado.seccion = id;
    $$('#nav-app .nav-link').forEach((a) => a.classList.toggle('active', a.dataset.seccion === id));
    bootstrap.Offcanvas.getInstance('#menuLateral')?.hide();
    const contenedor = $('#contenido');
    contenedor.replaceChildren(h('div', { class: 'text-center py-5' }, h('div', { class: 'spinner-border text-primary', role: 'status' }, h('span', { class: 'visually-hidden' }, 'Cargando…'))));
    const vistas = { inicio: vistaInicio, citas: vistaCitas, agendar: vistaAgendar, ordenes: vistaOrdenes, historia: vistaMiHistoria, pacientes: vistaPacientes, medicos: vistaMedicos, usuarios: vistaUsuarios, recordatorios: vistaRecordatorios, notificaciones: vistaNotificaciones, perfil: vistaPerfil };
    Promise.resolve(vistas[id](contenedor)).catch((e) => contenedor.replaceChildren(h('div', { class: 'alert alert-danger' }, `No se pudo cargar la sección: ${e.message}`)));
  }

  const encabezado = (titulo, texto, ...acciones) => h('div', { class: 'encabezado-pagina d-flex flex-wrap align-items-center gap-3 mb-4' },
    h('div', { class: 'me-auto' }, h('h1', {}, titulo), texto ? h('p', {}, texto) : null), ...acciones);
  const panel = (titulo, contenido, ...acciones) => h('section', { class: 'panel mb-4' },
    titulo ? h('div', { class: 'panel-cabecera' }, h('h2', { class: 'me-auto' }, titulo), ...acciones) : null,
    h('div', { class: 'panel-cuerpo' }, contenido));
  const vacio = (ico, texto, accion) => h('div', { class: 'vacio' }, icono(ico), h('p', { class: 'mb-2' }, texto), accion);
  const indicador = (ico, color, valor, texto) => h('div', { class: 'col-6 col-xl-3' }, h('div', { class: 'indicador' }, h('span', { class: `icono ${color}` }, icono(ico)), h('div', {}, h('div', { class: 'valor' }, valor), h('div', { class: 'texto' }, texto))));

  // ============================================================ Vista: inicio / tablero
  async function vistaInicio(c) {
    const u = estado.usuario;
    const [tablero, citas] = await Promise.all([api('/api/tablero'), api('/api/citas')]);
    estado.citas = citas;
    const nombreCorto = u.nombre.replace(/^(Dra?\.)\s*/, '').split(' ')[0];
    const nodos = [encabezado(`Hola, ${nombreCorto}`, { PACIENTE: 'Este es el resumen de tu salud en SaludIPS.', MEDICO: 'Resumen de tu agenda y tus pacientes.', ADMINISTRATIVO: 'Estado general de la agenda de la IPS.', ADMIN: 'Panel de control de la IPS.' }[u.rol])];

    if (u.rol === 'PACIENTE') {
      const proximas = citas.filter((x) => x.estado === 'PROGRAMADA' && instanteCita(x) > new Date()).sort((a, b) => instanteCita(a) - instanteCita(b));
      nodos.push(alertaProximaCita(proximas[0]));
    }

    const e = tablero.estados;
    const fila = h('div', { class: 'row g-3 mb-4' },
      u.rol === 'PACIENTE'
        ? [indicador('bi-calendar-event', 'suave-azul', e.PROGRAMADA, 'Citas programadas'), indicador('bi-check2-circle', 'suave-verde', e.ATENDIDA, 'Citas atendidas'), indicador('bi-calendar-x', 'suave-gris', e.CANCELADA, 'Canceladas'), indicador('bi-bell', 'suave-naranja', estado.notificaciones.filter((n) => !n.leida).length, 'Notificaciones sin leer')]
        : [indicador('bi-calendar-day', 'suave-azul', tablero.citasHoy, 'Citas de hoy'), indicador('bi-hourglass-split', 'suave-morado', e.PROGRAMADA, 'Programadas'), indicador('bi-exclamation-diamond', 'suave-naranja', tablero.prioritarias, 'Prioritarias pendientes'), indicador('bi-person-x', 'suave-rojo', `${tablero.tasaInasistencia}%`, 'Inasistencia')]);
    nodos.push(fila);

    nodos.push(panel('Estado de las citas', h('div', {},
      h('div', { class: 'barra-estado mb-2' }, Object.entries(e).map(([k, v]) => (tablero.total ? h('div', { style: `width:${(v / tablero.total) * 100}%;background:${COLOR_ESTADO[k]}`, title: `${ESTADOS[k]}: ${v}` }) : null))),
      h('div', { class: 'leyenda-estado' }, Object.entries(e).map(([k, v]) => h('span', { style: `--c:${COLOR_ESTADO[k]}` }, `${ESTADOS[k]}: ${v}`)), h('span', { class: 'ms-auto text-secondary', style: '--c:transparent' }, `Total: ${tablero.total}`)))));

    if (u.rol === 'ADMIN' || u.rol === 'ADMINISTRATIVO') {
      const max = Math.max(1, ...(tablero.programadasPorMedico ?? []).map((m) => m.programadas));
      nodos.push(h('div', { class: 'row g-4' },
        h('div', { class: 'col-lg-7' }, panel('Citas programadas por médico', tablero.programadasPorMedico?.length
          ? h('div', {}, tablero.programadasPorMedico.map((m) => h('div', { class: 'mb-2' }, h('div', { class: 'd-flex justify-content-between small' }, h('span', {}, m.medico), h('strong', {}, m.programadas)), h('div', { class: 'progress', style: 'height:8px' }, h('div', { class: 'progress-bar', style: `width:${(m.programadas / max) * 100}%` })))))
          : vacio('bi-calendar', 'No hay citas programadas.'))),
        h('div', { class: 'col-lg-5' }, panel('Indicadores de la IPS', h('ul', { class: 'list-group list-group-flush' },
          h('li', { class: 'list-group-item d-flex justify-content-between' }, 'Pacientes registrados', h('strong', {}, tablero.pacientes)),
          ...Object.entries(tablero.usuariosPorRol ?? {}).map(([rol, n]) => h('li', { class: 'list-group-item d-flex justify-content-between' }, `Usuarios ${ROLES[rol].toLowerCase()}`, h('strong', {}, n))),
          h('li', { class: 'list-group-item d-flex justify-content-between' }, 'Recordatorios enviados (correo/SMS)', h('strong', {}, tablero.recordatoriosEnviados))),
        boton('Ejecutar recordatorios', 'btn-sm btn-outline-primary', () => mostrarSeccion('recordatorios'), 'bi-send')))));
    }

    if (u.rol === 'MEDICO') {
      const hoy = citas.filter((x) => diaDe(x.fecha) === hoyColombia());
      nodos.push(panel(`Agenda de hoy (${hoy.length})`, hoy.length ? h('div', {}, hoy.map(tarjetaCita)) : vacio('bi-cup-hot', 'No tienes citas para hoy.'),
        boton('Ver agenda completa', 'btn-sm btn-outline-primary', () => mostrarSeccion('citas'))));
    }

    if (u.rol === 'PACIENTE') {
      nodos.push(h('div', { class: 'row g-4' },
        h('div', { class: 'col-lg-7' }, panel('Notificaciones recientes', listaNotificaciones(estado.notificaciones.slice(0, 5)), boton('Ver todas', 'btn-sm btn-outline-primary', () => mostrarSeccion('notificaciones')))),
        h('div', { class: 'col-lg-5' }, panel('Accesos rápidos', h('div', { class: 'd-grid gap-2' },
          boton('Agendar una cita', 'btn-primary', () => mostrarSeccion('agendar'), 'bi-calendar-plus'),
          boton('Ver mis órdenes médicas', 'btn-outline-primary', () => mostrarSeccion('ordenes'), 'bi-capsule'),
          boton('Descargar mi historia clínica', 'btn-outline-primary', () => abrirPdf(`/pdf/pacientes/${u.paciente.id}/historia`, 'historia_clinica.pdf', { descargar: true }), 'bi-file-earmark-pdf'),
          boton('Actualizar mis datos', 'btn-outline-secondary', () => mostrarSeccion('perfil'), 'bi-person-gear'))))));
    }
    c.replaceChildren(...nodos);
  }

  function alertaProximaCita(cita) {
    if (!cita) {
      return h('div', { class: 'panel p-4 mb-4 d-flex flex-wrap align-items-center gap-3' }, h('span', { class: 'indicador border-0 p-0' }, h('span', { class: 'icono suave-azul' }, icono('bi-calendar-heart'))),
        h('div', { class: 'me-auto' }, h('h2', { class: 'h5 fw-bold mb-1' }, 'No tienes citas próximas'), h('p', { class: 'text-secondary mb-0' }, 'Agenda tu control y te recordaremos por correo y SMS.')),
        boton('Agendar cita', 'btn-primary', () => mostrarSeccion('agendar'), 'bi-calendar-plus'));
    }
    const falta = instanteCita(cita) - new Date();
    return h('div', { class: `alerta-proxima mb-4 ${falta < 24 * 3600e3 ? 'urgente' : ''}`, role: 'alert' },
      h('div', { class: 'd-flex flex-wrap align-items-center gap-4 position-relative', style: 'z-index:1' },
        h('div', {}, h('div', { class: 'small text-uppercase fw-bold opacity-75' }, icono('bi-alarm', 'me-1'), 'Tu próxima cita'), h('div', { class: 'cuenta mt-1' }, `Faltan ${faltaTexto(falta)}`)),
        h('div', { class: 'me-auto' }, h('div', { class: 'fw-bold fs-5' }, `${fechaCorta(cita.fecha)} · ${cita.hora}`), h('div', { class: 'opacity-75' }, `${cita.tipo === 'EXAMEN' ? 'Examen' : 'Consulta'} con ${cita.medico.nombre} — ${cita.medico.especialidad ?? 'Medicina'}`)),
        h('div', { class: 'd-flex flex-wrap gap-2' },
          boton('Simular recordatorio', 'btn-light btn-sm', (ev) => simularRecordatorio(cita.id, ev.currentTarget), 'bi-send'),
          boton('Cancelar cita', 'btn-outline-light btn-sm', () => cancelarCita(cita), 'bi-x-circle'))));
  }

  // ============================================================ Vista: citas
  async function vistaCitas(c) {
    const u = estado.usuario;
    const titulo = { PACIENTE: 'Mis citas', MEDICO: 'Mi agenda' }[u.rol] ?? 'Agenda general';
    const filtroEstado = h('select', { class: 'form-select form-select-sm', 'aria-label': 'Filtrar por estado' }, h('option', { value: '' }, 'Todos los estados'), Object.entries(ESTADOS).map(([v, t]) => h('option', { value: v, selected: estado.filtros.estado === v }, t)));
    const filtroFecha = h('input', { type: 'date', class: 'form-control form-control-sm', value: estado.filtros.fecha, 'aria-label': 'Filtrar por fecha' });
    const lista = h('div', {});
    const cargar = async () => {
      estado.filtros.estado = filtroEstado.value; estado.filtros.fecha = filtroFecha.value;
      const q = new URLSearchParams();
      if (filtroEstado.value) q.set('estado', filtroEstado.value);
      if (filtroFecha.value) q.set('fecha', filtroFecha.value);
      if (estado.filtros.pacienteId && !esRol('PACIENTE', 'MEDICO')) q.set('pacienteId', estado.filtros.pacienteId);
      estado.citas = await api(`/api/citas${q.size ? `?${q}` : ''}`);
      lista.replaceChildren(...(estado.citas.length ? estado.citas.map(tarjetaCita) : [vacio('bi-calendar2-x', 'No hay citas con estos filtros.', esRol('PACIENTE', 'ADMIN', 'ADMINISTRATIVO') ? boton('Agendar cita', 'btn-primary btn-sm', () => mostrarSeccion('agendar'), 'bi-calendar-plus') : null)]));
    };
    filtroEstado.addEventListener('change', cargar);
    filtroFecha.addEventListener('change', cargar);
    const quitarPaciente = estado.filtros.pacienteId ? boton('Quitar filtro de paciente', 'btn-sm btn-outline-secondary', () => { estado.filtros.pacienteId = ''; cargar(); quitarPaciente.remove(); }, 'bi-x') : null;
    c.replaceChildren(
      encabezado(titulo, u.rol === 'PACIENTE' ? 'Puedes cancelar tus citas con al menos 2 horas de anticipación.' : 'Gestiona los estados de las citas en tiempo real.',
        esRol('PACIENTE', 'ADMIN', 'ADMINISTRATIVO') ? boton('Agendar cita', 'btn-primary', () => mostrarSeccion('agendar'), 'bi-calendar-plus') : null),
      panel(null, h('div', {}, h('div', { class: 'd-flex flex-wrap gap-2 mb-3' }, h('div', { style: 'min-width:180px' }, filtroEstado), h('div', {}, filtroFecha),
        boton('Limpiar', 'btn-sm btn-light', () => { filtroEstado.value = ''; filtroFecha.value = ''; cargar(); }, 'bi-eraser'),
        boton('Actualizar', 'btn-sm btn-outline-primary', cargar, 'bi-arrow-clockwise'), quitarPaciente), lista)));
    await cargar();
  }

  function tarjetaCita(cita) {
    const u = estado.usuario;
    const [, mes, dia] = diaDe(cita.fecha).split('-');
    const futura = instanteCita(cita) > new Date();
    const titulo = u.rol === 'PACIENTE' ? cita.medico.nombre : cita.paciente.nombre;
    const meta = u.rol === 'PACIENTE' ? `${cita.medico.especialidad ?? 'Medicina'} · Cita #${cita.id}`
      : `${u.rol === 'MEDICO' ? `${cita.paciente.tipoDocumento ?? 'CC'} ${cita.paciente.documento}` : `${cita.medico.nombre} · ${cita.medico.especialidad ?? ''}`} · Cita #${cita.id}`;
    const acciones = [];
    const programada = cita.estado === 'PROGRAMADA';
    const tieneHistoria = Boolean(cita.historia);

    if (u.rol === 'PACIENTE') {
      if (programada && futura) {
        acciones.push(boton('Recordatorio', 'btn-sm btn-outline-primary', (ev) => simularRecordatorio(cita.id, ev.currentTarget), 'bi-send'));
        acciones.push(boton('Cancelar', 'btn-sm btn-outline-danger', () => cancelarCita(cita), 'bi-x-circle'));
      }
      if (cita._count?.ordenes) acciones.push(boton(`Órdenes (${cita._count.ordenes})`, 'btn-sm btn-outline-success', () => mostrarSeccion('ordenes'), 'bi-capsule'));
    }
    if (u.rol === 'MEDICO' || u.rol === 'ADMIN') {
      if (cita.estado !== 'CANCELADA' && (u.rol === 'ADMIN' || cita.medicoId === u.id)) {
        acciones.push(tieneHistoria
          ? boton('Ver evolución', 'btn-sm btn-success', () => verHistoriaPaciente(cita.pacienteId, cita.paciente.nombre), 'bi-journal-check')
          : boton(programada ? 'Atender' : 'Registrar historia', 'btn-sm btn-primary', () => formularioHistoria(cita), 'bi-clipboard2-pulse'));
        acciones.push(boton('Orden médica', 'btn-sm btn-outline-success', () => formularioOrden(cita), 'bi-prescription2'));
      }
      acciones.push(boton('Historia', 'btn-sm btn-outline-secondary', () => verHistoriaPaciente(cita.pacienteId, cita.paciente.nombre), 'bi-journal-medical'));
    }
    if (programada && esRol('ADMIN', 'ADMINISTRATIVO', 'MEDICO')) {
      if (!esRol('MEDICO') || cita.medicoId === u.id) {
        if (!(u.rol !== 'ADMINISTRATIVO' && !tieneHistoria)) acciones.push(boton('Atendida', 'btn-sm btn-outline-success', () => cambiarEstado(cita, 'ATENDIDA'), 'bi-check2'));
        acciones.push(boton('No asistió', 'btn-sm btn-outline-warning', () => cambiarEstado(cita, 'NO_ASISTIO'), 'bi-person-x'));
      }
    }
    if (programada && esRol('ADMIN', 'ADMINISTRATIVO')) {
      acciones.push(boton('Recordatorio', 'btn-sm btn-outline-primary', (ev) => simularRecordatorio(cita.id, ev.currentTarget), 'bi-send'));
      acciones.push(boton('Cancelar', 'btn-sm btn-outline-danger', () => cancelarCita(cita), 'bi-x-circle'));
    }

    const nodo = h('article', { class: `item-cita${estado.resaltar.has(cita.id) ? ' resaltada' : ''}`, dataset: { id: cita.id } },
      h('div', { class: 'fecha-cita' }, h('div', { class: 'dia' }, Number(dia)), h('div', { class: 'mes' }, MESES[Number(mes) - 1]), h('div', { class: 'hora' }, cita.hora)),
      h('div', { class: 'min-w-0' },
        h('div', { class: 'd-flex flex-wrap align-items-center gap-2 fw-bold' }, titulo,
          h('span', { class: `estado estado-${cita.estado}` }, ESTADOS[cita.estado]),
          h('span', { class: 'badge text-bg-light fw-semibold' }, cita.tipo === 'EXAMEN' ? 'Examen' : 'Consulta'),
          cita.prioridad ? h('span', { class: 'badge text-bg-warning' }, 'Prioritaria') : null,
          tieneHistoria ? h('span', { class: 'badge text-bg-success-subtle text-success-emphasis', title: 'Historia clínica registrada' }, icono('bi-journal-check')) : null),
        h('div', { class: 'small text-secondary' }, meta),
        cita.motivoCancelacion ? h('div', { class: 'small text-danger' }, icono('bi-info-circle', 'me-1'), cita.motivoCancelacion) : null),
      h('div', { class: 'acciones-cita' }, acciones));
    if (estado.resaltar.has(cita.id)) setTimeout(() => { estado.resaltar.delete(cita.id); nodo.classList.remove('resaltada'); }, 5000);
    return nodo;
  }

  async function simularRecordatorio(citaId, btn) {
    try {
      const r = await conBoton(btn, 'Enviando…', () => api(`/api/citas/${citaId}/recordatorio`, { method: 'POST' }));
      if (r.yaEnviado) toast('Recordatorio ya enviado', 'Esta cita ya tiene su recordatorio por correo y SMS. Revisa tus notificaciones.', 'aviso');
      else {
        const canales = r.notificaciones.filter((n) => n.canal !== 'SISTEMA').map((n) => `${CANAL[n.canal][1]} → ${n.destino} (${n.estado.toLowerCase()})`).join(' · ');
        toast('Recordatorio enviado', canales, 'exito');
      }
      await cargarNotificaciones();
    } catch (e) { toast('No se pudo enviar el recordatorio', mensajeError(e), 'peligro'); }
  }

  function cancelarCita(cita) {
    const form = h('form', { novalidate: true },
      h('p', {}, `¿Cancelar la cita #${cita.id} del ${fechaCorta(cita.fecha)} a las ${cita.hora} con ${cita.medico.nombre}?`),
      h('div', { class: 'alert d-none small' }),
      h('div', { class: 'row g-2' }, campo({ nombre: 'motivo', etiqueta: 'Motivo (opcional)', tipo: 'select', opciones: [['', 'Selecciona un motivo…'], ['Ya me siento mejor', 'Ya me siento mejor'], ['Tengo otro compromiso', 'Tengo otro compromiso'], ['Problemas de transporte', 'Problemas de transporte'], ['Prefiero otro horario', 'Prefiero otro horario'], ['Otro motivo', 'Otro motivo']] })),
      h('p', { class: 'small text-secondary mt-2 mb-0' }, 'El horario quedará libre para otro paciente.'));
    const ok = boton('Cancelar cita', 'btn-danger', async (ev) => {
      try {
        await conBoton(ev.currentTarget, 'Cancelando…', () => api(`/api/citas/${cita.id}/cancelar`, { method: 'PATCH', body: leerFormulario(form) }));
        cerrarModal();
        toast('Cita cancelada', `La cita #${cita.id} fue cancelada.`, 'exito');
        mostrarSeccion(estado.seccion);
      } catch (e) { mostrarErrores(form, e, $('.alert', form)); }
    }, 'bi-x-circle');
    abrirModal({ titulo: 'Cancelar cita', cuerpo: form, botones: [boton('Volver', 'btn-light', cerrarModal), ok] });
  }

  async function cambiarEstado(cita, nuevo) {
    const ok = await confirmar({ titulo: 'Cambiar estado', mensaje: `¿Marcar la cita #${cita.id} de ${cita.paciente.nombre} como "${ESTADOS[nuevo]}"?`, textoBoton: ESTADOS[nuevo], clase: nuevo === 'NO_ASISTIO' ? 'btn-warning' : 'btn-success' });
    if (!ok) return;
    try {
      const { reasignada } = await api(`/api/citas/${cita.id}/estado`, { method: 'PATCH', body: { estado: nuevo } });
      toast('Estado actualizado', `Cita #${cita.id}: ${ESTADOS[nuevo]}.`, 'exito');
      if (reasignada) toast('Reasignación automática', `La cita prioritaria #${reasignada.id} pasó a las ${reasignada.hora}.`);
      mostrarSeccion(estado.seccion);
    } catch (e) { toast('No se pudo actualizar', mensajeError(e), 'peligro'); }
  }

  // ============================================================ Vista: agendar
  async function vistaAgendar(c) {
    const u = estado.usuario;
    const [medicos, pacientes] = await Promise.all([api('/api/medicos'), u.rol === 'PACIENTE' ? [] : api('/api/pacientes')]);
    const activos = medicos.filter((m) => m.activo !== false);
    const horas = [];
    for (let m = 7 * 60; m <= 18 * 60 + 40; m += 20) horas.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    const especialidades = [...new Set(activos.map((m) => m.especialidad ?? 'Medicina General'))].sort();

    const selEsp = h('select', { class: 'form-select', id: 'ag-esp' }, h('option', { value: '' }, 'Todas las especialidades'), especialidades.map((e) => h('option', { value: e }, e)));
    const selMed = h('select', { class: 'form-select', name: 'medicoId', id: 'ag-medico' });
    const pintarMedicos = () => selMed.replaceChildren(h('option', { value: '' }, 'Selecciona un profesional'), ...activos.filter((m) => !selEsp.value || (m.especialidad ?? 'Medicina General') === selEsp.value).map((m) => h('option', { value: m.id }, `${m.nombre} · ${m.especialidad ?? 'Medicina General'}`)));
    selEsp.addEventListener('change', pintarMedicos);
    pintarMedicos();

    const form = h('form', { novalidate: true, class: 'row g-3' },
      h('div', { class: 'col-12' }, h('div', { class: 'alert d-none', role: 'status' })),
      u.rol === 'PACIENTE'
        ? h('div', { class: 'col-12' }, h('label', { class: 'form-label small fw-semibold' }, 'Paciente'), h('div', { class: 'form-control bg-light' }, `${u.nombre} · ${u.paciente.tipoDocumento} ${u.paciente.documento}`))
        : campo({ nombre: 'pacienteId', etiqueta: 'Paciente', tipo: 'select', requerido: true, opciones: [['', 'Selecciona un paciente'], ...pacientes.map((p) => [p.id, `${p.nombre} · ${p.tipoDocumento ?? 'CC'} ${p.documento}`])] }),
      h('div', { class: 'col-md-6' }, h('label', { class: 'form-label small fw-semibold', for: 'ag-esp' }, 'Especialidad'), selEsp),
      h('div', { class: 'col-md-6' }, h('label', { class: 'form-label small fw-semibold', for: 'ag-medico' }, 'Profesional', h('span', { class: 'text-danger' }, ' *')), selMed, h('div', { class: 'invalid-feedback' })),
      campo({ nombre: 'fecha', etiqueta: 'Fecha', tipo: 'date', requerido: true, col: 'col-md-4', min: hoyColombia() }),
      campo({ nombre: 'hora', etiqueta: 'Hora', tipo: 'select', requerido: true, col: 'col-md-4', opciones: [['', 'Selecciona'], ...horas.map((x) => [x, x])] }),
      campo({ nombre: 'tipo', etiqueta: 'Tipo de cita', tipo: 'select', col: 'col-md-4', opciones: [['CONSULTA', 'Consulta'], ['EXAMEN', 'Examen']] }),
      u.rol !== 'PACIENTE' ? campo({ nombre: 'prioridad', etiqueta: 'Paciente prioritario (adulto mayor, gestante, discapacidad)', tipo: 'checkbox' }) : null,
      h('div', { class: 'col-12 d-flex gap-2 justify-content-end' }, boton('Limpiar', 'btn-light', () => form.reset(), 'bi-eraser'),
        h('button', { type: 'submit', class: 'btn btn-primary px-4' }, icono('bi-calendar-check', 'me-1'), 'Confirmar cita')));

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const alerta = $('.alert', form);
      const datos = leerFormulario(form, { numeros: ['pacienteId', 'medicoId'] });
      if (u.rol === 'PACIENTE') datos.pacienteId = u.paciente.id;
      try {
        const cita = await conBoton($('button[type=submit]', form), 'Agendando…', () => api('/api/citas', { method: 'POST', body: datos }));
        estado.resaltar.add(cita.id);
        toast('¡Cita confirmada!', `#${cita.id} · ${fechaCorta(cita.fecha)} ${cita.hora} con ${cita.medico.nombre}`, 'exito');
        mostrarSeccion('citas');
      } catch (e) {
        mostrarErrores(form, e, alerta);
        if (e.status === 409) { alerta.className = 'alert alert-warning'; alerta.textContent = `Horario ocupado: ${e.message}. Elige otra hora.`; }
      }
    });
    c.replaceChildren(encabezado('Agendar cita', 'El horario queda reservado al confirmar. Te enviaremos un recordatorio por correo y SMS.'),
      h('div', { class: 'row g-4' }, h('div', { class: 'col-xl-8' }, panel('Datos de la cita', form)),
        h('div', { class: 'col-xl-4' }, panel('Antes de tu cita', h('ul', { class: 'small text-secondary ps-3 mb-0' },
          h('li', {}, 'Llega 15 minutos antes con tu documento de identidad.'), h('li', {}, 'Si es un examen, revisa si requiere ayuno.'),
          h('li', {}, 'Puedes cancelar con al menos 2 horas de anticipación.'), h('li', {}, 'Recibirás un recordatorio 24 horas antes.'))))));
  }

  // ============================================================ Historia clínica y órdenes
  function formularioHistoria(cita) {
    const form = h('form', { novalidate: true, class: 'row g-3' },
      h('div', { class: 'col-12' }, h('div', { class: 'alert alert-info small mb-0' }, icono('bi-person-vcard', 'me-1'), `${cita.paciente.nombre} · ${cita.paciente.tipoDocumento ?? 'CC'} ${cita.paciente.documento} · Cita #${cita.id} (${fechaCorta(cita.fecha)} ${cita.hora})`), h('div', { class: 'alert d-none small mt-2' })),
      campo({ nombre: 'motivoConsulta', etiqueta: 'Motivo de consulta', tipo: 'textarea', requerido: true, rows: 2 }),
      campo({ nombre: 'enfermedadActual', etiqueta: 'Enfermedad actual', tipo: 'textarea', rows: 2 }),
      campo({ nombre: 'antecedentes', etiqueta: 'Antecedentes (personales, familiares, alergias)', tipo: 'textarea', rows: 2 }),
      h('div', { class: 'col-12' }, h('h6', { class: 'subtitulo-form mb-0' }, 'Signos vitales')),
      campo({ nombre: 'presionArterial', etiqueta: 'Presión arterial', col: 'col-6 col-md-4', placeholder: '120/80' }),
      campo({ nombre: 'frecuenciaCardiaca', etiqueta: 'Frec. cardiaca (lpm)', tipo: 'number', col: 'col-6 col-md-4', min: 20, max: 250 }),
      campo({ nombre: 'temperatura', etiqueta: 'Temperatura (°C)', tipo: 'number', col: 'col-6 col-md-4', step: '0.1' }),
      campo({ nombre: 'pesoKg', etiqueta: 'Peso (kg)', tipo: 'number', col: 'col-6 col-md-4', step: '0.1' }),
      campo({ nombre: 'tallaCm', etiqueta: 'Talla (cm)', tipo: 'number', col: 'col-6 col-md-4' }),
      campo({ nombre: 'examenFisico', etiqueta: 'Examen físico', tipo: 'textarea', rows: 2 }),
      campo({ nombre: 'diagnostico', etiqueta: 'Diagnóstico', tipo: 'textarea', requerido: true, rows: 2, col: 'col-md-8' }),
      campo({ nombre: 'codigoCie10', etiqueta: 'Código CIE-10', col: 'col-md-4', placeholder: 'J06.9' }),
      campo({ nombre: 'planTratamiento', etiqueta: 'Plan de manejo', tipo: 'textarea', rows: 2 }),
      campo({ nombre: 'marcarAtendida', etiqueta: 'Marcar la cita como atendida', tipo: 'checkbox', valor: cita.estado === 'PROGRAMADA' }));
    const guardar = boton('Guardar historia', 'btn-primary', async (ev) => {
      try {
        await conBoton(ev.currentTarget, 'Guardando…', () => api(`/api/citas/${cita.id}/historia`, { method: 'POST', body: leerFormulario(form, { numeros: ['frecuenciaCardiaca', 'temperatura', 'pesoKg', 'tallaCm'] }) }));
        cerrarModal();
        toast('Historia clínica registrada', `Cita #${cita.id} de ${cita.paciente.nombre}.`, 'exito');
        mostrarSeccion(estado.seccion);
      } catch (e) { mostrarErrores(form, e, $$('.alert', form)[1]); }
    }, 'bi-save');
    abrirModal({ titulo: 'Registrar historia clínica', cuerpo: form, tamano: 'modal-lg', botones: [boton('Cancelar', 'btn-light', cerrarModal), guardar] });
  }

  function formularioOrden(cita) {
    const items = h('div', {});
    const filaItem = () => h('div', { class: 'row g-2 align-items-end mb-2 fila-item' },
      h('div', { class: 'col-md-5' }, h('input', { class: 'form-control form-control-sm', placeholder: 'Descripción (medicamento, examen…)', 'data-item': 'descripcion' })),
      h('div', { class: 'col-md-2' }, h('input', { class: 'form-control form-control-sm', placeholder: 'Cantidad', 'data-item': 'cantidad' })),
      h('div', { class: 'col-md-4' }, h('input', { class: 'form-control form-control-sm', placeholder: 'Indicaciones', 'data-item': 'indicaciones' })),
      h('div', { class: 'col-md-1' }, boton('', 'btn-sm btn-outline-danger w-100', (ev) => { if ($$('.fila-item', items).length > 1) ev.currentTarget.closest('.fila-item').remove(); }, 'bi-trash', { 'aria-label': 'Quitar ítem' })));
    items.append(filaItem());
    const form = h('form', { novalidate: true, class: 'row g-3' },
      h('div', { class: 'col-12' }, h('div', { class: 'alert alert-info small mb-0' }, `${cita.paciente.nombre} · Cita #${cita.id}`), h('div', { class: 'alert d-none small mt-2' })),
      campo({ nombre: 'tipo', etiqueta: 'Tipo de orden', tipo: 'select', col: 'col-md-8', opciones: Object.entries(TIPOS_ORDEN) }),
      campo({ nombre: 'vigenciaDias', etiqueta: 'Vigencia (días)', tipo: 'number', col: 'col-md-4', valor: 30, min: 1, max: 180 }),
      h('div', { class: 'col-12' }, h('label', { class: 'form-label small fw-semibold' }, 'Ítems de la orden', h('span', { class: 'text-danger' }, ' *')), items,
        boton('Agregar ítem', 'btn-sm btn-outline-primary', () => items.append(filaItem()), 'bi-plus-lg')),
      campo({ nombre: 'observaciones', etiqueta: 'Observaciones', tipo: 'textarea', rows: 2 }));
    const emitir = boton('Emitir orden', 'btn-success', async (ev) => {
      const datos = leerFormulario(form, { numeros: ['vigenciaDias'] });
      delete datos.undefined;
      datos.items = $$('.fila-item', items).map((f) => Object.fromEntries($$('[data-item]', f).map((i) => [i.dataset.item, i.value.trim()]).filter(([, v]) => v))).filter((i) => i.descripcion);
      for (const k of Object.keys(datos)) if (!['tipo', 'vigenciaDias', 'observaciones', 'items'].includes(k)) delete datos[k];
      try {
        const orden = await conBoton(ev.currentTarget, 'Emitiendo…', () => api(`/api/citas/${cita.id}/ordenes`, { method: 'POST', body: datos }));
        cerrarModal();
        toast('Orden emitida', `${orden.numero} · ${TIPOS_ORDEN[orden.tipo]}`, 'exito');
        abrirPdf(`/pdf/ordenes/${orden.id}`, `${orden.numero}.pdf`);
        mostrarSeccion(estado.seccion);
      } catch (e) { mostrarErrores(form, e, $$('.alert', form)[1]); }
    }, 'bi-prescription2');
    abrirModal({ titulo: 'Emitir orden médica', cuerpo: form, tamano: 'modal-lg', botones: [boton('Cancelar', 'btn-light', cerrarModal), emitir] });
  }

  function detalleHistoria(paciente) {
    const SEXO = { FEMENINO: 'Femenino', MASCULINO: 'Masculino', OTRO: 'Otro' };
    const ficha = h('div', { class: 'row g-2 small mb-3' }, [
      ['Documento', `${paciente.tipoDocumento} ${paciente.documento}`], ['Nacimiento', paciente.fechaNacimiento ? diaDe(paciente.fechaNacimiento) : '—'],
      ['Sexo', SEXO[paciente.sexo] ?? '—'], ['EPS', paciente.epsNombre ?? 'Particular'], ['Teléfono', paciente.telefono ?? '—'], ['Ciudad', paciente.ciudad ?? '—'],
    ].map(([k, v]) => h('div', { class: 'col-6 col-md-4' }, h('div', { class: 'text-secondary' }, k), h('div', { class: 'fw-semibold' }, v))));
    const evoluciones = paciente.historias.length ? paciente.historias.map((ev) => {
      const signos = [ev.presionArterial && `TA ${ev.presionArterial}`, ev.frecuenciaCardiaca && `FC ${ev.frecuenciaCardiaca} lpm`, ev.temperatura && `T° ${ev.temperatura} °C`, ev.pesoKg && `Peso ${ev.pesoKg} kg`, ev.tallaCm && `Talla ${ev.tallaCm} cm`].filter(Boolean);
      const dl = h('dl', { class: 'mb-0' });
      for (const [k, v] of [['Motivo de consulta', ev.motivoConsulta], ['Enfermedad actual', ev.enfermedadActual], ['Antecedentes', ev.antecedentes], ['Examen físico', ev.examenFisico], ['Diagnóstico', `${ev.codigoCie10 ? `${ev.codigoCie10} — ` : ''}${ev.diagnostico}`], ['Plan de manejo', ev.planTratamiento]]) {
        if (v) dl.append(h('dt', {}, k), h('dd', {}, v));
      }
      return h('div', { class: 'evolucion' },
        h('div', { class: 'fw-bold text-primary' }, `${fechaCorta(ev.fecha)}${ev.cita ? ` · Cita #${ev.cita.id}` : ''}`),
        h('div', { class: 'small text-secondary mb-2' }, `${ev.medico.nombre} — ${ev.medico.especialidad ?? 'Medicina'}`),
        signos.length ? h('div', { class: 'mb-2' }, signos.map((s) => h('span', { class: 'chip-signo' }, s))) : null, dl);
    }) : [vacio('bi-journal', 'Aún no hay evoluciones registradas.')];
    const ordenes = paciente.ordenes?.length ? h('div', {}, h('h6', { class: 'subtitulo-form mt-3' }, `Órdenes médicas (${paciente.ordenes.length})`),
      paciente.ordenes.map((o) => h('div', { class: 'd-flex align-items-center gap-2 border-bottom py-2' }, icono('bi-file-earmark-medical text-success'),
        h('div', { class: 'me-auto small' }, h('strong', {}, o.numero), ` · ${TIPOS_ORDEN[o.tipo]} · ${fechaCorta(o.fecha)}`),
        boton('PDF', 'btn-sm btn-outline-primary', () => abrirPdf(`/pdf/ordenes/${o.id}`, `${o.numero}.pdf`), 'bi-file-earmark-pdf')))) : null;
    return h('div', {}, ficha, h('h6', { class: 'subtitulo-form' }, `Evoluciones (${paciente.historias.length})`), evoluciones, ordenes);
  }

  async function verHistoriaPaciente(pacienteId, nombre) {
    abrirModal({ titulo: `Historia clínica — ${nombre}`, tamano: 'modal-xl', cuerpo: h('div', { class: 'text-center py-4' }, h('div', { class: 'spinner-border text-primary' })),
      botones: [boton('Descargar PDF', 'btn-outline-primary', () => abrirPdf(`/pdf/pacientes/${pacienteId}/historia`, `historia_clinica_${pacienteId}.pdf`, { descargar: true }), 'bi-download'),
        boton('Imprimir', 'btn-primary', () => abrirPdf(`/pdf/pacientes/${pacienteId}/historia`, `historia_clinica_${pacienteId}.pdf`), 'bi-printer'), boton('Cerrar', 'btn-light', cerrarModal)] });
    try {
      $('#cuerpo-general').replaceChildren(detalleHistoria(await api(`/api/pacientes/${pacienteId}/historia`)));
    } catch (e) { $('#cuerpo-general').replaceChildren(h('div', { class: 'alert alert-danger' }, mensajeError(e))); }
  }

  async function vistaMiHistoria(c) {
    const id = estado.usuario.paciente.id;
    const historia = await api(`/api/pacientes/${id}/historia`);
    c.replaceChildren(encabezado('Mi historia clínica', 'Información confidencial. Solo la ven tus médicos, el administrador autorizado y tú.',
      boton('Imprimir', 'btn-outline-primary', () => abrirPdf(`/pdf/pacientes/${id}/historia`, 'mi_historia_clinica.pdf'), 'bi-printer'),
      boton('Descargar PDF', 'btn-primary', () => abrirPdf(`/pdf/pacientes/${id}/historia`, 'mi_historia_clinica.pdf', { descargar: true }), 'bi-download')),
    panel(null, detalleHistoria(historia)));
  }

  async function vistaOrdenes(c) {
    const ordenes = await api(`/api/pacientes/${estado.usuario.paciente.id}/ordenes`);
    const tarjetas = ordenes.map((o) => h('div', { class: 'col-md-6 col-xl-4' }, h('div', { class: 'panel h-100 p-3 d-flex flex-column' },
      h('div', { class: 'd-flex align-items-center gap-2 mb-2' }, h('span', { class: 'indicador border-0 p-0' }, h('span', { class: 'icono suave-verde' }, icono(o.tipo === 'MEDICAMENTO' ? 'bi-capsule' : o.tipo === 'LABORATORIO' ? 'bi-droplet-half' : o.tipo === 'IMAGENOLOGIA' ? 'bi-radioactive' : o.tipo === 'INCAPACIDAD' ? 'bi-bandaid' : 'bi-arrow-right-circle'))),
        h('div', {}, h('div', { class: 'fw-bold' }, TIPOS_ORDEN[o.tipo]), h('div', { class: 'small text-secondary' }, `${o.numero} · ${fechaCorta(o.fecha)}`))),
      h('ul', { class: 'small mb-2 ps-3' }, o.items.slice(0, 3).map((i) => h('li', {}, i.descripcion, i.cantidad ? ` (${i.cantidad})` : '')), o.items.length > 3 ? h('li', { class: 'text-secondary' }, `y ${o.items.length - 3} más…`) : null),
      h('div', { class: 'small text-secondary mb-3' }, `Emitida por ${o.medico.nombre} · vigencia ${o.vigenciaDias} días`),
      h('div', { class: 'd-flex gap-2 mt-auto' }, boton('Ver', 'btn-sm btn-outline-primary', () => abrirPdf(`/pdf/ordenes/${o.id}`, `${o.numero}.pdf`), 'bi-eye'),
        boton('Descargar PDF', 'btn-sm btn-primary', () => abrirPdf(`/pdf/ordenes/${o.id}`, `${o.numero}.pdf`, { descargar: true }), 'bi-download')))));
    c.replaceChildren(encabezado('Órdenes médicas', 'Fórmulas, órdenes de laboratorio, imágenes, remisiones e incapacidades emitidas por tus médicos.'),
      ordenes.length ? h('div', { class: 'row g-3' }, tarjetas) : panel(null, vacio('bi-capsule', 'Aún no tienes órdenes médicas.')));
  }

  // ============================================================ Vista: pacientes
  async function vistaPacientes(c) {
    const pacientes = await api('/api/pacientes');
    const puedeHistoria = esRol('ADMIN', 'MEDICO');
    const buscador = h('input', { class: 'form-control', type: 'search', placeholder: 'Buscar por nombre o documento…', 'aria-label': 'Buscar paciente' });
    const cuerpo = h('tbody', {});
    const pintar = () => {
      const q = buscador.value.trim().toLowerCase();
      const filtrados = pacientes.filter((p) => !q || p.nombre.toLowerCase().includes(q) || p.documento.includes(q));
      cuerpo.replaceChildren(...(filtrados.length ? filtrados.map((p) => h('tr', {},
        h('td', {}, h('div', { class: 'fw-semibold' }, p.nombre), h('small', { class: 'text-secondary' }, p.email ?? 'sin correo')),
        h('td', {}, `${p.tipoDocumento ?? 'CC'} ${p.documento}`), h('td', {}, p.telefono ?? '—'), h('td', {}, p.epsNombre ?? 'Particular'),
        h('td', {}, p.usuarioId ? h('span', { class: 'badge text-bg-success-subtle text-success-emphasis' }, 'Con cuenta') : h('span', { class: 'badge text-bg-light' }, 'Sin cuenta')),
        h('td', { class: 'text-end text-nowrap' },
          puedeHistoria ? boton('Historia', 'btn-sm btn-outline-primary me-1', () => verHistoriaPaciente(p.id, p.nombre), 'bi-journal-medical') : null,
          puedeHistoria ? boton('', 'btn-sm btn-outline-secondary me-1', () => abrirPdf(`/pdf/pacientes/${p.id}/historia`, `historia_${p.documento}.pdf`), 'bi-printer', { title: 'Imprimir historia clínica', 'aria-label': 'Imprimir historia clínica' }) : null,
          !esRol('MEDICO') ? boton('Citas', 'btn-sm btn-outline-secondary me-1', () => { estado.filtros.pacienteId = String(p.id); mostrarSeccion('citas'); }, 'bi-calendar-week') : null,
          esRol('ADMIN', 'ADMINISTRATIVO') ? boton('', 'btn-sm btn-outline-secondary', () => formularioPaciente(p), 'bi-pencil', { title: 'Editar datos', 'aria-label': 'Editar datos' }) : null)))
        : [h('tr', {}, h('td', { colspan: 6 }, vacio('bi-search', 'No se encontraron pacientes.')))]));
    };
    buscador.addEventListener('input', pintar);
    pintar();
    c.replaceChildren(encabezado(puedeHistoria ? 'Pacientes e historias clínicas' : 'Pacientes', `${pacientes.length} pacientes registrados.`,
      esRol('ADMIN', 'ADMINISTRATIVO') ? boton('Nuevo paciente', 'btn-primary', () => formularioPaciente(), 'bi-person-plus') : null),
    panel(null, h('div', {}, h('div', { class: 'mb-3', style: 'max-width:420px' }, buscador),
      h('div', { class: 'table-responsive' }, h('table', { class: 'table table-hover tabla-sips mb-0' },
        h('thead', {}, h('tr', {}, ['Paciente', 'Documento', 'Celular', 'EPS', 'Cuenta', ''].map((t) => h('th', {}, t)))), cuerpo)))));
  }

  function formularioPaciente(p = null) {
    const tipos = TIPOS_DOCUMENTO.map(([v, t]) => [v, `${v} — ${t}`]);
    const form = h('form', { novalidate: true, class: 'row g-3' },
      h('div', { class: 'col-12' }, h('div', { class: 'alert d-none small' })),
      campo({ nombre: 'nombre', etiqueta: 'Nombre completo', valor: p?.nombre, requerido: true }),
      campo({ nombre: 'tipoDocumento', etiqueta: 'Tipo de documento', tipo: 'select', opciones: tipos, valor: p?.tipoDocumento ?? 'CC', col: 'col-md-5' }),
      campo({ nombre: 'documento', etiqueta: 'Número de documento', valor: p?.documento, requerido: true, col: 'col-md-7' }),
      campo({ nombre: 'fechaNacimiento', etiqueta: 'Fecha de nacimiento', tipo: 'date', valor: p?.fechaNacimiento ? diaDe(p.fechaNacimiento) : '', col: 'col-md-6' }),
      campo({ nombre: 'sexo', etiqueta: 'Sexo', tipo: 'select', opciones: [['', '—'], ['FEMENINO', 'Femenino'], ['MASCULINO', 'Masculino'], ['OTRO', 'Otro']], valor: p?.sexo ?? '', col: 'col-md-6' }),
      campo({ nombre: 'telefono', etiqueta: 'Celular', valor: p?.telefono, col: 'col-md-6' }),
      campo({ nombre: 'email', etiqueta: 'Correo', tipo: 'email', valor: p?.email, col: 'col-md-6' }),
      campo({ nombre: 'epsNombre', etiqueta: 'EPS', valor: p?.epsNombre, col: 'col-md-6' }),
      campo({ nombre: 'ciudad', etiqueta: 'Ciudad', valor: p?.ciudad, col: 'col-md-6' }),
      campo({ nombre: 'direccion', etiqueta: 'Dirección', valor: p?.direccion }));
    const guardar = boton(p ? 'Guardar cambios' : 'Registrar paciente', 'btn-primary', async (ev) => {
      try {
        await conBoton(ev.currentTarget, 'Guardando…', () => api(p ? `/api/pacientes/${p.id}` : '/api/pacientes', { method: p ? 'PUT' : 'POST', body: leerFormulario(form) }));
        cerrarModal();
        toast(p ? 'Paciente actualizado' : 'Paciente registrado', '', 'exito');
        mostrarSeccion('pacientes');
      } catch (e) { mostrarErrores(form, e, $('.alert', form)); }
    }, 'bi-save');
    abrirModal({ titulo: p ? `Editar paciente — ${p.nombre}` : 'Nuevo paciente (ficha sin cuenta)', cuerpo: form, tamano: 'modal-lg', botones: [boton('Cancelar', 'btn-light', cerrarModal), guardar] });
  }

  // ============================================================ Vista: médicos (CRUD del ADMIN)
  async function vistaMedicos(c) {
    const medicos = await api('/api/medicos');
    const cuerpo = h('tbody', {}, medicos.length ? medicos.map((m) => h('tr', { class: m.activo === false ? 'table-secondary' : '' },
      h('td', {}, h('div', { class: 'd-flex align-items-center gap-2' }, h('span', { class: 'avatar border' }, iniciales(m.nombre)), h('div', {}, h('div', { class: 'fw-semibold' }, m.nombre), h('small', { class: 'text-secondary' }, m.email)))),
      h('td', {}, m.especialidad ?? '—'), h('td', {}, m.registroMedico ?? '—'), h('td', {}, m.documento ? `${m.tipoDocumento ?? 'CC'} ${m.documento}` : '—'), h('td', {}, m.telefono ?? '—'),
      h('td', {}, m.activo === false ? h('span', { class: 'badge text-bg-secondary' }, 'Inactivo') : h('span', { class: 'badge text-bg-success' }, 'Activo')),
      h('td', { class: 'text-end text-nowrap' },
        boton('', 'btn-sm btn-outline-primary me-1', () => formularioPersonal({ rolFijo: 'MEDICO', usuario: m }), 'bi-pencil', { title: 'Editar', 'aria-label': 'Editar médico' }),
        boton('', `btn-sm btn-outline-${m.activo === false ? 'success' : 'warning'} me-1`, () => cambiarActivo(m, 'medicos'), m.activo === false ? 'bi-toggle-off' : 'bi-toggle-on', { title: m.activo === false ? 'Activar' : 'Desactivar', 'aria-label': m.activo === false ? 'Activar' : 'Desactivar' }),
        boton('', 'btn-sm btn-outline-danger', () => eliminarUsuario(m, 'medicos'), 'bi-trash', { title: 'Eliminar', 'aria-label': 'Eliminar médico' }))))
      : [h('tr', {}, h('td', { colspan: 7 }, vacio('bi-heart-pulse', 'No hay médicos registrados.')))]);
    c.replaceChildren(encabezado('Médicos', 'Registra, edita, activa/desactiva o elimina a los profesionales de la IPS.', boton('Nuevo médico', 'btn-primary', () => formularioPersonal({ rolFijo: 'MEDICO' }), 'bi-person-plus')),
      panel(null, h('div', { class: 'table-responsive' }, h('table', { class: 'table table-hover tabla-sips mb-0' }, h('thead', {}, h('tr', {}, ['Médico', 'Especialidad', 'Registro', 'Documento', 'Celular', 'Estado', ''].map((t) => h('th', {}, t)))), cuerpo))));
  }

  // Formulario de personal: médico (rol fijo) o usuario de cualquier rol de personal
  function formularioPersonal({ rolFijo = null, usuario = null } = {}) {
    const editar = Boolean(usuario);
    const tipos = TIPOS_DOCUMENTO.map(([v, t]) => [v, `${v} — ${t}`]);
    const selectorRol = !rolFijo && !(editar && usuario.rol === 'PACIENTE')
      ? campo({ nombre: 'rol', etiqueta: 'Rol', tipo: 'select', opciones: [['MEDICO', 'Médico'], ['ADMINISTRATIVO', 'Personal administrativo'], ['ADMIN', 'Administrador']], valor: usuario?.rol ?? 'ADMINISTRATIVO', col: 'col-md-6' }) : null;
    const form = h('form', { novalidate: true, class: 'row g-3' },
      h('div', { class: 'col-12' }, h('div', { class: 'alert d-none small' })),
      campo({ nombre: 'nombre', etiqueta: 'Nombre completo', valor: usuario?.nombre, requerido: true, placeholder: rolFijo === 'MEDICO' ? 'Dra. Nombre Apellido' : '' }),
      campo({ nombre: 'email', etiqueta: 'Correo institucional', tipo: 'email', valor: usuario?.email, requerido: true, col: 'col-md-6' }),
      selectorRol ?? campo({ nombre: 'telefono', etiqueta: 'Celular', valor: usuario?.telefono, col: 'col-md-6' }),
      selectorRol ? campo({ nombre: 'telefono', etiqueta: 'Celular', valor: usuario?.telefono, col: 'col-md-6' }) : null,
      campo({ nombre: 'tipoDocumento', etiqueta: 'Tipo de documento', tipo: 'select', opciones: tipos, valor: usuario?.tipoDocumento ?? 'CC', col: 'col-md-6' }),
      campo({ nombre: 'documento', etiqueta: 'Número de documento', valor: usuario?.documento, requerido: !editar, col: 'col-md-6' }),
      h('div', { class: `col-12 campos-medico ${rolFijo === 'MEDICO' || usuario?.rol === 'MEDICO' || (!rolFijo && !editar) ? '' : 'd-none'}` }, h('div', { class: 'row g-3' },
        campo({ nombre: 'especialidad', etiqueta: 'Especialidad', valor: usuario?.especialidad, col: 'col-md-6', list: 'lista-especialidades' }),
        campo({ nombre: 'registroMedico', etiqueta: 'Registro médico (tarjeta profesional)', valor: usuario?.registroMedico, col: 'col-md-6' }))),
      h('datalist', { id: 'lista-especialidades' }, ['Medicina General', 'Pediatría', 'Medicina Interna', 'Ginecología', 'Cardiología', 'Dermatología', 'Ortopedia', 'Psicología', 'Odontología', 'Nutrición'].map((e) => h('option', { value: e }))),
      campo({ nombre: 'password', etiqueta: editar ? 'Nueva contraseña (opcional)' : 'Contraseña inicial', tipo: 'password', requerido: !editar, col: 'col-md-6', autocomplete: 'new-password', ayuda: 'Mínimo 8 caracteres con mayúscula, minúscula y número.' }));
    const rolSel = form.elements.rol;
    if (rolSel) {
      const actualizar = () => $('.campos-medico', form).classList.toggle('d-none', rolSel.value !== 'MEDICO');
      rolSel.addEventListener('change', actualizar); actualizar();
    }
    const guardar = boton(editar ? 'Guardar cambios' : 'Registrar', 'btn-primary', async (ev) => {
      const datos = leerFormulario(form);
      if (datos.rol && datos.rol !== 'MEDICO') { delete datos.especialidad; delete datos.registroMedico; }
      const ruta = rolFijo === 'MEDICO' ? (editar ? `/api/medicos/${usuario.id}` : '/api/medicos') : (editar ? `/api/usuarios/${usuario.id}` : '/api/usuarios');
      try {
        await conBoton(ev.currentTarget, 'Guardando…', () => api(ruta, { method: editar ? 'PUT' : 'POST', body: datos }));
        cerrarModal();
        toast(editar ? 'Cambios guardados' : 'Usuario registrado', datos.nombre ?? usuario?.nombre ?? '', 'exito');
        mostrarSeccion(rolFijo === 'MEDICO' ? 'medicos' : 'usuarios');
      } catch (e) { mostrarErrores(form, e, $('.alert', form)); }
    }, 'bi-save');
    abrirModal({ titulo: editar ? `Editar — ${usuario.nombre}` : rolFijo === 'MEDICO' ? 'Registrar nuevo médico' : 'Registrar usuario del personal', cuerpo: form, tamano: 'modal-lg', botones: [boton('Cancelar', 'btn-light', cerrarModal), guardar] });
  }

  async function cambiarActivo(u, volverA) {
    const activar = u.activo === false;
    const ok = await confirmar({ titulo: activar ? 'Activar cuenta' : 'Desactivar cuenta', mensaje: activar ? `¿Activar la cuenta de ${u.nombre}? Podrá volver a iniciar sesión.` : `¿Desactivar la cuenta de ${u.nombre}? No podrá iniciar sesión, pero se conservan sus registros.`, textoBoton: activar ? 'Activar' : 'Desactivar', clase: activar ? 'btn-success' : 'btn-warning' });
    if (!ok) return;
    try {
      await api(`/api/usuarios/${u.id}/estado`, { method: 'PATCH', body: { activo: activar } });
      toast(activar ? 'Cuenta activada' : 'Cuenta desactivada', u.nombre, 'exito');
      mostrarSeccion(volverA);
    } catch (e) { toast('No se pudo cambiar el estado', mensajeError(e), 'peligro'); }
  }

  async function eliminarUsuario(u, volverA) {
    const ok = await confirmar({ titulo: 'Eliminar usuario', mensaje: `¿Eliminar definitivamente a ${u.nombre} de la base de datos? Esta acción no se puede deshacer.`, textoBoton: 'Eliminar', clase: 'btn-danger' });
    if (!ok) return;
    try {
      await api(volverA === 'medicos' ? `/api/medicos/${u.id}` : `/api/usuarios/${u.id}`, { method: 'DELETE' });
      toast('Usuario eliminado', u.nombre, 'exito');
      mostrarSeccion(volverA);
    } catch (e) {
      if (e.status === 409 && u.activo !== false) {
        const desactivar = await confirmar({ titulo: 'No se puede eliminar', mensaje: e.message, textoBoton: 'Desactivar en su lugar', clase: 'btn-warning' });
        if (desactivar) { await api(`/api/usuarios/${u.id}/estado`, { method: 'PATCH', body: { activo: false } }); toast('Cuenta desactivada', u.nombre, 'exito'); mostrarSeccion(volverA); }
      } else toast('No se pudo eliminar', mensajeError(e), 'peligro');
    }
  }

  // ============================================================ Vista: usuarios (ADMIN)
  async function vistaUsuarios(c) {
    const filtroRol = h('select', { class: 'form-select', 'aria-label': 'Filtrar por rol' }, h('option', { value: '' }, 'Todos los roles'), Object.entries(ROLES).map(([v, t]) => h('option', { value: v }, t)));
    const buscador = h('input', { class: 'form-control', type: 'search', placeholder: 'Nombre, correo o documento…', 'aria-label': 'Buscar usuario' });
    const cuerpo = h('tbody', {});
    const cargar = async () => {
      const q = new URLSearchParams();
      if (filtroRol.value) q.set('rol', filtroRol.value);
      if (buscador.value.trim()) q.set('q', buscador.value.trim());
      const usuarios = await api(`/api/usuarios${q.size ? `?${q}` : ''}`);
      cuerpo.replaceChildren(...(usuarios.length ? usuarios.map((u) => h('tr', { class: u.activo ? '' : 'table-secondary' },
        h('td', {}, h('div', { class: 'fw-semibold' }, u.nombre), h('small', { class: 'text-secondary' }, u.email)),
        h('td', {}, h('span', { class: 'badge text-bg-light' }, ROLES[u.rol])), h('td', {}, u.documento ? `${u.tipoDocumento ?? ''} ${u.documento}` : '—'),
        h('td', {}, u.telefono ?? '—'), h('td', {}, new Date(u.creadoEn).toLocaleDateString('es-CO')),
        h('td', {}, u.activo ? h('span', { class: 'badge text-bg-success' }, 'Activo') : h('span', { class: 'badge text-bg-secondary' }, 'Inactivo')),
        h('td', { class: 'text-end text-nowrap' },
          u.rol !== 'PACIENTE' ? boton('', 'btn-sm btn-outline-primary me-1', () => formularioPersonal({ usuario: u, rolFijo: u.rol === 'MEDICO' ? 'MEDICO' : null }), 'bi-pencil', { title: 'Editar', 'aria-label': 'Editar' }) : null,
          u.id !== estado.usuario.id ? boton('', `btn-sm btn-outline-${u.activo ? 'warning' : 'success'} me-1`, () => cambiarActivo(u, 'usuarios'), u.activo ? 'bi-toggle-on' : 'bi-toggle-off', { title: u.activo ? 'Desactivar' : 'Activar', 'aria-label': u.activo ? 'Desactivar' : 'Activar' }) : null,
          u.id !== estado.usuario.id ? boton('', 'btn-sm btn-outline-danger', () => eliminarUsuario(u, 'usuarios'), 'bi-trash', { title: 'Eliminar', 'aria-label': 'Eliminar' }) : h('span', { class: 'badge text-bg-info' }, 'Tú'))))
        : [h('tr', {}, h('td', { colspan: 7 }, vacio('bi-people', 'No hay usuarios con esos filtros.')))]));
    };
    let espera;
    filtroRol.addEventListener('change', cargar);
    buscador.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(cargar, 300); });
    c.replaceChildren(encabezado('Usuarios', 'Todas las cuentas del sistema. Los pacientes se registran desde el portal ("Regístrate").',
      boton('Nuevo usuario del personal', 'btn-primary', () => formularioPersonal(), 'bi-person-plus')),
    panel(null, h('div', {}, h('div', { class: 'row g-2 mb-3' }, h('div', { class: 'col-md-4' }, filtroRol), h('div', { class: 'col-md-8' }, buscador)),
      h('div', { class: 'table-responsive' }, h('table', { class: 'table table-hover tabla-sips mb-0' }, h('thead', {}, h('tr', {}, ['Usuario', 'Rol', 'Documento', 'Celular', 'Creado', 'Estado', ''].map((t) => h('th', {}, t)))), cuerpo)))));
    await cargar();
  }

  // ============================================================ Vista: recordatorios (bitácora de correo/SMS)
  async function vistaRecordatorios(c) {
    const horas = h('select', { class: 'form-select', 'aria-label': 'Ventana de recordatorios' }, [[24, 'Citas de las próximas 24 horas'], [48, 'Próximas 48 horas'], [72, 'Próximas 72 horas'], [168, 'Próxima semana']].map(([v, t]) => h('option', { value: v }, t)));
    const tabla = h('tbody', {});
    const cargar = async () => {
      const registros = await api('/api/notificaciones/bitacora');
      tabla.replaceChildren(...(registros.length ? registros.map((n) => h('tr', {},
        h('td', { class: 'text-nowrap' }, fechaHora(n.creadaEn)), h('td', {}, h('span', { class: 'badge text-bg-light' }, icono(CANAL[n.canal][0], 'me-1'), CANAL[n.canal][1])),
        h('td', {}, n.paciente?.nombre ?? '—'), h('td', {}, n.destino ?? '—'),
        h('td', {}, h('span', { class: `badge ${n.estado === 'ENVIADA' ? 'text-bg-success' : n.estado === 'SIMULADA' ? 'text-bg-info' : 'text-bg-danger'}` }, n.estado)),
        h('td', { class: 'small text-secondary', style: 'max-width:380px' }, n.mensaje)))
        : [h('tr', {}, h('td', { colspan: 6 }, vacio('bi-send', 'Todavía no se han enviado recordatorios.')))]));
    };
    const ejecutar = boton('Ejecutar recordatorios ahora', 'btn-primary', async (ev) => {
      try {
        const r = await conBoton(ev.currentTarget, 'Procesando…', () => api('/api/notificaciones/recordatorios/ejecutar', { method: 'POST', body: { horas: Number(horas.value) } }));
        toast('Recordatorios procesados', `${r.revisadas} cita(s) revisadas · ${r.enviados} con recordatorio nuevo (correo + SMS + app).`, 'exito');
        await cargar();
      } catch (e) { toast('No se pudieron enviar', mensajeError(e), 'peligro'); }
    }, 'bi-send');
    c.replaceChildren(encabezado('Recordatorios de citas', 'El servidor envía automáticamente un recordatorio por correo y SMS antes de cada cita. Aquí puedes ejecutarlo a demanda y ver la bitácora.'),
      panel('Simulación de envío', h('div', { class: 'row g-2 align-items-center' }, h('div', { class: 'col-md-5' }, horas), h('div', { class: 'col-md-auto' }, ejecutar),
        h('div', { class: 'col-12 small text-secondary' }, icono('bi-info-circle', 'me-1'), 'Sin servidor SMTP configurado, los correos quedan como SIMULADA. Los SMS siempre son simulados (no hay proveedor contratado).'))),
      panel('Bitácora de envíos (correo y SMS)', h('div', { class: 'table-responsive' }, h('table', { class: 'table tabla-sips mb-0' }, h('thead', {}, h('tr', {}, ['Fecha', 'Canal', 'Paciente', 'Destino', 'Estado', 'Mensaje'].map((t) => h('th', {}, t)))), tabla)),
        boton('Actualizar', 'btn-sm btn-outline-primary', cargar, 'bi-arrow-clockwise')));
    await cargar();
  }

  // ============================================================ Notificaciones
  async function cargarNotificaciones() {
    try {
      estado.notificaciones = await api('/api/notificaciones');
    } catch { estado.notificaciones = []; }
    pintarCampana();
  }

  function pintarCampana() {
    const sinLeer = estado.notificaciones.filter((n) => !n.leida).length;
    for (const id of ['#contador-notif', '#menu-contador']) {
      const b = $(id);
      if (!b) continue;
      b.textContent = sinLeer > 9 ? '9+' : sinLeer;
      b.classList.toggle('d-none', sinLeer === 0);
    }
    $('#lista-campana').replaceChildren(listaNotificaciones(estado.notificaciones.slice(0, 8)));
  }

  function listaNotificaciones(lista) {
    if (!lista.length) return vacio('bi-bell-slash', 'No tienes notificaciones.');
    return h('div', {}, lista.map((n) => {
      const [ico, color] = ICONO_NOTIF[n.tipo] ?? ['bi-info-circle', 'suave-azul'];
      return h('button', { type: 'button', class: `notif ${n.leida ? '' : 'no-leida'}`, onclick: () => marcarLeida(n) },
        h('span', { class: `icono ${color}` }, icono(ico)),
        h('span', { class: 'flex-grow-1' }, h('span', { class: 'titulo d-block' }, n.titulo), h('span', { class: 'mensaje d-block' }, n.mensaje),
          h('span', { class: 'meta d-block' }, icono(CANAL[n.canal][0], 'me-1'), `${CANAL[n.canal][1]}${n.destino ? ` · ${n.destino}` : ''} · ${fechaHora(n.creadaEn)}`)));
    }));
  }

  async function marcarLeida(n) {
    if (n.leida) return;
    try {
      await api(`/api/notificaciones/${n.id}/leida`, { method: 'PATCH' });
      n.leida = true;
      pintarCampana();
      if (estado.seccion === 'notificaciones') mostrarSeccion('notificaciones');
    } catch (e) { toast('Error', mensajeError(e), 'peligro'); }
  }

  async function marcarTodas() {
    try {
      await api('/api/notificaciones/leidas', { method: 'PATCH' });
      estado.notificaciones.forEach((n) => { n.leida = true; });
      pintarCampana();
      if (estado.seccion === 'notificaciones' || estado.seccion === 'inicio') mostrarSeccion(estado.seccion);
    } catch (e) { toast('Error', mensajeError(e), 'peligro'); }
  }

  async function vistaNotificaciones(c) {
    await cargarNotificaciones();
    const filtro = h('div', { class: 'btn-group btn-group-sm', role: 'group' });
    const contenedor = h('div', {});
    let canal = '';
    const pintar = () => contenedor.replaceChildren(listaNotificaciones(estado.notificaciones.filter((n) => !canal || n.canal === canal)));
    [['', 'Todas'], ['SISTEMA', 'App'], ['EMAIL', 'Correo'], ['SMS', 'SMS']].forEach(([v, t]) => filtro.append(boton(t, `btn-outline-primary ${v === canal ? 'active' : ''}`, (ev) => { canal = v; $$('button', filtro).forEach((b) => b.classList.remove('active')); ev.currentTarget.classList.add('active'); pintar(); })));
    pintar();
    c.replaceChildren(encabezado('Notificaciones', 'Confirmaciones, recordatorios por correo/SMS, órdenes nuevas y avisos de la IPS.', boton('Marcar todas como leídas', 'btn-outline-primary', marcarTodas, 'bi-check2-all')),
      panel(null, h('div', {}, h('div', { class: 'mb-3' }, filtro), contenedor)));
  }

  // ============================================================ Vista: perfil
  async function vistaPerfil(c) {
    const u = await api('/api/auth/perfil');
    estado.usuario = u;
    const p = u.paciente;
    const datos = h('div', { class: 'row g-3 small' }, [
      ['Nombre', u.nombre], ['Rol', ROLES[u.rol]], ['Correo', u.email], ['Documento', u.documento ? `${u.tipoDocumento ?? ''} ${u.documento}` : (p ? `${p.tipoDocumento} ${p.documento}` : '—')],
      u.especialidad ? ['Especialidad', u.especialidad] : null, u.registroMedico ? ['Registro médico', u.registroMedico] : null,
      p?.fechaNacimiento ? ['Fecha de nacimiento', diaDe(p.fechaNacimiento)] : null, ['Miembro desde', new Date(u.creadoEn).toLocaleDateString('es-CO')],
    ].filter(Boolean).map(([k, v]) => h('div', { class: 'col-sm-6' }, h('div', { class: 'text-secondary' }, k), h('div', { class: 'fw-semibold' }, v))));

    const formContacto = h('form', { novalidate: true, class: 'row g-3' },
      h('div', { class: 'col-12' }, h('div', { class: 'alert d-none small' })),
      campo({ nombre: 'telefono', etiqueta: 'Celular (para SMS)', valor: p?.telefono ?? u.telefono, col: 'col-md-6' }),
      p ? campo({ nombre: 'epsNombre', etiqueta: 'EPS', valor: p.epsNombre, col: 'col-md-6' }) : null,
      p ? campo({ nombre: 'ciudad', etiqueta: 'Ciudad', valor: p.ciudad, col: 'col-md-6' }) : null,
      p ? campo({ nombre: 'direccion', etiqueta: 'Dirección', valor: p.direccion, col: 'col-md-6' }) : null,
      h('div', { class: 'col-12 text-end' }, h('button', { type: 'submit', class: 'btn btn-primary' }, icono('bi-save', 'me-1'), 'Guardar datos')));
    formContacto.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        estado.usuario = await conBoton($('button[type=submit]', formContacto), 'Guardando…', () => api('/api/auth/perfil', { method: 'PUT', body: leerFormulario(formContacto) }));
        const a = $('.alert', formContacto); a.className = 'alert alert-success small'; a.textContent = 'Datos actualizados.';
      } catch (e) { mostrarErrores(formContacto, e, $('.alert', formContacto)); }
    });

    const formClave = h('form', { novalidate: true, class: 'row g-3' },
      h('div', { class: 'col-12' }, h('div', { class: 'alert d-none small' })),
      campo({ nombre: 'actual', etiqueta: 'Contraseña actual', tipo: 'password', autocomplete: 'current-password' }),
      campo({ nombre: 'nueva', etiqueta: 'Nueva contraseña', tipo: 'password', col: 'col-md-6', autocomplete: 'new-password' }),
      campo({ nombre: 'confirmarNueva', etiqueta: 'Confirmar nueva contraseña', tipo: 'password', col: 'col-md-6', autocomplete: 'new-password' }),
      h('div', { class: 'col-12 text-end' }, h('button', { type: 'submit', class: 'btn btn-outline-primary' }, icono('bi-key', 'me-1'), 'Cambiar contraseña')));
    formClave.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        const r = await conBoton($('button[type=submit]', formClave), 'Guardando…', () => api('/api/auth/password', { method: 'PUT', body: leerFormulario(formClave) }));
        formClave.reset();
        const a = $('.alert', formClave); a.className = 'alert alert-success small'; a.textContent = r.mensaje;
      } catch (e) { mostrarErrores(formClave, e, $('.alert', formClave)); }
    });
    c.replaceChildren(encabezado('Mi perfil', 'Mantén tus datos de contacto al día para recibir recordatorios.'),
      h('div', { class: 'row g-4' }, h('div', { class: 'col-lg-5' }, panel('Datos de la cuenta', datos)),
        h('div', { class: 'col-lg-7' }, panel('Datos de contacto', formContacto), panel('Seguridad', formClave))));
  }

  // ============================================================ Tiempo real (Socket.IO)
  function conectarSocket() {
    if (typeof io !== 'function') return;
    estado.socket?.disconnect();
    const socket = io({ auth: { token: estado.token } });
    estado.socket = socket;
    const indicadorSocket = $('#estado-socket');
    const marcar = (ok, texto) => {
      indicadorSocket.className = `badge rounded-pill d-none d-sm-inline-flex align-items-center gap-1 ${ok ? 'text-bg-success' : 'text-bg-secondary'}`;
      $('span', indicadorSocket).textContent = texto;
    };
    socket.on('connect', () => marcar(true, 'En vivo'));
    socket.on('disconnect', () => marcar(false, 'Desconectado'));
    socket.on('connect_error', () => marcar(false, 'Reconectando…'));
    socket.on('nueva-cita', (c) => {
      estado.resaltar.add(c.id);
      if (!esRol('PACIENTE')) toast(`Nueva cita #${c.id}`, `${c.paciente.nombre} con ${c.medico.nombre} · ${fechaCorta(c.fecha)} ${c.hora}`);
      if (['citas', 'inicio'].includes(estado.seccion)) mostrarSeccion(estado.seccion);
    });
    socket.on('cita-actualizada', (c) => {
      estado.resaltar.add(c.id);
      if (!esRol('PACIENTE')) toast(`Cita #${c.id} actualizada`, `${ESTADOS[c.estado] ?? c.estado} · ${c.hora}`);
      if (['citas', 'inicio'].includes(estado.seccion)) mostrarSeccion(estado.seccion);
    });
    socket.on('notificacion', (n) => {
      if (!estado.notificaciones.some((x) => x.id === n.id)) estado.notificaciones.unshift(n);
      pintarCampana();
      // La confirmación de agendar y la bienvenida ya se avisan en la propia acción: no se repiten
      if (n.canal === 'SISTEMA' && !['CITA_AGENDADA', 'BIENVENIDA'].includes(n.tipo)) toast(n.titulo, n.mensaje, n.tipo === 'CITA_CANCELADA' ? 'aviso' : 'info');
      if (estado.seccion === 'notificaciones') mostrarSeccion('notificaciones');
    });
  }

  // ============================================================ Acciones globales (data-accion)
  const acciones = {
    scroll: (el) => { const d = $(el.getAttribute('href')); if (d) d.scrollIntoView({ behavior: 'smooth' }); bootstrap.Collapse.getInstance('#menuPortal')?.hide(); },
    'scroll-a': (el) => $(el.dataset.destino)?.scrollIntoView({ behavior: 'smooth' }),
    'ir-login': () => { bootstrap.Collapse.getInstance('#menuPortal')?.hide(); irALogin(); },
    'ir-agendar': () => irA('agendar'),
    'ir-seccion': (el) => (estado.usuario ? mostrarSeccion(el.dataset.seccion) : irA(el.dataset.seccion)),
    'abrir-registro': () => bootstrap.Modal.getOrCreateInstance('#modal-registro').show(),
    'abrir-olvide': () => { $('#olvide-alerta').className = 'alert d-none small'; $('#olvide-demo').classList.add('d-none'); bootstrap.Modal.getOrCreateInstance('#modal-olvide').show(); },
    'abrir-terminos': () => bootstrap.Modal.getOrCreateInstance('#modal-terminos').show(),
    'usar-enlace-demo': () => {
      estado.tokenRestablecer = new URL(estado.enlaceDemo).searchParams.get('restablecer');
      bootstrap.Modal.getOrCreateInstance('#modal-olvide').hide();
      bootstrap.Modal.getOrCreateInstance('#modal-restablecer').show();
    },
    'ver-clave': (el) => { const input = $(`#${el.dataset.objetivo}`); input.type = input.type === 'password' ? 'text' : 'password'; $('i', el).className = `bi ${input.type === 'password' ? 'bi-eye' : 'bi-eye-slash'}`; },
    'marcar-todas': () => marcarTodas(),
    salir: () => { cerrarSesion(); toast('Sesión cerrada', 'Vuelve pronto.'); },
  };
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-accion]');
    if (!el || !acciones[el.dataset.accion]) return;
    ev.preventDefault();
    acciones[el.dataset.accion](el);
  });

  prepararPortal();
  cambiarModoLogin('documento');
  restaurarSesion();
})();
