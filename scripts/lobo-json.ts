// Writes schemas/lobo13_v2.json from the engine content:  npm run lobo-json
import { writeFileSync } from 'node:fs';
import { loboExport } from '../src/engine/loboExport';
writeFileSync('schemas/lobo13_v2.json', JSON.stringify(loboExport(), null, 2) + '\n');
console.log('wrote schemas/lobo13_v2.json');
