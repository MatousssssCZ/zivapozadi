// Zavaděč kreslícího vlákna pro příkazovou řádku: zaregistruje tsx (TypeScript, importy bez přípony) a spustí vlákno.
import { register } from 'tsx/esm/api';
register();
await import('./renderWorker.ts');
