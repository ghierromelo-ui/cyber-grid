// Writes schemas/neutral_modules_v1.json from the engine content:  npm run neutral-json
import { writeFileSync } from 'node:fs';
import { neutralExport } from '../src/engine/neutralExport';
writeFileSync('schemas/neutral_modules_v1.json', JSON.stringify(neutralExport(), null, 2) + '\n');
console.log('wrote schemas/neutral_modules_v1.json');
