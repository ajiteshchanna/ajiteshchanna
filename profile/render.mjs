import { writeReadme } from './src/readme.mjs';
import { writeCards } from './src/render-cards.mjs';

for (const { file, bytes } of await writeCards()) {
  console.log(`rendered profile/cards/${file} (${(bytes / 1024).toFixed(1)} KB)`);
}
console.log(`rendered README.md (${((await writeReadme()) / 1024).toFixed(1)} KB)`);
