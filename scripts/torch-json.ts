// Writes schemas/torch23_and_neutrals_v2.json from the engine content:  npm run torch-json
import { writeFileSync } from 'node:fs';
import { torchExport } from '../src/engine/torchExport';
writeFileSync('schemas/torch23_and_neutrals_v2.json', JSON.stringify(torchExport(), null, 2) + '\n');
console.log('wrote schemas/torch23_and_neutrals_v2.json');
