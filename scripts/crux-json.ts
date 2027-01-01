// Writes schemas/crux08_and_neutrals_v3.json from the engine content:  npm run crux-json
import { writeFileSync } from 'node:fs';
import { cruxExport } from '../src/engine/cruxExport';
writeFileSync('schemas/crux08_and_neutrals_v3.json', JSON.stringify(cruxExport(), null, 2) + '\n');
console.log('wrote schemas/crux08_and_neutrals_v3.json');
