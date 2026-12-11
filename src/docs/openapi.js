// src/docs/openapi.js — Semana 16: contrato OpenAPI 3 de SaludIPS, servido con swagger-ui-express en /api-docs
// Documenta los endpoints principales: salud, Auth (login/registro con rate limit), Citas, Médicos (con caché Redis),
// historia clínica y los PDF que genera el microservicio notificaciones-pdf. Todo se consume por el Gateway (puerto 4000).

const json = (schema) => ({ 'application/json': { schema } });
const ref = (nombre) => ({ $ref: `#/components/schemas/${nombre}` });
const respuesta = (description, schema) => ({ description, content: json(schema) });
const err = (description) => respuesta(description, ref('Error'));
const errValidacion = (description) => respuesta(description, ref('ErrorValidacion'));
const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'integer' } };

export const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'SaludIPS API',
    version: '1.0.0',
    description:
      'Gestión de citas médicas de una IPS: JWT con roles (ADMIN, ADMINISTRATIVO, MEDICO, PACIENTE), ' +
      'agendamiento transaccional (sin doble reserva), correo de confirmación y tiempo real con Socket.IO ' +
      '(eventos `nueva-cita` y `cita-actualizada`).\n\n' +
      '**Arquitectura:** todas las rutas entran por el **API Gateway** (puerto 4000). `/api/*` y `/socket.io` van al **Core** (4001, ' +
      'Express + Prisma + PostgreSQL + Redis); `/pdf/*` va al microservicio **notificaciones-pdf** (4002, PDFKit + Nodemailer), ' +
      'que pide los datos al Core con el mismo token del usuario.\n\n' +
      '**Cómo probar:** ejecuta `POST /api/auth/login` con la cuenta ADMIN del seed (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` de tu .env), ' +
      'copia el `token` y pégalo en **Authorize**.',
  },
  servers: [{ url: '/', description: 'Gateway actual (http://localhost:4000 en Docker, o la URL de Railway)' }],
  tags: [
    { name: 'Sistema' },
    { name: 'Autenticación', description: 'Login limitado a 10 intentos cada 15 minutos por IP' },
    { name: 'Citas', description: 'Requiere token. Cada rol ve solo lo que le corresponde' },
    { name: 'Médicos', description: 'GET para cualquier usuario autenticado; CRUD solo ADMIN' },
    { name: 'Usuarios', description: 'Administración de cuentas (solo ADMIN)' },
    { name: 'Historia clínica', description: 'Evoluciones y órdenes médicas (JSON, Core)' },
    { name: 'PDFs', description: 'Microservicio notificaciones-pdf (puerto 4002) detrás del Gateway: /pdf/*' },
    { name: 'Notificaciones', description: 'Bandeja y recordatorios por correo/SMS (simulados sin proveedor)' },
  ],
  paths: {
    '/salud': {
      get: {
        tags: ['Sistema'],
        summary: 'Healthcheck del Core (público, lo usa Docker/Railway) con el estado de Redis',
        responses: { 200: respuesta('Servicio arriba', ref('Salud')) },
      },
    },
    '/gateway/salud': {
      get: {
        tags: ['Sistema'],
        summary: 'Estado del Gateway y de los servicios de atrás (Core y notificaciones-pdf)',
        responses: {
          200: respuesta('Todos arriba', { type: 'object', example: { ok: true, gateway: 'ok', servicios: { core: 'ok', 'notificaciones-pdf': 'ok' } } }),
          503: respuesta('Algún servicio no responde', { type: 'object' }),
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Autenticación'],
        summary: 'Iniciar sesión y obtener un JWT',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: ref('LoginRequest'),
              examples: {
                personal: { summary: 'Personal (correo)', value: { email: 'admin@saludips.co', password: 'CambiaEsta2026' } },
                afiliado: { summary: 'Afiliado (documento)', value: { tipoDocumento: 'CC', documento: '1017224455', password: 'Valentina2026' } },
              },
            },
          },
        },
        responses: {
          200: respuesta('Credenciales correctas', ref('LoginResponse')),
          400: errValidacion('Datos inválidos (Zod)'),
          401: err('Credenciales inválidas (mismo mensaje si el email no existe)'),
          429: err('Demasiados intentos'),
        },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Autenticación'],
        summary: 'Registro público tipo portal EPS (crea la cuenta PACIENTE y su ficha)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: ref('RegisterRequest'),
              example: {
                tipoDocumento: 'CC', documento: '1017224455', nombres: 'Valentina', apellidos: 'Arango Marín', fechaNacimiento: '1996-08-14',
                sexo: 'FEMENINO', telefono: '3015557788', email: 'valentina@correo.com', confirmarEmail: 'valentina@correo.com',
                password: 'Valentina2026', confirmarPassword: 'Valentina2026', epsNombre: 'Sanitas', ciudad: 'Manizales', aceptaTerminos: true, aceptaDatos: true,
              },
            },
          },
        },
        responses: {
          201: respuesta('Cuenta creada (nunca incluye passwordHash)', ref('Usuario')),
          400: errValidacion('Datos inválidos (campo por campo)'),
          409: err('Correo o documento ya registrados'),
          429: err('Demasiados registros desde esta IP'),
        },
      },
    },
    '/api/auth/olvide-password': {
      post: {
        tags: ['Autenticación'],
        summary: 'Olvidé mi contraseña: envía un enlace de un solo uso (30 min) al correo registrado',
        description: 'La respuesta es siempre la misma, exista o no la cuenta. En desarrollo y sin SMTP incluye `enlaceDemo`.',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { email: { type: 'string' }, tipoDocumento: ref('TipoDocumento'), documento: { type: 'string' } } }, example: { tipoDocumento: 'CC', documento: '1017224455' } } } },
        responses: { 200: respuesta('Mensaje genérico', { type: 'object', properties: { mensaje: { type: 'string' }, enlaceDemo: { type: 'string' } } }), 400: errValidacion('Datos inválidos') },
      },
    },
    '/api/auth/restablecer-password': {
      post: {
        tags: ['Autenticación'],
        summary: 'Crear nueva contraseña con el token del enlace',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['token', 'password', 'confirmarPassword'], properties: { token: { type: 'string' }, password: { type: 'string' }, confirmarPassword: { type: 'string' } } } } } },
        responses: { 200: respuesta('Contraseña actualizada', { type: 'object', properties: { mensaje: { type: 'string' } } }), 400: err('Enlace inválido, vencido o ya usado') },
      },
    },
    '/api/citas': {
      get: {
        tags: ['Citas'],
        summary: 'Listar citas (personal: todas; médico y paciente: solo las suyas)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'estado', in: 'query', schema: ref('EstadoCita') },
          { name: 'fecha', in: 'query', schema: { type: 'string', format: 'date', example: '2026-12-15' } },
          { name: 'medicoId', in: 'query', schema: { type: 'integer' } },
          { name: 'pacienteId', in: 'query', schema: { type: 'integer' } },
        ],
        responses: {
          200: respuesta('Listado de citas', { type: 'array', items: ref('Cita') }),
          400: errValidacion('Filtro inválido'),
          401: err('Falta el token o es inválido'),
        },
      },
      post: {
        tags: ['Citas'],
        summary: 'Agendar una cita (ADMIN, ADMINISTRATIVO o el propio PACIENTE)',
        description:
          'Transacción con `SELECT ... FOR UPDATE` sobre médico y paciente: dos peticiones simultáneas no pueden reservar el mismo horario. ' +
          'Al confirmarse se emite `nueva-cita` por Socket.IO y se envía el correo de confirmación (si hay SMTP).',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: ref('CitaRequest'),
              example: { pacienteId: 1, medicoId: 1, fecha: '2026-12-15', hora: '09:30', tipo: 'CONSULTA', prioridad: false },
            },
          },
        },
        responses: {
          201: respuesta('Cita creada', ref('Cita')),
          400: errValidacion('Datos inválidos o médico/paciente inexistente'),
          401: err('Falta el token o es inválido'),
          403: err('Rol sin permiso (MEDICO) o paciente agendando para otra persona'),
          409: err('Choque de horario: la base de datos no cambia'),
        },
      },
    },
    '/api/medicos': {
      post: { tags: ['Médicos'], summary: 'Registrar médico (ADMIN)', security: [{ bearerAuth: [] }], requestBody: { required: true, content: { 'application/json': { schema: ref('MedicoRequest'), example: { nombre: 'Dr. Mateo Salazar', email: 'mateo@saludips.co', password: 'Mateo2026x', especialidad: 'Ortopedia', registroMedico: 'RM-17-7777', tipoDocumento: 'CC', documento: '1053999888', telefono: '3112223344' } } } }, responses: { 201: respuesta('Médico creado', ref('Usuario')), 403: err('Solo ADMIN'), 409: err('Correo o documento repetido') } },
      get: {
        tags: ['Médicos'],
        summary: 'Listar médicos (id, nombre, especialidad) — en caché Redis 60 s',
        description: 'La primera consulta va a PostgreSQL y se guarda en Redis por 60 segundos; las siguientes salen de Redis. ' +
          'Crear, editar, activar/desactivar o eliminar un médico invalida la caché. Si Redis no está disponible responde igual desde PostgreSQL.',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Listado de médicos',
            headers: { 'X-Cache': { description: 'HIT (Redis) · MISS (PostgreSQL, guardado en Redis) · OFF (Redis desactivado o caído)', schema: { type: 'string', enum: ['HIT', 'MISS', 'OFF'] } } },
            content: json({ type: 'array', items: ref('Medico') }),
          },
          401: err('Falta el token o es inválido'),
        },
      },
    },
    '/api/citas/{id}/cancelar': {
      patch: {
        tags: ['Citas'], summary: 'Cancelar una cita (paciente: solo las suyas y con 2 h de anticipación; personal: cualquiera)', security: [{ bearerAuth: [] }],
        parameters: [idParam],
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { motivo: { type: 'string', example: 'Tengo otro compromiso' } } } } } },
        responses: { 200: respuesta('Cita cancelada', ref('Cita')), 404: err('Cita inexistente o ajena'), 409: err('Ya no está programada o falta poco para la cita') },
      },
    },
    '/api/citas/{id}/recordatorio': {
      post: {
        tags: ['Notificaciones'], summary: 'Simular el recordatorio de una cita por correo, SMS y app (una sola vez)', security: [{ bearerAuth: [] }],
        parameters: [idParam],
        responses: { 201: respuesta('Notificaciones creadas', { type: 'object', properties: { creadas: { type: 'integer' }, yaEnviado: { type: 'boolean' }, notificaciones: { type: 'array', items: ref('Notificacion') } } }) },
      },
    },
    '/api/citas/{id}/historia': {
      post: {
        tags: ['Historia clínica'], summary: 'Registrar la evolución de la consulta (médico de la cita o ADMIN)', security: [{ bearerAuth: [] }],
        parameters: [idParam],
        requestBody: { required: true, content: { 'application/json': { schema: ref('HistoriaRequest') } } },
        responses: { 201: respuesta('Historia registrada', { type: 'object' }), 403: err('No es el médico de la cita'), 409: err('La cita ya tiene historia') },
      },
    },
    '/api/citas/{id}/ordenes': {
      post: {
        tags: ['Historia clínica'], summary: 'Emitir una orden médica (fórmula, laboratorio, imágenes, remisión, incapacidad)', security: [{ bearerAuth: [] }],
        parameters: [idParam],
        requestBody: { required: true, content: { 'application/json': { schema: ref('OrdenRequest') } } },
        responses: { 201: respuesta('Orden emitida (número OM-AAAA-000000)', { type: 'object' }), 403: err('No es el médico de la cita') },
      },
    },
    '/api/ordenes/{id}': {
      get: {
        tags: ['Historia clínica'], summary: 'Orden médica en JSON (médicos, ADMIN o el paciente dueño). La usa el microservicio para el PDF', security: [{ bearerAuth: [] }],
        parameters: [idParam],
        responses: { 200: respuesta('Orden con paciente, médico e ítems', { type: 'object' }), 404: err('Orden inexistente o ajena') },
      },
    },
    '/pdf/ordenes/{id}': {
      get: {
        tags: ['PDFs'], summary: 'Orden médica en PDF (microservicio notificaciones-pdf)', security: [{ bearerAuth: [] }],
        description: 'El Gateway envía la petición al microservicio, que pide `GET /api/ordenes/{id}` al Core con el mismo token: ' +
          'si el Core responde 401/404, el PDF no se genera.',
        parameters: [idParam, { name: 'descargar', in: 'query', schema: { type: 'boolean' }, description: 'true = adjunto; si no, se abre en el navegador' }],
        responses: {
          200: { description: 'PDF', content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } } },
          401: err('Falta el token o es inválido'), 404: err('Orden inexistente o ajena'), 503: err('El Core no responde'),
        },
      },
    },
    '/pdf/pacientes/{id}/historia': {
      get: {
        tags: ['PDFs'], summary: 'Historia clínica completa en PDF (médicos, ADMIN o el propio paciente)', security: [{ bearerAuth: [] }],
        parameters: [idParam, { name: 'descargar', in: 'query', schema: { type: 'boolean' } }],
        responses: {
          200: { description: 'PDF', content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } } },
          401: err('Falta el token o es inválido'), 404: err('Paciente inexistente o ajeno (el ADMINISTRATIVO tampoco la ve)'),
        },
      },
    },
    '/api/notificaciones': {
      get: { tags: ['Notificaciones'], summary: 'Bandeja del usuario autenticado', security: [{ bearerAuth: [] }], responses: { 200: respuesta('Notificaciones', { type: 'array', items: ref('Notificacion') }) } },
    },
    '/api/notificaciones/recordatorios/ejecutar': {
      post: {
        tags: ['Notificaciones'], summary: 'Ejecutar el proceso de recordatorios a demanda (ADMIN/ADMINISTRATIVO)', security: [{ bearerAuth: [] }],
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { horas: { type: 'integer', example: 24 } } } } } },
        responses: { 200: respuesta('Resultado', { type: 'object', properties: { revisadas: { type: 'integer' }, enviados: { type: 'integer' }, horas: { type: 'integer' } } }) },
      },
    },
    '/api/medicos/{id}': {
      put: { tags: ['Médicos'], summary: 'Editar médico (ADMIN)', security: [{ bearerAuth: [] }], parameters: [idParam], requestBody: { content: { 'application/json': { schema: ref('MedicoRequest') } } }, responses: { 200: respuesta('Médico actualizado', ref('Usuario')), 403: err('Solo ADMIN') } },
      delete: { tags: ['Médicos'], summary: 'Eliminar médico (ADMIN). Con citas/historias responde 409: se debe desactivar', security: [{ bearerAuth: [] }], parameters: [idParam], responses: { 204: { description: 'Eliminado' }, 409: err('Tiene registros clínicos que deben conservarse') } },
    },
    '/api/usuarios': {
      get: { tags: ['Usuarios'], summary: 'Listar cuentas (ADMIN)', security: [{ bearerAuth: [] }], parameters: [{ name: 'rol', in: 'query', schema: ref('Rol') }, { name: 'q', in: 'query', schema: { type: 'string' } }], responses: { 200: respuesta('Usuarios', { type: 'array', items: ref('Usuario') }) } },
      post: { tags: ['Usuarios'], summary: 'Crear usuario del personal (ADMIN)', security: [{ bearerAuth: [] }], requestBody: { content: { 'application/json': { schema: ref('MedicoRequest') } } }, responses: { 201: respuesta('Creado', ref('Usuario')) } },
    },
    '/api/usuarios/{id}/estado': {
      patch: { tags: ['Usuarios'], summary: 'Activar o desactivar una cuenta (ADMIN)', security: [{ bearerAuth: [] }], parameters: [idParam], requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { activo: { type: 'boolean' } } } } } }, responses: { 200: respuesta('Actualizado', ref('Usuario')) } },
    },
    '/api/tablero': {
      get: { tags: ['Sistema'], summary: 'Indicadores del tablero según el rol', security: [{ bearerAuth: [] }], responses: { 200: respuesta('Resumen', { type: 'object' }) } },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      Error: { type: 'object', properties: { error: { type: 'string', example: 'Falta el token. Envía el encabezado Authorization: Bearer <token>' } } },
      ErrorValidacion: {
        type: 'object',
        properties: {
          error: { type: 'string', example: 'Datos inválidos' },
          detalles: {
            type: 'array',
            items: { type: 'object', properties: { campo: { type: 'string', example: 'hora' }, mensaje: { type: 'string', example: 'hora debe tener formato HH:MM' } } },
          },
        },
      },
      Salud: { type: 'object', properties: { ok: { type: 'boolean', example: true }, entorno: { type: 'string', example: 'production' }, servicio: { type: 'string', example: 'core' }, cache: { type: 'string', enum: ['conectada', 'caida', 'desactivada'] } } },
      Rol: { type: 'string', enum: ['ADMIN', 'ADMINISTRATIVO', 'MEDICO', 'PACIENTE'] },
      EstadoCita: { type: 'string', enum: ['PROGRAMADA', 'ATENDIDA', 'CANCELADA', 'NO_ASISTIO'] },
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: { email: { type: 'string', format: 'email' }, password: { type: 'string', format: 'password' } },
      },
      TipoDocumento: { type: 'string', enum: ['CC', 'TI', 'RC', 'CE', 'PA', 'PEP', 'CD'] },
      RegisterRequest: {
        type: 'object',
        required: ['tipoDocumento', 'documento', 'nombres', 'apellidos', 'fechaNacimiento', 'sexo', 'telefono', 'email', 'confirmarEmail', 'password', 'confirmarPassword', 'aceptaTerminos', 'aceptaDatos'],
        properties: {
          tipoDocumento: ref('TipoDocumento'), documento: { type: 'string' }, nombres: { type: 'string' }, apellidos: { type: 'string' },
          fechaNacimiento: { type: 'string', format: 'date' }, sexo: { type: 'string', enum: ['FEMENINO', 'MASCULINO', 'OTRO'] },
          telefono: { type: 'string', description: 'Celular colombiano: 10 dígitos que empiezan por 3' },
          email: { type: 'string', format: 'email' }, confirmarEmail: { type: 'string' },
          password: { type: 'string', description: '8+ caracteres con mayúscula, minúscula y número' }, confirmarPassword: { type: 'string' },
          epsNombre: { type: 'string' }, direccion: { type: 'string' }, ciudad: { type: 'string' },
          aceptaTerminos: { type: 'boolean', enum: [true] }, aceptaDatos: { type: 'boolean', enum: [true] },
        },
      },
      MedicoRequest: {
        type: 'object',
        properties: {
          nombre: { type: 'string' }, email: { type: 'string' }, password: { type: 'string' }, rol: ref('Rol'), especialidad: { type: 'string' },
          registroMedico: { type: 'string' }, tipoDocumento: ref('TipoDocumento'), documento: { type: 'string' }, telefono: { type: 'string' }, activo: { type: 'boolean' },
        },
      },
      HistoriaRequest: {
        type: 'object', required: ['motivoConsulta', 'diagnostico'],
        properties: {
          motivoConsulta: { type: 'string' }, enfermedadActual: { type: 'string' }, antecedentes: { type: 'string' }, presionArterial: { type: 'string', example: '120/80' },
          frecuenciaCardiaca: { type: 'integer' }, temperatura: { type: 'number' }, pesoKg: { type: 'number' }, tallaCm: { type: 'number' }, examenFisico: { type: 'string' },
          diagnostico: { type: 'string' }, codigoCie10: { type: 'string', example: 'J06.9' }, planTratamiento: { type: 'string' }, marcarAtendida: { type: 'boolean', default: true },
        },
      },
      OrdenRequest: {
        type: 'object', required: ['tipo', 'items'],
        properties: {
          tipo: { type: 'string', enum: ['MEDICAMENTO', 'LABORATORIO', 'IMAGENOLOGIA', 'REMISION', 'INCAPACIDAD'] },
          items: { type: 'array', items: { type: 'object', required: ['descripcion'], properties: { descripcion: { type: 'string' }, cantidad: { type: 'string' }, indicaciones: { type: 'string' } } } },
          observaciones: { type: 'string' }, vigenciaDias: { type: 'integer', default: 30 },
        },
        example: { tipo: 'MEDICAMENTO', items: [{ descripcion: 'Acetaminofén 500 mg tableta', cantidad: '20', indicaciones: '1 cada 6 horas si hay fiebre' }] },
      },
      Notificacion: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, tipo: { type: 'string', enum: ['RECORDATORIO_CITA', 'CITA_AGENDADA', 'CITA_CANCELADA', 'ORDEN_EMITIDA', 'BIENVENIDA'] },
          canal: { type: 'string', enum: ['EMAIL', 'SMS', 'SISTEMA'] }, titulo: { type: 'string' }, mensaje: { type: 'string' }, destino: { type: 'string' },
          estado: { type: 'string', enum: ['ENVIADA', 'SIMULADA', 'FALLIDA'] }, leida: { type: 'boolean' }, creadaEn: { type: 'string', format: 'date-time' },
        },
      },
      Usuario: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          nombre: { type: 'string' },
          email: { type: 'string' },
          rol: ref('Rol'),
          especialidad: { type: 'string', nullable: true },
          paciente: { type: 'object', nullable: true, properties: { id: { type: 'integer' }, documento: { type: 'string' } } },
        },
      },
      LoginResponse: {
        type: 'object',
        properties: {
          token: { type: 'string' },
          tipo: { type: 'string', example: 'Bearer' },
          expiraEn: { type: 'string', example: '1h' },
          usuario: ref('Usuario'),
        },
      },
      Medico: { type: 'object', properties: { id: { type: 'integer' }, nombre: { type: 'string' }, especialidad: { type: 'string' } } },
      CitaRequest: {
        type: 'object',
        required: ['pacienteId', 'medicoId', 'fecha', 'hora', 'tipo'],
        properties: {
          pacienteId: { type: 'integer' },
          medicoId: { type: 'integer' },
          fecha: { type: 'string', format: 'date', example: '2026-12-15' },
          hora: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', example: '09:30' },
          tipo: { type: 'string', enum: ['CONSULTA', 'EXAMEN'] },
          prioridad: { type: 'boolean', default: false },
        },
      },
      Cita: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          fecha: { type: 'string', format: 'date-time' },
          hora: { type: 'string' },
          tipo: { type: 'string', enum: ['CONSULTA', 'EXAMEN'] },
          estado: ref('EstadoCita'),
          prioridad: { type: 'boolean' },
          pacienteId: { type: 'integer' },
          medicoId: { type: 'integer' },
          paciente: { type: 'object', properties: { id: { type: 'integer' }, nombre: { type: 'string' }, documento: { type: 'string' } } },
          medico: ref('Medico'),
        },
      },
    },
  },
};

export default openapi;
