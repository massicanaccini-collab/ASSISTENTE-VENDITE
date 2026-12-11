import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleStorageFile } from '../../server/gcsStorage.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleStorageFile(req, res);
}
