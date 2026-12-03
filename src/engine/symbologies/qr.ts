// QR Model 2 con qrcode-generator: modo Byte, UTF-8 sin ECI (ML Kit no lee QR con ECI).
import qrcode from 'qrcode-generator';
import type { CodeMatrix, EccLevel, Symbology, SymbologyCapabilities } from '../../types';
import { qrRoles } from './roles';
import { GRID_SHAPES, cached, checkPayload, fail, payloadBytes, resolveEcc, tooLong, verify } from './shared';

type Level = 'L' | 'M' | 'Q' | 'H';

const NAME = 'QR';

/** Bytes que caben en la versión 40. */
const MAX_BYTES: Record<Level, number> = { L: 2953, M: 2331, Q: 1663, H: 1273 };

const ECC_LEVELS: readonly EccLevel[] = [
  { id: 'L', label: 'Baja (L)', recovery: 7 },
  { id: 'M', label: 'Media (M)', recovery: 15 },
  { id: 'Q', label: 'Alta (Q)', recovery: 25 },
  { id: 'H', label: 'Máxima (H)', recovery: 30 },
];

const capabilities: SymbologyCapabilities = {
  contents: [
    'url',
    'text',
    'contact',
    'wifi',
    'email',
    'sms',
    'phone',
    'whatsapp',
    'location',
    'event',
    'document',
    'data',
  ],
  binary: true,
  eccLevels: ECC_LEVELS,
  defaultEcc: 'H',
  quietZone: { min: 4, default: 4, max: 10 },
  phoneReadable: true,
  square: true,
  moduleShapes: GRID_SHAPES,
  minModuleSize: 60,
  eyes: true,
  // 'leaf' se lee con módulos cuadrados; con datos en puntos falla a veces: lo avisa checkDesign y lo decide verifyCode.
  eyeFrames: ['square', 'rounded', 'circle', 'leaf'],
  color: true,
  inverted: false,
  image: true,
  logo: { ecc: 'H', maxSize: 25 },
};

/** Codifica los bytes tal cual: sustituye la conversión global de la librería solo durante la llamada. */
function addBytes(qr: QRCode, bytes: Uint8Array): void {
  const original = qrcode.stringToBytes;
  qrcode.stringToBytes = () => Array.from(bytes);
  try {
    qr.addData('', 'Byte');
  } finally {
    qrcode.stringToBytes = original;
  }
}

export const qr: Symbology = {
  id: 'qr',
  name: NAME,
  description: 'El único que lee la cámara de cualquier móvil. Para webs, WiFi, contactos, menús y pagos.',
  capabilities,
  encode(payload, options) {
    const ecc = resolveEcc(capabilities, options) as Level;
    return cached('qr', ecc, payload, async () => {
      const invalid = checkPayload(payload, NAME, capabilities);
      if (invalid) return invalid;
      const bytes = payloadBytes(payload);
      if (bytes.length > MAX_BYTES[ecc]) return tooLong('un QR', capabilities, ecc);
      try {
        const code = qrcode(0, ecc);
        addBytes(code, bytes);
        code.make();
        const size = code.getModuleCount();
        const modules = new Uint8Array(size * size);
        for (let i = 0; i < modules.length; i++) modules[i] = Number(code.isDark(Math.floor(i / size), i % size));
        const matrix: CodeMatrix = {
          symbology: 'qr',
          width: size,
          height: size,
          modules,
          ...qrRoles(size),
          payload,
          variant: `Versión ${(size - 17) / 4}`,
          ecc,
        };
        return { ok: true, matrix };
      } catch {
        return fail('library', 'No se ha podido generar el código. Recarga la página e inténtalo de nuevo.');
      }
    });
  },
  measure(payload, options) {
    const ecc = resolveEcc(capabilities, options) as Level;
    return { used: payloadBytes(payload).length, max: MAX_BYTES[ecc], unit: 'bytes' };
  },
  verify,
};
