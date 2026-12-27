// Writes schemas/salvage_modules.json from the engine content:  npm run salvage-json
// A test (salvage.test.ts) fails if the file falls out of step with the code.
import { writeFileSync } from 'node:fs';
import { salvageExport } from '../src/engine/salvageExport';
writeFileSync('schemas/salvage_modules.json', JSON.stringify(salvageExport(), null, 2) + '\n');
console.log('wrote schemas/salvage_modules.json');
