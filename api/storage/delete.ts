import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleStorageDelete } from '../../server/gcsStorage.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleStorageDelete(req, res);
}
