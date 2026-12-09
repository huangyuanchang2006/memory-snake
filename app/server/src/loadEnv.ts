import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const directory = import.meta?.url ? path.dirname(fileURLToPath(import.meta.url)) : process.cwd();
dotenv.config({ path: path.resolve(directory, '../.env') });
