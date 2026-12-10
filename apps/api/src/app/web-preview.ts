import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import yauzl from 'yauzl';
import { lookup } from 'mime-types';
import { ApiErrorCode } from '@verify-home/shared';
import { HttpError } from './http-utils.js';

export const MAX_PREVIEW_SIZE = 20 * 1024 * 1024;
const fail = (status: number, message: string): never => { throw new HttpError({ status, code: ApiErrorCode.ValidationError, message }); };
interface Manifest { id: string; projectId: string; title: string; version: number; revoked: boolean }
export function safePath(name: string): string {
  if (!name || name.length > 512 || /[\\\x00-\x1f?#:%]/u.test(name) || name.startsWith('/') || name.split('/').some(p => p === '..' || p === '.' || !p)) fail(400, 'Invalid asset path');
  return name;
}
export async function unpack(filename: string, body: Buffer): Promise<Map<string, Buffer>> {
  if (body.length > MAX_PREVIEW_SIZE) fail(413, 'Upload exceeds 20 MiB');
  if (/\.html?$/iu.test(filename)) return new Map([['index.html', body]]);
  if (!/\.zip$/iu.test(filename)) fail(400, 'Upload an HTML or ZIP file');
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(body, { lazyEntries: true, strictFileNames: true }, (error, zip) => {
      if (error || !zip) { reject(new HttpError({status:400,code:ApiErrorCode.ValidationError,message:'Invalid ZIP'})); return; }
      const files = new Map<string, Buffer>(); let total = 0; let entries = 0;
      const abort = (e: unknown) => { zip.close(); reject(e); };
      zip.on('error', () => abort(new HttpError({status:400,code:ApiErrorCode.ValidationError,message:'Invalid ZIP'})));
      zip.on('entry', entry => {
        try {
          if (++entries > 1000) fail(413, 'ZIP exceeds 1000 entries');
          const mode = (entry.externalFileAttributes >>> 16) & 0xf000;
          if (mode && mode !== 0x8000 && mode !== 0x4000) fail(400, 'ZIP special files are forbidden');
          const name = safePath(entry.fileName.replace(/\/$/u, ''));
          if (entry.fileName.endsWith('/')) { zip.readEntry(); return; }
          if (files.has(name)) fail(400, 'Duplicate ZIP path');
          total += entry.uncompressedSize;
          if (total > MAX_PREVIEW_SIZE) fail(413, 'Expanded ZIP exceeds 20 MiB');
          zip.openReadStream(entry, (e, stream) => {
            if (e || !stream) { abort(new HttpError({status:400,code:ApiErrorCode.ValidationError,message:'Invalid ZIP entry'})); return; }
            const chunks: Buffer[] = []; let size = 0;
            stream.on('data', (chunk: Buffer) => { size += chunk.length; if (size > entry.uncompressedSize || size > MAX_PREVIEW_SIZE) { stream.destroy(); abort(new Error('ZIP size mismatch')); } else chunks.push(chunk); });
            stream.on('error', abort);
            stream.on('end', () => { files.set(name, Buffer.concat(chunks)); zip.readEntry(); });
          });
        } catch (e) { abort(e); }
      });
      zip.on('end', () => { if (!files.has('index.html')) reject(new HttpError({status:400,code:ApiErrorCode.ValidationError,message:'ZIP root must contain index.html'})); else resolve(files); });
      zip.readEntry();
    });
  });
}
export class WebPreviewStore {
  constructor(private root: string) {}
  async get(id: string): Promise<Manifest> {
    if (!/^[0-9a-f-]{36}$/u.test(id)) return fail(404, 'Preview not found');
    try { return JSON.parse(await readFile(join(this.root, id, 'manifest.json'), 'utf8')) as Manifest; }
    catch { return fail(404, 'Preview not found'); }
  }
  private async locked<T>(id: string, task: () => Promise<T>): Promise<T> {
    const dir = join(this.root, id); await mkdir(dir, {recursive:true});
    try { await mkdir(join(dir, '.lock')); } catch { return fail(409, 'Preview is being updated'); }
    try { return await task(); } finally { await rm(join(dir, '.lock'), {recursive:true,force:true}); }
  }
  private async save(m: Manifest) {
    const dir = join(this.root, m.id); const tmp = join(dir, `${randomUUID()}.json`);
    await writeFile(tmp, JSON.stringify(m)); await rename(tmp, join(dir, 'manifest.json'));
  }
  async publish(projectId: string, title: string, files: Map<string, Buffer>, existingId?: string) {
    const id = existingId ?? randomUUID();
    if (existingId) { const m = await this.get(id); if (m.projectId !== projectId || m.revoked) fail(404, 'Preview not found'); }
    return this.locked(id, async () => {
      const old = existingId ? await this.get(id) : undefined;
      if (old && (old.revoked || old.projectId !== projectId)) fail(404, 'Preview not found');
      const version = (old?.version ?? 0) + 1;
      const temp = join(this.root, id, `.stage-${randomUUID()}`);
      await mkdir(temp);
      try {
        for (const [name, body] of files) { safePath(name); const target = join(temp, name); await mkdir(join(target, '..'), {recursive:true}); await writeFile(target, body); }
        await rename(temp, join(this.root, id, String(version)));
        const m = {id, projectId, title, version, revoked:false}; await this.save(m); return m;
      } finally { await rm(temp, {recursive:true,force:true}); }
    });
  }
  async revoke(id: string, projectId: string) {
    const m = await this.get(id); if (m.projectId !== projectId) fail(404, 'Preview not found');
    await this.locked(id, async () => { const latest = await this.get(id); await this.save({...latest, revoked:true}); });
  }
  async serve(request: IncomingMessage, response: ServerResponse, pathname: string, publicOrigin: string) {
    const match = /^\/preview\/([0-9a-f-]{36})(?:\/(.*))?$/u.exec(pathname);
    if (!match) fail(404, 'Preview not found');
    const id = match![1]!; const m = await this.get(id); if (m.revoked) fail(404, 'Preview not found');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    const rest = match![2] ?? '';
    if (!rest) {
      const title = m.title.replace(/[&<>"']/gu, c => `&#${c.charCodeAt(0)};`);
      response.setHeader('Content-Type','text/html; charset=utf-8');
      response.setHeader('Content-Security-Policy', "default-src 'none'; frame-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'");
      response.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>html,body,iframe{margin:0;width:100%;height:100%;border:0}iframe{display:block}</style></head><body><iframe title="${title}" sandbox="allow-scripts" allow="autoplay" src="/preview/${id}/v/${m.version}/index.html"></iframe></body></html>`); return;
    }
    const asset = /^v\/([1-9][0-9]*)\/(.+)$/u.exec(rest);
    if (!asset || Number(asset[1]) > m.version) fail(404, 'Asset not found');
    let name: string; try { name = safePath(decodeURIComponent(asset![2]!)); } catch { return fail(404,'Asset not found'); }
    let body: Buffer; try { body = await readFile(join(this.root,id,asset![1]!,name)); } catch { return fail(404,'Asset not found'); }
    const base = `${new URL(publicOrigin).origin}/preview/${id}/v/${asset![1]}/`;
    response.setHeader('Content-Security-Policy', `sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' ${base} https://cdnjs.cloudflare.com; style-src 'unsafe-inline' ${base} https://fonts.googleapis.com https://cdnjs.cloudflare.com; font-src ${base} https://fonts.gstatic.com data:; img-src ${base} data: blob:; media-src ${base} data: blob:; connect-src 'none'; worker-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'`);
    response.setHeader('Access-Control-Allow-Origin','*');
    response.setHeader('Content-Type', lookup(name) || 'application/octet-stream');
    response.setHeader('Accept-Ranges','bytes');
    const range = request.headers.range;
    if (range) {
      const r = /^bytes=(\d*)-(\d*)$/u.exec(range);
      let start = r?.[1] ? Number(r[1]) : Math.max(0,body.length-Number(r?.[2]));
      let end = r?.[1] ? (r[2] ? Math.min(Number(r[2]),body.length-1) : body.length-1) : body.length-1;
      if (!r || (!r[1] && !r[2]) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= body.length) { response.writeHead(416, {'Content-Range':`bytes */${body.length}`}); response.end(); return; }
      response.statusCode = 206; response.setHeader('Content-Range',`bytes ${start}-${end}/${body.length}`); body = body.subarray(start,end+1);
    }
    response.setHeader('Content-Length',body.length); response.end(request.method === 'HEAD' ? undefined : body);
  }
}
