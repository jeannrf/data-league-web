// Contenido y parámetros de la edición. Más adelante vendrá de Firestore (RF-LP-13).

export const EDICION = "2026-uni";

/** Correo interno de la cuenta de administración (no es secreto y no recibe mensajes). La contraseña vive en Firebase Authentication. */
export const ADMIN_EMAIL = "admin@dataleague.test";

/** Postulación abierta. Las reglas de Firestore también lo comprueban (config/2026-uni). */
export const POSTULACION_ABIERTA = true;

/** Convocatoria de jurados. En false, /jurado muestra un aviso de cierre en lugar del formulario. */
export const JURADOS_ABIERTO = false;

/** 29/11/2026 23:59:59, hora de Perú (UTC−5). */
export const FECHA_LIMITE = new Date("2026-11-29T23:59:59-05:00");

/**
 * Elección de track: desde esta hora aparece el botón «Elige tu track» a los líderes de equipos aprobados.
 * Las reglas de Firestore usan la misma hora (o config/2026-uni.eleccionTrackDesde si el admin la cambia).
 */
export const ELECCION_TRACK_DESDE = new Date("2026-12-01T12:30:00-05:00");

/** Cupo máximo de equipos por reto si el admin no define otro (67 equipos ÷ 3 retos → 23). */
export const CUPO_RETO = 23;

/** Repositorio oficial de los retos: bases, guías, diccionario de datos y plantillas de envío. */
export const REPO_RETOS = "https://github.com/isdextre/dataleague-2026";
export const BASES_RETOS = "https://github.com/isdextre/dataleague-2026/blob/main/BASES-DATATHON/Bases%20oficiales%20Data%20League%202026.pdf";

/** Los tres retos de la datathon (repo isdextre/dataleague-2026). Son lo que eligen los líderes. */
export const retos = [
  { id: "1", nombre: "Anticipa quién tomará un crédito", descripcion: "Predice la probabilidad de que cada cliente tome un crédito el próximo mes.", metrica: "ROC-AUC · mayor es mejor", plantilla: "https://github.com/isdextre/dataleague-2026/blob/main/datos/plantilla_envio_reto1.csv", kaggle: "https://www.kaggle.com/competitions/data-league-2026-reto-1-anticipa-quien-tomara-un-credito" },
  { id: "2", nombre: "Identifica los perfiles con mayor demanda", descripcion: "Predice la proporción de clientes de cada perfil que recibirá crédito.", metrica: "MAE · menor es mejor", plantilla: "https://github.com/isdextre/dataleague-2026/blob/main/datos/plantilla_envio_reto2.csv", kaggle: "https://www.kaggle.com/competitions/data-league-2026-reto-2-perfiles-con-mayor-demanda" },
  { id: "3", nombre: "Estima el tamaño de la oportunidad", descripcion: "Predice cuántos clientes de cada lote recibirán crédito el mes siguiente.", metrica: "MAE · menor es mejor", plantilla: "https://github.com/isdextre/dataleague-2026/blob/main/datos/plantilla_envio_reto3.csv", kaggle: "https://www.kaggle.com/competitions/data-league-2026-reto-3-volumen" },
] as const;

export const tracks = [
  { id: "01", nombre: "Estado, Economía y Sociedad", descripcion: "Datos para entender y mejorar lo público, la economía y la vida en comunidad." },
  { id: "02", nombre: "Salud, Vida y Bienestar", descripcion: "Datos al servicio de la salud y del bienestar de las personas." },
  { id: "03", nombre: "Ciudades, Producción y Ambiente", descripcion: "Datos para ciudades que funcionan, producción que rinde y un ambiente que se cuida." },
  { id: "04", nombre: "Deporte, Cultura y Entretenimiento", descripcion: "Datos para contar mejor lo que vivimos en la cancha, el escenario y la pantalla." },
  { id: "05", nombre: "Educación, Ciencia y Tecnología", descripcion: "Datos para aprender, investigar y construir tecnología útil." },
] as const;

export type Jornada = {
  fecha: string;
  dia: string;
  mes: string;
  tema: string;
  modalidad: "virtual" | "presencial" | "cierre";
  /** Solo las jornadas virtuales tienen id: son las que admiten inscripción. */
  id?: string;
  /** Hora de inicio, hora de Perú (por ejemplo "7:00 p.m."). Sin ella se muestra «Por confirmar». */
  hora?: string;
  /** Enlace de la transmisión; se muestra a quien se inscribió cuando exista ([TBD-06]). */
  enlace?: string;
  /** Qué es el tema (definición, sin prometer contenido del programa). Editable. */
  descripcion?: string;
  /** Imagen del flyer (por ejemplo "/flyers/kickoff.png", en la carpeta public). Si falta, se dibuja uno con la marca. */
  flyer?: string;
};

// Kick-off: 27/11 (confirmado). Cierre y final marcados con modalidad propia.
export const cronograma: Jornada[] = [
  { id: "kickoff", fecha: "2026-11-27", dia: "27", mes: "NOV", tema: "Kick off y storytelling con datos", modalidad: "virtual", hora: "7:00 p.m.", enlace: "https://meet.google.com/vix-mvqm-rxc", flyer: "/talleres/taller_storytelling.jpg", descripcion: "Arranque de Data League 2026. El storytelling con datos es el arte de contar una historia clara a partir de cifras y gráficos, para que las personas entiendan y actúen." },
  { fecha: "2026-11-29", dia: "29", mes: "NOV", tema: "Cierre de postulaciones, 23:59", modalidad: "cierre" },
  { id: "ml", fecha: "2026-11-30", dia: "30", mes: "NOV", tema: "Machine Learning", modalidad: "virtual", descripcion: "El machine learning (aprendizaje automático) es la rama de la inteligencia artificial en la que los modelos aprenden patrones a partir de datos para predecir o clasificar." },
  { id: "ia", fecha: "2026-12-01", dia: "01", mes: "DIC", tema: "IA con aplicaciones y MVP", modalidad: "virtual", descripcion: "Cómo llevar la inteligencia artificial a aplicaciones reales y armar un MVP: la versión mínima de un producto, suficiente para probar una idea." },
  { id: "gobierno", fecha: "2026-12-02", dia: "02", mes: "DIC", tema: "Gobierno de datos", modalidad: "virtual", descripcion: "El gobierno de datos reúne las reglas y responsabilidades para que los datos sean confiables, estén protegidos y se usen de forma responsable." },
  { fecha: "2026-12-05", dia: "05", mes: "DIC", tema: "Final en la UNI, Lima", modalidad: "presencial" },
];

/** Jornadas virtuales en las que se puede uno inscribir desde la web. */
export const eventos = cronograma.filter((j) => j.modalidad === "virtual" && j.id) as (Jornada & { id: string })[];

export const requisitos = [
  "Ser estudiante activo de pregrado, universitario o de instituto.",
  "Tener 18 años o más al postular.",
  "Postular en equipo de 2 a 4 personas, o de forma individual.",
  "Elegir un track para tu desafío.",
];

export type Aliado = { nombre: string; logo?: string; enlace?: string };

/**
 * Quienes hacen la liga, en 3 niveles. Logos en public/aliados; sin logo se muestra el nombre.
 * `enlace`: su Instagram (o, si no tiene, otra red oficial). Sin enlace, la tarjeta no es clicable.
 */
export const aliados: { coorganizadores: Aliado[]; sponsors: Aliado[]; aliados: Aliado[] } = {
  coorganizadores: [
    { nombre: "Unicode", logo: "/aliados/unicode.png", enlace: "https://www.instagram.com/cc.unicode/" },
    { nombre: "Sipremo", logo: "/aliados/sipremo.png", enlace: "https://www.instagram.com/sipremo_unalm/" },
  ],
  sponsors: [
    { nombre: "DMC Institute", logo: "/aliados/logo-dmc-institute-02.png", enlace: "https://www.linkedin.com/company/dmc-institute/" },
    { nombre: "Data Science Research Perú", logo: "/aliados/dsrp.png", enlace: "https://www.linkedin.com/school/data-science-research-peru/" },
  ],
  aliados: [
    { nombre: "Facultad de Ingeniería Económica, Estadística y Ciencias Sociales, UNI", logo: "/aliados/fieecs-uni.webp" },
    { nombre: "Centro Cultural Luis Felipe de las Casas", logo: "/aliados/cclfc-uni.png", enlace: "https://www.facebook.com/CCLFC.FIEECS/" },
    { nombre: "DSC PUCP", logo: "/aliados/dsc-pucp.png", enlace: "https://www.instagram.com/dsc.pucp/" },
    { nombre: "IEEE CIS UNMSM", logo: "/aliados/ieee-cis-unmsm.png", enlace: "https://www.instagram.com/ieeecisunmsm/" },
    { nombre: "IEEE WIE USIL", logo: "/aliados/ieee-wie-usil.png", enlace: "https://www.instagram.com/wie.ieee.usil/" },
    { nombre: "Lead UP", logo: "/aliados/lead-up.png", enlace: "https://www.instagram.com/lead.upacifico/" },
    { nombre: "Datea+", logo: "/aliados/datea-mas.png", enlace: "https://www.instagram.com/dateamas/" },
    { nombre: "Sol", logo: "/aliados/sol.png" },
    { nombre: "Spin Out", logo: "/aliados/spin-out.png", enlace: "https://www.linkedin.com/company/spinoutworld/" },
  ],
};

export const faq = [
  { p: "¿Quién puede postular?", r: "Cualquier estudiante activo de pregrado, de universidad o de instituto, con 18 años o más. No importa si vienes de una carrera técnica o no: la liga es para perfiles técnicos y no técnicos." },
  { p: "¿Puedo postular solo?", r: "Sí. Si postulas de forma individual, puedes pedir que la organización te asigne un equipo." },
  { p: "¿Cómo se arma un equipo?", r: "Los equipos son de 2 a 4 personas. Solo quien lidera el equipo crea una cuenta y registra a las demás personas con sus nombres, correo y WhatsApp." },
  { p: "¿Hasta cuándo puedo postular?", r: "Hasta el 29 de noviembre de 2026 a las 23:59, hora de Perú. Hasta esa fecha también puedes editar tu postulación." },
  { p: "¿Cómo funciona la final?", r: "La final es presencial, el 5 de diciembre de 2026 en la Universidad Nacional de Ingeniería (UNI), en Lima, con unas 120 personas. Los criterios para llegar a la final se publicarán próximamente." },
  { p: "¿Qué premios hay?", r: "El primer puesto gana S/ 500, el segundo S/ 300 y el tercero S/ 200. Además, nuestros aliados entregarán becas a los equipos destacados." },
];
