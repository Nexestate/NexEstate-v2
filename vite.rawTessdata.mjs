import { createReadStream, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Serve language files as raw gzip bytes. Vite otherwise sets Content-Encoding: gzip and fetch unpacks them. */
export function rawTessdataGzipPlugin() {
  const serve = (root) => (req, res, next) => {
    const url = req.url?.split('?')[0] ?? '';
    if (!url.startsWith('/tessdata/') || !url.endsWith('.traineddata.gz')) {
      next();
      return;
    }
    const file = join(root, url.replace(/^\//, ''));
    if (!existsSync(file)) {
      next();
      return;
    }
    const size = statSync(file).size;
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/gzip');
    res.setHeader('Content-Length', String(size));
    res.setHeader('Cache-Control', 'no-cache');
    createReadStream(file).pipe(res);
  };

  return {
    name: 'raw-tessdata-gzip',
    configureServer(server) {
      server.middlewares.use(serve(join(process.cwd(), 'public')));
    },
    configurePreviewServer(server) {
      server.middlewares.use(serve(join(process.cwd(), 'dist')));
    },
  };
}
