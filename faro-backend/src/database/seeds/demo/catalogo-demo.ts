/**
 * Catálogo de la demostración (D17) y las «historias» del mockup de A6 (decisión 60). Los números
 * están elegidos para que las historias se cumplan en los **dos** regímenes: con el General la venta
 * neta baja al 84 % (IVA 13 % e IT 3 %) con los mismos precios.
 */
export interface ProductoDemo {
  codigo: string;
  nombre: string;
  linea: string;
  unidad: 'UNIDAD' | 'KILOGRAMO' | 'LITRO';
  /** Costo de compra por unidad (2 decimales). */
  costo: string;
  /** Precio al público, con impuestos. */
  precio: string;
  stockMinimo: number;
  /** Unidades vendidas por día en promedio; 0 = sin rotación. */
  ventasDia: number;
  /** Existencias del inventario inicial. */
  inicial: number;
  /** Se repone cuando el stock llega a `umbral`, hasta `objetivo`; sin esto no se compra. */
  reposicion: { umbral: number; objetivo: number } | null;
  /** Unidades que se pierden en cada merma, o 0. */
  merma: number;
}

export const LINEAS_DEMO = [
  'Lácteos',
  'Abarrotes',
  'Aseo',
  'Bebidas',
  'Panadería',
];

export const PRODUCTOS_DEMO: readonly ProductoDemo[] = [
  // Lácteos: la leche se vende mucho y pierde (MC > 0, UN < 0).
  {
    codigo: 'LEC-001',
    nombre: 'Leche 1 L',
    linea: 'Lácteos',
    unidad: 'LITRO',
    costo: '6.00',
    precio: '7.40',
    stockMinimo: 60,
    ventasDia: 22,
    inicial: 250,
    reposicion: { umbral: 80, objetivo: 260 },
    merma: 2,
  },
  {
    codigo: 'YOG-001',
    nombre: 'Yogurt natural 1 L',
    linea: 'Lácteos',
    unidad: 'LITRO',
    costo: '4.40',
    precio: '9.00',
    stockMinimo: 15,
    ventasDia: 5,
    inicial: 60,
    reposicion: { umbral: 20, objetivo: 70 },
    merma: 2,
  },
  // Abarrotes: el azúcar se vende bajo costo; el aceite queda bajo el stock mínimo.
  {
    codigo: 'ARR-001',
    nombre: 'Arroz 1 kg',
    linea: 'Abarrotes',
    unidad: 'KILOGRAMO',
    costo: '6.60',
    precio: '11.50',
    stockMinimo: 30,
    ventasDia: 6,
    inicial: 80,
    reposicion: { umbral: 30, objetivo: 90 },
    merma: 0,
  },
  {
    codigo: 'AZU-001',
    nombre: 'Azúcar 1 kg',
    linea: 'Abarrotes',
    unidad: 'KILOGRAMO',
    costo: '7.00',
    precio: '6.00',
    stockMinimo: 30,
    ventasDia: 7,
    inicial: 100,
    reposicion: { umbral: 30, objetivo: 100 },
    merma: 0,
  },
  {
    codigo: 'ACE-001',
    nombre: 'Aceite 1 L',
    linea: 'Abarrotes',
    unidad: 'LITRO',
    costo: '12.40',
    precio: '21.00',
    stockMinimo: 25,
    ventasDia: 3,
    inicial: 60,
    reposicion: { umbral: 14, objetivo: 20 },
    merma: 0,
  },
  // Aseo: un producto sin rotación (se compró y no se vende).
  {
    codigo: 'JAB-001',
    nombre: 'Jabón de tocador',
    linea: 'Aseo',
    unidad: 'UNIDAD',
    costo: '2.60',
    precio: '5.50',
    stockMinimo: 20,
    ventasDia: 4,
    inicial: 60,
    reposicion: { umbral: 20, objetivo: 70 },
    merma: 0,
  },
  {
    codigo: 'DET-001',
    nombre: 'Detergente industrial 5 kg',
    linea: 'Aseo',
    unidad: 'UNIDAD',
    costo: '45.00',
    precio: '70.00',
    stockMinimo: 5,
    ventasDia: 0,
    inicial: 30,
    reposicion: null,
    merma: 0,
  },
  // Bebidas.
  {
    codigo: 'REF-001',
    nombre: 'Refresco 2 L',
    linea: 'Bebidas',
    unidad: 'UNIDAD',
    costo: '7.90',
    precio: '14.00',
    stockMinimo: 30,
    ventasDia: 7,
    inicial: 100,
    reposicion: { umbral: 35, objetivo: 110 },
    merma: 0,
  },
  {
    codigo: 'AGU-001',
    nombre: 'Agua 600 ml',
    linea: 'Bebidas',
    unidad: 'UNIDAD',
    costo: '1.75',
    precio: '4.50',
    stockMinimo: 40,
    ventasDia: 9,
    inicial: 120,
    reposicion: { umbral: 40, objetivo: 130 },
    merma: 0,
  },
  // Panadería: el pan se pierde por mermas.
  {
    codigo: 'PAN-001',
    nombre: 'Pan de batalla',
    linea: 'Panadería',
    unidad: 'UNIDAD',
    costo: '0.52',
    precio: '1.20',
    stockMinimo: 40,
    ventasDia: 40,
    inicial: 200,
    reposicion: { umbral: 100, objetivo: 300 },
    merma: 6,
  },
];

/** Lo que se paga cada mes (Bs): alquiler y sueldos fijos, servicios con variación. */
export const GASTOS_DEMO = [
  { categoria: 'Alquileres', descripcion: 'Alquiler del local', monto: 1600 },
  { categoria: 'Sueldos', descripcion: 'Sueldo de la cajera', monto: 1700 },
  {
    categoria: 'Servicios básicos',
    descripcion: 'Luz, agua e internet',
    monto: 300,
  },
] as const;

/** Mes de la serie (desde 0) en que el negocio pasa de Simplificado a General. */
export const MES_CAMBIO_DE_REGIMEN = 3;

export const NOMBRE_NEGOCIO_DEMO = 'Tienda Demo';
export const USUARIO_DUENO_DEMO = 'demo';
export const USUARIO_CAJERO_DEMO = 'cajero';
