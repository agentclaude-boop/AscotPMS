// Startet AscotPMS im Produktionsbetrieb. Wird vom Windows-Dienst aufgerufen (und von `pnpm start`).
import http from 'node:http';
import next from 'next';
import { dataDir, ensureDataDir, readConfig, ROOT } from './lib.mjs';

process.env.ASCOT_DATA_DIR ??= dataDir();
process.env.NODE_ENV ??= 'production';
process.env.NEXT_TELEMETRY_DISABLED = '1';
ensureDataDir(process.env.ASCOT_DATA_DIR);
const config = readConfig(process.env.ASCOT_DATA_DIR);

const app = next({ dev: false, dir: ROOT, hostname: config.host, port: config.port });
const handle = app.getRequestHandler();
await app.prepare();

const server = http.createServer((req, res) => {
  // Absenderadresse für das Änderungsprotokoll; ein mitgeschickter Kopf wird überschrieben.
  req.headers['x-forwarded-for'] = req.socket.remoteAddress ?? '';
  handle(req, res);
});

server.listen(config.port, config.host, () => {
  console.log(`AscotPMS läuft auf http://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${config.port} (Daten: ${process.env.ASCOT_DATA_DIR})`);
});

function shutdown(signal) {
  console.log(`${signal} empfangen, beende …`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
